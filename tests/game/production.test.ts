import { describe, expect, it } from 'vitest';
import { orderTiles, unitTiles } from '../../src/game/production';
import { createGame } from '../../src/sim/game';
import { modelUnitCost } from '../../src/sim/military/models';
import { orderModel, orderUnits } from '../../src/sim/military/recruit';
import type { Country, GameState } from '../../src/sim/types';
import { formatMoneyShort } from '../../src/ui/format';
import { makeCountry } from '../helpers';

const world = (me: Partial<Country> = {}): GameState => createGame([makeCountry({ id: 'TUR', treasury: 1e11, coastal: true, techs: ['def_engine'], ...me })], 'TUR');
const patch = (g: GameState, me: Partial<Country>): GameState => ({ ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, ...me } } });

describe('kuvvet karoları', () => {
  it('beş kuvvet; kıyısız ülkede deniz, silahsızken piyade dışı kilitli', () => {
    expect(unitTiles(world()).map((t) => [t.label, t.state])).toEqual([['Piyade', 'ready'], ['Zırhlı', 'ready'], ['Hava', 'ready'], ['Deniz', 'ready'], ['SİHA/Füze', 'ready']]);
    expect(unitTiles(world({ coastal: false }))[3]).toMatchObject({ state: 'locked', note: 'kıyı gerekir' });
    expect(unitTiles(world({ demilitarizedUntil: 90 })).map((t) => t.state)).toEqual(['ready', 'locked', 'locked', 'locked', 'locked']);
  });
  it('ülkesi olmayan oyuncuda boş', () => {
    const g = { ...world(), playerId: 'YOK' };
    expect([unitTiles(g), orderTiles(g, 'infantry')]).toEqual([[], []]);
  });
});

describe('adet karoları', () => {
  it('adet, bedel ve gün; bedel hazineden düşenle aynı', () => {
    const g = world();
    const [first] = orderTiles(g, 'armor', 'altay');
    const next = orderModel(g, 'TUR', 'altay', 50);
    expect(first).toMatchObject({ label: '+50 araç', state: 'ready', note: '', command: { kind: 'order', unit: 'armor', count: 50, model: 'altay' } });
    expect(first.cost!.text).toBe(formatMoneyShort(g.countries.TUR.treasury - next.countries.TUR.treasury));
    expect(first.effects).toEqual([{ icon: 'later', text: `${next.recruitment[0].arrives - g.day} gün`, tone: 'plain' }]);
  });

  it('sınıra takılan siparişin notu ve bedeli gerçek adede göredir', () => {
    const g = world({ population: 2e6, gdp: 2e10, troops: 10_000 });
    const tile = orderTiles(g, 'infantry')[1];
    const next = orderUnits(g, 'TUR', 'infantry', 50_000);
    expect(next.recruitment[0].count).toBe(20_000);
    expect(tile.note).toBe('en çok 20.000');
    expect(tile.cost!.text).toBe(formatMoneyShort(g.countries.TUR.treasury - next.countries.TUR.treasury));
  });

  it('kilit nedeni doğru sınırdan gelir', () => {
    const note = (g: GameState, unit: 'infantry' | 'navy' | 'armor') => orderTiles(g, unit)[0];
    expect(note(world({ coastal: false }), 'navy')).toMatchObject({ state: 'locked', note: 'kıyı gerekir' });
    expect(note(world({ demilitarizedUntil: 90 }), 'armor')).toMatchObject({ state: 'locked', note: 'yalnız piyade' });
    const g = world();
    expect(note(patch(g, { treasury: 0 }), 'infantry')).toMatchObject({ state: 'locked', note: 'hazine yetersiz' });
    expect(note(patch(g, { troops: g.countries.TUR.population }), 'infantry')).toMatchObject({ state: 'locked', note: 'asker yetersiz' });
    const price = modelUnitCost(g.countries.TUR, 'altay');
    expect(orderTiles(patch(g, { treasury: price * 3.5 }), 'armor', 'altay').map((t) => t.note)).toEqual(['en çok 3', 'en çok 3', 'en çok 3']);
  });
});
