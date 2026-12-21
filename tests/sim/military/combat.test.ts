import { describe, expect, it } from 'vitest';
import { driftRelations } from '../../../src/sim/diplomacy/effects';
import { getRelation } from '../../../src/sim/diplomacy/relations';
import { proposeTreaty } from '../../../src/sim/diplomacy/treaties';
import { stepEconomy } from '../../../src/sim/economy';
import { createGame, tick } from '../../../src/sim/game';
import { resolveCombat } from '../../../src/sim/military/combat';
import { militaryGrowth, militaryStability } from '../../../src/sim/military/effects';
import { deployedTotal, setDeployment } from '../../../src/sim/military/forces';
import { orderTroops } from '../../../src/sim/military/recruit';
import { declareWar, warKey } from '../../../src/sim/military/war';
import type { GameState } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';

const front = (aTroops: number, bTroops: number, extra: Partial<GameState> = {}) => {
  let g = createGame([makeCountry({ id: 'A', troops: aTroops }), makeCountry({ id: 'B', troops: bTroops }), makeCountry({ id: 'C' })], 'C', { A: ['B'], B: ['A', 'C'], C: ['B'] });
  g = setDeployment(setDeployment(declareWar(g, 'A', 'B'), 'A', 'B', aTroops), 'B', 'A', bTroops);
  return { ...g, ...extra };
};
const withControl = (g: GameState, control: number): GameState => ({ ...g, wars: { ...g.wars, [warKey('A', 'B')]: { ...g.wars[warKey('A', 'B')], control } } });

describe('çatışma ve ilhak', () => {
  it('güçlü saldıran ilerler, iki taraf da kayıp verir', () => {
    const g = resolveCombat(front(400_000, 100_000));
    expect(g.wars[warKey('A', 'B')].control).toBeGreaterThan(0);
    expect(g.countries.A.troops).toBeLessThan(400_000);
    expect(g.countries.B.troops).toBeLessThan(100_000);
    expect(g.deployments['B>A']).toBeLessThanOrEqual(g.countries.B.troops);
  });

  it('savunan avantajı: eşit kuvvette saldıran geri düşer', () => {
    expect(resolveCombat(front(100_000, 100_000)).wars[warKey('A', 'B')].control).toBeLessThan(0);
  });

  it('küçük ülke, devin tek zayıf cephesini yense de onu ilhak edemez', () => {
    let g = createGame([makeCountry({ id: 'A', troops: 1_000_000 }), makeCountry({ id: 'B', troops: 30_000, gdp: 4e10 })], null, { A: ['B'], B: ['A'] });
    g = setDeployment(setDeployment(declareWar(g, 'A', 'B'), 'A', 'B', 10_000), 'B', 'A', 30_000);
    for (let i = 0; i < 3650; i++) g = resolveCombat(g);
    expect(g.countries.A).toBeDefined();
    expect(g.wars[warKey('A', 'B')].control).toBeGreaterThan(-50);
  });

  it('askeri kalmayan ülkenin boş konuşlandırma kaydı silinir', () => {
    let g = createGame([makeCountry({ id: 'A', troops: 0 }), makeCountry({ id: 'B' })], null, { A: ['B'], B: ['A'] });
    g = { ...declareWar(g, 'A', 'B'), deployments: { 'A>B': 100 } };
    expect(Object.keys(resolveCombat(g).deployments)).not.toContain('A>B');
  });

  it('çatışmada sıfıra inen konuşlandırma kaydı silinir', () => {
    let g = createGame([makeCountry({ id: 'A', troops: 300_000 }), makeCountry({ id: 'B', troops: 1_000_000 })], null, { A: ['B'], B: ['A'] });
    g = setDeployment(setDeployment(declareWar(g, 'A', 'B'), 'A', 'B', 300_000), 'B', 'A', 1e-6);
    expect(Object.keys(resolveCombat(g).deployments)).not.toContain('B>A');
  });

  it('komşu olmayan savaş deniz savaşıdır; donanmasız saldıran ilerleyemez', () => {
    let g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' }), makeCountry({ id: 'D' })], 'A', { A: ['B'], B: ['A'], D: [] });
    const war = { attacker: 'A', defender: 'D', since: 0, control: 0, kind: 'naval' as const, attackerStance: 'balanced' as const, defenderStance: 'defense' as const, attackerCasualties: 0, defenderCasualties: 0 };
    g = setDeployment({ ...g, wars: { [warKey('A', 'D')]: war } }, 'A', 'D', 100_000);
    const n = resolveCombat(g);
    expect(n.countries.A.forces.navy).toBe(0);
    expect(n.wars[warKey('A', 'D')].control).toBeLessThan(0);
  });

  it('çatışma, savaş kaydına kayıpları ve günlük dökümü yazar', () => {
    const n = resolveCombat(front(400_000, 100_000)).wars[warKey('A', 'B')];
    expect(n.attackerCasualties).toBeGreaterThan(0);
    expect(n.defenderCasualties).toBeGreaterThan(0);
    expect(n.lastBreakdown?.dailyDelta).toBeCloseTo(n.control);
    expect(n.lastBreakdown?.attackerBranches.infantry).toBeGreaterThan(0);
  });

  it('cephe 100 olunca ilhak: referanslar temizlenir, komşuluk devralınır', () => {
    let g = front(400_000, 100_000);
    g = proposeTreaty(g, 'B', 'C', 'trade').state;
    g = orderTroops(g, 'B', 1000);
    g = withControl({ ...g, annexed: { X: 'B' } }, 99.99);
    const n = resolveCombat(g);
    expect(n.countries.B).toBeUndefined();
    expect(n.annexed).toEqual({ X: 'A', B: 'A' });
    expect(Object.keys(n.wars)).toEqual([]);
    expect(Object.keys(n.treaties).some((k) => k.includes('B'))).toBe(false);
    expect(Object.keys(n.deployments).some((k) => k.includes('B'))).toBe(false);
    expect(n.recruitment.some((r) => r.countryId === 'B')).toBe(false);
    expect(n.neighbors.A).toEqual(['C']);
    expect(n.neighbors.C).toEqual(['A']);
    expect(n.neighbors.B).toBeUndefined();
    expect(n.countries.A.population).toBe(160e6);
    expect(n.log.at(-1)?.text).toContain('ilhak etti');
  });

  it('çok cepheli savaşta değerler negatife düşmez ve konuşlandırma askeri aşmaz', () => {
    let g = createGame(['A', 'B', 'C'].map((id) => makeCountry({ id, troops: 100_000 })), null, { A: ['B', 'C'], B: ['A'], C: ['A'] });
    g = declareWar(declareWar(g, 'B', 'A'), 'C', 'A');
    g = setDeployment(setDeployment(g, 'B', 'A', 100_000), 'C', 'A', 100_000);
    g = setDeployment(setDeployment(g, 'A', 'B', 50_000), 'A', 'C', 50_000);
    for (let i = 0; i < 2000 && g.countries.A; i++) g = resolveCombat(g);
    for (const c of Object.values(g.countries)) expect(c.troops).toBeGreaterThanOrEqual(0);
    for (const [k, v] of Object.entries(g.deployments)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(g.countries[k.split('>')[0]].troops);
    }
    for (const id of Object.keys(g.countries)) expect(deployedTotal(g, id)).toBeLessThanOrEqual(g.countries[id].troops + 1e-6);
  });

  it('savaş ve işgal ekonomi ve istikrar nedenleri olarak görünür; toplam kuralı tutar', () => {
    const g = withControl(front(400_000, 100_000), 50);
    expect(militaryGrowth(g, 'B').map((r) => r.label)).toEqual(['Savaş', 'İşgal']);
    expect(militaryGrowth(g, 'B')[1].amount).toBeCloseTo(-0.025);
    expect(militaryStability(g, 'A').map((r) => r.label)).toEqual(['Savaş yorgunluğu']);
    const { changes } = stepEconomy(g.countries.B, militaryGrowth(g, 'B'), militaryStability(g, 'B'));
    const st = changes.find((c) => c.stat === 'stability')!;
    expect(st.reasons.map((r) => r.label)).toContain('İşgal');
    expect(Math.abs(st.reasons.reduce((s, r) => s + r.amount, 0) - st.delta)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(st.delta)));
  });

  it('oyuncu ilhak edilince tick çökmez ve günlüğe yazılır', () => {
    const g = withControl({ ...front(400_000, 100_000), playerId: 'B' }, 99.99);
    const n = tick(g);
    expect(n.countries.B).toBeUndefined();
    expect(n.lastChanges).toEqual([]);
    expect(n.log.some((e) => e.text.includes('Ülken'))).toBe(true);
    expect(() => tick(n)).not.toThrow();
  });

  it('savaşan çiftin ilişkisi −50 yönüne kayar', () => {
    const g = driftRelations(front(1, 1));
    expect(getRelation(g, 'A', 'B')).toBeCloseTo(-50);
  });
});
