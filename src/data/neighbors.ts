import { neighbors } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { featureKey } from './normalize';

/** Ortak sınırı olan ülkeler. Kodsuz bölgeler hariç; aynı ülkenin birden çok geometrisi birleştirilir. */
export function computeNeighbors(topology: Topology, numericToId: Record<string, string>): Record<string, string[]> {
  const geometries = (topology.objects.countries as GeometryCollection).geometries;
  const idOf = (i: number): string | undefined => {
    const g = geometries[i] as { id?: string | number; properties?: { name?: string } };
    return numericToId[featureKey(g.id, g.properties?.name)];
  };
  const sets = new Map<string, Set<string>>();
  neighbors(geometries).forEach((adjacent, i) => {
    const self = idOf(i);
    if (!self) return;
    const set = sets.get(self) ?? new Set<string>();
    for (const j of adjacent) {
      const other = idOf(j);
      if (other && other !== self) set.add(other);
    }
    sets.set(self, set);
  });
  return Object.fromEntries([...sets].map(([id, set]) => [id, [...set].sort()]));
}

/** Bağımlı toprakların komşuluklarını bağlı oldukları ülkeye aktarır (ör. Cebelitarık → Birleşik Krallık–İspanya sınırı). */
export function mergeDependencies(neighbors: Record<string, string[]>, dependencies: Record<string, string>): Record<string, string[]> {
  const owner = (id: string) => dependencies[id] ?? id;
  const sets = new Map<string, Set<string>>();
  for (const [id, list] of Object.entries(neighbors)) {
    const self = owner(id);
    const set = sets.get(self) ?? new Set<string>();
    for (const other of list) if (owner(other) !== self) set.add(owner(other));
    sets.set(self, set);
  }
  return Object.fromEntries([...sets].map(([id, set]) => [id, [...set].sort()]));
}
