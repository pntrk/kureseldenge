import { describe, expect, it } from 'vitest';
import type { Topology } from 'topojson-specification';
import world50m from 'world-atlas/countries-50m.json';
import { geoNaturalEarth1 } from 'd3-geo';
import { invertClick, joinFeatures, pickCountry, type MapCountry } from '../../src/map/geo';

// saat yönünde kare: d3-geo dış halkayı saat yönünde bekler
const square = (id: string | null, x: number): MapCountry => ({
  countryId: id,
  feature: {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [[[x, 0], [x, 10], [x + 10, 10], [x + 10, 0], [x, 0]]] },
  },
});

describe('harita coğrafyası', () => {
  it('bilinen sayısal kod ISO3 ile eşleşir, bilinmeyen null olur', () => {
    const m = joinFeatures(world50m as unknown as Topology, { '792': 'TUR' });
    expect(m.find((x) => x.feature.id === '792')?.countryId).toBe('TUR');
    expect(m.filter((x) => x.countryId === null).length).toBeGreaterThan(0);
  });

  it('kodsuz bölgeler (ör. K. Kıbrıs) null eşleşir', () => {
    const m = joinFeatures(world50m as unknown as Topology, { '792': 'TUR' });
    const cyprusN = m.find((x) => (x.feature.properties as { name?: string } | null)?.name === 'N. Cyprus');
    expect(cyprusN?.countryId).toBeNull();
  });

  it('gerçek dünya verisinde Berlin yakınındaki nokta Almanya döner', () => {
    const m = joinFeatures(world50m as unknown as Topology, { '276': 'DEU', '792': 'TUR' });
    expect(pickCountry(m, [13.4, 52.5])).toBe('DEU');
    expect(pickCountry(m, [32.8, 39.9])).toBe('TUR');
  });

  it('dünya dışındaki tıklama null döner, içindeki koordinat döner', () => {
    const projection = geoNaturalEarth1().fitSize([1000, 600], { type: 'Sphere' });
    expect(invertClick(projection, [940, 80])).toBeNull();
    expect(invertClick(projection, [0, 35])).toBeNull();
    const ll = invertClick(projection, [500, 300])!;
    expect(Math.abs(ll[0])).toBeLessThan(1);
    expect(Math.abs(ll[1])).toBeLessThan(1);
  });

  it('kimliksiz Kosova adıyla eşleşir', () => {
    const m = joinFeatures(world50m as unknown as Topology, { 'name:Kosovo': 'XKX' });
    expect(m.find((x) => (x.feature.properties as { name?: string } | null)?.name === 'Kosovo')?.countryId).toBe('XKX');
  });

  it('noktayı içeren ülkeyi bulur, boşlukta ve id yoksa null', () => {
    const map = [square('AAA', 0), square(null, 20)];
    expect(pickCountry(map, [5, 5])).toBe('AAA');
    expect(pickCountry(map, [25, 5])).toBeNull();
    expect(pickCountry(map, [50, 50])).toBeNull();
    expect(pickCountry(map, null)).toBeNull();
  });
});
