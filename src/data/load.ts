import type { Topology } from 'topojson-specification';
import world from 'world-atlas/countries-50m.json';
import { historicalRelations } from './history';
import { computeNeighbors, mergeDependencies } from './neighbors';
import type { CountryFile } from './normalize';

export async function loadGameData(): Promise<CountryFile & { topology: Topology; neighbors: Record<string, string[]>; history: Record<string, number> }> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/countries.json`);
  if (!res.ok) throw new Error(`Ülke verisi yüklenemedi: HTTP ${res.status}`);
  const file = (await res.json()) as CountryFile;
  const topology = world as unknown as Topology;
  const neighbors = mergeDependencies(computeNeighbors(topology, file.numericToId), file.dependencies ?? {});
  return { ...file, dependencies: file.dependencies ?? {}, topology, neighbors, history: historicalRelations(neighbors) };
}
