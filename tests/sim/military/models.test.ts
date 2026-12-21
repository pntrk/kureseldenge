import { describe, expect, it } from 'vitest';
import { MODELS } from '../../../src/data/models';
import {
  bestBuildableModel,
  buildableModels,
  canBuildModel,
  modelDef,
  modelPowerFactor,
  modelUnitCost,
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
