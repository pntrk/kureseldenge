import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, newAchievements } from '../../src/game/achievements';
import { proposeTreaty } from '../../src/sim/diplomacy/treaties';
import { adjustRelation } from '../../src/sim/diplomacy/relations';
import { createGame } from '../../src/sim/game';
import { declareWar } from '../../src/sim/military/war';
import type { GameState } from '../../src/sim/types';
import { makeCountry } from '../helpers';

const world = (owners: Record<string, string> = {}) =>
  createGame([makeCountry({ id: 'TUR', gdp: 1e12 }), makeCountry({ id: 'GRC', gdp: 2e12 }), makeCountry({ id: 'SYR', gdp: 3e12 })], 'TUR', { TUR: ['GRC', 'SYR'], GRC: ['TUR'], SYR: ['TUR'] }, {}, owners);
const none = new Set<string>();

describe('başarımlar', () => {
  it('altı başarım tanımlı', () => {
    expect(ACHIEVEMENTS.map((a) => a.id)).toEqual(['FIRST_TREATY', 'FIRST_ANNEX', 'DEFENSE_INDUSTRY', 'DECADE', 'TOP_TEN_ECONOMY', 'PEACEMAKER']);
    for (const a of ACHIEVEMENTS) expect(a.name.length).toBeGreaterThan(0);
  });

  it('ilk anlaşma; zaten açılmışsa tekrar dönmez', () => {
    const g = world();
    const n = proposeTreaty(adjustRelation(g, 'TUR', 'GRC', 50), 'TUR', 'GRC', 'trade').state;
    expect(newAchievements(g, n, none)).toContain('FIRST_TREATY');
    expect(newAchievements(g, n, new Set(['FIRST_TREATY']))).not.toContain('FIRST_TREATY');
  });

  it('ilk ilhak; oyun başındaki bağımlı topraklar sayılmaz', () => {
    const g = world({ CYM: 'TUR' });
    expect(newAchievements(g, g, none)).not.toContain('FIRST_ANNEX');
    const { SYR: _gone, ...rest } = g.countries;
    const n: GameState = { ...g, countries: rest, annexed: { ...g.annexed, SYR: 'TUR' } };
    expect(newAchievements(g, n, none)).toContain('FIRST_ANNEX');
  });

  it('yerli savunma sanayii: oyuncunun ürettiği yerli model', () => {
    const g = world();
    const model = { id: 'tur_yerli_tank', name: 'Yerli Tank', branch: 'armor', generation: 3, origins: ['TUR'], traits: [], requires: null, exportable: true, custom: true };
    const n = { ...g, customModels: { tur_yerli_tank: model } } as unknown as GameState;
    expect(newAchievements(g, n, none)).toContain('DEFENSE_INDUSTRY');
    const other = { ...g, customModels: { x: { ...model, origins: ['GRC'] } } } as unknown as GameState;
    expect(newAchievements(g, other, none)).not.toContain('DEFENSE_INDUSTRY');
  });

  it('on yıl ve ilk 10 ekonomi', () => {
    const g = world();
    expect(newAchievements(g, { ...g, day: 3649 }, none)).not.toContain('DECADE');
    expect(newAchievements(g, { ...g, day: 3650 }, none)).toContain('DECADE');
    expect(newAchievements(g, g, none)).toContain('TOP_TEN_ECONOMY'); // 3 ülkeli dünyada 3.
    const many = createGame(Array.from({ length: 12 }, (_, i) => makeCountry({ id: `C${i}`, gdp: (i + 1) * 1e12 })), 'C0');
    expect(newAchievements(many, many, none)).not.toContain('TOP_TEN_ECONOMY');
  });

  it('barışçı: savaş iki taraf hayattayken biter; ilhakla biten sayılmaz', () => {
    const g = declareWar(world(), 'GRC', 'TUR');
    const peace: GameState = { ...g, wars: {} };
    expect(newAchievements(g, peace, none)).toContain('PEACEMAKER');
    const { GRC: _gone, ...rest } = g.countries;
    expect(newAchievements(g, { ...g, wars: {}, countries: rest, annexed: { GRC: 'TUR' } }, none)).not.toContain('PEACEMAKER');
  });

  it('oyuncu yoksa hiçbir başarım açılmaz', () => {
    const g = world();
    const { TUR: _gone, ...rest } = g.countries;
    expect(newAchievements(g, { ...g, countries: rest, day: 4000 }, none)).toEqual([]);
  });
});
