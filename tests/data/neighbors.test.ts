import { describe, expect, it } from 'vitest';
import type { Topology } from 'topojson-specification';
import world50m from 'world-atlas/countries-50m.json';
import { computeNeighbors } from '../../src/data/neighbors';

describe('computeNeighbors', () => {
  it('gerçek haritada Türkiye komşuları', () => {
    const file = { '792': 'TUR', '300': 'GRC', '100': 'BGR', '268': 'GEO', '051': 'ARM', '364': 'IRN', '368': 'IRQ', '760': 'SYR', '031': 'AZE', '276': 'DEU' };
    const n = computeNeighbors(world50m as unknown as Topology, file);
    // Nahçıvan sınırı (AZE) 1:50m çözünürlükte görünmeyebilir; zorunlu tutulmaz
    expect(n.TUR).toEqual(expect.arrayContaining(['ARM', 'BGR', 'GEO', 'GRC', 'IRN', 'IRQ', 'SYR']));
    expect([...n.TUR].sort()).toEqual(n.TUR);
    expect(n.GRC).toContain('TUR');
    expect(n.TUR).not.toContain('DEU');
    expect(n.TUR).not.toContain('TUR');
  });
});
