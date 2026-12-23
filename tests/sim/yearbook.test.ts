import { describe, expect, it } from 'vitest';
import { gradeOf, isNewYear, readReport, restoreYearbook, stepYearbook, unreadReport } from '../../src/sim/yearbook';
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

describe('savaşın hesabı', () => {
  const at = (s: GameState, day: number, change: (g: GameState) => GameState = (g) => g) => stepYearbook(change({ ...s, day }));
  const fight = (day: number, a = 'TUR', b = 'GRC') => at(tur, day, (g) => declareWar({ ...g, truces: {}, treaties: {}, blocs: {}, guarantees: {} }, a, b));
  const peace = (key: string, change: (g: GameState) => GameState = (g) => g) => (g: GameState): GameState => {
    const { [key]: _, ...wars } = g.wars;
    return change({ ...g, wars });
  };

  it('silahsızlandırılma da yenilgidir; tazminat öderken ikinci yenilgi de sayılır', () => {
    const lost = at(fight(60), 200, peace('GRC|TUR', (g) => patch(g, 'TUR', { demilitarizedUntil: 200 + 1825 })));
    const r = report(at(lost, 365));
    expect(r.me).toMatchObject({ lost: true, won: 0, atWar: false });
    const owing = (g: GameState, day: number, to: string) => ({ ...g, reparations: [...g.reparations, { id: `x${day}`, payer: 'TUR', receiver: to, share: 0.05, untilDay: day + 1095 }] });
    let s = at(fight(60), 200, peace('GRC|TUR', (g) => owing(g, 200, 'GRC')));
    s = at(s, 365);
    expect(report(s).me.lost).toBe(true);
    s = at(s, 400, (g) => declareWar({ ...g, truces: {}, treaties: {} }, 'TUR', 'ARM'));
    s = at(s, 500, peace('ARM|TUR', (g) => owing(g, 500, 'ARM')));
    expect(report(at(s, 730)).me.lost).toBe(true);
    expect(report(at(at(s, 730), 1095)).me.lost).toBe(false);
  });

  it('kazanılan savaş notu yükseltir; beyaz barış ne kazançtır ne kayıp', () => {
    const none = report(at(fight(60), 365, peace('GRC|TUR')));
    expect(none.me).toMatchObject({ lost: false, won: 0 });
    const wins: ((g: GameState) => GameState)[] = [
      (g) => ({ ...g, reparations: [{ id: 'x', payer: 'GRC', receiver: 'TUR', share: 0.05, untilDay: 199 + 1095 }] }),
      (g) => patch(g, 'GRC', { overlordId: 'TUR' }),
      (g) => patch(g, 'GRC', { demilitarizedUntil: 200 + 1825 }),
      (g) => {
        const { GRC: _, ...countries } = g.countries;
        return { ...g, countries, annexed: { ...g.annexed, GRC: 'TUR' } };
      },
    ];
    for (const win of wins) {
      const r = report(at(at(fight(60), 200, peace('GRC|TUR', win)), 365));
      expect(r.me.won).toBe(1);
      expect(r.score).toBeGreaterThanOrEqual(none.score + 15);
    }
  });

  it('oyunu kazandıran yıl en az A alır', () => {
    const r = report(at(fight(60), 365, (g) => ({ ...patch(g, 'TUR', { stability: 10 }), victory: { ...g.victory!, achieved: { path: 'hegemony', day: 201 } } })));
    expect(r.me.victory).toBe(true);
    expect(r.grade).toBe('A');
    const later = report(at(at(tur, 365), 730, (g) => ({ ...g, victory: { ...g.victory!, achieved: { path: 'hegemony', day: 201 } } })));
    expect(later.me.victory).toBe(false);
  });

  it('aynı yıl başlayıp biten savaş da yazılır; oyuncununki önce gelir, taraf sırası değişmez', () => {
    let s = at(tur, 50, (g) => {
      let n: GameState = { ...g, truces: {}, treaties: {}, guarantees: {} };
      for (const [a, b] of [['ISR', 'IRN'], ['CHN', 'IND'], ['BRA', 'ARG'], ['GRC', 'TUR']]) n = declareWar(n, a, b);
      return n;
    });
    s = at(s, 120, peace('CHN|IND'));
    const { world } = report(at(s, 365));
    expect(world[0]).toEqual({ kind: 'warBegan', id: 'GRC', other: 'TUR' });
    expect(world).toContainEqual({ kind: 'warFought', id: 'CHN', other: 'IND' });
    const next = report(at(at(at(s, 365), 400, peace('GRC|TUR')), 730));
    expect(next.world[0]).toEqual({ kind: 'warEnded', id: 'GRC', other: 'TUR' });
  });

  it('müttefik olarak girilen savaşlar satır kaplamaz: asıl savaş yazılır', () => {
    let s = at(tur, 50, (g) => declareWar({ ...g, truces: {}, treaties: {}, blocs: {}, guarantees: {} }, 'GRC', 'TUR'));
    s = at(s, 51, (g) => ({ ...g, wars: { ...g.wars, 'TUR|USA': { ...g.wars['GRC|TUR'], attacker: 'USA', defender: 'TUR', allyOf: 'GRC' } } }));
    expect(report(at(s, 365)).world.filter((e) => e.kind === 'warBegan')).toEqual([{ kind: 'warBegan', id: 'GRC', other: 'TUR' }]);
  });

  it('ilhaklar silinen ekonominin büyüklüğüne göre sıralanır; ilhak eden dünya büyümesine katılmaz', () => {
    const s = newYear((g) => {
      const { GRC, ARM, GEO, ...countries } = g.countries;
      void ARM, void GEO;
      return { ...g, countries: { ...countries, TUR: { ...countries.TUR, gdp: countries.TUR.gdp + GRC.gdp } }, annexed: { ...g.annexed, GRC: 'TUR', ARM: 'TUR', GEO: 'TUR' } };
    });
    const gone = report(s).world.flatMap((e) => (e.kind === 'annexed' ? [e.other] : []));
    expect(gone[0]).toBe('GRC');
    expect(report(s).me.worldGrowth).toBe(0);
  });

  it('kutudaki sayı ekrandakiyle aynı yuvarlanır', () => {
    const r = report(newYear((g) => patch(g, 'TUR', { stability: 57.4999, support: 43.4501, debt: g.countries.TUR.gdp * 0.434501 })));
    expect([r.me.stability[1], r.me.support[1], r.me.debt[1] * 100].map(Math.round)).toEqual([57, 43, 43]);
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

  it('okunmamış rapor yüklemeden sonra da okunmamıştır; okununca bir daha gelmez', () => {
    const s = stepYearbook({ ...tur, day: 365 });
    expect(unreadReport(tur)).toBeNull();
    const loaded = { ...s, yearbook: restoreYearbook(JSON.parse(JSON.stringify(s.yearbook)), s) };
    expect(unreadReport(loaded)?.year).toBe(2025);
    const read = readReport(loaded);
    expect(unreadReport(read)).toBeNull();
    expect(readReport(read)).toBe(read);
    expect(restoreYearbook(JSON.parse(JSON.stringify(read.yearbook)), read)!.read).toBe(2025);
    expect(unreadReport(stepYearbook({ ...read, day: 730 }))?.year).toBe(2026);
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
    expect(restoreYearbook({ base: tur.yearbook!.base, wars: [null], reports: [null, { year: 'a' }] }, tur)!.reports).toEqual([]);
  });
});
