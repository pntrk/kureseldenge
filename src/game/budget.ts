import { diplomaticFiscalMods } from '../sim/diplomacy/effects';
import { bookOf, paidRate, withFinance } from '../sim/finance/books';
import { armyShortfall } from '../sim/military/armyBudget';
import { aggregateTechEffects } from '../sim/tech/engine';
import { SPENDING_KEYS, type GameState, type SpendingKey } from '../sim/types';

export type BudgetKey = SpendingKey | 'social' | 'army' | 'interest';

/** Yıllık kamu bütçesi, dolar. Ekonomi adımıyla aynı oranlar kullanılır. */
export function yearlyBudget(state: GameState, id: string): { revenue: number; parts: Record<BudgetKey, number>; expense: number; net: number } {
  const c = state.countries[id];
  const mods = withFinance(state, id, diplomaticFiscalMods(state, id));
  const tech = aggregateTechEffects(c.techs);
  const revenue = c.gdp * c.taxRate * (1 + tech.taxEfficiency + mods.taxBonus);
  const rate = state.finance ? paidRate(state, id) : Math.max(0.008, 0.03 - tech.debtInterestCut - mods.interestCut);
  const parts = {
    ...(Object.fromEntries(SPENDING_KEYS.map((k) => [k, c.gdp * c.spending[k]])) as Record<SpendingKey, number>),
    social: c.gdp * (bookOf(state, id)?.social ?? 0),
    army: armyShortfall(c),
    interest: c.debt * rate,
  };
  const expense = Object.values(parts).reduce((a, b) => a + b, 0);
  return { revenue, parts, expense, net: revenue - expense };
}

/** Ülkenin günlük kamu geliri, gideri (faiz dahil) ve farkı. */
export function dailyBudget(state: GameState, id: string): { revenue: number; expense: number; net: number } {
  const { revenue, expense, net } = yearlyBudget(state, id);
  return { revenue: revenue / 365, expense: expense / 365, net: net / 365 };
}
