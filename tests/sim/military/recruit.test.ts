import { describe, expect, it } from 'vitest';
import { createGame } from '../../../src/sim/game';
import { orderTroops, pendingTroops, processRecruitment, recruitableCount, recruitCost } from '../../../src/sim/military/recruit';
import { makeCountry } from '../../helpers';

const g = () => createGame([makeCountry({ id: 'A', population: 1e7, gdp: 1e11, treasury: 1e10, troops: 100_000 })], 'A');

describe('asker toplama', () => {
  it('maliyet kişi başı GSYİH’nin yarısı', () => {
    expect(recruitCost(g().countries.A, 1000)).toBe(5e6);
  });

  it('sipariş hazineden ödenir ve 90 gün sonra gelir', () => {
    let s = orderTroops(g(), 'A', 50_000);
    expect(s.countries.A.treasury).toBe(1e10 - 2.5e8);
    expect(pendingTroops(s, 'A')).toBe(50_000);
    s = processRecruitment({ ...s, day: 89 });
    expect(s.countries.A.troops).toBe(100_000);
    s = processRecruitment({ ...s, day: 90 });
    expect(s.countries.A.troops).toBe(150_000);
    expect(s.recruitment).toEqual([]);
    expect(s.log.at(-1)?.text).toContain('orduya katıldı');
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
    const poor = createGame([makeCountry({ id: 'A', population: 1e7, gdp: 1e11, treasury: 5e7, troops: 0 })], 'A');
    expect(pendingTroops(orderTroops(poor, 'A', 50_000), 'A')).toBe(10_000);
    const s = g();
    for (const bad of [0, -5, NaN, Infinity, 0.5]) expect(orderTroops(s, 'A', bad)).toBe(s);
    expect(orderTroops(s, 'XXX', 10)).toBe(s);
  });
});
