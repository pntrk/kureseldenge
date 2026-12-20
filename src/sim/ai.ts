import { setSpending, setTaxRate } from './actions';
import { getRelation, hasTreaty, isSanctioning } from './diplomacy/relations';
import { evaluateProposal, imposeSanction, liftSanction, proposeTreaty } from './diplomacy/treaties';
import type { GameState, TreatyType } from './types';

export const AI_PERIOD_DAYS = 30;
const TOP_GDP_CANDIDATES = 20;
const HATE_THRESHOLD = -50;
const MAX_AI_TAX = 0.45;
const MIN_AI_TAX_CUT = 0.2;
const MAX_AI_HEALTH = 0.12;
const UNREST = 40;

/** Ülkeler 30 güne yayılarak, sıralarına göre kaydırılmış günlerde karar verir. */
export function aiActsToday(day: number, countryIndex: number): boolean {
  return (day + countryIndex) % AI_PERIOD_DAYS === 0;
}

export function topCountriesByGdp(state: GameState, n = TOP_GDP_CANDIDATES): string[] {
  return Object.values(state.countries)
    .sort((x, y) => y.gdp - x.gdp || (x.id < y.id ? -1 : 1))
    .slice(0, n)
    .map((c) => c.id);
}

function economyAction(state: GameState, id: string): GameState {
  const c = state.countries[id];
  if (c.treasury === 0 && c.taxRate < MAX_AI_TAX) return setTaxRate(state, id, Math.min(MAX_AI_TAX, c.taxRate + 0.02));
  if (c.stability < UNREST && c.taxRate > MIN_AI_TAX_CUT) return setTaxRate(state, id, c.taxRate - 0.02);
  if (c.stability < UNREST && c.spending.health < MAX_AI_HEALTH) return setSpending(state, id, 'health', Math.min(MAX_AI_HEALTH, c.spending.health + 0.01));
  return state;
}

/** Komşular ∪ en büyük ekonomiler; ilişkiye göre azalan, eşitlikte kimliğe göre sıralı. */
function candidates(state: GameState, id: string, topByGdp: string[]): string[] {
  const set = new Set([...(state.neighbors[id] ?? []), ...topByGdp]);
  set.delete(id);
  return [...set]
    .filter((c) => state.countries[c])
    .sort((x, y) => getRelation(state, id, y) - getRelation(state, id, x) || (x < y ? -1 : 1));
}

function wantsTreaty(state: GameState, id: string, other: string, type: TreatyType): boolean {
  if (other === state.playerId || hasTreaty(state, id, other, type)) return false; // oyuncu adına imza atılmaz
  const relation = getRelation(state, id, other);
  if (type === 'alliance' && relation < 40) return false;
  if (type === 'nonAggression' && (relation < 10 || !(state.neighbors[id] ?? []).includes(other))) return false;
  return evaluateProposal(state, id, other, type).accepted;
}

function diplomacyAction(state: GameState, id: string, topByGdp: string[]): GameState {
  const list = candidates(state, id, topByGdp);
  const hated = list.find((c) => getRelation(state, id, c) < HATE_THRESHOLD && !isSanctioning(state, id, c));
  if (hated) return imposeSanction(state, id, hated);

  for (const type of ['alliance', 'nonAggression', 'trade'] as const) {
    const partner = list.find((c) => wantsTreaty(state, id, c, type));
    if (partner) return proposeTreaty(state, id, partner, type).state;
  }

  const forgiven = list.find((c) => getRelation(state, id, c) >= HATE_THRESHOLD && isSanctioning(state, id, c));
  return forgiven ? liftSanction(state, id, forgiven) : state;
}

/** Bir yapay zekâ ülkesinin tek karar turu: en fazla bir ekonomi ve bir diplomasi eylemi. */
export function runAi(state: GameState, countryId: string, topByGdp?: string[]): GameState {
  if (!state.countries[countryId] || countryId === state.playerId) return state;
  const afterEconomy = economyAction(state, countryId);
  return diplomacyAction(afterEconomy, countryId, topByGdp ?? topCountriesByGdp(afterEconomy));
}
