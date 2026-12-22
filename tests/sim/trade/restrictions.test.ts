import { describe, expect, it } from 'vitest';
import { capitalCostFor } from '../../../src/sim/diplomacy/geopolitics';
import { getRelation, treatyKey } from '../../../src/sim/diplomacy/relations';
import { stepTrade } from '../../../src/sim/trade/flow';
import { liftRestriction, restrictExport, restrictionBlock } from '../../../src/sim/trade/restrictions';
import type { GameState } from '../../../src/sim/types';
import { sanction, setSupply, tradeWorld, war } from './world';

const day = (s: GameState): GameState => stepTrade({ ...s, day: s.day + 1 });
/** Irak'ın oyuncu olduğu dünya: Türkiye enerjisinin yarısını ondan alır. */
const world: GameState = { ...tradeWorld(), playerId: 'IRQ', difficulty: 'realistic' };
const withPacts: GameState = {
  ...world,
  treaties: {
    [treatyKey('energyPact', 'IRQ', 'TUR')]: { type: 'energyPact', a: 'IRQ', b: 'TUR', since: 0 },
    [treatyKey('trade', 'IRQ', 'TUR')]: { type: 'trade', a: 'IRQ', b: 'TUR', since: 0 },
  },
};

describe('ihracat kısıtlaması', () => {
  it('yalnız o malı keser, ilişkiyi ve sermayeyi düşürür, enerji paktını bitirir', () => {
    const s = restrictExport(withPacts, 'IRQ', 'TUR', 'energy');
    expect(s.trade!.restrictions['IRQ>TUR:energy']).toEqual({ by: 'IRQ', target: 'TUR', good: 'energy', since: 0, until: null });
    expect(getRelation(s, 'IRQ', 'TUR')).toBe(getRelation(withPacts, 'IRQ', 'TUR') - 15);
    expect(withPacts.countries.IRQ.diplomaticCapital! - s.countries.IRQ.diplomaticCapital!).toBe(capitalCostFor(s, 'exportRestriction'));
    expect(Object.keys(s.treaties)).toEqual([treatyKey('trade', 'IRQ', 'TUR')]);
    expect(s.log.at(-1)!.text).toContain('kısıtla');
    const next = day(s);
    expect(next.trade!.supply.TUR.energy).toMatchObject({ blocked: ['IRQ'], cut: 0.5 });
    expect(next.trade!.supply.TUR.food.cut).toBe(0);
  });

  it('gıda kısıtlaması enerji paktına dokunmaz', () => {
    const s = setSupply(withPacts, 'TUR', { food: { self: 0.5, shares: { IRQ: 1 } } });
    expect(Object.keys(restrictExport(s, 'IRQ', 'TUR', 'food').treaties)).toHaveLength(2);
  });

  it('yapay zekâ sermaye ödemez; oyuncuya kısıtlandığı bildirilir', () => {
    const s: GameState = { ...world, playerId: 'TUR' };
    const next = restrictExport(s, 'IRQ', 'TUR', 'energy', 180);
    expect(next.countries.IRQ.diplomaticCapital).toBe(s.countries.IRQ.diplomaticCapital);
    expect(next.log.at(-1)!.text).toMatch(/IRQ.*enerji/i);
  });

  it('kaldırınca akış döner ve ilişki biraz düzelir', () => {
    const s = day(restrictExport(world, 'IRQ', 'TUR', 'energy'));
    const lifted = liftRestriction(s, 'IRQ', 'TUR', 'energy');
    expect(getRelation(lifted, 'IRQ', 'TUR')).toBe(getRelation(s, 'IRQ', 'TUR') + 5);
    expect(day(lifted).trade!.supply.TUR.energy.cut).toBe(0);
    expect(liftRestriction(lifted, 'IRQ', 'TUR', 'energy')).toBe(lifted);
  });

  it.each([
    ['almıyor', world, 'DEU'],
    ['zaten', restrictExport(world, 'IRQ', 'TUR', 'energy'), 'TUR'],
    ['yaptırım', sanction(world, 'TUR', 'IRQ'), 'TUR'],
    ['savaş', war(world, 'TUR', 'IRQ'), 'TUR'],
    ['sermaye', { ...world, countries: { ...world.countries, IRQ: { ...world.countries.IRQ, diplomaticCapital: 2 } } }, 'TUR'],
  ] as const)('engel: %s', (word, state, target) => {
    const s = setSupply(state as GameState, 'DEU', { energy: { self: 0.3, shares: { RUS: 1 } } });
    expect(restrictionBlock(s, 'IRQ', target, 'energy')!.toLocaleLowerCase('tr')).toContain(word);
    expect(restrictExport(s, 'IRQ', target, 'energy')).toBe(s);
  });

  it('engel yoksa null döner; süresi dolan kısıtlama kendiliğinden kalkar', () => {
    expect(restrictionBlock(world, 'IRQ', 'TUR', 'energy')).toBeNull();
    let s = restrictExport(world, 'IRQ', 'TUR', 'energy', 3);
    s = day(day(s));
    expect(s.trade!.supply.TUR.energy.cut).toBe(0.5);
    s = day(s);
    expect(s.trade!.restrictions).toEqual({});
    expect(s.trade!.supply.TUR.energy.cut).toBe(0);
  });
});
