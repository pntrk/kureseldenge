import { describe, expect, it } from 'vitest';
import { ELECTIONS_2025 } from '../../src/data/elections2025';
import { ambitionOf } from '../../src/sim/ambition/engine';
import { adjustRelation, getRelation } from '../../src/sim/diplomacy/relations';
import { electionShare, holdsElections, POSTPONE_DAYS, SWING, termOf } from '../../src/sim/elections/engine';
import { createGame, tick } from '../../src/sim/game';
import { electionPeriod } from '../../src/sim/identity';
import { personalityOf } from '../../src/sim/personality';
import { stepPolitics } from '../../src/sim/politics';
import type { Country, GameState } from '../../src/sim/types';
import { stepYearbook } from '../../src/sim/yearbook';
import { formatDate } from '../../src/ui/format';
import { makeCountry } from '../helpers';
import { countries, realStart } from '../realStart';

const patch = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
const world = realStart('TUR');
/** Bugün seçime giden ülke, verilen destekle. */
const poll = (s: GameState, id: string, support: number): GameState => patch(s, id, { nextElection: s.day, support });

describe('seçim takvimi', () => {
  it('gerçek dünyada sıradaki seçim bilinen günündedir', () => {
    const day = (id: string) => formatDate(world.countries[id].nextElection!);
    expect(day('USA')).toBe('7 Kasım 2028');
    expect(day('DEU')).toBe('23 Şubat 2025');
    expect(day('TUR')).toBe('7 Mayıs 2028');
    expect(world.countries.CHN.nextElection).toBeNull();
  });

  it('tablodaki her ülke vardır, seçimlidir ve günü bir dönem içindedir', () => {
    const known = new Set(countries.map((c: { id: string }) => c.id));
    for (const [id, { day, every }] of Object.entries(ELECTIONS_2025)) {
      expect(known.has(id), id).toBe(true);
      expect(electionPeriod(world.countries[id].regime), id).not.toBeNull();
      expect(day, id).toBeGreaterThan(0);
      expect(day, id).toBeLessThanOrEqual(every);
    }
    expect(Object.keys(ELECTIONS_2025).length).toBeGreaterThan(90);
  });

  it('sonraki seçim ülkenin kendi görev süresinden sonradır', () => {
    const s = stepPolitics(poll(world, 'AUS', 90));
    expect(s.countries.AUS.nextElection).toBe(world.day + termOf(s, 'AUS'));
    expect(termOf(s, 'AUS')).toBe(1096);
    expect(termOf(s, 'PHL')).toBe(2192);
    expect(termOf(s, 'TON')).toBe(electionPeriod(world.countries.TON.regime));
  });

  it('kendi toprağında savunan ülkede seçim ertelenir, barışta yapılır', () => {
    expect(holdsElections(world, 'UKR')).toBe(false);
    const s = stepPolitics(poll(world, 'UKR', 20));
    expect(s.countries.UKR.nextElection).toBe(world.day + POSTPONE_DAYS);
    expect(s.countries.UKR.govSince).toBe(world.countries.UKR.govSince);
    const peace = stepPolitics({ ...poll(world, 'UKR', 20), wars: {} });
    expect(peace.countries.UKR.govSince).toBe(world.day);
  });
});

describe('sonuç ve iktidar değişimi', () => {
  it('oy, desteğin ± 5 yakınındadır; aynı gün aynı sonuç, ülkeler arasında dağılır', () => {
    const swings = Object.values(world.countries).filter((c) => c.nextElection !== null).map((c) => electionShare(world, c.id) - c.support);
    expect(Math.max(...swings)).toBeLessThanOrEqual(SWING);
    expect(Math.min(...swings)).toBeGreaterThanOrEqual(-SWING);
    expect(Math.max(...swings) - Math.min(...swings)).toBeGreaterThan(SWING * 1.5);
    expect(electionShare(world, 'DEU')).toBe(electionShare({ ...world }, 'DEU'));
    const plain = createGame([makeCountry({ id: 'A', regime: 'democracy', support: 50 })], 'A');
    expect(electionShare(plain, 'A')).toBe(50);
  });

  it('yapay zekâda iktidar değişince tutum değişir, hedef bırakılır, oyuncuyla ilişki sıfıra yaklaşır', () => {
    let s = poll(adjustRelation(world, 'TUR', 'DEU', 200), 'DEU', 20);
    s = { ...s, ambitions: { active: { DEU: { kind: 'circle', target: null, since: 0, base: 1 } }, rest: {} } };
    const next = stepPolitics(s);
    expect(personalityOf(next, 'DEU')).not.toBe(personalityOf(s, 'DEU'));
    expect(ambitionOf(next, 'DEU')).toBeNull();
    expect(getRelation(next, 'TUR', 'DEU')).toBeCloseTo(getRelation(s, 'TUR', 'DEU') * 0.85, 5);
    expect(getRelation(next, 'FRA', 'DEU')).toBe(getRelation(s, 'FRA', 'DEU'));
    expect(next.elections!.past[0]).toMatchObject({ id: 'DEU', day: s.day, won: false, needed: 45, temper: personalityOf(next, 'DEU') });
    expect(next.rng).toBe(s.rng);
  });

  it('iktidar kazanınca tutum, hedef ve ilişki kalır; oyuncunun kaybında tutum verilmez', () => {
    const won = stepPolitics(poll(world, 'DEU', 80));
    expect(won.personalities).toBe(world.personalities);
    expect(won.relations).toBe(world.relations);
    expect(won.elections!.past[0]).toMatchObject({ id: 'DEU', won: true });
    const lost = stepPolitics(poll(world, 'TUR', 10));
    expect(lost.elections!.past[0]).toMatchObject({ id: 'TUR', won: false, needed: 40 });
    expect(lost.personalities!.TUR).toBeUndefined();
    expect(lost.countries.TUR.support).toBe(55);
  });

  it('kaydedilen sonuçlar oyuncuyu ilgilendirenlerdir: kendisi, komşu, müttefik, ilk on ekonomi', () => {
    const past = (id: string) => stepPolitics(poll(world, id, 20)).elections?.past.length ?? 0;
    expect(past('USA')).toBe(1);
    expect(past('GRC')).toBe(1);
    expect(past('TON')).toBe(0);
  });

  it('tutumsuz ya da oyuncusuz dünyada bugünkü gibidir', () => {
    const plain = createGame([makeCountry({ id: 'A', regime: 'democracy' }), makeCountry({ id: 'B', regime: 'democracy' })], 'A');
    const s = stepPolitics(poll(plain, 'B', 20));
    expect(s.elections).toBeUndefined();
    expect(s.countries.B.nextElection).toBe(plain.day + 1460);
    const empty = realStart(null);
    expect(stepPolitics(poll(empty, 'USA', 10)).elections).toBeUndefined();
  });

  it('yılın raporunda büyük ekonomideki iktidar değişimi yazar', () => {
    const s = stepPolitics(poll({ ...world, day: 300 }, 'USA', 10));
    const [report] = stepYearbook({ ...s, day: 365 }).yearbook!.reports;
    expect(report.world).toContainEqual({ kind: 'government', id: 'USA' });
  });

  it('oyun akarken ilk aylardaki gerçek seçimler yapılır', () => {
    let s = world;
    for (let d = 0; d < 60; d++) s = tick(s);
    expect(s.elections!.past.some((r) => r.id === 'DEU')).toBe(true);
    expect(s.countries.DEU.nextElection).toBeGreaterThan(1000);
  });
});
