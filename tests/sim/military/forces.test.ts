import { describe, expect, it } from 'vitest';
import { createGame } from '../../../src/sim/game';
import { branchPower, deployedTotal, frontKey, quality, reserve, setDeployment, strength } from '../../../src/sim/military/forces';
import { MODELS } from '../../../src/data/models';
import { UNITS } from '../../../src/sim/military/units';
import { branchProfile } from '../../../src/sim/military/models';
import { makeCountry } from '../../helpers';

const pair = () => createGame([makeCountry({ id: 'A', troops: 100_000 }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })], 'A', { A: ['B'], B: ['A'] });

describe('askeri güçler', () => {
  it('yeni oyunda askeri durum boş', () => {
    const g = pair();
    expect(g.recruitment).toEqual([]);
    expect(g.deployments).toEqual({});
    expect(g.wars).toEqual({});
    expect(g.annexed).toEqual({});
  });

  it('kalite asker başına bütçeye bağlı ve sınırlı', () => {
    expect(quality(makeCountry())).toBeCloseTo(Math.SQRT1_2);
    expect(quality(makeCountry({ troops: 0 }))).toBe(4);
    expect(quality(makeCountry({ spending: { health: 0.06, education: 0.05, infrastructure: 0.04, military: 0 } }))).toBe(0.25);
    const infantryOnly = makeCountry({ forces: { infantry: 400_000, armor: 0, air: 0, navy: 0, drones: 0 }, doctrine: 'maneuver' });
    expect(strength(infantryOnly)).toBeCloseTo(400_000 * Math.SQRT1_2);
  });

  it('güç birlik kollarına, doktrine ve teknolojiye göre artar', () => {
    const base = { forces: { infantry: 100_000, armor: 500, air: 50, navy: 0, drones: 100 }, doctrine: 'maneuver' as const };
    const c = makeCountry(base);
    expect(branchPower(c, 'armor')).toBeCloseTo(500 * 55 * 1.2 * branchProfile(c, 'armor').powerMult);
    expect(branchPower(c, 'navy')).toBe(0);
    expect(strength(makeCountry({ ...base, techs: ['mil_infantry'] }))).toBeGreaterThan(strength(c));
    expect(branchPower(makeCountry({ ...base, doctrine: 'defense' }), 'infantry')).toBeCloseTo(100_000 * 1.15);
  });

  it('konuşlandırma yalnızca komşuya, askerle sınırlı; geçersiz girdi yok sayılır', () => {
    const g = pair();
    expect(setDeployment(g, 'A', 'B', 30_000).deployments).toEqual({ 'A>B': 30_000 });
    expect(setDeployment(g, 'A', 'B', 5e6).deployments['A>B']).toBe(100_000);
    expect(setDeployment(g, 'A', 'B', -5).deployments).toEqual({});
    for (const [to, n] of [['C', 10], ['XXX', 10], ['B', NaN]] as const) expect(setDeployment(g, 'A', to, n)).toBe(g);
    const d = setDeployment(g, 'A', 'B', 30_000);
    expect(reserve(d, 'A')).toBe(70_000);
    expect(deployedTotal(d, 'A')).toBe(30_000);
  });

  it('frontKey yönlüdür', () => {
    expect(frontKey('TUR', 'GRC')).toBe('TUR>GRC');
  });

  it('tamamı Altay olan zırhlı, tamamı M60T olandan 1,35 kat güçlü', () => {
    const base = makeCountry({ id: 'TUR' });
    const rest = (inv: Record<string, number>) => Object.fromEntries(Object.entries(inv).filter(([k]) => !['altay', 'm60t', 'leopard2', 'k2'].includes(k) && !(k in MODELS && MODELS[k].branch === 'armor')));
    const altay = { ...base, inventory: { ...rest(base.inventory), altay: base.forces.armor } };
    const m60t = { ...base, inventory: { ...rest(base.inventory), m60t: base.forces.armor } };
    expect(branchPower(altay, 'armor') / branchPower(m60t, 'armor')).toBeCloseTo(1.35, 6);
  });

  it('envanteri boş ülkede güç bugünküyle aynı (çarpan 1)', () => {
    const c = { ...makeCountry(), inventory: {} };
    expect(branchProfile(c, 'armor').powerMult).toBe(1);
    expect(branchPower(c, 'armor')).toBeCloseTo(c.forces.armor * UNITS.armor.powerPerUnit * (1 + 0) * 1, 6);
  });
});
