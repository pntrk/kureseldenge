import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, newAchievements, syncUnlocked } from '../../src/game/achievements';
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
  it('dokuz başarım tanımlı', () => {
    expect(ACHIEVEMENTS.map((a) => a.id)).toEqual(['FIRST_TREATY', 'FIRST_ANNEX', 'DEFENSE_INDUSTRY', 'DECADE', 'TOP_TEN_ECONOMY', 'PEACEMAKER', 'ECONOMIC_VICTORY', 'HEGEMONY_VICTORY', 'PEACE_VICTORY']);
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
  });

  it('ilk 10 ekonomi yalnızca dışarıdan girişte açılır; ilk 10 içinde başlayan hemen almaz', () => {
    const g = world();
    expect(newAchievements(g, { ...g, day: 1 }, none)).not.toContain('TOP_TEN_ECONOMY'); // 3 ülkeli dünyada baştan 3.
    const many = createGame(Array.from({ length: 12 }, (_, i) => makeCountry({ id: `C${i}`, gdp: (i + 1) * 1e12 })), 'C0');
    expect(newAchievements(many, { ...many, day: 1 }, none)).not.toContain('TOP_TEN_ECONOMY');
    const climbed: GameState = { ...many, countries: { ...many.countries, C0: { ...many.countries.C0, gdp: 3.5e12 } } };
    expect(newAchievements(many, climbed, none)).toContain('TOP_TEN_ECONOMY');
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

  it('elle bozulmuş kayıttaki eksik alanlar başarım denetimini düşürmez', () => {
    const g = world();
    const broken = { ...g, customModels: { x: { id: 'x', name: 'X' } } } as unknown as GameState;
    expect(() => newAchievements(g, broken, none)).not.toThrow();
    expect(newAchievements(g, broken, none)).not.toContain('DEFENSE_INDUSTRY');
    const missing = { ...g, customModels: undefined } as unknown as GameState;
    expect(() => newAchievements(g, missing, none)).not.toThrow();
  });

  it('kazanılmış başarımlar Steam açıkken yeniden bildirilir; Steam yoksa sessizce atlanır', () => {
    const sent: string[] = [];
    const steam = (available: boolean) => ({ available: () => available, unlock: (id: string) => void sent.push(id) });
    syncUnlocked(new Set(['DECADE', 'FIRST_TREATY', 'bilinmeyen']), steam(true));
    expect(sent).toEqual(['FIRST_TREATY', 'DECADE']);
    sent.length = 0;
    syncUnlocked(new Set(['DECADE']), steam(false));
    expect(sent).toEqual([]);
    expect(() => syncUnlocked(new Set(['DECADE']), null)).not.toThrow();
    const broken = { available: (): boolean => { throw new Error('Steam'); }, unlock: () => {} };
    expect(() => syncUnlocked(new Set(['DECADE']), broken)).not.toThrow();
  });

  it('zafer başarımları yalnızca zafer anında, kazanılan yol için açılır', () => {
    const g = world();
    const won = { ...g, victory: { ...g.victory!, achieved: { path: 'peace' as const, day: 10 } } };
    expect(newAchievements(g, won, none)).toContain('PEACE_VICTORY');
    expect(newAchievements(g, won, none)).not.toContain('ECONOMIC_VICTORY');
    expect(newAchievements(won, won, none)).not.toContain('PEACE_VICTORY');
  });
});
