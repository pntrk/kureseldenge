import { clamp, LIMITS, type Country, type GameState, type SpendingKey } from './types';

function updateCountry(state: GameState, countryId: string, value: number, apply: (c: Country, v: number) => Country): GameState {
  const country = state.countries[countryId];
  if (!country || !Number.isFinite(value)) return state;
  return { ...state, countries: { ...state.countries, [countryId]: apply(country, value) } };
}

export function setTaxRate(state: GameState, countryId: string, rate: number): GameState {
  return updateCountry(state, countryId, rate, (c, v) => ({ ...c, taxRate: clamp(v, ...LIMITS.taxRate) }));
}

export function setSpending(state: GameState, countryId: string, key: SpendingKey, value: number): GameState {
  return updateCountry(state, countryId, value, (c, v) => ({
    ...c,
    spending: { ...c.spending, [key]: clamp(v, ...LIMITS.spending) },
  }));
}
