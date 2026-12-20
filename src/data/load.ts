import type { Topology } from 'topojson-specification';
import world from 'world-atlas/countries-50m.json';
import type { CountryFile } from './normalize';

export async function loadGameData(): Promise<CountryFile & { topology: Topology }> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/countries.json`);
  if (!res.ok) throw new Error(`Ülke verisi yüklenemedi: HTTP ${res.status}`);
  const file = (await res.json()) as CountryFile;
  return { ...file, topology: world as unknown as Topology };
}
