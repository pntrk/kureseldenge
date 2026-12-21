import { describe, expect, it } from 'vitest';
import { ARMS_COOLDOWN_DAYS, ARMS_DELIVERY_DAYS, ARMS_PACKAGES, armsPackagePrice, buyArms, evaluateArmsBuy, evaluateArmsExport, exportArms } from '../../../src/sim/diplomacy/arms';
import { adjustRelation, getRelation } from '../../../src/sim/diplomacy/relations';
import { imposeSanction } from '../../../src/sim/diplomacy/treaties';
import { createGame } from '../../../src/sim/game';
import { pendingTroops, processRecruitment, unitCost } from '../../../src/sim/military/recruit';
import { UNITS } from '../../../src/sim/military/units';
import { declareWar } from '../../../src/sim/military/war';
import { makeCountry } from '../../helpers';

// P: oyuncu (alıcı), S: ileri teknolojili büyük satıcı
const world = (rel = 20) =>
  adjustRelation(
    createGame(
      [makeCountry({ id: 'P', name: 'Oyuncu', treasury: 1e11 }), makeCountry({ id: 'S', name: 'Satıcı', gdp: 2e13, population: 3e8, techs: ['ind_ports', 'ind_modular'] })],
      'P',
      { P: ['S'], S: ['P'] },
    ),
    'P',
    'S',
    rel,
  );

describe('silah ticareti', () => {
  it('fiyat satıcının üretim maliyeti + %18', () => {
    const s = world().countries.S;
    expect(armsPackagePrice(s, 'armor')).toBeCloseTo(80 * unitCost(s, 'armor') * 1.18);
  });

  it('kabul edilen alım: hazineden ödenir, 30 günde gelir, ilişki artar, bekleme başlar', () => {
    const g = world();
    const price = armsPackagePrice(g.countries.S, 'armor');
    const { state, result } = buyArms(g, 'P', 'S', 'armor');
    expect(result.accepted).toBe(true);
    expect(state.countries.P.treasury).toBeCloseTo(1e11 - price);
    expect(state.countries.S.treasury).toBeCloseTo(g.countries.S.treasury + price);
    expect(state.recruitment).toEqual([{ countryId: 'P', unitType: 'armor', count: 80, arrives: ARMS_DELIVERY_DAYS, source: 'import' }]);
    expect(pendingTroops(state, 'P')).toBe(80 * UNITS.armor.manpowerPerUnit);
    expect(getRelation(state, 'P', 'S')).toBe(26);
    expect(state.log.at(-1)?.text).toContain('satın alındı');
    expect(evaluateArmsBuy(state, 'P', 'S', 'armor').reasons[0].label).toContain('bekleme süresi');
    const arrived = processRecruitment({ ...state, day: ARMS_DELIVERY_DAYS });
    expect(arrived.countries.P.forces.armor).toBe(g.countries.P.forces.armor + ARMS_PACKAGES.armor.count);
    expect(evaluateArmsBuy({ ...state, day: ARMS_COOLDOWN_DAYS }, 'P', 'S', 'armor').blocked).toBeUndefined();
  });

  it('kötü ilişkide ret: durum değişmez, puan ve eşik döner', () => {
    const g = world(-40);
    const { state, result } = buyArms(g, 'P', 'S', 'air');
    expect(result.accepted).toBe(false);
    expect(result.threshold).toBe(5);
    expect(state).toBe(g);
  });

  it('savaş, yaptırım, kıyı ve hazine engelleri', () => {
    const g = world();
    expect(evaluateArmsBuy(declareWar(g, 'S', 'P'), 'P', 'S', 'armor').reasons[0].label).toBe('Savaştasınız');
    expect(evaluateArmsBuy(imposeSanction(g, 'S', 'P'), 'P', 'S', 'armor').reasons[0].label).toContain('Yaptırım');
    expect(evaluateArmsBuy(g, 'P', 'S', 'navy').reasons[0].label).toContain('kıyısı');
    const broke = { ...g, countries: { ...g.countries, P: { ...g.countries.P, treasury: 0 } } };
    expect(evaluateArmsBuy(broke, 'P', 'S', 'armor').reasons[0].label).toBe('Hazine yetersiz');
    expect(evaluateArmsBuy(g, 'P', 'P', 'armor').blocked).toBe(true);
  });

  it('ihracat: teknoloji üstünlüğü ve alıcının savaşta olması kabulü kolaylaştırır', () => {
    const g = adjustRelation(
      createGame(
        [makeCountry({ id: 'P', techs: ['ind_ports', 'ind_modular', 'mil_infantry'] }), makeCountry({ id: 'B', treasury: 1e11 }), makeCountry({ id: 'E' })],
        'P',
        { P: ['B'], B: ['P', 'E'], E: ['B'] },
      ),
      'P',
      'B',
      5,
    );
    const calm = evaluateArmsExport(g, 'P', 'B', 'drones');
    const urgent = evaluateArmsExport(declareWar(g, 'E', 'B'), 'P', 'B', 'drones');
    expect(urgent.score - calm.score).toBe(25);
    const { state, result } = exportArms(declareWar(g, 'E', 'B'), 'P', 'B', 'drones');
    expect(result.accepted).toBe(true);
    expect(state.recruitment.at(-1)).toMatchObject({ countryId: 'B', unitType: 'drones', source: 'import' });
    expect(state.log.at(-1)?.text).toContain('ihraç edildi');
  });
});
