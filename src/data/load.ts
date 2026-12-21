import type { Topology } from 'topojson-specification';
import type { Country } from '../sim/types';
import { COUNTRY_FILE } from './countries-data';
import { historicalRelations } from './history';
import { computeNeighbors, mergeDependencies } from './neighbors';
import { hydrateCountry } from './normalize';


export async function loadGameData(): Promise<{
  countries: Country[];
  numericToId: Record<string, string>;
  dependencies: Record<string, string>;
  topology: Topology;
  neighbors: Record<string, string[]>;
  history: Record<string, number>;
}> {
  // Natural Earth 1:50m sınırları (kamu malı), world-atlas paketinden; ayrı bir parça olarak yüklenir (CDN'e bağımlı değil).
  const topology = (await import('world-atlas/countries-50m.json')).default as unknown as Topology;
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
