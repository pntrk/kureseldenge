import { describe, expect, it } from 'vitest';
import { createGame } from '../../../src/sim/game';
import { branchPower, deployedTotal, frontKey, quality, reserve, setDeployment, strength } from '../../../src/sim/military/forces';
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
    expect(branchPower(c, 'armor')).toBeCloseTo(500 * 55 * 1.2);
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
});
