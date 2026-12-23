import { readFileSync } from 'node:fs';
import type { Topology } from 'topojson-specification';
import { describe, expect, it } from 'vitest';
import world50m from 'world-atlas/countries-50m.json';
import { historicalRelations } from '../../src/data/history';
import { computeNeighbors, mergeDependencies } from '../../src/data/neighbors';
import { hydrateCountry } from '../../src/data/normalize';
import { realWorld } from '../../src/data/startWorld';
import { startBrief } from '../../src/game/startBrief';
import { createGame } from '../../src/sim/game';

const file = JSON.parse(readFileSync('public/data/countries.json', 'utf8'));
const neighbors = mergeDependencies(computeNeighbors(world50m as unknown as Topology, file.numericToId), file.dependencies);
const countries = file.countries.map((c: { id: string }) => hydrateCountry(c as never, (neighbors[c.id] ?? []).length));
const world = realWorld(file.countries.map((c: { id: string }) => c.id), neighbors);
const at = createGame(countries, null, neighbors, historicalRelations(neighbors), file.dependencies, 1, 'realistic', { personalities: true, world });

describe('ülke seçiminde dünyadaki yer', () => {
  it('dostlar müttefikten başlar, rakipler en soğuktan; ikisi de en çok beş', () => {
    const tur = startBrief(at, 'TUR');
    expect(tur.friends[0]).toBe('AZE');
    expect(tur.rivals).toContain('ARM');
    expect(tur.friends.length).toBeLessThanOrEqual(5);
    expect(tur.rivals.length).toBeLessThanOrEqual(5);
    expect(tur.war).toEqual([]);
  });

  it('süren savaş ayrı gösterilir, rakiplerde yinelenmez', () => {
    const ukr = startBrief(at, 'UKR');
    expect(ukr.war).toEqual(['RUS']);
    expect(ukr.rivals).not.toContain('RUS');
  });

  it('kalkan: kendi silahı, şemsiye ya da hiç', () => {
    expect(startBrief(at, 'FRA').shield).toEqual({ by: 'FRA', own: true });
    expect(startBrief(at, 'TUR').shield).toEqual({ by: 'USA', own: false });
    expect(startBrief(at, 'BRA').shield).toBeNull();
  });

  it('her ülke için çalışır; dostu ve rakibi olmayan boş liste verir', () => {
    for (const c of countries) {
      const b = startBrief(at, c.id);
      for (const id of [...b.friends, ...b.rivals, ...b.war]) expect(at.countries[id], `${c.id}: ${id}`).toBeDefined();
      expect(b.friends.filter((id) => b.rivals.includes(id)), c.id).toEqual([]);
    }
  });
});
