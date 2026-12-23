import { describe, expect, it } from 'vitest';
import { adjustRelation, getRelation } from '../../../src/sim/diplomacy/relations';
import { improveFleet } from '../../../src/sim/military/fleetAi';
import { imposeSanction } from '../../../src/sim/diplomacy/treaties';
import { branchPower } from '../../../src/sim/military/forces';
import { branchCondition, buildableModels, canBuildModel, modelBuildDays, modelDef, modelUnitCost } from '../../../src/sim/military/models';
import { modernizeBlock, modernizeCost, MODERNIZE_DAYS, modernize, readinessOf, readyTarget, stepUpkeep, UPKEEP_STEP } from '../../../src/sim/military/upkeep';
import { declareWar } from '../../../src/sim/military/war';
import type { Country, GameState } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';
import { realStart } from '../../realStart';

const start = realStart('TUR');
const only = (c: Country, inventory: Record<string, number>, extra: Partial<Country> = {}): Country => {
  const kept = Object.fromEntries(Object.entries(c.inventory).filter(([id]) => modelDef(id)?.branch !== 'air'));
  return { ...c, treasury: 1e12, forces: { ...c.forces, air: Object.values(inventory).reduce((n, x) => n + x, 0) }, inventory: { ...kept, ...inventory }, ...extra };
};
/** Hava gücü yalnız F-16 olan Türkiye ve Portekiz; satıcı ABD ile araları iyi. */
const world = (extra: Partial<Country> = {}): GameState => ({
  ...start,
  countries: { ...start.countries, TUR: only(start.countries.TUR, { 'f-16-b70': 100 }, extra), PRT: only(start.countries.PRT, { 'f-16-b70': 40 }, { exports: ['agriculture'] }) },
});
const relation = (s: GameState, a: string, b: string, to: number) => adjustRelation(s, a, b, to - getRelation(s, a, b));
const pass = (state: GameState, days: number): GameState => {
  let s = state;
  for (let i = 0; i < days; i++) s = stepUpkeep({ ...s, day: s.day + 1 });
  return s;
};

describe('yedek parça', () => {
  it('satıcıyla bağ koptukça hedef düşer; kendi parça düzeyi yeten ülke açığın yarısını kapatır', () => {
    const poor = world();
    expect(readyTarget(poor, 'PRT', 'f-16-b70').target).toBe(1);
    expect(readyTarget(relation(poor, 'PRT', 'USA', -40), 'PRT', 'f-16-b70')).toMatchObject({ target: 0.85, seller: 'USA' });
    expect(readyTarget(imposeSanction(poor, 'USA', 'PRT'), 'PRT', 'f-16-b70').target).toBe(0.7);
    expect(readyTarget(declareWar(poor, 'USA', 'PRT'), 'PRT', 'f-16-b70').target).toBe(0.6);
    // Türkiye 2. düzey dört parçayı kendisi yapar
    expect(readyTarget(imposeSanction(poor, 'USA', 'TUR'), 'TUR', 'f-16-b70').target).toBeCloseTo(0.85);
  });

  it('genel, yerli ve lisanslı model satıcıya bağlı değildir', () => {
    const g = imposeSanction(world({ licenses: ['f-16-b70'] }), 'USA', 'TUR');
    for (const id of ['generic-armor', 'bayraktar-tb2', 'f-16-b70']) expect(readyTarget(g, 'TUR', id).target).toBe(1);
  });

  it('kendi ürettiğin modelin dış parçası bulunamıyorsa taban %85', () => {
    const all = world();
    const g = { ...all, countries: { TUR: all.countries.TUR, PRT: all.countries.PRT } };
    expect(readyTarget(g, 'TUR', 'altay')).toMatchObject({ target: 0.85, seller: null, part: 'engine' });
  });

  it('hazırlık yavaş düşer, hızlı toparlanır ve gücü çarpar', () => {
    const g = imposeSanction(world(), 'USA', 'TUR');
    const full = branchPower(g.countries.TUR, 'air');
    const year = pass(g, 180);
    const r = readinessOf(year.countries.TUR, 'f-16-b70');
    expect(r).toBeLessThan(0.9);
    expect(r).toBeGreaterThan(0.84);
    expect(branchPower(year.countries.TUR, 'air')).toBeCloseTo(full * r);
    const later = pass(year, 400);
    expect(readinessOf(later.countries.TUR, 'f-16-b70')).toBeCloseTo(0.85);
    const free = pass({ ...later, sanctions: {} }, 90);
    expect(free.countries.TUR.readiness).toBeUndefined();
  });

  it('derdi olmayan ülke aynı nesne kalır', () => {
    const g = { ...world(), day: UPKEEP_STEP - 1 };
    expect(pass(g, 1).countries.TUR).toBe(g.countries.TUR);
    const calm = pass(g, 1 + 60 * UPKEEP_STEP); // herkes hedefine vardı
    expect(pass(calm, UPKEEP_STEP).countries).toBe(calm.countries);
  });

  it('ilhak edilen üreticinin yerine ilhak eden geçer', () => {
    const g = world();
    const { USA: _, ...rest } = g.countries;
    const taken = { ...g, countries: rest, annexed: { USA: 'PRT' } };
    expect(readyTarget(imposeSanction(taken, 'PRT', 'TUR'), 'TUR', 'f-16-b70')).toMatchObject({ target: 0.85, seller: 'PRT' });
    expect(readyTarget({ ...taken, annexed: { USA: 'TUR' } }, 'TUR', 'f-16-b70').target).toBe(1);
  });
});

describe('lisans', () => {
  it('lisanslı model yerli gibi üretilir, %20 uzun sürer', () => {
    const own = makeCountry({ id: 'DEU' });
    const c = makeCountry({ id: 'PRT', licenses: ['leopard-2a7'] });
    expect(canBuildModel(c, 'leopard-2a7').ok).toBe(true);
    expect(canBuildModel(makeCountry({ id: 'PRT' }), 'leopard-2a7').ok).toBe(false);
    expect(buildableModels(c, 'armor')[0].id).toBe('leopard-2a7');
    expect(modelBuildDays(c, 'leopard-2a7')).toBe(Math.round(modelBuildDays(own, 'leopard-2a7') * 1.2));
  });
});

describe('modernizasyon', () => {
  it('120 günde güç ×1,15; bedeli yeni birimlerin %35’i', () => {
    const g = world();
    const me = g.countries.TUR;
    expect(modernizeBlock(g, 'TUR', 'f-16-b70')).toBeNull(); // 3. düzey elektronik ve mühimmat yerli
    expect(modernizeCost(g, 'TUR', 'f-16-b70')).toBeCloseTo(100 * modelUnitCost(me, 'f-16-b70') * 0.35);
    const before = branchPower(me, 'air');
    const s = modernize(g, 'TUR', 'f-16-b70');
    expect(s.countries.TUR.treasury).toBeCloseTo(me.treasury - modernizeCost(g, 'TUR', 'f-16-b70'));
    expect(modernizeBlock(s, 'TUR', 'f-16-b70')).toBe('Sürüyor');
    expect(branchPower(pass(s, MODERNIZE_DAYS - 1).countries.TUR, 'air')).toBeCloseTo(before);
    const done = pass(s, MODERNIZE_DAYS).countries.TUR;
    expect(branchPower(done, 'air')).toBeCloseTo(before * 1.15);
    expect(done.modernizing).toBeUndefined();
    expect(modernizeBlock({ ...s, countries: { ...s.countries, TUR: done } }, 'TUR', 'f-16-b70')).toBe('Modernize edildi');
  });

  it('sonradan gelen birimler eski düzeydedir; yalnız onlar için ödenir', () => {
    const g = pass(modernize(world(), 'TUR', 'f-16-b70'), MODERNIZE_DAYS);
    const me = g.countries.TUR;
    const more = { ...g, countries: { ...g.countries, TUR: { ...me, forces: { ...me.forces, air: 200 }, inventory: { ...me.inventory, 'f-16-b70': 200 } } } };
    expect(branchPower(more.countries.TUR, 'air')).toBeCloseTo(branchPower({ ...more.countries.TUR, modernized: {} }, 'air') * 1.075);
    expect(modernizeBlock(more, 'TUR', 'f-16-b70')).toBeNull();
    expect(modernizeCost(more, 'TUR', 'f-16-b70')).toBeCloseTo(100 * modelUnitCost(me, 'f-16-b70') * 0.35);
  });

  it('parça düzeyi, para ve nesil şartı', () => {
    const g = world();
    expect(modernizeBlock({ ...g, countries: { PRT: g.countries.PRT } }, 'PRT', 'f-16-b70')).toBe('3. düzey elektronik yok');
    expect(modernizeBlock({ ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, treasury: 1 } } }, 'TUR', 'f-16-b70')).toBe('Hazine yetersiz');
    expect(modernizeBlock({ ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, inventory: { 'f-35': 20 } } } }, 'TUR', 'f-35')).toBe('4. nesil zaten en üst düzey');
  });
});

describe('yapay zekâ', () => {
  const rich = (s: GameState, id: string): GameState => ({ ...s, wars: {}, countries: { ...s.countries, [id]: { ...s.countries[id], treasury: 5e12, threat: 0 } } });
  it('parası bol ülke barışta eski silahını yeniler', () => {
    const g = rich(realStart(null), 'FRA');
    const s = improveFleet(g, 'FRA', ['USA', 'DEU']);
    expect(s.countries.FRA.modernizing).toHaveLength(1);
    expect(improveFleet(s, 'FRA', ['USA', 'DEU']).countries.FRA.modernizing).toHaveLength(1); // birer birer
    expect(improveFleet({ ...g, countries: { ...g.countries, FRA: { ...g.countries.FRA, treasury: 1e6 } } }, 'FRA', [])).toEqual({ ...g, countries: { ...g.countries, FRA: { ...g.countries.FRA, treasury: 1e6 } } });
  });
  it('kendi modeli olmayan zengin dost lisans alır', () => {
    const g = relation(rich(realStart(null), 'POL'), 'POL', 'DEU', 60);
    const s = improveFleet({ ...g, countries: { ...g.countries, POL: { ...g.countries.POL, inventory: {} } } }, 'POL', ['DEU']);
    expect(s.countries.POL.licenses).toHaveLength(1);
  });
});

describe('inceleme', () => {
  it('silahsızlandırılmış ülke modernize edemez', () => {
    expect(modernizeBlock(world({ demilitarizedUntil: 90 }), 'TUR', 'f-16-b70')).toContain('Silahsızlandırma');
  });
  it('yerli modelin gücü artınca durum çarpanı eski hesaptan kalmaz', () => {
    const def = (powerScale: number) => ({ x: { ...modelDef('f-15ex')!, id: 'x', origins: ['TUR'], powerScale } });
    const c = only(start.countries.TUR, { x: 50, 'f-16-b70': 50 }, { readiness: { 'f-16-b70': 0.6 } });
    const old = branchCondition(c, 'air', def(0.9));
    expect(branchCondition(c, 'air', def(1))).toBeGreaterThan(old);
  });
});
