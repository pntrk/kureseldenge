import { clamp, type Country, type GameState } from '../types';

export const REFERENCE_SPENDING_PER_SOLDIER = 100_000;
const QUALITY_LIMITS = [0.25, 4] as const;

export function frontKey(from: string, to: string): string {
  return `${from}>${to}`;
}

export function isNeighbor(state: GameState, a: string, b: string): boolean {
  return (state.neighbors[a] ?? []).includes(b);
}

/** Kalite: asker başına savunma bütçesine bağlı (100.000 $ = 1). */
export function quality(c: Country): number {
  const perSoldier = (c.spending.military * c.gdp) / Math.max(c.troops, 1);
  return clamp(Math.sqrt(perSoldier / REFERENCE_SPENDING_PER_SOLDIER), ...QUALITY_LIMITS);
}

export function strength(c: Country): number {
  return c.troops * quality(c);
}

export function deployedTotal(state: GameState, id: string): number {
  const prefix = `${id}>`;
  let total = 0;
  for (const [key, count] of Object.entries(state.deployments)) if (key.startsWith(prefix)) total += count;
  return total;
}

export function reserve(state: GameState, id: string): number {
  const c = state.countries[id];
  return c ? Math.max(0, c.troops - deployedTotal(state, id)) : 0;
}

export function setDeployment(state: GameState, from: string, to: string, count: number): GameState {
  const c = state.countries[from];
  if (!c || !state.countries[to] || !Number.isFinite(count) || !isNeighbor(state, from, to)) return state;
  const key = frontKey(from, to);
  const elsewhere = deployedTotal(state, from) - (state.deployments[key] ?? 0);
  const value = clamp(count, 0, Math.max(0, c.troops - elsewhere));
  const deployments = { ...state.deployments };
  if (value > 0) deployments[key] = value;
  else delete deployments[key];
  return { ...state, deployments };
}
