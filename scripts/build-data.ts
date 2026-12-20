/**
 * Açık veriden public/data/countries.json üretir.
 * Kaynaklar: Dünya Bankası Açık Verisi (CC BY 4.0), Natural Earth sınırları (kamu malı, world-atlas paketi).
 * Çalıştır: npm run data
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import countries from 'i18n-iso-countries';
import type { Topology } from 'topojson-specification';
import { DEPENDENCIES, featureKey, toCountry, type CountryFile, type WbValues } from '../src/data/normalize';

const require = createRequire(import.meta.url);
countries.registerLocale(require('i18n-iso-countries/langs/tr.json'));

const INDICATORS: Record<keyof WbValues, string> = {
  population: 'SP.POP.TOTL',
  gdp: 'NY.GDP.MKTP.CD',
  unemployment: 'SL.UEM.TOTL.ZS',
  militaryPctGdp: 'MS.MIL.XPND.GD.ZS',
  armedForces: 'MS.MIL.TOTL.P1',
  debtPctGdp: 'GC.DOD.TOTL.GD.ZS',
};

// Haritada sayısal kimliği olmayan ama verisi olan bölgeler (ad → ISO3) ve Türkçe ad düzeltmeleri.
const NAME_IDS: Record<string, string> = { Kosovo: 'XKX' };
const NAME_OVERRIDES: Record<string, string> = { XKX: 'Kosova' };

interface WbRow {
  countryiso3code: string;
  value: number | null;
}

async function fetchIndicator(code: string): Promise<Map<string, number>> {
  const url = `https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&per_page=20000&mrnev=1&date=2015:2025`; // son 10 yılın en güncel değeri (eski veriyi almamak için)
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${code}: HTTP ${res.status}`);
  const body = (await res.json()) as [unknown, WbRow[] | null];
  const out = new Map<string, number>();
  for (const row of body[1] ?? []) {
    if (row.countryiso3code && row.value !== null) out.set(row.countryiso3code, row.value);
  }
  return out;
}

async function main(): Promise<void> {
  const topology = JSON.parse(readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8')) as Topology;
  const geometries = (topology.objects.countries as unknown as { geometries: { id?: string; properties: { name: string } }[] }).geometries;

  const keys = Object.keys(INDICATORS) as (keyof WbValues)[];
  const data = new Map(await Promise.all(keys.map(async (k) => [k, await fetchIndicator(INDICATORS[k])] as const)));

  const numericToId: Record<string, string> = {};
  const dependencies: Record<string, string> = {};
  const result = [];
  for (const g of geometries) {
    const key = featureKey(g.id, g.properties.name);
    const id = g.id !== undefined ? countries.numericToAlpha3(g.id) : NAME_IDS[g.properties.name];
    if (!id || numericToId[key]) continue;
    if (DEPENDENCIES[id]) {
      // Bağımlı toprak: ayrı ülke değil; haritada bağlı olduğu ülkeye ait gösterilir.
      numericToId[key] = id;
      dependencies[id] = DEPENDENCIES[id];
      continue;
    }
    const wb: WbValues = {};
    for (const k of keys) wb[k] = data.get(k)?.get(id);
    const country = toCountry(id, NAME_OVERRIDES[id] ?? countries.getName(id, 'tr') ?? g.properties.name, wb);
    if (!country) continue;
    numericToId[key] = id;
    result.push(country);
  }
  result.sort((a, b) => a.name.localeCompare(b.name, 'tr'));

  const file: CountryFile = { countries: result, numericToId, dependencies };
  mkdirSync('public/data', { recursive: true });
  writeFileSync('public/data/countries.json', JSON.stringify(file));
  console.log(`${result.length} ülke, ${Object.keys(dependencies).length} bağımlı toprak yazıldı`);
}

main().catch((err: unknown) => {
  console.error('Veri üretilemedi (internet bağlantısını kontrol et):', err instanceof Error ? err.message : err);
  process.exit(1);
});
