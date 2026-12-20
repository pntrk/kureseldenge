import { geoContains } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';

export interface MapCountry {
  feature: Feature<Geometry>;
  countryId: string | null; // null: oynanamaz bölge (gri, tıklanamaz)
}

export function joinFeatures(topology: Topology, numericToId: Record<string, string>): MapCountry[] {
  const collection = feature(topology, topology.objects.countries as GeometryCollection) as FeatureCollection<Geometry>;
  return collection.features.map((f) => ({
    feature: f,
    countryId: f.id !== undefined ? (numericToId[String(f.id)] ?? null) : null,
  }));
}

export function pickCountry(map: MapCountry[], lonLat: [number, number] | null): string | null {
  if (!lonLat) return null;
  for (const m of map) {
    if (m.countryId !== null && geoContains(m.feature, lonLat)) return m.countryId;
  }
  return null;
}
