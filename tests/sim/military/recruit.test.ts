import { describe, expect, it } from 'vitest';
import { createGame } from '../../../src/sim/game';
import {
  orderTroops,
  orderUnits,
  pendingTroops,
  processRecruitment,
  RECRUIT_DAYS,
  recruitableCount,
  recruitCost,
  unitBuildDays,
  unitCost,
} from '../../../src/sim/military/recruit';
import { UNITS } from '../../../src/sim/military/units';
import { makeCountry } from '../../helpers';

const g = () => createGame([makeCountry({ id: 'A', population: 1e7, gdp: 1e11, treasury: 1e10, troops: 100_000 })], 'A');

describe('asker toplama', () => {
  it('piyade maliyeti kişi başı GSYİH × 0,45', () => {
    expect(recruitCost(g().countries.A, 1000)).toBeCloseTo(4.5e6);
  });

  it('pahalı birliklerde taban fiyat uygulanır; teknoloji ucuzlatır ve hızlandırır', () => {
    const poor = makeCountry({ gdp: 1e9, population: 1e7 });
    expect(unitCost(poor, 'navy')).toBe(UNITS.navy.minUnitCostUsd);
    const plain = makeCountry();
    const auto = makeCountry({ techs: ['ind_modular', 'ind_automation'] });
    expect(unitCost(auto, 'armor')).toBeLessThan(unitCost(plain, 'armor'));
    expect(unitBuildDays(plain, 'infantry')).toBe(RECRUIT_DAYS);
    expect(unitBuildDays(auto, 'air')).toBeLessThanOrEqual(unitBuildDays(plain, 'air'));
  });

  it('sipariş hazineden ödenir ve üretim süresi sonunda gelir', () => {
    let s = orderTroops(g(), 'A', 50_000);
    expect(s.countries.A.treasury).toBeCloseTo(1e10 - 2.25e8);
    expect(pendingTroops(s, 'A')).toBe(50_000);
    s = processRecruitment({ ...s, day: RECRUIT_DAYS - 1 });
    expect(s.countries.A.troops).toBe(100_000);
    s = processRecruitment({ ...s, day: RECRUIT_DAYS });
    expect(s.countries.A.troops).toBe(150_000);
    expect(s.recruitment).toEqual([]);
    expect(s.log.at(-1)?.text).toContain('Birlik teslimatı');
  });

  it('zırhlı siparişi araç sayısıyla gelir; personel eşdeğeri asker sayısına eklenir', () => {
    let s = orderUnits(g(), 'A', 'armor', 100);
    expect(pendingTroops(s, 'A')).toBe(100 * UNITS.armor.manpowerPerUnit);
    const before = s.countries.A.forces.armor;
    s = processRecruitment({ ...s, day: 1000 });
    expect(s.countries.A.forces.armor).toBe(before + 100);
  });

  it('kıyısı olmayan ülke gemi üretemez', () => {
    expect(recruitableCount(g(), 'A', 5, 'navy')).toBe(0);
    const coastal = createGame([makeCountry({ id: 'A', coastal: true })], 'A');
    expect(recruitableCount(coastal, 'A', 2, 'navy')).toBe(2);
  });

  it('tek sipariş nüfusun %1’i, toplam %5 ile sınırlı', () => {
    expect(pendingTroops(orderTroops(g(), 'A', 1e6), 'A')).toBe(100_000);
    const full = createGame([makeCountry({ id: 'A', population: 1e7, gdp: 1e11, treasury: 1e10, troops: 480_000 })], 'A');
    expect(pendingTroops(orderTroops(full, 'A', 50_000), 'A')).toBe(20_000);
  });

  it('recruitableCount, siparişin gerçekte vereceği sayıyı söyler', () => {
    expect(recruitableCount(g(), 'A', 1e6)).toBe(100_000);
    expect(recruitableCount(g(), 'A', 50_000)).toBe(50_000);
    expect(recruitableCount(g(), 'XXX', 10)).toBe(0);
  });

  it('hazine yetmezse karşılanabilen kadar; geçersiz miktar durumu değiştirmez', () => {
    const poor = createGame([makeCountry({ id: 'A', population: 1e7, gdp: 1e11, treasury: 4.5e7, troops: 0 })], 'A');
    expect(pendingTroops(orderTroops(poor, 'A', 50_000), 'A')).toBe(10_000);
    const s = g();
    for (const bad of [0, -5, NaN, Infinity, 0.5]) expect(orderTroops(s, 'A', bad)).toBe(s);
    expect(orderTroops(s, 'XXX', 10)).toBe(s);
  });
});
