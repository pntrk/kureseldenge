// Füze savaşı: altı hedef, tek tek önlenen füzeler, gün gün onarılan hasar ve yapay zekânın karşı vuruşu.
import { zaman } from '../clock';
import { pairKey } from '../diplomacy/relations';
import { frontKey, warDays } from '../military/forces';
import { fitDeployments } from '../military/combat';
import { WEAR } from '../military/wear';
import { applyCasualtiesToGroups, frontBranchForces, zeroForces } from '../military/groups';
import { manpowerTotal } from '../military/units';
import { syncInventory } from '../military/inventory';
import { addThreat } from '../military/strategy';
import { isAtWar } from '../military/war';
import { armsMoney, payForArms } from '../military/fund';
import { hash01 } from '../personality';
import { isHuman } from '../seats';
import { HELD_DAMAGE } from '../military/aim';
import { clamp, UNIT_TYPES, type AimGoal, type CountryLogistics, type GameState, type MissileStrikeEvent, type MissileTargetKind, type War } from '../types';
import { countryFacilities, missileDefenseRate, siteDamage } from './facilities';
import { countryLogistics, ensureLogistics, maxMissileCap, MISSILE_COOLDOWN_DAYS, resupplyCost } from './logistics';
import { tx } from '../../i18n';

export interface StrikeTarget {
  id: MissileTargetKind;
  label: string;
  summary: string;
  threat: number; // füze başına dünyanın tepkisi
}

export const STRIKE_TARGETS: Record<MissileTargetKind, StrikeTarget> = {
  defense: { id: 'defense', label: tx('Hava savunması'), summary: tx('Kalkanı kırar. Sonraki füzelerin daha çoğu isabet eder.'), threat: 0.4 },
  silo: { id: 'silo', label: tx('Füze rampaları'), summary: tx('Hazır füzelerini yok eder, yenisinin üretimini yavaşlatır.'), threat: 0.4 },
  airbase: { id: 'airbase', label: tx('Hava üsleri'), summary: tx('Uçak ve İHA kaybettirir, cephedeki hava gücünü düşürür.'), threat: 0.5 },
  supply: { id: 'supply', label: tx('İkmal depoları'), summary: tx('Cephane ve yakıtı eritir, cephe gücünü düşürür.'), threat: 0.6 },
  facility: { id: 'facility', label: tx('Sanayi ve enerji'), summary: tx('Üretimi ve istikrarı düşürür, halkı savaştan yorar. Dünya tepki gösterir, düşman barışa yanaşmaz.'), threat: 1.5 },
  front: { id: 'front', label: tx('Cephe mevzileri'), summary: tx('Mevzileri yıkar, asker ve araç kaybettirir, cepheyi hemen ilerletir.'), threat: 0.4 },
};
export const STRIKE_TARGET_IDS: readonly MissileTargetKind[] = ['defense', 'silo', 'airbase', 'supply', 'facility', 'front'];

export const SALVOS = [2, 4, 6] as const;
const HIT = 0.35; // her isabet, sağlam kalan kısmın bu kadarını bozar
const DEFENSE_HIT = 0.55; // radar ve bataryalar kırılgandır, yerine konması da uzun sürer
const DEFENSE_REPAIR = 0.4;
const DEFENSE_EVADE = 0.65; // alçaktan radara giden füzeyi düşürmek daha zordur
const SATURATION = 0.06; // ikiden fazla her füze, kalkanın füze başına şansını bu kadar düşürür
const AI_FIRST_DAY = 14; // yapay zekâ savaşın ilk günlerinde füze atmaz
const AI_COOLDOWN = 20;

/** Salvodaki tek bir füzenin düşürülme ihtimali. Büyük salvo kalkanı doyurur. */
export const interceptChance = (state: GameState, targetId: string, target: MissileTargetKind, count: number): number =>
  clamp(missileDefenseRate(state, targetId) * (target === 'defense' ? DEFENSE_EVADE : 1) * (1 - SATURATION * Math.max(0, count - 2)), 0, 0.9);

export const damageAfter = (target: MissileTargetKind, damage: number, hits: number): number => 100 - (100 - damage) * (1 - (target === 'defense' ? DEFENSE_HIT : HIT)) ** hits;

/** Hedefin günde ne kadar onarıldığı (yüzde puanı). */
export function repairRate(state: GameState, id: string): number {
  const n = countryFacilities(state, id).counts;
  return clamp(1 + n.heavyIndustry * 0.08 + n.supplyDepot * 0.1, 1, 2.2);
}
export const repairDays = (state: GameState, id: string, target: MissileTargetKind, damage: number): number => Math.ceil(damage / (repairRate(state, id) * (target === 'defense' ? DEFENSE_REPAIR : 1)));

/** Bir tesisin hasarının (0–1) cephe gücüne çarpanı. */
export const siteCombatMult = (kind: 'supply' | 'front' | 'airbase', damage: number, airShare: number): number => 1 - (kind === 'supply' ? 0.2 : kind === 'front' ? 0.16 : 0.6 * airShare) * damage;
/** Füze hasarının ve düşman elindeki hedeflerin cephe gücüne etkisi (çarpan). Hava üssü hasarı, ordunun havaya ne kadar dayandığına göre işler; ikisi üst üste binmez. */
export function strikeCombatMult(state: GameState, id: string, airShare: number, held?: ReadonlySet<AimGoal>): number {
  if (!held && !state.logistics?.byCountry[id]?.damage) return 1;
  const d = (kind: 'supply' | 'front' | 'airbase') => Math.max(siteDamage(state, id, kind), kind !== 'front' && held?.has(kind) ? HELD_DAMAGE[kind] : 0);
  return siteCombatMult('supply', d('supply'), airShare) * siteCombatMult('front', d('front'), airShare) * siteCombatMult('airbase', d('airbase'), airShare);
}

export function strikeBlock(state: GameState, from: string, to: string, count: number): string {
  if (!state.countries[from] || !state.countries[to]) return tx('Hedef geçersiz');
  if (!isAtWar(state, from, to)) return tx('Yalnız savaşta olduğun ülkeye atılır');
  const log = countryLogistics(state, from);
  const wait = log.lastStrikeDay + MISSILE_COOLDOWN_DAYS - state.day;
  if (wait > 0) return tx`${zaman(wait)} bekleme`;
  return log.missiles < count ? tx`${count} füze gerek` : '';
}

const withLog = (state: GameState, id: string, patch: Partial<CountryLogistics>): GameState => ({
  ...state,
  logistics: { ...state.logistics!, byCountry: { ...state.logistics!.byCountry, [id]: { ...countryLogistics(state, id), ...patch } } },
});

/** Raporda gösterilen tek sayı: hedefin vurulmadan önceki ve sonraki değeri. */
export function siteReading(state: GameState, from: string, to: string, target: MissileTargetKind): number {
  const war = state.wars[pairKey(from, to)];
  switch (target) {
    case 'defense': return Math.round(missileDefenseRate(state, to) * 100);
    case 'silo': return countryLogistics(state, to).missiles;
    case 'airbase': return Math.round((1 - 0.6 * siteDamage(state, to, 'airbase')) * 100);
    case 'supply': return Math.round(countryLogistics(state, to).ammoDays);
    case 'facility': return Math.round((1 - 0.5 * siteDamage(state, to, 'facility')) * 100);
    case 'front': return war ? Math.round((war.attacker === from ? 1 : -1) * war.control) : 0;
  }
}

/** Salvodan kaç füzenin isabet edeceği önceden bellidir: şans yoktur, küsurat sonraki salvoya kalır. */
export function strikeHits(state: GameState, from: string, to: string, target: MissileTargetKind, count: number): { hits: number; carry: number } {
  const sum = count * (1 - interceptChance(state, to, target, count)) + (countryLogistics(state, from).strikeCarry ?? 0);
  const hits = Math.min(count, Math.floor(sum + 1e-9));
  return { hits, carry: Math.min(0.99, Math.max(0, sum - hits)) };
}

/** Salvoyu atar. Sonuç `event` içinde sayılarıyla döner. */
export function launchStrike(state: GameState, from: string, to: string, target: MissileTargetKind, count: number): { state: GameState; ok: boolean; reason: string; event?: MissileStrikeEvent } {
  const base = ensureLogistics(state);
  const n = Math.max(1, Math.floor(count));
  const reason = strikeBlock(base, from, to, n);
  if (reason) return { state, ok: false, reason };

  const { hits, carry } = strikeHits(base, from, to, target, n);
  const before = siteReading(base, from, to, target);
  let next = withLog(base, from, { strikeCarry: carry, missiles: countryLogistics(base, from).missiles - n, lastStrikeDay: base.day });

  if (hits > 0) {
    const log = countryLogistics(next, to);
    const damage = { ...log.damage, [target]: Math.round(damageAfter(target, log.damage?.[target] ?? 0, hits) * 10) / 10 };
    const c = next.countries[to];
    next = withLog(next, to, {
      damage,
      ...(target === 'silo' ? { missiles: Math.max(0, log.missiles - hits) } : {}),
      ...(target === 'supply' ? { ammoDays: Math.max(0, log.ammoDays - 7 * hits), fuelDays: Math.max(0, log.fuelDays - 6 * hits) } : {}),
      ...(target === 'front' ? { ammoDays: Math.max(0, log.ammoDays - 2 * hits) } : {}),
    });
    if (target === 'airbase') {
      const left = 0.98 ** hits;
      const forces = { ...c.forces, air: c.forces.air * left, drones: c.forces.drones * left };
      next = { ...next, countries: { ...next.countries, [to]: syncInventory({ ...c, forces, troops: c.troops - (manpowerTotal(c.forces) - manpowerTotal(forces)) }, next.customModels) } };
      if (isHuman(next, to)) next = applyCasualtiesToGroups(next, to, '', zeroForces()); // ordulardaki uçaklar da ulusal toplama iner
    } else if (target === 'facility') {
      next = { ...next, countries: { ...next.countries, [to]: { ...c, warExhaustion: clamp((c.warExhaustion ?? 0) + 1.6 * hits, 0, 100), stability: clamp(c.stability - 0.7 * hits, 0, 100) } } };
    } else if (target === 'front') {
      const key = pairKey(from, to);
      const war = next.wars[key];
      const sign = war.attacker === from ? 1 : -1;
      const adv = war.control * sign;
      // Cephedeki her koldan pay götürür; donanma kıyıdan uzaktadır
      const f = frontBranchForces(next, to, from, next.deployments[frontKey(to, from)] ?? 0).forces, pay = 1 - (1 - WEAR.missile) ** hits, kayip = zeroForces(), forces = { ...c.forces };
      for (const u of UNIT_TYPES) if (u !== 'navy') { kayip[u] = Math.min(forces[u], f[u] * pay); forces[u] -= kayip[u]; }
      const olen = manpowerTotal(kayip), side = war.attacker === to ? 'a' : 'd', bos = { fight: 0, air: 0, missile: 0 }, toll = war.toll ?? { a: bos, d: bos };
      next = { ...next, countries: { ...next.countries, [to]: syncInventory({ ...c, forces, troops: manpowerTotal(forces) }, next.customModels) } };
      const cephe = frontKey(to, from);
      if (!isHuman(next, to) && next.deployments[cephe]) next = { ...next, deployments: { ...next.deployments, [cephe]: next.deployments[cephe] * (1 - pay) } };
      next = fitDeployments(isHuman(next, to) ? applyCasualtiesToGroups(next, to, from, kayip) : next, to);
      // Tek başına savaş bitirmez, kazanılmış ya da çökmüş cepheyi de geri çekmez
      next = { ...next, wars: { ...next.wars, [key]: { ...war, entrenchment: Math.max(0, (war.entrenchment ?? 0) - 0.035 * hits), control: Math.abs(adv) >= 100 ? war.control : sign * Math.max(adv, Math.min(95, adv + 1.1 * hits)), toll: { ...toll, [side]: { ...toll[side], missile: toll[side].missile + olen } }, ...(side === 'a' ? { attackerCasualties: war.attackerCasualties + olen } : { defenderCasualties: war.defenderCasualties + olen }) } } };
    }
  }

  const event: MissileStrikeEvent = {
    id: base.logistics!.nextStrikeId,
    day: base.day,
    from,
    to,
    target,
    fired: n,
    hits,
    intercepted: hits === 0,
    before,
    after: siteReading(next, from, to, target),
    days: repairDays(next, to, target, (next.logistics!.byCountry[to].damage?.[target] ?? 0)),
  };
  // Oyuncuların vuruşları, dünyadaki öteki savaşların arasında kaybolmaz
  const old = base.logistics!.recentStrikes;
  const mine = (e: MissileStrikeEvent) => isHuman(base, e.from) || isHuman(base, e.to);
  next = { ...next, logistics: { ...next.logistics!, recentStrikes: [...old.filter((e) => !mine(e)).slice(-8), ...old.filter(mine).slice(-11), event], nextStrikeId: event.id + 1 } };
  next = addThreat(next, from, STRIKE_TARGETS[target].threat * n, target === 'facility');
  return { state: next, ok: true, reason: '', event };
}

/** Bugün hangi hedefin ne kadar işe yarayacağı. Hem yapay zekâ hem oyuncuya öneri aynı ölçüyü kullanır. */
export function rankTargets(state: GameState, from: string, to: string, war: War): { id: MissileTargetKind; score: number }[] {
  const sign = war.attacker === from ? 1 : -1;
  const adv = war.control * sign;
  const d = (kind: MissileTargetKind) => siteDamage(state, to, kind) * 100;
  const log = countryLogistics(state, to);
  const enemyAir = Math.max(0, -sign * (war.lastBreakdown?.airAdvantage ?? 0));
  return [
    { id: 'defense' as const, score: (missileDefenseRate(state, to) - 0.24) * 170 - d('defense') * 0.3 },
    { id: 'silo' as const, score: Math.min(6, log.missiles) * 5 - d('silo') * 0.4 },
    { id: 'airbase' as const, score: 26 + enemyAir * 30 - d('airbase') * 0.4 },
    { id: 'supply' as const, score: 27 + (log.ammoDays < 45 ? 12 : 0) - d('supply') * 0.5 },
    { id: 'facility' as const, score: 10 + Math.min(16, warDays(state, war) / 12) - d('facility') * 0.4 },
    { id: 'front' as const, score: 32 + (adv < -8 ? 12 : 0) + (adv > 5 ? (war.entrenchment ?? 0) * 110 : 0) - d('front') * 0.4 },
  ].filter((x) => x.id !== 'front' || Math.abs(adv) < 100).sort((a, b) => b.score - a.score); // çöken cephede vuracak mevzi kalmaz
}

/** Kalkana göre atılacak füze sayısı; henüz yetmiyorsa 0 (biriktirmek daha iyi). */
export function salvoFor(state: GameState, from: string, to: string): number {
  const log = countryLogistics(state, from);
  const want = Math.min(maxMissileCap(state, from), missileDefenseRate(state, to) > 0.36 ? 4 : 2);
  if (log.missiles < want) return 0;
  return log.missiles >= 6 ? 4 : Math.min(4, log.missiles - (log.missiles % 2));
}

/** Savaştaki yapay zekâ ülkeleri füzelerini kullanır; hedefi duruma ve o günkü şansa göre seçer. */
export function stepStrikes(state: GameState): GameState {
  let next = state;
  const seed = state.fortune?.seed ?? 1;
  for (const key in state.wars) {
    const war = state.wars[key];
    if (state.day - war.since < AI_FIRST_DAY) continue;
    for (const [from, to] of [[war.attacker, war.defender], [war.defender, war.attacker]]) {
      if (isHuman(next, from) || !next.countries[from] || !next.countries[to] || !next.logistics?.byCountry[from]) continue;
      const log = next.logistics.byCountry[from];
      if (log.missiles < 2 || state.day < log.lastStrikeDay + AI_COOLDOWN + Math.floor(hash01(seed, `${from}:${log.lastStrikeDay}:ara`) * 16)) continue;
      if (hash01(seed, `${from}:${state.day}:ates`) > 0.12) continue; // herkes aynı gün atmasın
      const count = salvoFor(next, from, to);
      if (!count) continue;
      const pick = rankTargets(next, from, to, war).map((t) => ({ ...t, score: t.score + hash01(seed, `${from}:${state.day}:${t.id}`) * 26 })).sort((a, b) => b.score - a.score)[0];
      next = launchStrike(next, from, to, pick.id, count).state;
    }
  }
  return next;
}

/** Hasarı günlük onarır; sağlam kalan ülkede aynı nesneyi döndürür. */
export function healDamage(damage: CountryLogistics['damage'], rate: number): CountryLogistics['damage'] {
  if (!damage) return damage;
  const next: NonNullable<CountryLogistics['damage']> = {};
  for (const k in damage) {
    const v = Math.round((damage[k as MissileTargetKind]! - rate * (k === 'defense' ? DEFENSE_REPAIR : 1)) * 10) / 10;
    if (v > 0) next[k as MissileTargetKind] = v;
  }
  return Object.keys(next).length ? next : undefined;
}

export const REPAIR_STEP = 50;
/** Acil onarımın bedeli: hasarın onarılan kısmı kadar. */
export const repairCost = (state: GameState, id: string, target: MissileTargetKind): number =>
  Math.round(resupplyCost(state, id) * 1.8 * (Math.min(REPAIR_STEP, siteDamage(state, id, target) * 100) / REPAIR_STEP));

export function repairSite(state: GameState, id: string, target: MissileTargetKind): { state: GameState; ok: boolean; message: string } {
  const c = state.countries[id];
  const damage = state.logistics?.byCountry[id]?.damage;
  if (!c || !damage?.[target]) return { state, ok: false, message: tx('Onarılacak hasar yok.') };
  const cost = repairCost(state, id, target);
  if (armsMoney(c) < cost) return { state, ok: false, message: tx('Hazine yetersiz.') };
  const fixed = Math.max(0, Math.round((damage[target] - REPAIR_STEP) * 10) / 10);
  const { [target]: _old, ...rest } = damage;
  const left = fixed ? { ...rest, [target]: fixed } : rest;
  const next = withLog({ ...state, countries: { ...state.countries, [id]: payForArms(c, cost) } }, id, { damage: Object.keys(left).length ? left : undefined });
  return { state: next, ok: true, message: tx`${STRIKE_TARGETS[target].label}: acil onarım yapıldı.` };
}
