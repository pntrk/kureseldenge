import { describe, expect, it } from 'vitest';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { energyTarget, resourceGrowth, stepEnergy } from '../../src/sim/energy';
import { createGame } from '../../src/sim/game';
import { declareWar } from '../../src/sim/military/war';
import type { GameState, War } from '../../src/sim/types';
import { makeCountry } from '../helpers';
import { close, tradeWorld } from './trade/world';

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

describe('geçitler ve enerji fiyatı', () => {
  const g = tradeWorld();
  const shut = close(close(g, 'hormuz', 'IRN'), 'hormuz', 'OMN');

  it('tam kapalı geçit fiyatı bir kez yükseltir; iki kıyıdaş birden kapatsa da', () => {
    const base = energyTarget(g);
    expect(energyTarget(shut) - base).toBeCloseTo(0.5, 9);
    const { 'hormuz:OMN': oman } = shut.trade!.closures!;
    expect(energyTarget({ ...shut, trade: { ...shut.trade!, closures: { 'hormuz:OMN': oman } } }) - base).toBeCloseTo(0.5, 9);
    expect(energyTarget({ ...shut, trade: { ...shut.trade!, closures: {} } })).toBe(base);
    expect(energyTarget(close(shut, 'suez', 'EGY')) - base).toBeCloseTo(0.6, 9);
    expect(energyTarget(close(g, 'hormuz', 'IRN', { TUR: 'war' }))).toBe(base);
  });

  it('satamadığı kadarı ihracatçıya fiyat kazancı getirmez; düşük fiyatta fark yapmaz', () => {
    const seller: GameState = {
      ...g,
      countries: { ...g.countries, IRQ: { ...g.countries.IRQ, exports: ['oil'] } },
      trade: { ...g.trade!, losses: { IRQ: { energy: { lost: 0.6, adapt: 0 } } } },
    };
    expect(resourceGrowth({ ...seller, energyPrice: 1.5 }, 'IRQ')[0]).toEqual({ label: 'Enerji fiyatı', amount: expect.closeTo(0.04 * 0.5 * 0.4, 9) });
    expect(resourceGrowth({ ...seller, energyPrice: 0.8 }, 'IRQ')[0].amount).toBeCloseTo(0.04 * -0.2, 9);
  });
});
