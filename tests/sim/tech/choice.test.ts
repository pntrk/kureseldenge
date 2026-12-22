import { describe, expect, it } from 'vitest';
import { createGame } from '../../../src/sim/game';
import { declareWar } from '../../../src/sim/military/war';
import { rankResearch } from '../../../src/sim/tech/choice';
import type { Country } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';

const world = (me: Partial<Country> = {}) => createGame([makeCountry({ id: 'TUR', debt: 0, ...me }), makeCountry({ id: 'GRC' })], 'TUR', { TUR: ['GRC'], GRC: ['TUR'] });

describe('araştırma sırası', () => {
  it('sıralama yapay zekânın bugünkü seçimiyle aynıdır (savaş, borç, kıyı, barış)', () => {
    expect(rankResearch(world(), 'TUR')).toEqual(['eco_digital', 'cyb_shield', 'ind_ports', 'mil_infantry']);
    expect(rankResearch(world({ coastal: true }), 'TUR')).toEqual(['eco_digital', 'ind_ports', 'cyb_shield', 'mil_infantry']);
    expect(rankResearch(declareWar(world(), 'GRC', 'TUR'), 'TUR')).toEqual(['mil_infantry', 'cyb_shield', 'eco_digital', 'ind_ports']);
    expect(rankResearch(declareWar(world({ debt: 0.9e12 }), 'GRC', 'TUR'), 'TUR')).toEqual(['mil_infantry', 'eco_digital', 'cyb_shield', 'ind_ports']);
  });

  it('yuva doluysa ya da ülke yoksa boştur', () => {
    expect(rankResearch(world({ research: [{ techId: 'eco_digital', progress: 0, cost: 100 }] }), 'TUR')).toEqual([]);
    expect(rankResearch(world(), 'YOK')).toEqual([]);
  });
});
