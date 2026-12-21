import { describe, expect, it } from 'vitest';
import { treatyKey } from '../../src/sim/diplomacy/relations';
import { createGame, tick } from '../../src/sim/game';
import { annex } from '../../src/sim/military/combat';
import { declareWar } from '../../src/sim/military/war';
import type { GameState, Treaty } from '../../src/sim/types';
import { economicTarget, HEGEMONY_TARGET, initVictory, PEACE_PARTNERS_TARGET, stepVictory, VICTORY_HOLD_DAYS, victoryProgress } from '../../src/sim/victory';
import { makeCountry } from '../helpers';

const OTHERS = Array.from({ length: 11 }, (_, i) => `C${String(i).padStart(2, '0')}`);
// TUR dünya ekonomisinin %1'i: hedef pay %1,5.
const world = (owners: Record<string, string> = {}) =>
  createGame(
    [makeCountry({ id: 'TUR', gdp: 1e12 }), ...OTHERS.map((id) => makeCountry({ id, gdp: 9e12 }))],
    'TUR',
    { TUR: ['C00'], C00: ['TUR'] },
    {},
    owners,
  );
const days = (g: GameState, n: number) => {
  for (let i = 0; i < n; i++) g = stepVictory({ ...g, day: g.day + 1 });
  return g;
};
const withGdp = (g: GameState, id: string, gdp: number): GameState => ({ ...g, countries: { ...g.countries, [id]: { ...g.countries[id], gdp } } });
const withTreaties = (g: GameState, partners: string[]): GameState => {
  const treaties: Record<string, Treaty> = { ...g.treaties };
  for (const p of partners) {
    const [a, b] = p < 'TUR' ? [p, 'TUR'] : ['TUR', p];
    treaties[treatyKey('trade', a, b)] = { type: 'trade', a, b, since: 0 };
  }
  return { ...g, treaties };
};

describe('zafer yolları', () => {
  it('ekonomik hedef: küçük payda 1,5 kat, büyük payda +5 puan', () => {
    expect(economicTarget(0.01)).toBeCloseTo(0.015, 10);
    expect(economicTarget(0.26)).toBeCloseTo(0.31, 10);
  });

  it('başlangıç çizgisi oyuncunun payı ve oyun başındaki tüm bağlı topraklar', () => {
    const g = world({ CYM: 'TUR', GRL: 'C04' });
    const v = initVictory(g);
    expect(v.baseShare).toBeCloseTo(0.01, 10);
    expect(v.baseAnnexed).toEqual(['CYM', 'GRL']);
    expect(v.baseVassals).toEqual([]);
    expect(v.achieved).toBeNull();
    expect(g.victory?.baseShare).toBeCloseTo(0.01, 10);
  });

  it('ekonomik yükseliş: hedef pay bir yıl kesintisiz korunmalı', () => {
    let g = withGdp(world(), 'TUR', 2e12); // pay ≈ %1,98 ≥ %1,5
    g = days(g, 100);
    expect(g.victory?.streaks.economic).toBe(100);
    g = days(withGdp(g, 'TUR', 1e12), 1);
    expect(g.victory?.streaks.economic).toBe(0);
    g = days(withGdp(g, 'TUR', 2e12), VICTORY_HOLD_DAYS);
    expect(g.victory?.achieved).toEqual({ path: 'economic', day: g.day });
    expect(g.log.at(-1)?.text).toMatch(/^Zafer: Ekonomik Yükseliş/);
    expect(g.log.at(-1)?.countryId).toBe('TUR');
  });

  it('barış mimarı: 10 ortak ve savaşsız bir yıl; savaş sayacı sıfırlar', () => {
    let g = withTreaties(world(), OTHERS.slice(0, PEACE_PARTNERS_TARGET));
    g = days(g, 200);
    expect(g.victory?.streaks.peace).toBe(200);
    // Savaş ilanı taraflar arasındaki anlaşmayı bozar; ortak sayısı 10'da tutulur ki sıfırlamanın nedeni savaş olsun.
    g = days(withTreaties(declareWar(g, 'C00', 'TUR'), OTHERS.slice(0, PEACE_PARTNERS_TARGET)), 1);
    expect(g.victory?.streaks.peace).toBe(0);
    g = days({ ...g, wars: {} }, VICTORY_HOLD_DAYS);
    expect(g.victory?.achieved?.path).toBe('peace');
  });

  it('hegemonya: ilhaklar ve uydular anında sayılır, başlangıçtaki bağlı topraklar sayılmaz', () => {
    let g = world({ CYM: 'TUR', GUM: 'TUR' });
    g = days({ ...g, annexed: { ...g.annexed, C01: 'TUR' } }, 1);
    expect(g.victory?.achieved).toBeNull();
    const vassal = { ...g.countries.C02, overlordId: 'TUR' };
    g = days({ ...g, annexed: { ...g.annexed, C03: 'TUR' }, countries: { ...g.countries, C02: vassal } }, 1);
    expect(HEGEMONY_TARGET).toBe(3);
    expect(g.victory?.achieved?.path).toBe('hegemony');
  });

  it('bağlı toprakları olan tek bir ülkeyi ilhak etmek bir sayılır, zafer getirmez', () => {
    let g = world({ GRL: 'C04', FRO: 'C04' });
    g = days(annex(g, 'TUR', 'C04'), 1);
    expect(g.annexed).toMatchObject({ C04: 'TUR', GRL: 'TUR', FRO: 'TUR' });
    expect(g.victory?.achieved).toBeNull();
    expect(victoryProgress(g).find((p) => p.path === 'hegemony')!.detail).toBe('İlhak ve uydu 1/3');
  });

  it('eski kayıtta zaten var olan uydular ve ilhaklar sayılmaz; sonradan eklenenler sayılır', () => {
    const g = world();
    const vassals = Object.fromEntries(['C01', 'C02', 'C03'].map((id) => [id, { ...g.countries[id], overlordId: 'TUR' }]));
    const old: GameState = { ...g, countries: { ...g.countries, ...vassals }, annexed: { C06: 'TUR' } };
    delete old.victory;
    expect(victoryProgress(old).find((p) => p.path === 'hegemony')!.detail).toBe('İlhak ve uydu 0/3');
    let next = days(old, 1);
    expect(next.victory?.achieved).toBeNull();
    expect(next.victory?.baseVassals).toEqual(['C01', 'C02', 'C03']);
    next = days({ ...next, countries: { ...next.countries, C05: { ...next.countries.C05, overlordId: 'TUR' } } }, 1);
    expect(victoryProgress(next).find((p) => p.path === 'hegemony')!.detail).toBe('İlhak ve uydu 1/3');
  });

  it('kazanıldıktan sonra sayaçlar donar ve durum aynen döner', () => {
    const won = days(withGdp(world(), 'TUR', 2e12), VICTORY_HOLD_DAYS);
    expect(won.victory?.achieved?.path).toBe('economic');
    expect(stepVictory(won)).toBe(won);
  });

  it('günlük adım zafer durumunu taşır; oyuncusuz oyunda zafer yok', () => {
    expect(tick(world()).victory?.baseShare).toBeCloseTo(0.01, 2);
    const spectator = createGame([makeCountry({ id: 'TUR' }), makeCountry({ id: 'GRC' })], null);
    expect(spectator.victory).toBeUndefined();
    expect(tick(spectator).victory).toBeUndefined();
  });

  it('ilerleme: üç yol, 0–1 aralığı; eski kayıtta (victory yok) da çalışır', () => {
    const { victory: _old, ...legacy } = withTreaties(world(), OTHERS.slice(0, 5));
    const progress = victoryProgress(legacy as GameState);
    expect(progress.map((p) => p.path)).toEqual(['economic', 'hegemony', 'peace']);
    for (const p of progress) {
      expect(p.progress).toBeGreaterThanOrEqual(0);
      expect(p.progress).toBeLessThanOrEqual(1);
      expect(p.detail.length).toBeGreaterThan(0);
    }
    expect(progress[2].progress).toBeCloseTo(0.25, 5); // 5/10 ortak → yarım yolun yarısı
  });
});
