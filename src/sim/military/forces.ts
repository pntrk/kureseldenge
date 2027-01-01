import { TEMPO } from '../clock';
import { SQUEEZE_ARMY, SQUEEZE_HARD } from '../squeeze';
import { aggregateTechEffects } from '../tech/engine';
import { clamp, UNIT_TYPES, type Country, type GameState, type UnitType, type War } from '../types';
import { branchMult, type CustomModels } from './models';
import { DOCTRINES, UNITS } from './units';
import { copyTable } from '../table';
import { PLANT_ARMY, plantsOf } from '../course';
import { canMeet } from './route';

export const REFERENCE_SPENDING_PER_SOLDIER = 100_000;
const QUALITY_LIMITS = [0.25, 4] as const;

/** Denizaşırı savaş ilan etmek için gereken minimum savaş gemisi sayısı. */
export const MIN_NAVY_FOR_OVERSEAS = 5;

/** Oyunda geçen savaş günü; oyundan önce başlamış savaşın yorgunluğu ilk günden sayılır. */
export const warDays = (state: GameState, war: War): number => state.day - Math.max(war.since, 0);

export function frontKey(from: string, to: string): string {
  return `${from}>${to}`;
}

export function isNeighbor(state: GameState, a: string, b: string): boolean {
  return (state.neighbors[a] ?? []).includes(b);
}

/** Bir ülkenin belirli bir cepheye konuşlandırma yapıp yapamayacağı (kara komşusu ya da izinli kara yolundan veya denizden ulaşılan savaş). */
export function canDeployTo(state: GameState, from: string, to: string): boolean {
  if (isNeighbor(state, from, to)) return true;
  const key = from < to ? `${from}|${to}` : `${to}|${from}`;
  return key in state.wars && canMeet(state, from, to);
}

/** Bir ülkenin aktif cephe hedefleri: tüm kara komşuları + aktif denizaşırı savaş düşmanları. */
export function frontTargets(state: GameState, id: string): string[] {
  const set = new Set<string>((state.neighbors[id] ?? []).filter((n) => Boolean(state.countries[n])));
  for (const w of Object.values(state.wars)) {
    if (w.attacker === id && state.countries[w.defender]) set.add(w.defender);
    else if (w.defender === id && state.countries[w.attacker]) set.add(w.attacker);
  }
  return [...set].sort();
}

/** Savunma bütçesindeki en büyük artış orduya yedi sezon gününde yansır: eğitim ve bakım bir günde olmaz. */
const DRILL_STEP = (TEMPO * 0.03) / 168;
export const drillOf = (c: Country): number => c.drill ?? c.spending.military;
/** Yansımış payın `days` adım sonraki düzeyi. */
export const drillAfter = (c: Country, days = 1): number => {
  const now = drillOf(c), gap = c.spending.military - now, step = DRILL_STEP * days;
  if (c.fighting && gap > 0) return now; // kalıcı güçlenme barışta kazanılır
  return Math.abs(gap) <= step ? c.spending.military : now + Math.sign(gap) * step;
};
/** Bütçenin orduya tam yansımasına kalan adım. */
export const drillDays = (c: Country, target = c.spending.military): number => Math.ceil(Math.abs(target - drillOf(c)) / DRILL_STEP);

/** Kalabalığın kazandırabileceği en çok pay ve ona yaklaşma hızı: iki kat asker gücü yaklaşık %40 artırır, dört kat ancak %58. */
const CROWD_GAIN = 0.6;
const CROWD_PACE = 0.9;
/** Cepheye sığmayan asker yedekte bekler: ordu sezon başındaki mevcudun `r` katıysa asker başına düşen etki. */
export const crowding = (r: number): number => (r <= 1 ? 1 : (1 + CROWD_GAIN * (1 - Math.exp(-(r - 1) / CROWD_PACE))) / r);

/**
 * Kalite: orduya yansımış savunma bütçesine ve istihbarat/komuta teknolojisine bağlı (asker başına 100.000 $ = 1). Bütçe
 * sezon başındaki personele bölünür; böylece yeni birlik orduyu, verilen kayıp da kaliteyi ters yönde oynatmaz.
 */
export function quality(c: Country): number {
  const perSoldier = (drillOf(c) * c.gdp) / Math.max(c.armyBase ?? c.troops, 1);
  const crowd = crowding(c.troops / Math.max(1, c.armyBase ?? c.troops));
  const base = clamp(Math.sqrt(perSoldier / REFERENCE_SPENDING_PER_SOLDIER), ...QUALITY_LIMITS);
  const tech = aggregateTechEffects(c.techs);
  const squeezed = c.squeeze ? 1 - SQUEEZE_ARMY * Math.max(0, c.squeeze.v - SQUEEZE_HARD) : 1;
  return clamp(base * (1 + tech.intelBonus) * (1 + PLANT_ARMY * plantsOf(c, 'armsFactory')), 0.25, 4.8) * squeezed * crowd;
}

/** Tek bir birlik kolunun teknoloji ve doktrin dahil ham muharebe gücü. */
export function branchPower(c: Country, unit: UnitType, custom?: CustomModels): number {
  const count = c.forces[unit] ?? 0;
  if (count <= 0) return 0;
  const tech = aggregateTechEffects(c.techs);
  const techMult =
    unit === 'infantry'
      ? 1 + tech.infantryBonus
      : unit === 'armor'
        ? 1 + tech.armorBonus
        : unit === 'air'
          ? 1 + tech.airBonus
          : unit === 'navy'
            ? 1 + tech.navyBonus
            : 1 + tech.dronesBonus;
  const docMult = 1 + (DOCTRINES[c.doctrine]?.unitBonus[unit] ?? 0);
  return count * UNITS[unit].powerPerUnit * techMult * docMult * branchMult(c, unit, custom);
}

/** Ülkenin deniz kuvveti puanı (denizaşırı harekât ve kıyı desteği için). */
export function navalPower(c: Country, custom?: CustomModels): number {
  return branchPower(c, 'navy', custom) * quality(c);
}

/** Ülkenin hava kuvveti puanı. */
export function airPower(c: Country, custom?: CustomModels): number {
  return branchPower(c, 'air', custom) * quality(c);
}

/** Ülkenin toplam bileşik askeri gücü (5 birlik kolu × kalite). */
export function strength(c: Country, custom?: CustomModels): number {
  const known = powers.get(c);
  if (known && known.custom === custom) return known.power;
  const power = UNIT_TYPES.reduce((sum, u) => sum + branchPower(c, u, custom), 0) * quality(c) * (1 - (c.wear ?? 0));
  powers.set(c, { custom, power });
  return power;
}
/** Ülke nesnesi değişmedikçe gücü yeniden hesaplanmaz: bir adımda aynı ülkenin gücü yüzlerce kez sorulur. */
const powers = new WeakMap<Country, { custom: CustomModels | undefined; power: number }>();

export function deployedTotal(state: GameState, id: string): number {
  const prefix = `${id}>`;
  let total = 0;
  for (const key in state.deployments) if (key.startsWith(prefix)) total += state.deployments[key];
  return total;
}

export function reserve(state: GameState, id: string): number {
  const c = state.countries[id];
  return c ? Math.max(0, c.troops - deployedTotal(state, id)) : 0;
}

export function setDeployment(state: GameState, from: string, to: string, count: number): GameState {
  const c = state.countries[from];
  if (!c || !state.countries[to] || !Number.isFinite(count) || !canDeployTo(state, from, to)) return state;
  const key = frontKey(from, to);
  const elsewhere = deployedTotal(state, from) - (state.deployments[key] ?? 0);
  const value = clamp(count, 0, Math.max(0, c.troops - elsewhere));
  const deployments = copyTable(state.deployments);
  if (value > 0) deployments[key] = value;
  else delete deployments[key];
  return { ...state, deployments };
}
