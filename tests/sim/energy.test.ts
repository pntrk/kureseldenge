import { describe, expect, it } from 'vitest';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { energyTarget, resourceGrowth, stepEnergy } from '../../src/sim/energy';
import { createGame } from '../../src/sim/game';
import { declareWar } from '../../src/sim/military/war';
import type { GameState, War } from '../../src/sim/types';
import { makeCountry } from '../helpers';

const oil = (id: string, extra = {}) => makeCountry({ id, exports: ['oil'], ...extra });
const war = (a: string, b: string): War => ({ attacker: a, defender: b, since: 0, control: 0, kind: 'land', attackerStance: 'balanced', defenderStance: 'defense', attackerCasualties: 0, defenderCasualties: 0 });
const withWars = (g: GameState, n: number): GameState => {
  const wars: Record<string, War> = {};
  for (let i = 0; i < n; i++) wars[`O${i}|X${i}`] = war(`O${i}`, `X${i}`);
  return { ...g, wars };
};

describe('dünya enerji fiyatı', () => {
  const world = () => {
    const cs = [];
    for (let i = 0; i < 6; i++) cs.push(oil(`O${i}`), makeCountry({ id: `X${i}` }));
    return createGame(cs, null);
  };

  it('hedef fiyat savaş, yaptırım ve şokla yükselir', () => {
    const g = world();
    expect(energyTarget(g)).toBeCloseTo(1);
    expect(energyTarget(withWars(g, 1))).toBeCloseTo(1.08);
    expect(energyTarget(withWars(g, 6))).toBeCloseTo(1.4);
    expect(energyTarget(imposeSanction(g, 'X1', 'O1'))).toBeCloseTo(1.04);
    expect(energyTarget({ ...g, energyShock: 0.2 })).toBeCloseTo(1.2);
    // enerji ihracatçısı olmayanların savaşı fiyatı etkilemez
    expect(energyTarget(declareWar(g, 'X1', 'X2'))).toBeCloseTo(1);
  });

  it('fiyat hedefe %2 yaklaşır ve sınırlar içinde kalır', () => {
    const g = { ...world(), energyShock: 0.5 };
    expect(stepEnergy(g).energyPrice).toBeCloseTo(1 + 0.02 * 0.5 * 0.99, 4);
    expect(stepEnergy({ ...g, energyPrice: 2.5, energyShock: 5 }).energyPrice).toBe(2.5);
    expect(stepEnergy({ ...g, energyPrice: 0.5, energyShock: -5 }).energyPrice).toBe(0.5);
  });

  it("şok sönümlenir ve fiyat 1'e döner", () => {
    let g: GameState = { ...world(), energyPrice: 2, energyShock: 1 };
    for (let i = 0; i < 3000; i++) g = stepEnergy(g);
    expect(Math.abs(g.energyPrice - 1)).toBeLessThan(0.02);
    expect(Math.abs(g.energyShock)).toBeLessThan(0.01);
  });
});

describe('kaynak etkileri', () => {
  const g = (price: number, extra: Partial<GameState> = {}) => ({
    ...createGame([oil('SAU'), makeCountry({ id: 'DEU', exports: ['industry'] }), makeCountry({ id: 'TUR', exports: ['tourism'], stability: 70 }), makeCountry({ id: 'GRC', exports: ['tourism'], stability: 50 })], null),
    energyPrice: price,
    ...extra,
  });

  it('ihracatçı yüksek fiyattan kazanır, ithalatçı kaybeder', () => {
    expect(resourceGrowth(g(1.5), 'SAU')).toContainEqual({ label: 'Enerji fiyatı', amount: expect.closeTo(0.02) });
    expect(resourceGrowth(g(1.5), 'DEU')).toContainEqual({ label: 'Enerji fiyatı', amount: expect.closeTo(-0.0075) });
    expect(resourceGrowth(g(0.5), 'SAU')).toContainEqual({ label: 'Enerji fiyatı', amount: expect.closeTo(-0.02) });
    expect(resourceGrowth(g(1), 'SAU').some((r) => r.label === 'Enerji fiyatı')).toBe(false);
  });

  it('turizm istikrar ve barışa bağlıdır', () => {
    expect(resourceGrowth(g(1), 'TUR')).toContainEqual({ label: 'Turizm', amount: 0.005 });
    expect(resourceGrowth(g(1), 'GRC').some((r) => r.label === 'Turizm')).toBe(false);
    const atWar = g(1, { wars: { 'GRC|TUR': war('GRC', 'TUR') } });
    expect(resourceGrowth(atWar, 'TUR')).toContainEqual({ label: 'Turizm', amount: -0.015 });
  });
});
