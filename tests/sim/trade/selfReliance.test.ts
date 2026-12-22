import { describe, expect, it } from 'vitest';
import { advanceDays } from '../../../src/sim/game';
import { tradeGrowth } from '../../../src/sim/trade/effects';
import { stepTrade } from '../../../src/sim/trade/flow';
import { dependency, mergeTrade, targetShares } from '../../../src/sim/trade/network';
import { domesticBlock, domesticCost, finishDomestic, setPreferred, startDomestic } from '../../../src/sim/trade/selfReliance';
import type { Country, GameState, GoodId } from '../../../src/sim/types';
import { realWorld } from '../../realWorld';
import { restrict, setSupply, tradeWorld } from './world';

const patch = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
const rich = (s: GameState = tradeWorld()) => patch(s, 'TUR', { treasury: 1e12 });
const need = (s: GameState, good: GoodId = 'energy') => dependency(s, 'TUR', good);
const energy = (s: GameState) => s.trade!.supply.TUR.energy;
/** Yalnız ticaret adımıyla `day` gününe. */
const at = (s: GameState, day: number) => stepTrade({ ...s, day });

describe('tedarikçi önceliği', () => {
  it('yıldız, satıcının ağırlığını iki katına çıkarır; kaldırınca iz bırakmaz', () => {
    const g = tradeWorld();
    const before = targetShares(g, 'TUR', 'energy');
    const starred = setPreferred(g, 'TUR', 'energy', 'IRQ', true);
    expect(energy(starred).preferred).toEqual(['IRQ']);
    const after = targetShares(starred, 'TUR', 'energy');
    expect(after.IRQ / after.RUS).toBeCloseTo((2 * before.IRQ) / before.RUS, 2);
    expect(setPreferred(starred, 'TUR', 'energy', 'IRQ', false).trade).toEqual(g.trade);
  });

  it('paylar her ay yıldızlı satıcıya kayar', () => {
    let s = setPreferred(tradeWorld(), 'TUR', 'energy', 'IRQ', true);
    const goal = targetShares(s, 'TUR', 'energy').IRQ;
    for (let day = 1; day <= 720; day++) s = at(s, day);
    expect(energy(s).shares.IRQ).toBeCloseTo(goal, 2);
  });

  it('en çok iki; malı satmayana, kendine ve kendine yeten malda verilmez', () => {
    const g = realWorld();
    let s = setPreferred(setPreferred(g, 'TUR', 'energy', 'AZE', true), 'TUR', 'energy', 'IRQ', true);
    expect(s.trade!.supply.TUR.energy.preferred).toEqual(['AZE', 'IRQ']);
    expect(setPreferred(s, 'TUR', 'energy', 'RUS', true)).toBe(s);
    expect(setPreferred(s, 'TUR', 'energy', 'IRQ', true)).toBe(s);
    expect(setPreferred(g, 'TUR', 'energy', 'TUR', true)).toBe(g);
    expect(setPreferred(g, 'TUR', 'chips', 'AFG', true)).toBe(g);
    expect(setPreferred(g, 'TUR', 'energy', 'YOK', true)).toBe(g);
    s = setSupply(tradeWorld(), 'TUR', { food: { self: 1, shares: {} } });
    expect(setPreferred(s, 'TUR', 'food', 'RUS', true)).toBe(s);
  });

  it('akışı kesik yıldızlı satıcının payı artmaz, yıldızı kalır ve kaldırılabilir', () => {
    let s = restrict(setPreferred(tradeWorld(), 'TUR', 'energy', 'IRQ', true), 'IRQ', 'TUR', 'energy');
    expect(targetShares(s, 'TUR', 'energy')).not.toHaveProperty('IRQ');
    for (let day = 1; day <= 60; day++) s = at(s, day);
    expect(energy(s).shares.IRQ).toBeLessThanOrEqual(0.5);
    expect(energy(s).preferred).toEqual(['IRQ']);
    expect(energy(setPreferred(s, 'TUR', 'energy', 'IRQ', false))).not.toHaveProperty('preferred');
  });
});

describe('yerli üretim', () => {
  it('bedeli peşin öder; aynı anda tek program', () => {
    const g = rich();
    const s = startDomestic(g, 'TUR', 'energy');
    expect(domesticCost(g, 'TUR')).toBe(0.005 * g.countries.TUR.gdp);
    expect(s.countries.TUR.treasury).toBe(1e12 - 0.005 * g.countries.TUR.gdp);
    expect(s.trade!.programs).toEqual({ TUR: { good: 'energy', since: 0, until: 365 } });
    expect(domesticBlock(s, 'TUR', 'chips')).toBe('Başka bir program sürüyor');
    expect(startDomestic(s, 'TUR', 'chips')).toBe(s);
    const poor = patch(g, 'TUR', { treasury: 1 });
    expect(domesticBlock(poor, 'TUR', 'energy')).toMatch(/^Hazine yetersiz/);
    expect(startDomestic(poor, 'TUR', 'energy')).toBe(poor);
  });

  it('365. günde bağımlılık 5 puan düşer, kayıt kalkar ve günlüğe yazılır', () => {
    const s = startDomestic(rich(), 'TUR', 'energy');
    expect(need(at(s, 364))).toBeCloseTo(0.72, 6);
    const done = at(s, 365);
    expect(need(done)).toBeCloseTo(0.67, 6);
    expect(energy(done).built).toBe(0.05);
    expect(done.trade).not.toHaveProperty('programs');
    expect(done.log.at(-1)!.text).toBe('Yerli üretim tamamlandı: enerji bağımlılığın 5 puan azaldı');
    expect(need(at(done, 800))).toBeCloseTo(0.67, 6);
  });

  it('ihtiyaç kalmayınca program beklemeden biter, haber verir ve yer açar', () => {
    const s = startDomestic(rich(), 'TUR', 'energy');
    const free = finishDomestic({ ...setSupply(s, 'TUR', { energy: { self: 1, shares: {} } }), day: 30 });
    expect(free.trade!.programs).toBeUndefined();
    expect(free.log.at(-1)!.text).toBe('Yerli üretim programı kapandı: enerji artık tümüyle kendi üretiminden');
    expect(domesticBlock(free, 'TUR', 'chips')).toBeNull();
  });

  it.each([
    ['energy', 5, 0.25],
    ['chips', 3, 0.15],
  ] as const)('%s en çok %i programdır', (good, times, total) => {
    let s = rich(setSupply(tradeWorld(), 'TUR', { [good]: { self: 0.1 } }));
    for (let i = 0; i < times; i++) {
      expect(domesticBlock(s, 'TUR', good)).toBeNull();
      s = at(startDomestic(s, 'TUR', good), s.day + 365);
    }
    expect(s.trade!.supply.TUR[good].built).toBeCloseTo(total, 6);
    expect(need(s, good)).toBeCloseTo(0.9 - total, 6);
    expect(domesticBlock(s, 'TUR', good)).toBe('Üretim sınırına ulaştın');
  });

  it('ihtiyaç bitince tedarikçi, kesinti, yıldız ve ceza aynı gün kalkar', () => {
    let s = rich(setSupply(tradeWorld(), 'TUR', { energy: { self: 0.97, stock: 0 }, food: { self: 1, shares: {} }, industry: { self: 1, shares: {} }, chips: { self: 1, shares: {} } }));
    s = startDomestic(setPreferred(s, 'TUR', 'energy', 'IRQ', true), 'TUR', 'energy');
    s = at(restrict(s, 'IRQ', 'TUR', 'energy'), 364);
    expect(tradeGrowth(s, 'TUR').length).toBeGreaterThan(0);
    s = at(s, 365);
    expect(need(s)).toBe(0);
    expect(energy(s)).toMatchObject({ self: 1, shares: {}, blocked: [], cut: 0, adapt: 0 });
    expect(energy(s)).not.toHaveProperty('preferred');
    expect(tradeGrowth(s, 'TUR')).toEqual([]);
    expect(domesticBlock(s, 'TUR', 'energy')).toBe('Kendine yetiyor');
  });
});

describe('teknoloji', () => {
  it('Temiz Enerji ve Otomasyon bağımlılığı bir kez azaltır', () => {
    let s = patch(tradeWorld(), 'TUR', { techs: ['eco_green', 'ind_automation'] });
    const industry = need(s, 'industry');
    s = at(s, 1);
    expect(need(s)).toBeCloseTo(0.62, 6);
    expect(need(s, 'industry')).toBeCloseTo(industry - 0.05, 6);
    for (let day = 2; day <= 60; day++) s = at(s, day);
    expect(need(s)).toBeCloseTo(0.62, 6);
  });

  it('öteki ülkelerde en geç yenileme gününde işler', () => {
    let s = patch(tradeWorld(), 'DEU', { techs: ['eco_green'] });
    const before = dependency(s, 'DEU', 'energy');
    for (let day = 1; day <= 180; day++) s = at(s, day);
    expect(dependency(s, 'DEU', 'energy')).toBeCloseTo(before - 0.1, 6);
  });
});

describe('kayıtların bütünlüğü', () => {
  it('ilhakta kurbanın programı ve ona verilen yıldız kalmaz, fatihinki korunur', () => {
    let g = rich(patch(tradeWorld(), 'IRQ', { treasury: 1e12 }));
    g = startDomestic(startDomestic(g, 'IRQ', 'chips'), 'TUR', 'energy');
    g = setPreferred(setPreferred(setPreferred(g, 'TUR', 'energy', 'IRQ', true), 'TUR', 'energy', 'RUS', true), 'DEU', 'energy', 'IRQ', true);
    g = setSupply(g, 'TUR', { energy: { built: 0.1 } });
    const t = mergeTrade(g, g.trade!, 'TUR', 'IRQ');
    expect(t.programs).toEqual({ TUR: g.trade!.programs!.TUR });
    expect(t.supply.TUR.energy).toMatchObject({ built: 0.1, preferred: ['RUS'] });
    expect(t.supply.DEU.energy).not.toHaveProperty('preferred');
  });

  it('dokunulmamış oyunda oyuncunun ağında yeni alan yoktur', () => {
    const g = advanceDays(realWorld(), 40);
    for (const good of Object.values(g.trade!.supply.TUR)) for (const key of ['preferred', 'built', 'tech']) expect(good).not.toHaveProperty(key);
    expect(g.trade!.programs?.TUR).toBeUndefined();
  });
});
