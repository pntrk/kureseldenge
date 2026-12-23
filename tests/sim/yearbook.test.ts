import { describe, expect, it } from 'vitest';
import { gradeOf, isNewYear, restoreYearbook, stepYearbook } from '../../src/sim/yearbook';
import { createGame, tick } from '../../src/sim/game';
import { declareWar } from '../../src/sim/military/war';
import type { Country, GameState, YearReport } from '../../src/sim/types';
import { makeCountry } from '../helpers';
import { realStart } from '../realStart';

const tur = realStart('TUR');
const patch = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
/** Dünya değiştirilmiş hâliyle bir sonraki yılbaşına getirilir. */
const newYear = (change: (s: GameState) => GameState, from = tur): GameState => stepYearbook({ ...change(from), day: 365 });
const report = (s: GameState): YearReport => s.yearbook!.reports[0];

describe('yılbaşı', () => {
  it('gerçek takvimdeki 1 Ocak, artık yılda da', () => {
    expect([0, 364, 365, 730, 1095, 1460, 1461].map(isNewYear)).toEqual([true, false, true, true, true, false, true]); // 2028 artık yıl
  });

  it('oyunun ilk günü fotoğraftır; yıl içinde bir şey yapılmaz', () => {
    expect(tur.yearbook).toMatchObject({ reports: [], base: { day: 0 } });
    const mid = { ...tur, day: 200 };
    expect(stepYearbook(mid)).toBe(mid);
    const plain = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' })], 'A');
    expect(plain.yearbook).toBeUndefined();
    expect(stepYearbook({ ...plain, day: 365 }).yearbook).toBeUndefined();
  });
});

describe('rapor', () => {
  it('altı göstergenin başı ve sonu; hiçbir şey değişmediyse not C', () => {
    const r = report(newYear((s) => s));
    expect(r).toMatchObject({ year: 2025, partial: false, grade: 'C', score: 50 });
    expect(r.me.growth).toBe(0);
    expect(r.me.rank).toEqual([r.me.rank[0], r.me.rank[0]]);
    expect(newYear((s) => s).yearbook!.base.day).toBe(365);
  });

  it('büyüme, istikrar, öncelik notu yükseltir; borç, savaş ve bağlanma düşürür', () => {
    const c = tur.countries.TUR;
    const good = report(newYear((s) => ({ ...patch(s, 'TUR', { gdp: c.gdp * 1.06, stability: c.stability + 10 }), priorities: { ...s.priorities!, total: 2 } })));
    expect(good.score).toBeGreaterThanOrEqual(75);
    expect(good.grade).toBe('A');
    expect(good.me.growth).toBeCloseTo(0.06);
    const bad = report(newYear((s) => patch(declareWar({ ...s, truces: {} }, 'TUR', 'ARM'), 'TUR', { gdp: c.gdp * 0.94, stability: c.stability - 10, debt: c.debt + c.gdp * 0.3 })));
    expect(['D', 'E']).toContain(bad.grade);
    const vassal = report(newYear((s) => patch(s, 'TUR', { overlordId: 'RUS' })));
    expect(vassal.score).toBe(50 - 20);
  });

  it('harf sınırları', () => {
    expect([75, 74, 60, 59, 45, 44, 30, 29].map(gradeOf)).toEqual(['A', 'B', 'B', 'C', 'C', 'D', 'D', 'E']);
  });

  it('dünyada: sıra atlayanlar, başlayan ve biten savaşlar, silinen ülkeler, nükleer güçler', () => {
    const s = newYear((w) => {
      let next = declareWar({ ...patch(w, 'VNM', { gdp: w.countries.VNM.gdp * 1.5 }), day: 100, truces: {} }, 'ETH', 'ERI');
      const { 'RUS|UKR': _, ...wars } = next.wars;
      next = { ...next, wars, annexed: { ...next.annexed, DJI: 'ETH' }, nuclear: { ...next.nuclear!, arms: { ...next.nuclear!.arms, IRN: next.nuclear!.arms.PAK } } };
      const { DJI: _d, ...countries } = next.countries;
      return { ...next, countries };
    });
    const { world } = report(s);
    expect(world).toContainEqual({ kind: 'rise', id: 'VNM', by: expect.any(Number) });
    expect(world).toContainEqual({ kind: 'warBegan', id: 'ETH', other: 'ERI' });
    expect(world).toContainEqual({ kind: 'warEnded', id: 'RUS', other: 'UKR' });
    expect(world).toContainEqual({ kind: 'annexed', id: 'ETH', other: 'DJI' });
    expect(world).toContainEqual({ kind: 'nuclear', id: 'IRN' });
    expect(world.length).toBeLessThanOrEqual(6);
  });

  it('oyuncunun ülkesi yoksa rapor çıkmaz; borçsuz ve sıfır ekonomili ülkede sayı bozulmaz', () => {
    const { TUR: _, ...countries } = tur.countries;
    expect(stepYearbook({ ...tur, countries, day: 365 }).yearbook!.reports).toEqual([]);
    const r = report(newYear((s) => patch(s, 'TUR', { debt: 0, gdp: 0 })));
    expect(JSON.stringify(r)).not.toMatch(/null|NaN/);
  });
});

describe('kayıt', () => {
  it('en çok on rapor; oyun akışında rastgelelik değişmez; yükleme aynı sonucu verir', () => {
    let s: GameState = tur;
    for (const day of [365, 730, 1095, 1461, 1826, 2191, 2556, 2922, 3287, 3652, 4017, 4383]) s = stepYearbook({ ...s, day });
    expect(s.yearbook!.reports).toHaveLength(10);
    expect(s.yearbook!.reports[0].year).toBe(2036);
    expect(s.rng).toBe(tur.rng);
    expect(restoreYearbook(JSON.parse(JSON.stringify(s.yearbook)), s)).toEqual(s.yearbook);
  });

  it('eski kayıtta fotoğraf o gün çekilir, ilk rapor kısmidir', () => {
    const { yearbook: _, ...old } = { ...tur, day: 200 };
    expect(restoreYearbook(undefined, old as GameState)).toBeUndefined();
    const first = stepYearbook(old as GameState);
    expect(first.yearbook!.base.day).toBe(200);
    expect(report(stepYearbook({ ...first, day: 365 })).partial).toBe(true);
    expect(tick(old as GameState).yearbook!.base.day).toBe(201);
  });

  it('bozuk kayıt atılır', () => {
    expect(restoreYearbook({ base: { day: 'x' }, reports: [] }, tur)).toBeUndefined();
    expect(restoreYearbook({ base: tur.yearbook!.base, reports: [null, { year: 'a' }] }, tur)!.reports).toEqual([]);
  });
});
