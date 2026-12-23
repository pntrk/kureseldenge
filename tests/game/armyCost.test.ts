import { describe, expect, it } from 'vitest';
import { adviseFor } from '../../src/game/advisor';
import { armyCostNote, armyCostNotices, armyCostView, upkeepLine } from '../../src/game/armyCost';
import { fleetRows } from '../../src/game/fleet';
import { orderTiles } from '../../src/game/production';
import { tick } from '../../src/sim/game';
import { booksOf, setLean, stepArmyBudget } from '../../src/sim/military/armyBudget';
import { addToInventory } from '../../src/sim/military/inventory';
import type { GameState } from '../../src/sim/types';
import { realStart } from '../realStart';

const start = realStart('TUR');
const tanks = (n: number): GameState => stepArmyBudget({ ...start, countries: { ...start.countries, TUR: addToInventory(start.countries.TUR, 'altay', n) }, day: 1 });
const fund = (amount: number, treasury = start.countries.TUR.treasury): GameState => ({ ...start, countries: { ...start.countries, TUR: { ...start.countries.TUR, treasury, army: { ...booksOf(start.countries.TUR), fund: amount } } } });

describe('ordu gideri görünümü', () => {
  it('satırların toplamı maaş ve bakımın toplamıdır, pahalısı öndedir', () => {
    const v = armyCostView(start)!;
    expect(v.rows.reduce((n, r) => n + r.total, 0) / (v.pay + v.upkeep)).toBeCloseTo(1, 2);
    expect(v.rows.map((r) => r.total)).toEqual(v.rows.map((r) => r.total).sort((a, b) => b - a));
    expect(v).toMatchObject({ gap: 0, tone: 'plain', lean: false });
    expect(armyCostNote(start)).toBe('bütçeye sığıyor');
  });

  it('açık ve ödenek karoda ve cümlede görünür; not karoya sığar', () => {
    const v = armyCostView(tanks(8000))!;
    expect(v.tone).toBe('bad');
    expect(v.text).toContain('hazineden çıkıyor');
    expect(armyCostNote(tanks(8000))).toMatch(/^açık .+\/yıl$/);
    expect(armyCostNote(tanks(8000)).length).toBeLessThanOrEqual(24);
    expect(armyCostNote(fund(2.5e9))).toBe('ödenek 2,5 Mr $');
  });

  it('açık doğunca bir kez haber verir ve danışman uyarır', () => {
    const over = tanks(8000);
    expect(armyCostNotices(start, over)).toHaveLength(1);
    expect(armyCostNotices(over, tick(over))).toHaveLength(0);
    expect(adviseFor(over).some((a) => a.id === 'army-cost')).toBe(true);
    expect(adviseFor(start).some((a) => a.id === 'army-cost')).toBe(false);
  });

  it('üretim satırı yıllık gideri söyler; ödenek yetiyorsa boş hazinede sipariş açıktır', () => {
    expect(upkeepLine(start, 'altay')).toMatch(/^Yıllık gideri adet başına .+ · hazineden çıkar$/);
    expect(upkeepLine(fund(3e9), 'infantry')).toContain('ödenek 3 Mr $');
    expect(orderTiles(fund(5e9, 0), 'infantry')[0].state).toBe('ready');
    expect(orderTiles(fund(0, 0), 'infantry')[0]).toMatchObject({ state: 'locked', note: 'hazine yetersiz' });
  });

  it('üretim satırı yoldaki siparişi de sayar, kaç adetlik yer kaldığını söyler', () => {
    const s = fund(0);
    const room = { ...s, countries: { ...s.countries, TUR: { ...s.countries.TUR, spending: { ...s.countries.TUR.spending, military: s.countries.TUR.spending.military + 0.01 } } } };
    const count = (x: GameState) => Number(/bütçede ([\d.]+) adetlik yer var/.exec(upkeepLine(x, 'altay'))![1].replaceAll('.', ''));
    const order = { countryId: 'TUR', unitType: 'armor' as const, modelId: 'altay', count: 500, arrives: 90 };
    expect(count(room) - count({ ...room, recruitment: [order] })).toBe(500);
    expect(upkeepLine({ ...room, recruitment: [{ ...order, count: 1e7 }] }, 'altay')).toContain('hazineden çıkar');
  });

  it('pay düğmesi bedelini de söyler, son yarım puana kadar açıktır', () => {
    const at = (military: number) => armyCostView({ ...start, countries: { ...start.countries, TUR: { ...start.countries.TUR, spending: { ...start.countries.TUR.spending, military } } } })!.raise;
    expect(at(0.02).cost / at(0.02).amount).toBeCloseTo(1 / 0.65);
    expect(at(0.295).block).toBeNull();
    expect(at(0.3).block).toBe('En üst sınırda');
  });

  it('kısık bakım filo kartında nedeniyle yazar', () => {
    expect(fleetRows(setLean(start, 'TUR', true)).some((r) => r.why.startsWith('Bakım kısık, %85'))).toBe(true);
  });
});
