import { realStart } from '../../realStart';
import { describe, expect, it } from 'vitest';
import { createGame } from '../../../src/sim/game';
import { declareWar } from '../../../src/sim/military/war';
import { rankResearch } from '../../../src/sim/tech/choice';
import type { Country } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';

const world = (me: Partial<Country> = {}) => createGame([makeCountry({ id: 'TUR', debt: 0, ...me }), makeCountry({ id: 'GRC' })], 'TUR', { TUR: ['GRC'], GRC: ['TUR'] });

describe('araştırma sırası', () => {
  const order = (s: Parameters<typeof rankResearch>[0], ...ids: string[]) => rankResearch(s, 'TUR').filter((t) => ids.includes(t));
  it('barışta ekonomi, savaşta ordu öne geçer; kıyı ve borç sırayı değiştirir', () => {
    const four = ['eco_digital', 'cyb_shield', 'ind_ports', 'mil_infantry'];
    expect(order(world(), ...four)).toEqual(['eco_digital', 'cyb_shield', 'ind_ports', 'mil_infantry']);
    expect(order(world({ coastal: true }), ...four)).toEqual(['eco_digital', 'ind_ports', 'cyb_shield', 'mil_infantry']);
    expect(order(declareWar(world(), 'GRC', 'TUR'), ...four)).toEqual(['mil_infantry', 'cyb_shield', 'eco_digital', 'ind_ports']);
    expect(order(declareWar(world({ debt: 0.9e12 }), 'GRC', 'TUR'), ...four)).toEqual(['mil_infantry', 'eco_digital', 'cyb_shield', 'ind_ports']);
  });

  it('enerjisi dışarıdan gelen ve huzursuz ülke o dalları öne alır', () => {
    const at = (s: Parameters<typeof rankResearch>[0], id: string) => rankResearch(s, 'TUR').indexOf(id as never);
    expect(at(world({ stability: 20 }), 'soc_health')).toBeLessThan(at(world({ stability: 80 }), 'soc_health'));
    const real = realStart('TUR');
    const needy = (self: number) => ({ ...real, countries: { ...real.countries, TUR: { ...real.countries.TUR, techs: [], research: [] } }, trade: { ...real.trade!, supply: { ...real.trade!.supply, TUR: { ...real.trade!.supply.TUR, energy: { ...real.trade!.supply.TUR.energy, self } } } } });
    expect(at(needy(0), 'nrg_grid')).toBeLessThan(at(needy(1), 'nrg_grid'));
  });

  it('yuva doluysa ya da ülke yoksa boştur', () => {
    expect(rankResearch(world({ research: [{ techId: 'eco_digital', progress: 0, cost: 100 }] }), 'TUR')).toEqual([]);
    expect(rankResearch(world(), 'YOK')).toEqual([]);
  });
});
