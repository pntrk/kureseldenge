import { describe, expect, it } from 'vitest';
import type { Topology } from 'topojson-specification';
import world50m from 'world-atlas/countries-50m.json';
import { readFileSync } from 'node:fs';
import { historicalRelations } from '../../src/data/history';
import { computeNeighbors } from '../../src/data/neighbors';

describe('historicalRelations', () => {
  it('yalnızca komşu çiftleri, tek anahtar, −60…60, deterministik', () => {
    const neighbors = { A: ['B', 'C'], B: ['A'], C: ['A'], D: [] };
    const h = historicalRelations(neighbors);
    expect(Object.keys(h).sort()).toEqual(['A|B', 'A|C']);
    for (const v of Object.values(h)) { expect(v).toBeGreaterThanOrEqual(-60); expect(v).toBeLessThanOrEqual(60); }
    expect(historicalRelations(neighbors)).toEqual(h);
  });

  it('gerçek haritada hem dostluklar hem husumetler vardır', () => {
    const file = JSON.parse(readFileSync('public/data/countries.json', 'utf8'));
    const values = Object.values(historicalRelations(computeNeighbors(world50m as unknown as Topology, file.numericToId)));
    expect(values.filter((v) => v < -50).length).toBeGreaterThan(5);
    expect(values.filter((v) => v > 30).length).toBeGreaterThan(20);
  });
});
