import { clamp, LIMITS, type Country } from '../sim/types';

export interface WbValues {
  population?: number;
  gdp?: number;
  unemployment?: number;
  militaryPctGdp?: number;
  armedForces?: number;
  debtPctGdp?: number;
}

export interface CountryFile {
  countries: Country[];
  numericToId: Record<string, string>; // '792' → 'TUR'
}

const DEFAULTS = {
  unemployment: 6,
  stability: 60,
  taxRate: 0.25,
  spending: { health: 0.06, education: 0.05, infrastructure: 0.04, military: 0.02 },
  debtShareOfGdp: 0.5,
  treasuryShareOfGdp: 0.02,
  troopsShareOfPopulation: 0.003,
  maxPlausibleDebtPct: 300, // bunun üstü veri hatası sayılır
};

const valid = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

export function toCountry(id: string, name: string, wb: WbValues): Country | null {
  const { population, gdp } = wb;
  if (!valid(population) || !valid(gdp) || population <= 0 || gdp <= 0) return null;

  const military = valid(wb.militaryPctGdp) ? clamp(wb.militaryPctGdp / 100, ...LIMITS.spending) : DEFAULTS.spending.military;
  return {
    id,
    name,
    population,
    gdp,
    unemployment: valid(wb.unemployment) ? clamp(wb.unemployment, ...LIMITS.unemployment) : DEFAULTS.unemployment,
    stability: DEFAULTS.stability,
    taxRate: DEFAULTS.taxRate,
    spending: { ...DEFAULTS.spending, military },
    treasury: gdp * DEFAULTS.treasuryShareOfGdp,
    debt:
      valid(wb.debtPctGdp) && wb.debtPctGdp >= 0 && wb.debtPctGdp <= DEFAULTS.maxPlausibleDebtPct
        ? (gdp * wb.debtPctGdp) / 100
        : gdp * DEFAULTS.debtShareOfGdp,
    troops: valid(wb.armedForces) && wb.armedForces >= 0 ? Math.round(wb.armedForces) : Math.round(population * DEFAULTS.troopsShareOfPopulation),
  };
}
