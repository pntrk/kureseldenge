import { describe, expect, it } from 'vitest';
import { STARTING_MIX, SUPPLIERS } from '../../../src/data/startingMix';
import { MODELS } from '../../../src/data/models';
import {
  bestBuildableModel,
  branchProfile,
  frontTraitShares,
  buildableModels,
  canBuildModel,
  modelDef,
  modelPowerFactor,
  modelUnitCost,
  syncInventory,
  topModels,
} from '../../../src/sim/military/models';
import { unitCost } from '../../../src/sim/military/recruit';
import { makeCountry } from '../../helpers';

describe('model kataloğu', () => {
  it('katalog tutarlı: her model 1–4. nesil, kol geçerli, genel model her kolda tek', () => {
    for (const m of Object.values(MODELS)) {
      expect([1, 2, 3, 4]).toContain(m.generation);
      expect(['armor', 'air', 'navy', 'drones']).toContain(m.branch);
      expect(m.generic ? m.origins.length === 0 : m.origins.length > 0).toBe(true);
    }
    for (const b of ['armor', 'air', 'navy', 'drones'] as const) {
      expect(Object.values(MODELS).filter((m) => m.generic && m.branch === b)).toHaveLength(1);
    }
    expect(Object.keys(MODELS).length).toBeGreaterThanOrEqual(70);
  });

  it('Altay: TUR, 3. nesil, ağır zırh + savunmacı; KAAN mil_air ister; F-22 satılmaz', () => {
    expect(modelDef('altay')).toMatchObject({ origins: ['TUR'], generation: 3, traits: ['armored', 'defensive'] });
    expect(modelDef('kaan')?.requires).toBe('mil_air');
    expect(modelDef('f-22')?.exportable).toBe(false);
  });

  it('üretilebilirlik: TUR Altay yapar, Leopard yapamaz; KAAN teknolojiyle açılır', () => {
    const tur = makeCountry({ id: 'TUR', coastal: true });
    expect(canBuildModel(tur, 'altay').ok).toBe(true);
    expect(canBuildModel(tur, 'leopard-2a7')).toMatchObject({ ok: false });
    expect(canBuildModel(tur, 'kaan').ok).toBe(false);
    expect(canBuildModel({ ...tur, techs: ['mil_infantry', 'mil_armor', 'mil_air'] }, 'kaan').ok).toBe(true);
  });

  it('üretici olmayan ülke yalnız genel modelleri yapar; kıyısız ülke deniz modeli yapamaz', () => {
    const mli = makeCountry({ id: 'MLI', coastal: false });
    expect(buildableModels(mli, 'armor').map((m) => m.id)).toEqual(['generic-armor']);
    expect(buildableModels(mli, 'navy')).toEqual([]);
    expect(bestBuildableModel(makeCountry({ id: 'TUR' }), 'armor')).toBe('altay');
  });

  it('maliyet: 3. nesil = kol maliyeti × 1,6; ekonomik ×0,75 ek indirim', () => {
    const tur = makeCountry({ id: 'TUR' });
    expect(modelUnitCost(tur, 'altay')).toBeCloseTo(unitCost(tur, 'armor') * 1.6);
    expect(modelUnitCost(tur, 'tb2')).toBeCloseTo(unitCost(tur, 'drones') * 1.0 * 0.75);
    expect(modelPowerFactor(modelDef('tb2')!)).toBeCloseTo(0.9);
  });
});

describe('başlangıç envanteri ve eşitleme', () => {
  it('başlangıç envanteri kol toplamlarını korur (her ülke)', () => {
    for (const id of ['TUR', 'USA', 'MLI', 'EGY', 'CHE']) {
      const c = makeCountry({ id, coastal: true, regime: id === 'EGY' ? 'authoritarian' : 'democracy' });
      for (const b of ['armor', 'air', 'navy', 'drones'] as const) {
        const sum = Object.entries(c.inventory).filter(([m]) => modelDef(m)!.branch === b).reduce((s, [, n]) => s + n, 0);
        expect(sum).toBeCloseTo(c.forces[b], 6);
      }
      expect(Object.values(c.inventory).every((n) => n > 0)).toBe(true);
    }
  });

  it('TUR zırhlısında Altay %15, M60T %45; Mısır yalnız ABD/Rusya/Fransa ve genel modelleri alır', () => {
    const tur = makeCountry({ id: 'TUR' });
    expect(tur.inventory['altay'] / tur.forces.armor).toBeCloseTo(0.15, 2);
    expect(tur.inventory['m60t'] / tur.forces.armor).toBeCloseTo(0.45, 2);
    const egy = makeCountry({ id: 'EGY', regime: 'authoritarian' });
    for (const m of Object.keys(egy.inventory)) {
      const d = modelDef(m)!;
      expect(d.generic || d.origins.some((o) => ['USA', 'RUS', 'FRA'].includes(o))).toBe(true);
    }
  });

  it('düşük bütçeli ülkenin zırhlısının %70i genel model', () => {
    const poor = makeCountry({ id: 'XYZ', gdp: 2e10, troops: 100_000, spending: { health: 0.03, education: 0.03, infrastructure: 0.02, military: 0.01 } });
    expect(poor.inventory['generic-armor'] / poor.forces.armor).toBeCloseTo(0.7, 2);
  });

  it('syncInventory: forces değişince karışımı koruyarak ölçekler; boş envanteri genel modele yazar', () => {
    const tur = makeCountry({ id: 'TUR' });
    const halved = syncInventory({ ...tur, forces: { ...tur.forces, armor: tur.forces.armor / 2 } });
    expect(halved.inventory['altay']).toBeCloseTo(tur.inventory['altay'] / 2);
    const bare = syncInventory({ ...tur, inventory: {} });
    expect(bare.inventory['generic-armor']).toBeCloseTo(tur.forces.armor);
    expect(syncInventory(tur)).toBe(tur);
  });

  it('syncInventory: negatif adet temizlenir, kesirli adetlerde toplam korunur', () => {
    const tur = makeCountry({ id: 'TUR' });
    const bad = syncInventory({ ...tur, forces: { ...tur.forces, air: 10.37 }, inventory: { ...tur.inventory, 'f-35': -5 } });
    expect(bad.inventory['f-35']).toBeUndefined();
    const sum = Object.entries(bad.inventory).filter(([m]) => modelDef(m)!.branch === 'air').reduce((s, [, n]) => s + n, 0);
    expect(sum).toBeCloseTo(10.37, 6);
  });

  it('başlangıç tabloları: payların toplamı 1, kimlikler kolu ile uyumlu', () => {
    for (const [country, mix] of Object.entries(STARTING_MIX)) {
      for (const [branch, rows] of Object.entries(mix)) {
        expect(rows!.reduce((s, [, w]) => s + w, 0), `${country}/${branch}`).toBeCloseTo(1, 9);
        for (const [id] of rows!) expect(MODELS[id]?.branch, `${country}/${id}`).toBe(branch);
      }
    }
    for (const list of Object.values(SUPPLIERS)) expect(list.length).toBeGreaterThan(0);
  });
});

describe('kol profilleri', () => {
  const mk = (inv: Record<string, number>, forces: Partial<Record<'infantry' | 'armor' | 'air' | 'navy' | 'drones', number>>) =>
    ({ ...makeCountry({ id: 'TUR', forces: { infantry: 0, armor: 0, air: 0, navy: 0, drones: 0, ...forces } }), inventory: inv });

  it('piyade ve boş envanter: çarpan 1, özellik payı 0', () => {
    const c = mk({}, { infantry: 100, armor: 10 });
    expect(branchProfile(c, 'infantry').powerMult).toBe(1);
    expect(branchProfile(c, 'armor').powerMult).toBe(1);
    expect(branchProfile(c, 'armor').traitShare.armored).toBe(0);
  });

  it('karışık zırhlı: güç çarpanı adet ağırlıklı, özellik payı güç ağırlıklı', () => {
    const c = mk({ altay: 50, m60t: 50 }, { armor: 100 });
    // altay 1,35 (armored+defensive), m60t 1,0 (defensive)
    expect(branchProfile(c, 'armor').powerMult).toBeCloseTo(1.175, 9);
    expect(branchProfile(c, 'armor').traitShare.armored).toBeCloseTo(1.35 / 2.35, 9);
    expect(branchProfile(c, 'armor').traitShare.defensive).toBeCloseTo(1, 9);
  });

  it('frontTraitShares: piyade + yarı Altay zırhlı cephesi', () => {
    const c = mk({ altay: 50, m60t: 50 }, { infantry: 1000, armor: 100 });
    // güç: piyade 1000×1 = 1000; zırhlı 100×55×1,175 = 6462,5 → toplam 7462,5
    const armorShare = 6462.5 / 7462.5;
    const r = frontTraitShares(c, { infantry: 1000, armor: 100, air: 0, navy: 0, drones: 0 });
    expect(r.armored).toBeCloseTo(armorShare * (1.35 / 2.35), 9);
    expect(r.antiAir).toBe(0);
  });

  it('bozuk karışım (forces ile uyumsuz) çökmez; eşitleme sonra düzeltir', () => {
    const c = mk({ altay: 10 }, { armor: 40 });
    expect(branchProfile(c, 'armor').powerMult).toBeCloseTo(1.35, 9);
    const fixed = syncInventory(c);
    expect(Object.entries(fixed.inventory).filter(([k]) => MODELS[k]?.branch === 'armor').reduce((s, [, n]) => s + n, 0)).toBeCloseTo(40, 6);
  });

  it('topModels yalnız en az 1 adet tutulan modelleri döndürür (×0 görünmez)', () => {
    const c = makeCountry({ id: 'TUR', forces: { infantry: 1000, armor: 40.7, air: 0, navy: 0, drones: 0 }, inventory: { altay: 40, m60t: 0.7 } });
    expect(topModels(c, 'armor', 2).map((m) => m.id)).toEqual(['altay']);
  });
});
