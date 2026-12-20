import { describe, expect, it } from 'vitest';
import type { Topology } from 'topojson-specification';
import world50m from 'world-atlas/countries-50m.json';
import { joinFeatures, pickCountry, type MapCountry } from '../../src/map/geo';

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

  it('noktayı içeren ülkeyi bulur, boşlukta ve id yoksa null', () => {
    const map = [square('AAA', 0), square(null, 20)];
    expect(pickCountry(map, [5, 5])).toBe('AAA');
    expect(pickCountry(map, [25, 5])).toBeNull();
    expect(pickCountry(map, [50, 50])).toBeNull();
    expect(pickCountry(map, null)).toBeNull();
  });
});
