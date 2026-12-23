import { readFileSync } from 'node:fs';
import type { Topology } from 'topojson-specification';
import { describe, expect, it } from 'vitest';
import world50m from 'world-atlas/countries-50m.json';
import { computeNeighbors, mergeDependencies } from '../../src/data/neighbors';
import { parseGroups, parsePairs, parseTreaties, realWorld } from '../../src/data/startWorld';
import { CAMPS, EXTRA_BLOCS, GUARANTEES, MOBILIZED, PAIRS, PERSONALITIES_2025, SANCTIONS, STABILITY, THREATS, TREATIES, WARS } from '../../src/data/world2025';
import { MAX_BLOCS_PER_COUNTRY } from '../../src/sim/diplomacy/actions';
import { pairKey } from '../../src/sim/diplomacy/relations';
import { TREATY_SPECS } from '../../src/sim/diplomacy/treaties';
import { hydrateCountry } from '../../src/data/normalize';
import { isEnergyExporter } from '../../src/sim/identity';
import type { TreatyType } from '../../src/sim/types';

const file = JSON.parse(readFileSync('public/data/countries.json', 'utf8'));
const ids: string[] = file.countries.map((c: { id: string }) => c.id);
const known = new Set(ids);
const neighbors = mergeDependencies(computeNeighbors(world50m as unknown as Topology, file.numericToId), file.dependencies);
const world = realWorld(ids, neighbors);
const rel = (a: string, b: string) => world.relations[pairKey(a, b)];

describe('2025 tabloları', () => {
  it('her kod veride var; kendisiyle çift yok', () => {
    const codes = new Set<string>();
    const note = (...list: string[]) => list.forEach((x) => codes.add(x));
    for (const c of Object.values(CAMPS)) note(...c.members.split(' '));
    for (const p of parsePairs(PAIRS)) {
      expect(p.a, `${p.a} ${p.b}`).not.toBe(p.b);
      note(p.a, ...(p.b.startsWith('@') ? [] : [p.b]));
      if (p.b.startsWith('@')) expect(CAMPS[p.b.slice(1)], p.b).toBeDefined();
      expect(Math.abs(p.value)).toBeLessThanOrEqual(100);
    }
    for (const text of [SANCTIONS, GUARANTEES]) for (const [head, members] of parseGroups(text)) note(head, ...members);
    for (const text of [STABILITY, PERSONALITIES_2025]) for (const members of parseGroups(text).values()) note(...members);
    for (const [type, a, b] of parseTreaties(TREATIES)) {
      note(a, b);
      expect(TREATY_SPECS[type], type).toBeDefined();
    }
    for (const w of WARS) note(w.attacker, w.defender);
    note(...Object.keys(THREATS), ...Object.keys(MOBILIZED), ...EXTRA_BLOCS.flatMap((b) => [b.leaderId, ...b.members.split(' ')]));
    expect([...codes].filter((c) => !known.has(c))).toEqual([]);
  });

  it('bir çift iki kez yazılmaz; bir ülke iki istikrar ya da iki karakter almaz', () => {
    const seen = new Map<string, number>();
    const twice: string[] = [];
    for (const p of parsePairs(PAIRS)) {
      const key = p.b.startsWith('@') ? `${p.a}${p.b}` : pairKey(p.a, p.b);
      if (seen.has(key)) twice.push(key);
      seen.set(key, p.value);
    }
    expect(twice).toEqual([]);
    for (const text of [SANCTIONS, GUARANTEES]) {
      const all = [...parseGroups(text)].flatMap(([head, members]) => members.map((m) => `${head} ${m}`));
      expect(all.filter((x, i) => all.indexOf(x) !== i)).toEqual([]);
    }
    const signed = parseTreaties(TREATIES).map((t) => t.join(' '));
    expect(signed.filter((x, i) => signed.indexOf(x) !== i)).toEqual([]);
    for (const text of [STABILITY, PERSONALITIES_2025]) {
      const all = [...parseGroups(text).values()].flat();
      expect(all.filter((x, i) => all.indexOf(x) !== i)).toEqual([]);
    }
  });

  it('başlangıç antlaşmaları oyunun kendi kurallarına uyar', () => {
    const count = new Map<string, number>();
    const has = (type: TreatyType, a: string, b: string) => world.treaties.some(([t, x, y]) => t === type && ((x === a && y === b) || (x === b && y === a)));
    const country = new Map(file.countries.map((c: never) => { const h = hydrateCountry(c, 1); return [h.id, h] as const; }));
    for (const [type, a, b] of world.treaties) {
      for (const id of [a, b]) count.set(`${type} ${id}`, (count.get(`${type} ${id}`) ?? 0) + 1);
      if (type === 'customsUnion') expect(has('trade', a, b), `${a}–${b}`).toBe(true);
      if (type === 'militaryBase') expect(has('alliance', a, b) || has('militaryAccess', a, b), `${a}–${b}`).toBe(true);
      if (type === 'energyPact') expect(isEnergyExporter(country.get(a) as never) || isEnergyExporter(country.get(b) as never), `${a}–${b}`).toBe(true);
      expect(world.sanctions.some(([x, y]) => (x === a && y === b) || (x === b && y === a)), `yaptırım varken ${type} ${a}–${b}`).toBe(false);
    }
    for (const [key, n] of count) {
      const limit = TREATY_SPECS[key.split(' ')[0] as TreatyType].maxPartners;
      if (limit > 0) expect(n, key).toBeLessThanOrEqual(limit);
    }
    const blocs = new Map<string, number>();
    for (const b of world.blocs) for (const m of b.members) blocs.set(m, (blocs.get(m) ?? 0) + 1);
    expect([...blocs].filter(([, n]) => n > MAX_BLOCS_PER_COUNTRY)).toEqual([]);
  });
});

describe('gerçek dünya', () => {
  it('tanınan ilişkiler yerinde', () => {
    for (const [a, b] of [['TUR', 'AZE'], ['USA', 'JPN'], ['FRA', 'DEU'], ['RUS', 'BLR'], ['GRC', 'CYP'], ['IND', 'BTN'], ['ALB', 'XKX']]) expect(rel(a, b), `${a}–${b}`).toBeGreaterThanOrEqual(60);
    for (const [a, b] of [['IND', 'PAK'], ['SRB', 'XKX'], ['RUS', 'UKR'], ['ISR', 'IRN'], ['TUR', 'CYP'], ['MAR', 'DZA'], ['RWA', 'COD']]) expect(rel(a, b), `${a}–${b}`).toBeLessThanOrEqual(-50);
    for (const x of ['ESP', 'GRC', 'ROU', 'SVK', 'CYP']) expect(rel(x, 'XKX'), x).toBeLessThanOrEqual(0); // Kosova'yı tanımayanlar
    expect(rel('RUS', 'IRN')).toBeGreaterThanOrEqual(40);
    expect(world.sanctions).not.toContainEqual(['DZA', 'MLI']);
    expect(world.guarantees.map(([g]) => g)).not.toContain('CHE');
    expect(rel('TUR', 'ARM')).toBeLessThan(0);
    expect(rel('NOR', 'PRT')).toBe(35); // öbek içi
    expect(rel('RUS', 'DNK')).toBe(-35); // ülke–öbek
    expect(rel('ZMB', 'MOZ')).toBe(25); // yazılan değer öbeğinkinden üstündür
  });

  it('her komşu çiftin değeri var; yazılmayanlar küçük ve sabit', () => {
    for (const a of ids) for (const b of neighbors[a] ?? []) if (known.has(b)) expect(rel(a, b), `${a}–${b}`).toBeTypeOf('number');
    expect(realWorld(ids, neighbors)).toEqual(world);
    expect(Object.values(world.relations).every((v) => Number.isInteger(v) && v >= -100 && v <= 100)).toBe(true);
    expect(Object.keys(world.relations).length).toBeLessThan(5500);
  });

  it('veride olmayan ülke tabloya girmez', () => {
    const small = realWorld(['TUR', 'AZE', 'RUS'], { TUR: ['AZE', 'GRC'], AZE: ['TUR', 'RUS'], RUS: ['AZE'] });
    expect(Object.keys(small.relations).sort()).toEqual(['AZE|RUS', 'AZE|TUR', 'RUS|TUR']);
    expect(small.treaties).toContainEqual(['alliance', 'AZE', 'TUR']);
    expect(small.wars).toEqual([]);
    expect(small.sanctions).toEqual([]);
    expect(small.guarantees).toEqual([]);
  });

  it('istikrar ve karakter', () => {
    expect(world.stability.CHE).toBe(78);
    expect(world.stability.SDN).toBe(22);
    expect(world.stability.VUT).toBeUndefined();
    expect(world.personalities).toMatchObject({ RUS: 'expansionist', CHE: 'pacifist', SGP: 'mercantile', TUR: 'balanced' });
  });
});
