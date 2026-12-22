import { SPENDING_KEYS, type Country } from '../sim/types';

export const DEBT_INTEREST = 0.03; // yıllık borç faizi (ekonomi adımıyla aynı oran)

/** Ülkenin günlük kamu geliri, gideri (faiz dahil) ve farkı. */
export function dailyBudget(c: Country): { revenue: number; expense: number; net: number } {
  const spending = SPENDING_KEYS.reduce((sum, k) => sum + c.spending[k], 0);
  const revenue = (c.gdp * c.taxRate) / 365;
  const expense = (c.gdp * spending + c.debt * DEBT_INTEREST) / 365;
  return { revenue, expense, net: revenue - expense };
}
