import { describe, expect, it } from 'vitest';
import { pairKey } from '../../src/sim/diplomacy/relations';
import { createGame, tick } from '../../src/sim/game';
import { makeCountry } from '../helpers';
import { readFileSync } from 'node:fs';
import type { Topology } from 'topojson-specification';
import world50m from 'world-atlas/countries-50m.json';
import { historicalRelations } from '../../src/data/history';
import { computeNeighbors, mergeDependencies } from '../../src/data/neighbors';
import { resolveDecision } from '../../src/sim/events/engine';

// Ağır testler tek dosyada: dosya içi testler sırayla koşar, birbirinin süresini bozmaz.
const ring = (prefix: string) => {
  const ids = Array.from({ length: 211 }, (_, i) => `${prefix}${String(i).padStart(3, '0')}`);
  const neighbors = Object.fromEntries(ids.map((id, i) => [id, [ids[(i + 1) % 211], ids[(i + 210) % 211]]]));
  return { ids, neighbors };
};

describe('performans ve uzun dünya', () => {
  it('211 ülkeli 10 yıl: her yıl 3 saniyeden kısa, çoğu ülke ayakta, oyuncuya dokunulmaz', () => {
    const { ids, neighbors } = ring('K');
    const history = Object.fromEntries(ids.map((id, i) => [pairKey(id, ids[(i + 1) % 211]), ((i * 37) % 121) - 60]));
    let g = createGame(ids.map((id, i) => makeCountry({ id, gdp: 1e10 * ((i % 50) + 1), troops: 20_000 * ((i % 7) + 1) })), ids[0], neighbors, history);
    const player = g.countries[ids[0]];
    let worstYear = 0;
    for (let year = 0; year < 10; year++) {
      const t0 = performance.now();
      for (let d = 0; d < 365; d++) g = tick(g);
      worstYear = Math.max(worstYear, performance.now() - t0);
    }
    expect(worstYear).toBeLessThan(3000);
    expect(Object.keys(g.countries).length).toBeGreaterThan(150);
    const me = g.countries[ids[0]];
    expect(me).toBeDefined();
    expect(me.taxRate).toBe(player.taxRate);
    expect(me.spending).toEqual(player.spending);
    expect(Object.keys(g.deployments).some((k) => k.startsWith(`${ids[0]}>`))).toBe(false);
    expect(g.recruitment.some((r) => r.countryId === ids[0])).toBe(false);
    expect(Object.values(g.treaties).some((t) => t.a === ids[0] || t.b === ids[0])).toBe(false);
  }, 120_000);

  it('gerçek veride olaylar durgunluğu kırar: her yıl yeni savaş ve yeni anlaşma', () => {
    const file = JSON.parse(readFileSync('public/data/countries.json', 'utf8'));
    const nb = mergeDependencies(computeNeighbors(world50m as unknown as Topology, file.numericToId), file.dependencies);
    let g = createGame(file.countries, 'TUR', nb, historicalRelations(nb), file.dependencies, 7);
    let worstYear = 0;
    for (let year = 0; year < 10; year++) {
      const wars = new Set(Object.keys(g.wars).map((k) => k + '@' + g.wars[k].since));
      const treaties = new Set(Object.keys(g.treaties));
      let newWar = false;
      let newTreaty = false;
      const t0 = performance.now();
      for (let d = 0; d < 365; d++) {
        g = tick(g);
        if (g.pendingDecision) g = resolveDecision(g, 0);
        for (const k of Object.keys(g.wars)) if (!wars.has(k + '@' + g.wars[k].since)) newWar = true;
        for (const k of Object.keys(g.treaties)) if (!treaties.has(k)) newTreaty = true;
      }
      worstYear = Math.max(worstYear, performance.now() - t0);
      expect({ year: year + 1, newWar, newTreaty }).toEqual({ year: year + 1, newWar: true, newTreaty: true });
    }
    expect(worstYear).toBeLessThan(3000);
  }, 180_000);
});
