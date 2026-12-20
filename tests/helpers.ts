import type { Country } from '../src/sim/types';

export function makeCountry(overrides: Partial<Country> = {}): Country {
  return {
    id: 'AAA',
    name: 'Deneme',
    population: 80e6,
    gdp: 1e12,
    unemployment: 8,
    stability: 60,
    taxRate: 0.25,
    spending: { health: 0.06, education: 0.05, infrastructure: 0.04, military: 0.02 },
    treasury: 2e10,
    debt: 5e11,
    troops: 400000,
    ...overrides,
  };
}
