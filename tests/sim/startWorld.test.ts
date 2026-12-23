import { readFileSync } from 'node:fs';
import type { Topology } from 'topojson-specification';
import { describe, expect, it } from 'vitest';
import world50m from 'world-atlas/countries-50m.json';
import { historicalRelations } from '../../src/data/history';
import { computeNeighbors, mergeDependencies } from '../../src/data/neighbors';
import { hydrateCountry } from '../../src/data/normalize';
import { realWorld } from '../../src/data/startWorld';
import { newAchievements } from '../../src/game/achievements';
import { noticesBetween, playerEventNotices } from '../../src/game/notifications';
import { driftRelations } from '../../src/sim/diplomacy/effects';
import { getRelation, hasTreaty, isGuaranteeing, isSanctioning } from '../../src/sim/diplomacy/relations';
import { createGame, tick } from '../../src/sim/game';
import { groupsOnFront } from '../../src/sim/military/groups';
import { canDeclareWar, isAtWar, warKey } from '../../src/sim/military/war';
import { shieldOf } from '../../src/sim/nuclear/shield';
import { stepVictory, victoryProgress } from '../../src/sim/victory';
import type { GameState } from '../../src/sim/types';

const file = JSON.parse(readFileSync('public/data/countries.json', 'utf8'));
const neighbors = mergeDependencies(computeNeighbors(world50m as unknown as Topology, file.numericToId), file.dependencies);
const countries = file.countries.map((c: { id: string }) => hydrateCountry(c as never, (neighbors[c.id] ?? []).length));
const world = realWorld(file.countries.map((c: { id: string }) => c.id), neighbors);
const start = (player: string, seed = 7): GameState => createGame(countries, player, neighbors, historicalRelations(neighbors), file.dependencies, seed, 'realistic', { personalities: true, world });

describe('gerçek dünyayla başlangıç', () => {
  const tur = start('TUR');

  it('antlaşmalar, yaptırımlar, garantiler, birlikler ve savaş ilk günden var', () => {
    expect(hasTreaty(tur, 'TUR', 'AZE', 'alliance')).toBe(true);
    expect(hasTreaty(tur, 'USA', 'JPN', 'alliance')).toBe(true);
    expect(isSanctioning(tur, 'DEU', 'RUS')).toBe(true);
    expect(isSanctioning(tur, 'TUR', 'ISR')).toBe(true);
    expect(isGuaranteeing(tur, 'USA', 'ISR')).toBe(true);
    expect(tur.blocs.bloc_mercosur.members).toContain('BRA');
    expect(tur.wars[warKey('RUS', 'UKR')]).toMatchObject({ attacker: 'RUS', defender: 'UKR', control: 18, since: -1042, trenches: 0.2 });
    expect(tur.countries.UKR.troops).toBeGreaterThan(800_000);
    expect(shieldOf(tur, 'JPN')).toEqual({ by: 'USA', own: false });
    expect(tur.countries.SDN.stability).toBe(22);
    expect(tur.countries.VUT.stability).toBe(60);
    expect(tur.countries.RUS.threat).toBe(45);
    expect(tur.personalities).toMatchObject({ RUS: 'expansionist', CHE: 'pacifist' });
    expect(tur.personalities!.TUR).toBeUndefined();
  });

  it('ilişkiler dengede başlar: ilk ayda dünya kendiliğinden kaymaz', () => {
    const pairs = [...new Set([...Object.keys(tur.history), ...Object.keys(tur.relations)])].map((k) => k.split('|'));
    const drifted = driftRelations(tur, 30);
    for (const [a, b] of pairs) expect(Math.abs(getRelation(drifted, a, b) - getRelation(tur, a, b)), `${a}–${b}`).toBeLessThan(0.01);
    let g = tur;
    for (let d = 0; d < 30; d++) g = tick(g);
    const moved = pairs.map(([a, b]) => Math.abs(getRelation(g, a, b) - getRelation(tur, a, b)));
    expect(moved.reduce((s, x) => s + x, 0) / moved.length).toBeLessThan(1);
    expect(Object.keys(g.sanctions).filter((k) => !(k in tur.sanctions))).toEqual([]);
    expect(getRelation(tur, 'TUR', 'AZE')).toBe(100);
    expect(getRelation(tur, 'DEU', 'RUS')).toBeLessThan(-70);
  });

  it('ilk günler başlangıçtan doğan haber, pencere, kesinti ya da başarım üretmez', () => {
    const none = new Set<string>();
    for (const id of ['TUR', 'USA', 'UKR', 'RUS', 'DEU']) {
      const s = start(id);
      const next = tick(s);
      expect(newAchievements(s, next, none), id).toEqual([]);
      expect(playerEventNotices(s, next), id).toEqual([]);
      expect(noticesBetween(s, next).filter((n) => !n.id.startsWith('event')), id).toEqual([]);
      expect(Object.keys(s.trade!.supply?.[id] ?? {}).length, id).toBeGreaterThan(0);
    }
  });

  it('hazır antlaşmalar Barış Mimarı zaferine sayılmaz', () => {
    const usa = start('USA');
    expect(usa.victory!.basePartners!.length).toBeGreaterThan(10);
    expect(stepVictory(usa).victory!.streaks.peace).toBe(0);
    expect(victoryProgress(usa).find((p) => p.path === 'peace')!.progress).toBe(0);
  });

  it('eski düşmanlar ilk yarıyıl birbirine savaş açmaz; ne zaman açabilecekleri tohuma göre değişir', () => {
    expect(canDeclareWar(tur, 'ISR', 'LBN')).toContain('ateşkes');
    expect(tur.truces!['ISR|LBN']).not.toBe(start('TUR', 8).truces!['ISR|LBN']);
    expect(Object.keys(tur.truces!).some((k) => k.includes('TUR'))).toBe(false);
    let g = tur;
    for (let d = 0; d < 180; d++) g = tick(g);
    expect(Object.values(g.wars).filter((w) => !w.allyOf && w.since < 180).map((w) => `${w.attacker}>${w.defender}`)).toEqual(['RUS>UKR']);
  });

  it('savaşı süren ülkeyi seçen oyuncunun ordusu cephededir', () => {
    for (const [me, enemy] of [['UKR', 'RUS'], ['RUS', 'UKR']]) {
      const s = start(me);
      expect(isAtWar(s, me, enemy)).toBe(true);
      expect(groupsOnFront(s, me, enemy).length, me).toBeGreaterThan(0);
      expect(s.deployments[`${me}>${enemy}`]).toBeGreaterThan(0);
      expect(s.deployments[`${enemy}>${me}`]).toBeGreaterThan(0);
      let g = s;
      for (let d = 0; d < 30; d++) g = tick(g);
      const w = g.wars[warKey('RUS', 'UKR')];
      expect(w, me).toBeDefined();
      expect(Math.abs(w.control - 18), me).toBeLessThan(4);
    }
  });

  it('dünya verilmezse bugünkü karışık dünya kurulur', () => {
    const mixed = createGame(countries, 'TUR', neighbors, historicalRelations(neighbors), file.dependencies, 7, 'realistic', { personalities: true });
    expect(mixed.treaties).toEqual({});
    expect(mixed.wars).toEqual({});
    expect(mixed.relations).toEqual({});
    expect(mixed.blocs.bloc_mercosur).toBeUndefined();
    expect(mixed.history).toEqual(historicalRelations(neighbors));
    expect(mixed.countries.SDN.stability).toBe(60);
  });

  it('ilk anlaşma başarımı oyunda imzalananla açılır', () => {
    const signed = { ...tur, treaties: { ...tur.treaties, 'trade:JPN|TUR': { type: 'trade' as const, a: 'JPN', b: 'TUR', since: 0 } } };
    expect(newAchievements(tur, signed, new Set())).toContain('FIRST_TREATY');
  });
});
