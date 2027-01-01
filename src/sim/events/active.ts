// Süren etkiler: bir olayın ya da kararın günlere yayılan hazine payı ve halk desteği. Büyüme ve istikrar payı apply.ts içinde okunur.
import { humans } from '../seats';
import type { ActiveEvent, GameState } from '../types';

export const SUPPORT_DAYS = 120; // destek değişimi 5 sezon günü sürer, sonra olağan hâline döner
/** Yılda %1 büyüme = sezon başı ekonomisinde günde 1 hazine. */
const FLOW = 0.03 / 24;
/** Büyüme etkisinin bir adımda hazineye kattığı ya da götürdüğü para. */
export const growthFlow = (gdp: number, rate: number): number => gdp * rate * FLOW;

const mine = (state: GameState, id: string): ActiveEvent[] => state.activeEvents.filter((e) => e.countryId === id && e.end > state.day);
/** Süren olayların bir adımlık hazine akışı. */
export const eventFlow = (state: GameState, id: string): number => mine(state, id).reduce((n, e) => n + (e.income ?? 0), 0);

/** Süren kararların halk desteği hedefine kattığı. */
export function eventSupport(state: GameState, id: string): number {
  let n = 0;
  for (const e of state.activeEvents) if (e.support && e.countryId === id && e.end > state.day) n += e.support;
  return n;
}

/** Her adım: gelir kasaya girer, gider kasadan çıkar; kasa yetmezse borca yazılır. */
export function stepEventFlows(state: GameState): { state: GameState; flows: Record<string, number> } {
  const sum: Record<string, number> = {};
  for (const e of state.activeEvents) if (e.income && e.end > state.day && state.countries[e.countryId]) sum[e.countryId] = (sum[e.countryId] ?? 0) + e.income;
  const ids = Object.keys(sum);
  if (!ids.length) return { state, flows: {} };
  const countries = { ...state.countries }, flows: Record<string, number> = {}, people = new Set(humans(state));
  for (const id of ids) {
    const c = countries[id], t = c.treasury + sum[id];
    countries[id] = { ...c, treasury: Math.max(0, t), debt: c.debt + Math.max(0, -t) };
    if (people.has(id)) flows[id] = countries[id].treasury - c.treasury;
  }
  return { state: { ...state, countries }, flows };
}
