import { ensureCountryFields } from '../src/sim/military/units';
import type { Country } from '../src/sim/types';

/** Deneme ülkesi: teknoloji yok (etkisiz), ihracat tarım (sürekli etkisiz), birlik kolları asker sayısından türetilir. */
export function makeCountry(overrides: Partial<Country> = {}): Country {
  return ensureCountryFields({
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
    coastal: false,
    techs: [],
    research: [],
    exports: ['agriculture'], // sürekli etkisi olmayan kaynak: eski testler kaynak etkilerinden bağımsız kalır
    ...overrides,
  });
}
