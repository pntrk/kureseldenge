import { aggregateTechEffects } from '../tech/engine';
import { clamp, UNIT_TYPES, type Country, type GameState, type UnitType, type War } from '../types';
import { branchMult, type CustomModels } from './models';
import { DOCTRINES, UNITS } from './units';
import { copyTable } from '../table';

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

/** Bir ülkenin belirli bir cepheye konuşlandırma yapıp yapamayacağı (kara komşusu VEYA aktif denizaşırı savaş hedefi). */
export function canDeployTo(state: GameState, from: string, to: string): boolean {
  if (isNeighbor(state, from, to)) return true;
  const key = from < to ? `${from}|${to}` : `${to}|${from}`;
  return key in state.wars;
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

/** Kalite: asker başına savunma bütçesine ve istihbarat/komuta teknolojisine bağlı (100.000 $ = 1). */
export function quality(c: Country): number {
  const perSoldier = (c.spending.military * c.gdp) / Math.max(c.troops, 1);
  const base = clamp(Math.sqrt(perSoldier / REFERENCE_SPENDING_PER_SOLDIER), ...QUALITY_LIMITS);
  const tech = aggregateTechEffects(c.techs);
  return clamp(base * (1 + tech.intelBonus), 0.25, 4.8);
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
  const totalBranch = UNIT_TYPES.reduce((sum, u) => sum + branchPower(c, u, custom), 0);
  return totalBranch * quality(c);
}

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
