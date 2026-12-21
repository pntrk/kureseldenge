import { describe, expect, it } from 'vitest';
import { createGame } from '../../../src/sim/game';
import { resolveCombat } from '../../../src/sim/military/combat';
import {
  assignArmyGroup,
  buildTemplateForces,
  createArmyGroup,
  dissolveArmyGroup,
  freeReserveForces,
  frontBranchForces,
  groupManpower,
  groupsOf,
  initialPlayerGroups,
  recallInvalidGroups,
  updateArmyGroup,
} from '../../../src/sim/military/groups';
import { manpowerTotal } from '../../../src/sim/military/units';
import { declareWar, warKey } from '../../../src/sim/military/war';
import type { Forces } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';

const F = (infantry: number, armor = 0, air = 0, navy = 0, drones = 0): Forces => ({ infantry, armor, air, navy, drones });

const world = () =>
  createGame(
    [makeCountry({ id: 'A', forces: F(100_000, 1000, 100, 0, 200) }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })],
    'A',
    { A: ['B'], B: ['A'], C: [] },
  );

describe('ordu grupları', () => {
  it('yeni oyunda oyuncuya başlangıç grubu verilir; kıyı ülkesine donanma grubu da', () => {
    const g = world();
    expect(groupsOf(g, 'A').map((x) => x.name)).toEqual(['1. Müşterek Ordu']);
    expect(g.armyGroups.every((x) => x.ownerId === 'A')).toBe(true); // yapay zekânın grubu yok
    const sea = initialPlayerGroups(makeCountry({ id: 'S', coastal: true, forces: F(1000, 0, 10, 10, 0) }));
    expect(sea.map((x) => x.role)).toEqual(['mixed', 'fleet']);
    expect(sea[1].forces.navy).toBe(7);
  });

  it('şablon serbest yedekten pay alır; kıyısız ülkede gemi koymaz', () => {
    expect(buildTemplateForces(F(1000, 100, 10, 10, 20), 'airWing', false)).toEqual(F(50, 0, 7, 0, 15));
  });

  it('grup kurulumu serbest yedekle sınırlı; boş grup kurulmaz', () => {
    let g = world();
    const free = freeReserveForces(g, 'A');
    expect(free.infantry).toBe(100_000 - g.armyGroups[0].forces.infantry);
    g = createArmyGroup(g, 'A', { name: '  Kuzey  ', role: 'assault', forces: F(1e9, 1e9) });
    const created = groupsOf(g, 'A')[1];
    expect(created.name).toBe('Kuzey');
    expect(created.stance).toBe('assault');
    expect(created.forces.infantry).toBe(free.infantry);
    expect(freeReserveForces(g, 'A').infantry).toBe(0);
    expect(g.log.at(-1)?.text).toContain('Yeni birlik kuruldu');
    expect(createArmyGroup(g, 'A', { name: 'Boş', role: 'defense', forces: F(10) })).toBe(g);
  });

  it('cepheye atama konuşlandırmayı grup personeliyle eşler; geçersiz hedef yedeğe döner', () => {
    let g = world();
    const id = g.armyGroups[0].id;
    g = assignArmyGroup(g, 'A', id, 'B');
    expect(g.deployments['A>B']).toBe(groupManpower(g.armyGroups[0]));
    g = assignArmyGroup(g, 'A', id, 'C'); // komşu değil, savaş yok
    expect(g.armyGroups[0].assignedTo).toBeNull();
    expect(g.deployments['A>B']).toBeUndefined();
  });

  it('güncelleme ve dağıtma', () => {
    let g = world();
    const id = g.armyGroups[0].id;
    g = updateArmyGroup(g, 'A', id, { name: 'Yeni Ad', stance: 'defense', forces: F(10, 0, 0, 5, 0) });
    expect(g.armyGroups[0]).toMatchObject({ name: 'Yeni Ad', stance: 'defense', forces: F(10) });
    expect(updateArmyGroup(g, 'B', id, { name: 'x' })).toBe(g);
    g = dissolveArmyGroup(assignArmyGroup(g, 'A', id, 'B'), 'A', id);
    expect(groupsOf(g, 'A')).toEqual([]);
    expect(g.deployments['A>B']).toBeUndefined();
  });

  it('cepheye atanmış gruplar savaşta kol dağılımını belirler ve kayıp alır', () => {
    let g = declareWar(world(), 'A', 'B');
    const id = g.armyGroups[0].id;
    g = assignArmyGroup(g, 'A', id, 'B');
    const front = frontBranchForces(g, 'A', 'B', 0);
    expect(front.fromGroups).toBe(true);
    expect(front.forces).toEqual(g.armyGroups[0].forces);
    const before = manpowerTotal(g.armyGroups[0].forces);
    g = resolveCombat(g);
    expect(manpowerTotal(g.armyGroups[0].forces)).toBeLessThan(before);
    for (const u of ['infantry', 'armor', 'air', 'drones'] as const) expect(g.armyGroups[0].forces[u]).toBeLessThanOrEqual(g.countries.A.forces[u] + 1e-6);
  });

  it('grupsuz cephede ulusal ordunun konuşlandırma payı kullanılır', () => {
    const g = world();
    const f = frontBranchForces(g, 'B', 'A', g.countries.B.troops / 2);
    expect(f.fromGroups).toBe(false);
    expect(f.forces.infantry).toBeCloseTo(g.countries.B.forces.infantry / 2);
  });

  it('barıştan sonra denizaşırı cephedeki grup yedeğe çekilir', () => {
    let g = world();
    const id = g.armyGroups[0].id;
    g = { ...g, wars: { [warKey('A', 'C')]: { attacker: 'A', defender: 'C', since: 0, control: 0, kind: 'naval', attackerStance: 'balanced', defenderStance: 'defense', attackerCasualties: 0, defenderCasualties: 0 } } };
    g = assignArmyGroup(g, 'A', id, 'C');
    expect(g.armyGroups[0].assignedTo).toBe('C');
    g = recallInvalidGroups({ ...g, wars: {} });
    expect(g.armyGroups[0].assignedTo).toBeNull();
    expect(g.deployments['A>C']).toBeUndefined();
  });
});
