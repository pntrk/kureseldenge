import { neighbors } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';

/** Ortak sınırı olan ülkeler. Kodsuz bölgeler hariç; aynı ülkenin birden çok geometrisi birleştirilir. */
export function computeNeighbors(topology: Topology, numericToId: Record<string, string>): Record<string, string[]> {
  const geometries = (topology.objects.countries as GeometryCollection).geometries;
  const idOf = (i: number): string | undefined => {
    const raw = geometries[i].id;
    return raw === undefined ? undefined : numericToId[String(raw)];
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
