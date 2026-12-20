import { geoContains, type GeoProjection } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { featureKey } from '../data/normalize';

export interface MapCountry {
  feature: Feature<Geometry>;
  countryId: string | null; // null: oynanamaz bölge (gri, tıklanamaz)
}

export function joinFeatures(topology: Topology, numericToId: Record<string, string>): MapCountry[] {
  const collection = feature(topology, topology.objects.countries as GeometryCollection) as FeatureCollection<Geometry>;
  return collection.features.map((f) => ({
    feature: f,
    countryId: numericToId[featureKey(f.id, (f.properties as { name?: string } | null)?.name)] ?? null,
  }));
}

export function pickCountry(map: MapCountry[], lonLat: [number, number] | null): string | null {
  if (!lonLat) return null;
  for (const m of map) {
    if (m.countryId !== null && geoContains(m.feature, lonLat)) return m.countryId;
  }
  return null;
}

/** Tuval noktasını boylam/enleme çevirir; nokta dünya şeklinin dışındaysa null döner. */
export function invertClick(projection: GeoProjection, point: [number, number]): [number, number] | null {
  const ll = projection.invert?.(point);
  if (!ll || !Number.isFinite(ll[0]) || !Number.isFinite(ll[1]) || Math.abs(ll[0]) > 180 || Math.abs(ll[1]) > 90) return null;
  const back = projection(ll);
  if (!back || Math.hypot(back[0] - point[0], back[1] - point[1]) > 0.5) return null;
  return ll;
}
