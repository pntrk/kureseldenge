import { geoArea, geoBounds, geoContains, type GeoProjection } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry, MultiLineString, Polygon } from 'geojson';
import { feature, mesh, neighbors } from 'topojson-client';
import type { GeometryCollection, GeometryObject, Topology } from 'topojson-specification';
import { featureKey } from '../data/normalize';

export interface MapCountry {
  feature: Feature<Geometry>;
  /** En büyük anakara poligonu (etiket ve kamera odaklaması için). */
  mainland: Feature<Geometry>;
  /** Hızlı hover testi için coğrafi sınır kutusu [[minLon, minLat], [maxLon, maxLat]]. */
  geoBounds: [[number, number], [number, number]];
  countryId: string | null; // null: oynanamaz bölge (gri, tıklanamaz)
}

export function borderPairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function largestPolygon(f: Feature<Geometry>): Feature<Geometry> {
  if (f.geometry.type !== 'MultiPolygon') return f;
  let best: Polygon | null = null;
  let bestArea = -1;
  for (const coords of f.geometry.coordinates) {
    const poly: Polygon = { type: 'Polygon', coordinates: coords };
    const area = geoArea(poly);
    if (area > bestArea) {
      bestArea = area;
      best = poly;
    }
  }
  return best ? { type: 'Feature', properties: f.properties, geometry: best } : f;
}

export function joinFeatures(topology: Topology, numericToId: Record<string, string>): MapCountry[] {
  const collection = feature(topology, topology.objects.countries as GeometryCollection) as FeatureCollection<Geometry>;
  return collection.features.map((f) => ({
    feature: f,
    mainland: largestPolygon(f),
    geoBounds: geoBounds(f),
    countryId: numericToId[featureKey(f.id, (f.properties as { name?: string } | null)?.name)] ?? null,
  }));
}

/** TopoJSON yay topolojisinden her kara komşusu çiftinin gerçek sınır geometrisini çıkarır. */
export function extractSharedBorders(
  topology: Topology,
  numericToId: Record<string, string>,
): Record<string, MultiLineString> {
  const countriesObj = topology.objects.countries as GeometryCollection | undefined;
  if (!countriesObj || !Array.isArray(countriesObj.geometries)) return {};
  const geoms = countriesObj.geometries;
  const geomIds = geoms.map((g) => numericToId[featureKey(g.id, (g.properties as { name?: string } | null)?.name)] ?? null);
  const geomToId = new WeakMap<GeometryObject, string>();
  geoms.forEach((g, idx) => {
    const id = geomIds[idx];
    if (id) geomToId.set(g, id);
  });

  const adj = neighbors(geoms);
  const seenPairs = new Set<string>();
  const out: Record<string, MultiLineString> = {};
  for (let i = 0; i < adj.length; i++) {
    const idA = geomIds[i];
    if (!idA) continue;
    for (const j of adj[i]) {
      if (j <= i) continue;
      const idB = geomIds[j];
      if (!idB || idB === idA) continue;
      const key = borderPairKey(idA, idB);
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      const border = mesh(topology, countriesObj, (a, b) => {
        if (a === b) return false;
        const ga = geomToId.get(a);
        const gb = geomToId.get(b);
        return Boolean(ga && gb && borderPairKey(ga, gb) === key);
      });
      if (border.coordinates.length > 0) out[key] = border;
    }
  }
  return out;
}

function insideGeoBounds(bounds: [[number, number], [number, number]], [lon, lat]: [number, number]): boolean {
  const [[minLon, minLat], [maxLon, maxLat]] = bounds;
  if (lat < minLat - 0.5 || lat > maxLat + 0.5) return false;
  if (minLon <= maxLon) return lon >= minLon - 0.5 && lon <= maxLon + 0.5;
  // 180° meridyenini geçen ülkeler (Rusya, ABD, Fiji vb.)
  return lon >= minLon - 0.5 || lon <= maxLon + 0.5;
}

export function pickCountry(map: MapCountry[], lonLat: [number, number] | null): string | null {
  if (!lonLat) return null;
  for (const m of map) {
    if (m.countryId === null) continue;
    if (!insideGeoBounds(m.geoBounds, lonLat)) continue;
    if (geoContains(m.feature, lonLat)) return m.countryId;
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
