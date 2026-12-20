import { logForPlayer } from '../log';
import type { Country, GameState } from '../types';

export const RECRUIT_DAYS = 90;
const COST_SHARE_OF_GDP_PER_CAPITA = 0.5;
const MAX_ORDER_SHARE = 0.01; // tek siparişte nüfusun en fazla %1'i
const MAX_ARMY_SHARE = 0.05; // toplam asker (bekleyenler dahil) nüfusun en fazla %5'i
const countFormat = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });

function unitCost(c: Country): number {
  return (c.gdp / c.population) * COST_SHARE_OF_GDP_PER_CAPITA;
}

export function recruitCost(c: Country, count: number): number {
  return count * unitCost(c);
}

export function pendingTroops(state: GameState, id: string): number {
  return state.recruitment.reduce((s, r) => (r.countryId === id ? s + r.count : s), 0);
}

/** Siparişin sınırlar (nüfus %1 / %5) ve hazineye göre gerçekte vereceği asker sayısı. */
export function recruitableCount(state: GameState, id: string, count: number): number {
  const c = state.countries[id];
  if (!c || !Number.isFinite(count) || count < 1) return 0;
  const cost = unitCost(c);
  const room = c.population * MAX_ARMY_SHARE - c.troops - pendingTroops(state, id);
  const affordable = cost > 0 ? c.treasury / cost : 0;
  return Math.max(0, Math.floor(Math.min(count, c.population * MAX_ORDER_SHARE, room, affordable)));
}

export function orderTroops(state: GameState, id: string, count: number): GameState {
  const c = state.countries[id];
  const actual = recruitableCount(state, id, count);
  if (!c || actual < 1) return state;
  const cost = unitCost(c);
  return {
    ...state,
    countries: { ...state.countries, [id]: { ...c, treasury: c.treasury - actual * cost } },
    recruitment: [...state.recruitment, { countryId: id, count: actual, arrives: state.day + RECRUIT_DAYS }],
  };
}

/** Vakti gelen siparişleri orduya ekler. */
export function processRecruitment(state: GameState): GameState {
  if (!state.recruitment.some((r) => r.arrives <= state.day)) return state;
  const countries = { ...state.countries };
  const arrived: Record<string, number> = {};
  const recruitment = state.recruitment.filter((r) => {
    if (r.arrives > state.day) return true;
    const c = countries[r.countryId];
    if (c) {
      countries[r.countryId] = { ...c, troops: c.troops + r.count };
      arrived[r.countryId] = (arrived[r.countryId] ?? 0) + r.count;
    }
    return false;
  });
  let next: GameState = { ...state, countries, recruitment };
  const player = state.playerId;
  if (player && arrived[player]) next = logForPlayer(next, [player], `${countFormat.format(arrived[player])} asker orduya katıldı`);
  return next;
}
