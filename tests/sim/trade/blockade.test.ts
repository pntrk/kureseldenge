import { describe, expect, it } from 'vitest';
import { annex } from '../../../src/sim/military/combat';
import { tradeGrowth } from '../../../src/sim/trade/effects';
import { needCut, stepTrade, substitution } from '../../../src/sim/trade/flow';
import { GOOD_IDS } from '../../../src/sim/trade/goods';
import { blockadeBlock, blockadeRatio, seaPower, setBlockade, stepStraits } from '../../../src/sim/trade/straits';
import type { GameState } from '../../../src/sim/types';
import { realWorld } from '../../realWorld';
import { seal, setSupply, war } from './world';

const g = realWorld();
const day = (s: GameState): GameState => stepTrade(stepStraits({ ...s, day: s.day + 1 }));
const ships = (s: GameState, id: string, navy: number): GameState => ({
  ...s,
  countries: { ...s.countries, [id]: { ...s.countries[id], forces: { ...s.countries[id].forces, navy } } },
});
/** Donanma gücü `power` olacak kadar gemi verir. */
const withPower = (s: GameState, id: string, power: number): GameState => ships(s, id, Math.round((1000 * power) / seaPower(ships(s, id, 1000), id)));
const UNIT = 200_000;

describe('abluka', () => {
  const base = withPower(war(g, 'USA', 'ROU'), 'ROU', UNIT);

  it('oran 2 iken kurulur, deniz ticaretini keser; 1,5 altına inince kalkar', () => {
    const s = day(setBlockade(withPower(base, 'USA', 2.1 * UNIT), 'USA', 'ROU', true));
    expect(s.trade!.blockades).toEqual({ 'USA>ROU': { by: 'USA', target: 'ROU', since: base.day } });
    const { shares, blocked } = s.trade!.supply.ROU.energy;
    const sea = Object.keys(shares).filter((id) => blocked.includes(id));
    expect(sea.length).toBeGreaterThan(0);
    expect(blocked).not.toContain('HUN');
    expect(needCut(s, 'ROU', 'energy')).toBeGreaterThan(0);
    const weaker = day(withPower(s, 'USA', 1.6 * UNIT));
    expect(weaker.trade!.blockades).toHaveProperty('USA>ROU');
    const broken = day(withPower(s, 'USA', 1.4 * UNIT));
    expect(broken.trade!.blockades).toEqual({});
    expect(needCut(broken, 'ROU', 'energy')).toBe(needCut(day(base), 'ROU', 'energy'));
  });

  it('kurmak savaş, iki kıyı, beş gemi ve iki kat güç ister', () => {
    const strong = withPower(base, 'USA', 3 * UNIT);
    expect(blockadeBlock(strong, 'USA', 'ROU')).toBeNull();
    expect(blockadeBlock(strong, 'USA', 'BGR')).toBe('Savaşta değilsiniz');
    expect(blockadeBlock(war(strong, 'USA', 'HUN'), 'USA', 'HUN')).toBe('Hedefin kıyısı yok');
    expect(blockadeBlock(war(strong, 'HUN', 'ROU'), 'HUN', 'ROU')).toBe('Kıyın yok');
    expect(blockadeBlock(ships(strong, 'USA', 4), 'USA', 'ROU')).toBe('En az 5 savaş gemisi gerekir');
    expect(blockadeBlock(withPower(base, 'USA', 1.4 * UNIT), 'USA', 'ROU')).toBe('Donanman yetersiz (×1,4 · gereken ×2)');
    const on = setBlockade(strong, 'USA', 'ROU', true);
    expect(blockadeBlock(on, 'USA', 'ROU')).toBe('Abluka sürüyor');
    const weak = withPower(base, 'USA', 1.4 * UNIT);
    expect(setBlockade(weak, 'USA', 'ROU', true)).toBe(weak);
    expect(setBlockade(on, 'USA', 'ROU', false).trade!.blockades).toEqual({});
    expect(setBlockade(strong, 'USA', 'ROU', false)).toBe(strong);
  });

  it('donanma gücü ablukalar arasında bölünür; fazlası kurulamaz', () => {
    const targets = ['ROU', 'BGR', 'GEO'];
    let s: GameState = withPower(g, 'USA', 4.01 * UNIT);
    for (const id of targets) s = withPower(war(s, 'USA', id), id, UNIT);
    s = setBlockade(setBlockade(s, 'USA', 'ROU', true), 'USA', 'BGR', true);
    expect(Object.keys(s.trade!.blockades!)).toEqual(['USA>ROU', 'USA>BGR']);
    expect(blockadeRatio(s, 'USA', 'ROU')).toBeCloseTo(2, 1);
    expect(blockadeBlock(s, 'USA', 'GEO')).toBe('Donanman yetersiz (×1,3 · gereken ×2)');
  });

  it('gücü yetmeyince önce en zor tutulan abluka kalkar, kalanlar güçlenir', () => {
    let s: GameState = withPower(g, 'USA', 3 * UNIT);
    s = withPower(withPower(war(war(s, 'USA', 'ROU'), 'USA', 'BGR'), 'ROU', UNIT), 'BGR', 1.2 * UNIT);
    s = day(seal(seal(s, 'USA', 'ROU'), 'USA', 'BGR'));
    expect(Object.keys(s.trade!.blockades!)).toEqual(['USA>ROU']); // ROU ×1,5, BGR ×1,25 → yalnız BGR kalkar
    expect(blockadeRatio(s, 'USA', 'ROU')).toBeCloseTo(3, 1);
  });

  it('savaş bitince ve taraflardan biri ilhak edilince kalkar', () => {
    const on = day(setBlockade(withPower(base, 'USA', 3 * UNIT), 'USA', 'ROU', true));
    expect(day({ ...on, wars: {} }).trade!.blockades).toEqual({});
    expect(annex(on, 'HUN', 'ROU').trade!.blockades).toEqual({});
    expect(annex(on, 'CHN', 'USA').trade!.blockades).toEqual({});
    expect(annex(on, 'CHN', 'KAZ').trade!.blockades).toEqual(on.trade!.blockades);
  });

  it('oyuncunun kurduğu ve ona kurulan abluka günlüğe yazılır', () => {
    const player: GameState = { ...withPower(base, 'USA', 3 * UNIT), playerId: 'ROU' };
    const on = setBlockade(player, 'USA', 'ROU', true);
    expect(on.log.at(-1)!.text).toBe(`${g.countries.USA.name} sana deniz ablukası kurdu`);
    expect(day({ ...on, wars: {} }).log.at(-1)!.text).toBe(`${g.countries.USA.name} → ${g.countries.ROU.name}: abluka kalktı`);
    expect(setBlockade({ ...player, playerId: 'USA' }, 'USA', 'ROU', true).log.at(-1)!.text).toBe(`${g.countries.ROU.name} kıyılarını ablukaya aldın`);
  });
});

it('ada ülkesinin ablukası değerleri sınırda tutar; çip akışı sürer', () => {
  let s = setSupply(withPower(withPower(war({ ...g, playerId: 'JPN' }, 'USA', 'JPN'), 'JPN', UNIT), 'USA', 3 * UNIT), 'JPN', { energy: { stock: 0 }, food: { stock: 0 }, industry: { stock: 0 } });
  s = setBlockade(s, 'USA', 'JPN', true);
  for (let i = 0; i < 40; i++) s = day(s);
  for (const good of GOOD_IDS) {
    const supply = s.trade!.supply.JPN[good];
    for (const v of [supply.self, supply.cut, supply.adapt, substitution(supply), needCut(s, 'JPN', good), ...Object.values(supply.shares)]) {
      expect(Number.isFinite(v) && v >= 0 && v <= 1, `${good}: ${v}`).toBe(true);
    }
    if (good !== 'chips') expect(supply.cut).toBe(1);
  }
  expect(substitution(s.trade!.supply.JPN.energy)).toBe(0);
  expect(s.trade!.supply.JPN.chips.cut).toBeLessThan(1);
  const growth = tradeGrowth(s, 'JPN').reduce((sum, r) => sum + r.amount, 0);
  expect(growth).toBeLessThan(-0.03);
  expect(growth).toBeGreaterThanOrEqual(-0.06 - 1e-9);
});
