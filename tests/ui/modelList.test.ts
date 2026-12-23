import { describe, expect, it } from 'vitest';
import { MODELS } from '../../src/data/models';
import { modelEntries, modelOptionLabel, modelPowerLabel, modelProducer } from '../../src/ui/modelList';
import { createGame } from '../../src/sim/game';
import { makeCountry } from '../helpers';

describe('model satırı metinleri', () => {
  it('üretici: ortak yapımlar "/" ile, genel modeller "Genel"', () => {
    expect(modelProducer(MODELS.eurofighter)).toBe('DEU/GBR/ITA/ESP');
    expect(modelProducer(MODELS.altay)).toBe('TUR');
    expect(modelProducer(MODELS['generic-air'])).toBe('Genel');
  });

  it('güç: modelPowerFactor, Türkçe ondalık virgülle', () => {
    expect(modelPowerLabel(MODELS.altay)).toBe('Güç ×1,35');
    expect(modelPowerLabel(MODELS['f-35'])).toBe('Güç ×1,8');
    expect(modelPowerLabel(MODELS['generic-armor'])).toBe('Güç ×0,63');
  });

  it('karargâh seçeneği üretici ve gücü içerir (kilitlide gerekçe de)', () => {
    const c = makeCountry({ id: 'TUR', coastal: true, techs: ['def_engine'] });
    const g = createGame([c], 'TUR');
    const entries = modelEntries(g, 'TUR', 'armor');
    const altay = entries.find((e) => e.def.id === 'altay')!;
    expect(modelOptionLabel(g, 'TUR', altay)).toContain('TUR');
    expect(modelOptionLabel(g, 'TUR', altay)).toContain('Güç ×1,35');
    const leo = entries.find((e) => e.def.id === 'leopard-2a7')!;
    expect(modelOptionLabel(g, 'TUR', leo)).toContain('DEU');
    expect(modelOptionLabel(g, 'TUR', leo)).toContain('Yalnızca');
  });
});
