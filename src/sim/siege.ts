import { tx } from '../i18n';
import { zaman } from './clock';
import { plantsOf } from './course';
import { sendUltimatum } from './diplomacy/actions';
import { capitalCostFor, canAffordCapital, spendCapital } from './diplomacy/geopolitics';
import { alliesIndex } from './diplomacy/effects';
import { cancelTreaty } from './diplomacy/treaties';
import { adjustRelation, getRelation, hasTreaty } from './diplomacy/relations';
import { isEnergyExporter } from './identity';
import { logForPlayer } from './log';
import { strength } from './military/forces';
import { levelOf, skillOf, XP_STEPS } from './military/levels';
import { attackOdds } from './military/odds';
import { addThreat } from './military/strategy';
import { canDeclareWar, declareWar, isAtWar } from './military/war';
import { sanctionWeight } from './output';
import { isHuman } from './seats';
import { SQUEEZE_HARD } from './squeeze';
import { aggregateTechEffects } from './tech/engine';
import { blockadeKey } from './trade/goods';
import { blockadeBlock, blockadeRatio, HOLD_RATIO, straitNeed } from './trade/straits';
import { clamp, UNIT_TYPES, type Country, type FacilityId, type GameState, type Pressure, type PressureKind, type StraitId } from './types';

/**
 * Kuşatma: savaşmadan köşeye sıkıştırma. Her hamle bir yatırımla açılır, iki günde hazırlanır ve sürdükçe para ister.
 * Hamleler hedefin göstergesini (0–100) doldurur: 30'dan sonra üretimi, 60'tan sonra istikrarı ve ordusu düşer; 100'de en
 * büyük payı olan ülkenin ültimatomuna boyun eğer. Hedef de kendi yatırımlarıyla dayanır. Kurallar herkese aynıdır.
 */
export const PRESSURES: Record<PressureKind, { weight: number; upkeep: number; relation: number; threat: number }> = {
  // upkeep: sezon günündeki bedel, tesis taban bedelinin ölçeğiyle
  blockade: { weight: 26, upkeep: 0.0008, relation: -20, threat: 6 },
  energy: { weight: 20, upkeep: 0.0005, relation: -14, threat: 4 },
  cyber: { weight: 16, upkeep: 0.0005, relation: -12, threat: 3 },
  airspace: { weight: 18, upkeep: 0.0007, relation: -16, threat: 5 },
  hoard: { weight: 12, upkeep: 0.0009, relation: -8, threat: 2 },
};
export const PRESSURE_IDS = Object.keys(PRESSURES) as PressureKind[];
export const PRESSURE_NAMES: Record<PressureKind, string> = { blockade: tx('Deniz ablukası'), energy: tx('Enerjisini kesme'), cyber: tx('Siber saldırı'), airspace: tx('Hava sahasını kapatma'), hoard: tx('Piyasadan mal toplama') };
export const PREP_STEPS = 48; // hedef hamleyi iki gün önceden görür
const RISE = 0.5; // göstergenin adım başına en çok yükselişi (günde 12)
const FALL = 0.35;
const REBUFF = 1.25; // gücü bu kat fazla olan hedef, hamleye savaşla karşılık verir
const TRIBUTE = 0.25; // boyun eğen oyuncunun hazinesinden giden pay
/** Hamleyi açan, sezon içinde kurulan tesis sayısı; herkes eşit başlasın diye başlangıçtakiler sayılmaz. */
export const NEED_PLANTS = { energy: 2, hoard: 2, cyber: 1 } as const;
export const PRESSURE_PLANT = { energy: 'energyPlant', hoard: 'heavyIndustry', cyber: 'chipFab' } as const satisfies Partial<Record<PressureKind, FacilityId>>;

const CYBER_TECHS = ['cyb_shield', 'cyb_satellites', 'cyb_ew'] as const;
export const moveKey = (kind: PressureKind, by: string, target: string): string => `${kind}:${by}>${target}`;
const nameOf = (s: GameState, id: string) => s.countries[id]?.name ?? id;
/** Bir hamlenin bir sezon günündeki bedeli. */
export const upkeepOf = (c: Country, kind: PressureKind): number => clamp(c.gdp, 1.2e11, 6e11) * PRESSURES[kind].upkeep;

/** Hamleyi açan yatırım: eldeki ve gereken. */
export function unlockOf(s: GameState, by: string, kind: PressureKind): { have: number; need: number; ok: boolean } {
  const c = s.countries[by];
  if (kind === 'blockade' || kind === 'airspace') { const have = levelOf(c, kind === 'blockade' ? 'navy' : 'air', s.customModels); return { have, need: 3, ok: have >= 3 }; }
  const need = NEED_PLANTS[kind], have = Math.round(plantsOf(c, PRESSURE_PLANT[kind]));
  return { have, need, ok: have >= need && (kind !== 'cyber' || CYBER_TECHS.some((t) => c.techs.includes(t))) };
}

/** Hedefin yatırımlarıyla kırdığı baskının kalan payı, 0–1. */
export function resistOf(s: GameState, by: string, target: string, kind: PressureKind): number {
  const t = s.countries[target];
  switch (kind) {
    case 'blockade': return 1 - Math.min(0.6, 0.15 * plantsOf(t, 'agriComplex'));
    case 'energy': return isEnergyExporter(t) ? 0.2 : 1 - Math.min(0.8, 0.2 * plantsOf(t, 'energyPlant'));
    case 'cyber': return 1 - Math.min(0.8, aggregateTechEffects(t.techs).cyberDefense * 2 + 0.1 * plantsOf(t, 'chipFab'));
    case 'airspace': { const d = levelOf(s.countries[by], 'air', s.customModels) - levelOf(t, 'air', s.customModels); return d >= 1 ? 1 : d === 0 ? 0.6 : 0.3; }
    case 'hoard': return 1 - Math.min(0.6, 0.15 * plantsOf(t, 'heavyIndustry'));
  }
}

const might = (s: GameState, by: string, target: string): number => clamp(Math.sqrt(strength(s.countries[by], s.customModels) / Math.max(1, strength(s.countries[target], s.customModels))), 0.5, 1.25);
/** Sürdürülen hamlenin baskısı on günde bir buçuk katına çıkar. */
export const GROW_STEPS = 240;
export const GROW = 0.5;
const held = (s: GameState, by: string, target: string, kind: PressureKind): number => { const m = s.siege?.moves[moveKey(kind, by, target)]; return m ? 1 + GROW * clamp((s.day - m.start) / GROW_STEPS, 0, 1) : 1; };
/** Hamlenin göstergeye eklediği puan. */
export function weightOf(s: GameState, by: string, target: string, kind: PressureKind): number {
  if (!s.countries[by] || !s.countries[target]) return 0;
  const navy = kind === 'blockade' && skillOf(s.countries[by], 'navy', s.customModels) === 2 ? 1.5 : 1;
  return PRESSURES[kind].weight * navy * resistOf(s, by, target, kind) * might(s, by, target) * held(s, by, target, kind);
}

export interface SiegePart { by: string | null; kind: PressureKind | 'sanction' | 'strait' | 'war' | 'unrest' | 'allies'; n: number }
const live = (s: GameState, m: Pressure) => m.start <= s.day;
export const movesOn = (s: GameState, target: string): Pressure[] => Object.values(s.siege?.moves ?? {}).filter((m) => m.target === target);
export const movesBy = (s: GameState, by: string): Pressure[] => Object.values(s.siege?.moves ?? {}).filter((m) => m.by === by);

/** Göstergenin gideceği yer: süren hamleler, yaptırımlar, kapalı boğazlar, işgal ve iç huzursuzluk; müttefikler azaltır. */
export function siegeParts(s: GameState, target: string): SiegePart[] {
  const t = s.countries[target], out: SiegePart[] = [];
  if (!t) return out;
  const moves = movesOn(s, target).filter((m) => live(s, m));
  for (const m of moves) out.push({ by: m.by, kind: m.kind, n: weightOf(s, m.by, target, m.kind) });
  for (const b of Object.values(s.trade?.blockades ?? {})) if (b.target === target && !moves.some((m) => m.kind === 'blockade' && m.by === b.by)) out.push({ by: b.by, kind: 'blockade', n: weightOf(s, b.by, target, 'blockade') });
  if (out.length === 0) return out;
  const sanctions = Object.values(s.sanctions).filter((x) => x.target === target && s.countries[x.by]).map((x) => ({ by: x.by, n: 1.4 * sanctionWeight(s, x.by, target) }));
  const sum = sanctions.reduce((n, x) => n + x.n, 0), soft = sum > 0 ? (24 * (1 - Math.exp(-sum / 24))) / sum : 0;
  for (const x of sanctions) out.push({ by: x.by, kind: 'sanction', n: x.n * soft });
  for (const c of Object.values(s.trade?.closures ?? {})) if (c.by !== target && (c.targets === null || target in c.targets)) { const n = Math.min(18, 45 * straitNeed(s, target, c.strait as StraitId).need); if (n >= 0.5) out.push({ by: c.by, kind: 'strait', n }); }
  for (const w of Object.values(s.wars)) {
    const held = w.defender === target ? w.control : w.attacker === target ? -w.control : 0;
    if (held > 0) out.push({ by: w.defender === target ? w.attacker : w.defender, kind: 'war', n: 0.25 * held });
  }
  if (t.stability < 50) out.push({ by: null, kind: 'unrest', n: 0.4 * (50 - t.stability) });
  const allies = (alliesIndex(s)[target] ?? []).filter((a) => s.countries[a] && !out.some((p) => p.by === a)).length;
  if (allies > 0) out.push({ by: null, kind: 'allies', n: -Math.min(12, 4 * allies) });
  return out;
}
export const siegeTarget = (s: GameState, target: string): number => clamp(siegeParts(s, target).reduce((n, p) => n + p.n, 0), 0, 100);
export const siegeOf = (s: GameState, target: string): number => s.siege?.gauge[target]?.v ?? 0;
/** Hedefi köşeye sıkıştıran bu ülke mi: gösterge 100 ve en büyük pay onun. */
export const isBroken = (s: GameState, by: string, target: string): boolean => siegeOf(s, target) >= 99.5 && s.siege!.gauge[target].by === by;
/** Göstergeyi en çok dolduran ülke. */
export function mainPresser(s: GameState, target: string): string | null {
  const sum: Record<string, number> = {};
  for (const p of siegeParts(s, target)) if (p.by && p.n > 0) sum[p.by] = (sum[p.by] ?? 0) + p.n;
  return Object.entries(sum).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? null;
}

/** Hedef bu ülkeden belirgin güçlüyse hamleye savaşla karşılık verir. */
export const provokes = (s: GameState, by: string, target: string): boolean => !isHuman(s, target) && !isAtWar(s, by, target) && !canDeclareWar(s, target, by) && attackOdds(s, target, by) >= REBUFF;

const CORNERED = 1; // köşeye sıkışan, saldıranından zayıf değilse savaşı seçer
/** Göstergesi 60'ı geçen ve hesabı tutan hedef savaşı seçer. */
export const cornered = (s: GameState, by: string, target: string): boolean => !isHuman(s, target) && !isAtWar(s, by, target) && !canDeclareWar(s, target, by) && attackOdds(s, target, by) >= CORNERED;

/** Hamle neden yapılamaz; yapılabiliyorsa boş. */
export function moveBlock(s: GameState, by: string, target: string, kind: PressureKind): string {
  const c = s.countries[by], t = s.countries[target];
  if (!c || !t || by === target) return tx('olmaz');
  if (moveKey(kind, by, target) in (s.siege?.moves ?? {})) return tx('sürüyor');
  const rest = (s.siege?.gauge[target]?.rest ?? 0) - s.day;
  if (rest > 0 && !isAtWar(s, by, target)) return tx`yeni boyun eğdi, ${zaman(rest)} bekle`;
  if (t.overlordId === by || c.overlordId === target) return tx('uydu ilişkiniz var');
  if (hasTreaty(s, by, target, 'alliance')) return tx('müttefikin');
  if (!unlockOf(s, by, kind).ok) return tx('yatırım gerek');
  if (kind === 'blockade') { const b = blockadeBlock(s, by, target, true); if (b) return b; }
  if (kind === 'energy' && isEnergyExporter(t)) return tx('kendi enerjisi yetiyor');
  const cap = canAffordCapital(s, by, 'pressure');
  if (!cap.ok) return tx`${cap.cost} diplomasi gerek`;
  if (c.treasury < upkeepOf(c, kind) * 2) return tx('hazine yetmiyor');
  return '';
}

const withMoves = (s: GameState, moves: Record<string, Pressure>): GameState => ({ ...s, siege: { gauge: s.siege?.gauge ?? {}, moves } });
export function startMove(state: GameState, by: string, target: string, kind: PressureKind): GameState {
  if (moveBlock(state, by, target, kind)) return state;
  const p = PRESSURES[kind];
  let s = spendCapital(state, by, 'pressure');
  s = withMoves(s, { ...(s.siege?.moves ?? {}), [moveKey(kind, by, target)]: { kind, by, target, since: s.day, start: s.day + PREP_STEPS } });
  s = addThreat(adjustRelation(s, by, target, p.relation), by, p.threat, false);
  return logForPlayer(s, [by, target], tx`${nameOf(s, by)} → ${nameOf(s, target)}: ${PRESSURE_NAMES[kind]} hazırlığı başladı`);
}
export function stopMove(s: GameState, by: string, target: string, kind: PressureKind): GameState {
  const { [moveKey(kind, by, target)]: gone, ...moves } = s.siege?.moves ?? {};
  if (!gone) return s;
  let next = withMoves(s, moves);
  if (kind === 'blockade' && next.trade?.blockades?.[blockadeKey(by, target)]?.peace) {
    const { [blockadeKey(by, target)]: _b, ...blockades } = next.trade.blockades;
    next = { ...next, trade: { ...next.trade, blockades } };
  }
  return next;
}
export const stopAll = (s: GameState, by: string, target: string): GameState => movesOn(s, target).filter((m) => m.by === by).reduce((x, m) => stopMove(x, by, target, m.kind), s);

const TURN_RELATION = 25;
/** Koparılacak müttefik: hedefin, bu ülkeyle arası en iyi olan müttefiki. */
export function allyToTurn(s: GameState, by: string, target: string): { id: string; need: number } | null {
  const L = (alliesIndex(s)[target] ?? []).filter((a) => a !== by && s.countries[a] && !isHuman(s, a) && s.countries[a].overlordId !== target && hasTreaty(s, a, target, 'alliance'));
  if (L.length === 0) return null;
  const id = L.sort((a, b) => getRelation(s, by, b) - getRelation(s, by, a) || (a < b ? -1 : 1))[0];
  return { id, need: Math.max(0, Math.ceil(TURN_RELATION - getRelation(s, by, id))) };
}
export const TURN_PRICE = 0.006; // 20 hazine, tesis taban bedelinin ölçeğiyle
export const turnPrice = (c: Country): number => clamp(c.gdp, 1.2e11, 6e11) * TURN_PRICE;
export function turnBlock(s: GameState, by: string, target: string): string {
  const a = allyToTurn(s, by, target), c = s.countries[by];
  if (!c || !s.countries[target] || hasTreaty(s, by, target, 'alliance')) return tx('olmaz');
  if (!a) return tx('koparılacak müttefiki yok');
  if (a.need > 0) return tx`${nameOf(s, a.id)} ile ilişkin ${a.need} puan eksik`;
  if ((s.cooldowns[`turn:${by}`] ?? -1) > s.day) return tx('beş günde bir yapılır');
  if (!canAffordCapital(s, by, 'turnAlly').ok) return tx`${capitalCostFor(s, 'turnAlly')} diplomasi gerek`;
  return c.treasury < turnPrice(c) ? tx('hazine yetmiyor') : '';
}
export function turnAlly(state: GameState, by: string, target: string): GameState {
  if (turnBlock(state, by, target)) return state;
  const a = allyToTurn(state, by, target)!.id, price = turnPrice(state.countries[by]);
  let s = spendCapital(state, by, 'turnAlly');
  s = { ...s, cooldowns: { ...s.cooldowns, [`turn:${by}`]: s.day + 120 }, countries: { ...s.countries, [by]: { ...s.countries[by], treasury: s.countries[by].treasury - price }, [a]: { ...s.countries[a], treasury: s.countries[a].treasury + price } } };
  s = cancelTreaty(s, a, target, 'alliance');
  s = addThreat(adjustRelation(adjustRelation(s, by, target, -12), by, a, 4), by, 3, false);
  return logForPlayer(s, [by, target], tx`${nameOf(s, a)}, ${nameOf(s, target)} ile ittifakını bozdu`);
}

/** Günlük adım: hazırlığı biten hamleler başlar, bedeller ödenir, göstergeler yürür, etkileri ülkelere yazılır. */
export function stepSiege(state: GameState): GameState {
  let s = state;
  // Cephede kalan kollar deneyim kazanır
  const atWar = new Set(Object.values(s.wars).flatMap((w) => [w.attacker, w.defender]));
  if (atWar.size > 0 && s.day % 6 === 0) {
    const countries = { ...s.countries };
    for (const id of atWar) { const c = countries[id]; if (c) countries[id] = { ...c, xp: Object.fromEntries(UNIT_TYPES.map((u) => [u, c.forces[u] > 0 ? Math.min(1, (c.xp?.[u] ?? 0) + 6 / XP_STEPS) : 0])) }; }
    s = { ...s, countries };
  }
  if (!s.siege && !Object.keys(s.trade?.blockades ?? {}).length) return s;
  for (const m of Object.values(s.siege?.moves ?? {}).sort((a, b) => (a.since - b.since) || (moveKey(a.kind, a.by, a.target) < moveKey(b.kind, b.by, b.target) ? -1 : 1))) {
    const c = s.countries[m.by], t = s.countries[m.target];
    const over = !c || !t || t.overlordId === m.by || hasTreaty(s, m.by, m.target, 'alliance') || !unlockOf(s, m.by, m.kind).ok;
    if (over || (m.kind === 'blockade' && live(s, m) && blockadeRatio(s, m.by, m.target) < HOLD_RATIO)) { s = c && t ? stopMove(s, m.by, m.target, m.kind) : withMoves(s, Object.fromEntries(Object.entries(s.siege!.moves).filter(([, x]) => x !== m))); continue; }
    if (!live(s, m)) continue;
    const cost = upkeepOf(c, m.kind) / 24;
    if (c.treasury < cost) { s = logForPlayer(stopMove(s, m.by, m.target, m.kind), [m.by], tx`Hazine yetmedi: ${PRESSURE_NAMES[m.kind]} sona erdi`); continue; }
    s = { ...s, countries: { ...s.countries, [m.by]: { ...c, treasury: c.treasury - cost } } };
    if (m.start === s.day) {
      s = logForPlayer(s, [m.by, m.target], tx`${nameOf(s, m.by)} → ${nameOf(s, m.target)}: ${PRESSURE_NAMES[m.kind]} başladı`);
      if (provokes(s, m.by, m.target)) s = declareWar(s, m.target, m.by);
    }
    const key = blockadeKey(m.by, m.target);
    if (m.kind === 'blockade' && !s.trade?.blockades?.[key] && s.trade) s = { ...s, trade: { ...s.trade, blockades: { ...s.trade.blockades, [key]: { by: m.by, target: m.target, since: s.day, peace: true } } } };
  }
  const old = s.siege?.gauge ?? {}, targets = new Set([...Object.keys(old), ...Object.values(s.siege?.moves ?? {}).filter((m) => live(s, m)).map((m) => m.target), ...Object.values(s.trade?.blockades ?? {}).map((b) => b.target)]);
  const gauge: NonNullable<GameState['siege']>['gauge'] = {}, countries = { ...s.countries };
  for (const id of targets) {
    const c = countries[id];
    if (!c) continue;
    const want = siegeTarget(s, id), now = old[id]?.v ?? 0, v = clamp(now + clamp(want - now, -FALL, RISE), 0, 100);
    const kinds = [...new Set(movesOn(s, id).filter((m) => live(s, m)).map((m) => m.kind))].sort();
    if (v > 0 || kinds.length > 0 || old[id]?.yielded) { gauge[id] = { ...(old[id]?.yielded ? { yielded: old[id].yielded, rest: old[id].rest } : {}), v, by: v > 0 ? mainPresser(s, id) ?? old[id]?.by ?? null : null }; countries[id] = { ...c, squeeze: { v, kinds } }; }
    else if (c.squeeze) countries[id] = { ...c, squeeze: undefined };
  }
  s = { ...s, countries, siege: { moves: s.siege?.moves ?? {}, gauge } };
  for (const id in gauge) {
    const { v, by } = gauge[id];
    if (!by || !s.countries[by] || !s.countries[id]) continue;
    if (v >= 100 && isHuman(s, id)) s = humanYields(s, id, by);
    else if (v >= 100 && !isHuman(s, by)) s = sendUltimatum(s, by, id, 'reparations').state;
    else if (v >= SQUEEZE_HARD && s.day % 24 === 0 && cornered(s, by, id)) s = declareWar(s, id, by);
  }
  return s;
}

const REST_STEPS = 120; // boyun eğen ülke beş gün yeniden sıkıştırılamaz
/** Boyun eğen ülkenin üstündeki kuşatma kalkar; gösterge baştan dolar. */
export function endSiege(state: GameState, target: string): GameState {
  if (!state.siege) return state;
  const s = movesOn(state, target).reduce((x, m) => stopMove(x, m.by, target, m.kind), state), g = s.siege!.gauge[target];
  return { ...s, siege: { moves: s.siege!.moves, gauge: { ...s.siege!.gauge, [target]: { v: 0, by: null, yielded: (g?.yielded ?? 0) + 1, rest: state.day + REST_STEPS } } } };
}

/** Köşeye sıkışan oyuncu haraç öder; ülkesini kaybetmez, kuşatma kalkar. */
function humanYields(s: GameState, id: string, by: string): GameState {
  const c = s.countries[id], b = s.countries[by], pay = c.treasury * TRIBUTE;
  const next = endSiege({ ...s, countries: { ...s.countries, [id]: { ...c, treasury: c.treasury - pay }, ...(b ? { [by]: { ...b, treasury: b.treasury + pay } } : {}) } }, id);
  return logForPlayer(next, [id], tx`Kuşatma 100'e ulaştı: ${nameOf(s, by)} ülkesine haraç ödedin`);
}

