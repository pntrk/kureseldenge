import { ensureCountryFields } from '../sim/military/units';
import { clamp, LIMITS, type Country } from '../sim/types';

export interface WbValues {
  population?: number;
  gdp?: number;
  unemployment?: number;
  militaryPctGdp?: number;
  armedForces?: number;
  debtPctGdp?: number;
}

export type RawCountry = Omit<
  Country,
  | 'forces'
  | 'inventory'
  | 'doctrine'
  | 'doctrineChangedDay'
  | 'coastal'
  | 'techs'
  | 'research'
  | 'programs'
  | 'exports'
  | 'regime'
  | 'support'
  | 'nextElection'
  | 'govSince'
  | 'threat'
  | 'warExhaustion'
  | 'terrain'
  | 'overlordId'
  | 'demilitarizedUntil'
  | 'diplomaticCapital'
  | 'credibility'
  | 'blocLoyalty'
>;

export interface CountryFile {
  countries: (RawCountry | Country)[];
  numericToId: Record<string, string>; // harita anahtarı → ISO3 ('792' → 'TUR', 'name:Kosovo' → 'XKX')
  dependencies: Record<string, string>; // bağımlı toprak → bağlı olduğu ülke (haritada ve sınırlarda o ülkeye ait)
}

/** Harita özelliğinin anahtarı: sayısal kimlik varsa o, yoksa ad (ör. kimliksiz Kosova). */
export function featureKey(id: string | number | undefined, name: string | undefined): string {
  return id !== undefined ? String(id) : `name:${name ?? ''}`;
}

/** Ayrı oynanabilir ülke olmayan bağımlı topraklar ve bağlı oldukları ülke. */
export const DEPENDENCIES: Record<string, string> = {
  ASM: 'USA', GUM: 'USA', MNP: 'USA', PRI: 'USA', VIR: 'USA', UMI: 'USA',
  AIA: 'GBR', BMU: 'GBR', CYM: 'GBR', FLK: 'GBR', GGY: 'GBR', GIB: 'GBR', IMN: 'GBR', IOT: 'GBR', JEY: 'GBR', MSR: 'GBR', PCN: 'GBR', SGS: 'GBR', SHN: 'GBR', TCA: 'GBR', VGB: 'GBR',
  ABW: 'NLD', CUW: 'NLD', SXM: 'NLD',
  FRO: 'DNK', GRL: 'DNK',
  ATF: 'FRA', BLM: 'FRA', MAF: 'FRA', NCL: 'FRA', PYF: 'FRA', SPM: 'FRA', WLF: 'FRA',
  HKG: 'CHN', MAC: 'CHN',
  HMD: 'AUS', NFK: 'AUS',
  ALA: 'FIN',
};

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

export function hydrateCountry(raw: RawCountry | Country, neighborCount = 2): Country {
  return ensureCountryFields(raw, neighborCount);
}

export function toCountry(id: string, name: string, wb: WbValues): Country | null {
  const { population, gdp } = wb;
  if (!valid(population) || !valid(gdp) || population <= 0 || gdp <= 0) return null;

  const military = valid(wb.militaryPctGdp) ? clamp(wb.militaryPctGdp / 100, ...LIMITS.spending) : DEFAULTS.spending.military;
  return ensureCountryFields({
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
  });
}
