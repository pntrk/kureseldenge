import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/sim/events/catalog';
import { createGame } from '../../src/sim/game';
import { stepPolitics, supportStability, supportTarget } from '../../src/sim/politics';
import type { Country, GameState, War } from '../../src/sim/types';
import { makeCountry } from '../helpers';

const war = (a: string, b: string, since: number): War => ({ attacker: a, defender: b, since, control: 0, kind: 'land', attackerStance: 'balanced', defenderStance: 'defense', attackerCasualties: 0, defenderCasualties: 0 });
const solo = (over: Partial<Country> = {}, day = 0): GameState => ({
  ...createGame([makeCountry({ id: 'A', unemployment: 6, taxRate: 0.25, stability: 50, regime: 'democracy', nextElection: 5000, govSince: day, ...over }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' }), makeCountry({ id: 'D' })], 'A'),
  day,
});

describe('halk desteği', () => {
  it('destek hedefi işsizlik, vergi, istikrar ve savaşa bağlıdır', () => {
    expect(supportTarget(solo(), 'A')).toBeCloseTo(55);
    expect(supportTarget(solo({ unemployment: 10 }), 'A')).toBeCloseTo(49);
    expect(supportTarget(solo({ taxRate: 0.4 }), 'A')).toBeCloseTo(49);
    expect(supportTarget(solo({ stability: 70 }), 'A')).toBeCloseTo(61);
    expect(supportTarget({ ...solo({}, 30), wars: { 'A|B': war('A', 'B', 0) } }, 'A')).toBeCloseTo(60);
    expect(supportTarget({ ...solo({}, 200), wars: { 'A|B': war('A', 'B', 0) } }, 'A')).toBeCloseTo(47);
    const three = { 'A|B': war('A', 'B', 0), 'A|C': war('C', 'A', 0), 'A|D': war('A', 'D', 0) };
    expect(supportTarget({ ...solo({}, 400), wars: three }, 'A')).toBeCloseTo(35);
  });

  it('iktidar yıpranması: demokraside yılda −2,5, en fazla −20; otoriterde yok', () => {
    expect(supportTarget(solo({ govSince: 0 }, 730), 'A')).toBeCloseTo(50);
    expect(supportTarget(solo({ govSince: 0 }, 365 * 12), 'A')).toBeCloseTo(35);
    expect(supportTarget(solo({ govSince: 0, regime: 'authoritarian' }, 730), 'A')).toBeCloseTo(55);
  });

  it('iktidar değişince yıpranma sıfırlanır, kazanınca sürer', () => {
    const lost = stepPolitics(solo({ support: 30, govSince: 0, nextElection: 1460 }, 1460)).countries.A;
    expect(lost.govSince).toBe(1460);
    const won = stepPolitics(solo({ support: 60, govSince: 0, nextElection: 1460 }, 1460)).countries.A;
    expect(won.govSince).toBe(0);
  });

  it('destek hedefe %1 yaklaşır ve 0–100 içinde kalır', () => {
    expect(stepPolitics(solo({ support: 75 })).countries.A.support).toBeCloseTo(75 + 0.01 * (55 - 75));
    expect(stepPolitics(solo({ support: 100, stability: 100, unemployment: 0 })).countries.A.support).toBeLessThanOrEqual(100);
  });

  it('istikrar nedeni: otoriter rejimde düşük destek iki kat acıtır', () => {
    expect(supportStability(makeCountry({ support: 70 }))).toEqual([{ label: 'Halk desteği', amount: expect.closeTo(0.1) }]);
    expect(supportStability(makeCountry({ support: 30, regime: 'democracy' }))[0].amount).toBeCloseTo(-0.1);
    expect(supportStability(makeCountry({ support: 30, regime: 'authoritarian' }))[0].amount).toBeCloseTo(-0.2);
    expect(supportStability(makeCountry({ support: 70, regime: 'authoritarian' }))[0].amount).toBeCloseTo(0.1);
  });
});

describe('seçimler', () => {
  it('seçimi kazanan iktidar: istikrar +5, destek +5, sonraki seçim 4 yıl sonra', () => {
    const g = solo({ support: 50, stability: 60, nextElection: 100 }, 100);
    const a = stepPolitics(g).countries.A;
    expect(a.stability).toBeCloseTo(65);
    expect(a.support).toBeGreaterThan(54.5);
    expect(a.nextElection).toBe(100 + 1460);
  });

  it('seçimi kaybeden oyuncunun politikaları varsayılana yaklaşır ve günlüğe yazılır', () => {
    const g = solo({ support: 40, stability: 60, taxRate: 0.45, spending: { health: 0.1, education: 0.05, infrastructure: 0.04, military: 0.08 }, nextElection: 100 }, 100);
    const n = stepPolitics(g);
    const a = n.countries.A;
    expect(a.taxRate).toBeCloseTo(0.35);
    expect(a.spending.military).toBeCloseTo(0.072);
    expect(a.spending.health).toBeCloseTo(0.08);
    expect(a.stability).toBeCloseTo(52);
    expect(a.support).toBe(55);
    expect(n.log.at(-1)!.text).toContain('Seçim');
  });

  it('hibrit rejimde eşik 35, otoriterde seçim yok', () => {
    const hybrid = stepPolitics(solo({ regime: 'hybrid', support: 38, stability: 60, nextElection: 10 }, 10)).countries.A;
    expect(hybrid.stability).toBeCloseTo(65);
    expect(hybrid.nextElection).toBe(10 + 1825);
    const auth = stepPolitics(solo({ regime: 'authoritarian', support: 10, stability: 60 }, 10)).countries.A;
    expect(auth.nextElection).toBeNull();
    expect(auth.stability).toBe(60);
  });

  it('geçmişte kalan seçim tarihi bir kez işlenir', () => {
    const g = solo({ support: 50, stability: 60, nextElection: 100 }, 600);
    const once = stepPolitics(g);
    expect(once.countries.A.nextElection).toBeGreaterThan(600);
    const twice = stepPolitics({ ...once, day: 601 });
    expect(twice.countries.A.stability).toBeCloseTo(once.countries.A.stability);
  });

  it('otoriter rejimde düşük destekte darbe uygun olur', () => {
    expect(EVENTS.coup.eligible(solo({ regime: 'authoritarian', support: 25, stability: 60 }), 'A')).toBe(true);
    expect(EVENTS.coup.eligible(solo({ regime: 'democracy', support: 25, stability: 60 }), 'A')).toBe(false);
  });
});
