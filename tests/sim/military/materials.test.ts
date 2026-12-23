import { describe, expect, it } from 'vitest';
import { adjustRelation, getRelation } from '../../../src/sim/diplomacy/relations';
import { imposeSanction } from '../../../src/sim/diplomacy/treaties';
import { tick } from '../../../src/sim/game';
import { materialsFor, mineralShortage, orderSpeed, setDefenseStock, stepMaterials, wantsStock } from '../../../src/sim/military/materials';
import { orderModel, orderUnits } from '../../../src/sim/military/recruit';
import { annex } from '../../../src/sim/military/combat';
import { declareWar } from '../../../src/sim/military/war';
import type { GameState, GoodId } from '../../../src/sim/types';
import { realStart } from '../../realStart';

const start = realStart('TUR');
/** Türkiye'nin bu maldaki dış tedariği bütünüyle kesik, stoku bitik. */
const cut = (s: GameState, good: GoodId, self = 0.2): GameState => {
  const t = s.trade!;
  return { ...s, trade: { ...t, supply: { ...t.supply, TUR: { ...t.supply.TUR, [good]: { ...t.supply.TUR[good], self, stock: 0, cut: 1, adapt: 0 } } } } };
};
const noChina = imposeSanction(start, 'CHN', 'TUR');
const altay = (s: GameState) => orderModel(s, 'TUR', 'altay', 10);
const arrives = (s: GameState) => s.recruitment.find((r) => r.countryId === 'TUR')!.arrives;

describe('malzeme ve üretim hızı', () => {
  it('kolların malzemesi', () => {
    expect(materialsFor('infantry', 1)).toEqual(['industry']);
    expect(materialsFor('armor', 1)).toEqual(['industry', 'energy']);
    expect(materialsFor('air', 2)).toEqual(['industry', 'chips']);
    expect(materialsFor('navy', 3)).toEqual(['industry', 'energy', 'chips', 'minerals']);
  });

  it('kesinti yokken hız tamdır ve durum aynı nesne kalır', () => {
    const s = altay(start);
    expect(orderSpeed(s, 'TUR', 'armor', 3)).toEqual({ speed: 1, short: null });
    expect(stepMaterials(s)).toBe(s);
  });

  it('hız en eksik malzemeye bağlıdır, 0,4 altına inmez', () => {
    const s = cut(cut(start, 'industry', 0.5), 'energy', 0.2);
    const { speed, short } = orderSpeed(s, 'TUR', 'armor', 1);
    expect(short).toBe('energy');
    expect(speed).toBeGreaterThanOrEqual(0.4);
    expect(speed).toBeLessThan(orderSpeed(s, 'TUR', 'infantry', 1).speed);
    const order = orderUnits(cut(start, 'industry', 0), 'TUR', 'infantry', 1000);
    expect(arrives(stepMaterials(order))).toBeCloseTo(arrives(order) + 1 - orderSpeed(order, 'TUR', 'infantry', 1).speed);
  });

  it('mineral: Çin kesince 3. nesil yavaşlar, eski nesil etkilenmez; savaş ve kısıtlama da keser', () => {
    expect(mineralShortage(start, 'TUR')).toBe(0);
    expect(mineralShortage(noChina, 'TUR')).toBeCloseTo(0.45);
    expect(mineralShortage(declareWar(start, 'CHN', 'TUR'), 'TUR')).toBeGreaterThan(0.44);
    const restricted: GameState = { ...start, trade: { ...start.trade!, restrictions: { x: { by: 'CHN', target: 'TUR', good: 'industry', since: 0, until: null } } } };
    expect(mineralShortage(restricted, 'TUR')).toBeCloseTo(0.45);
    expect(mineralShortage(noChina, 'CHN')).toBe(0);
    expect(orderSpeed(noChina, 'TUR', 'armor', 3)).toMatchObject({ short: 'minerals' });
    expect(orderSpeed(noChina, 'TUR', 'armor', 2).short).toBeNull();
  });

  it('bekleyen ve ithal sipariş yavaşlamaz', () => {
    const s = altay(noChina);
    const held = { ...s, recruitment: s.recruitment.map((r) => ({ ...r, waiting: 'engine' as const })) };
    const bought = { ...s, recruitment: s.recruitment.map((r) => ({ ...r, source: 'import' as const })) };
    expect([stepMaterials(held).recruitment, stepMaterials(bought).recruitment]).toEqual([held.recruitment, bought.recruitment]);
  });

  it('savunma stoku günde bir gün dolar, bedeli vardır; kesintide üretimi tam hızda tutar ve erir', () => {
    let s = setDefenseStock(start, 'TUR', 90);
    const before = s.countries.TUR.treasury;
    for (let i = 0; i < 100; i++) s = stepMaterials(s);
    expect(s.countries.TUR.defenseStock).toEqual({ days: 90, target: 90 });
    const spent = before - s.countries.TUR.treasury;
    const budget = start.countries.TUR.gdp * start.countries.TUR.spending.military;
    expect(spent / budget).toBeCloseTo((0.01 * 100) / 365, 4);
    const sanctioned = altay(imposeSanction(s, 'CHN', 'TUR'));
    expect(orderSpeed(sanctioned, 'TUR', 'armor', 3).speed).toBe(1);
    const next = stepMaterials(sanctioned);
    expect(arrives(next)).toBe(arrives(sanctioned));
    expect(next.countries.TUR.defenseStock!.days).toBeCloseTo(90 - 0.45);
  });

  it('hazine boşken stok dolmaz ve bedel alınmaz; hedef düşünce fazlası elden çıkar', () => {
    const poor = setDefenseStock({ ...start, countries: { ...start.countries, TUR: { ...start.countries.TUR, treasury: 0 } } }, 'TUR', 90);
    expect(stepMaterials(poor)).toBe(poor);
    const full: GameState = { ...start, countries: { ...start.countries, TUR: { ...start.countries.TUR, defenseStock: { days: 180, target: 180 } } } };
    expect(setDefenseStock(full, 'TUR', 90).countries.TUR.defenseStock).toEqual({ days: 90, target: 90 });
    expect(setDefenseStock(full, 'TUR', 0).countries.TUR.defenseStock).toBeUndefined();
  });

  it('ileri silah üreten ülke Çin ile arası soğuyunca stok ister', () => {
    const cold = adjustRelation(start, 'KOR', 'CHN', -40 - getRelation(start, 'KOR', 'CHN'));
    expect(wantsStock(cold, 'KOR')).toBe(90);
    expect(wantsStock(adjustRelation(cold, 'KOR', 'CHN', 100), 'KOR')).toBe(0);
    expect(wantsStock(start, 'MLI')).toBe(0);
  });

  it('günlük adım çip eksiğini iki kez saymaz', () => {
    const s = altay(cut(start, 'chips', 0));
    const { speed } = orderSpeed(s, 'TUR', 'armor', 3);
    expect(speed).toBeLessThan(1);
    expect(arrives(tick(s)) - arrives(s)).toBeLessThanOrEqual(1 - 0.4 + 1e-9);
  });
});

describe('inceleme: stok ve ilhak', () => {
  const stocked = (s: GameState): GameState => ({ ...s, countries: { ...s.countries, TUR: { ...s.countries.TUR, defenseStock: { days: 90, target: 90 } } } });
  it('çip ve mineral istemeyen üretim stoku eritmez', () => {
    const s = stepMaterials(stocked(orderModel(noChina, 'TUR', 'm60t', 10)));
    expect(s.countries.TUR.defenseStock!.days).toBe(90);
    expect(stepMaterials(stocked(altay(noChina))).countries.TUR.defenseStock!.days).toBeLessThan(90);
  });
  it('madeni ilhak eden düşman kesebilir; dost akıtır', () => {
    const taken = annex(start, 'RUS', 'CHN');
    expect(mineralShortage(taken, 'TUR')).toBe(0);
    expect(mineralShortage(imposeSanction(taken, 'RUS', 'TUR'), 'TUR')).toBeCloseTo(0.53);
    expect(mineralShortage(imposeSanction(taken, 'RUS', 'TUR'), 'RUS')).toBe(0);
  });
});
