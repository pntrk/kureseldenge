import type { Topology } from 'topojson-specification';
import type { Country } from '../sim/types';
import { COUNTRY_FILE } from './countries-data';
import { historicalRelations } from './history';
import { computeNeighbors, mergeDependencies } from './neighbors';
import { hydrateCountry } from './normalize';

// Natural Earth 1:50m sınırları (kamu malı), world-atlas paketi üzerinden CDN'den.
const WORLD_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json';

export async function loadGameData(): Promise<{
  countries: Country[];
  numericToId: Record<string, string>;
  dependencies: Record<string, string>;
  topology: Topology;
  neighbors: Record<string, string[]>;
  history: Record<string, number>;
}> {
  const res = await fetch(WORLD_URL);
  if (!res.ok) throw new Error(`Dünya haritası yüklenemedi: HTTP ${res.status}`);
  const topology = (await res.json()) as Topology;
  const file = COUNTRY_FILE;
  const neighbors = mergeDependencies(computeNeighbors(topology, file.numericToId), file.dependencies ?? {});
  const countries = file.countries.map((raw) => hydrateCountry(raw, (neighbors[raw.id] ?? []).length));
  return {
    countries,
    numericToId: file.numericToId,
    dependencies: file.dependencies ?? {},
    topology,
    neighbors,
    history: historicalRelations(neighbors),
  };
}
