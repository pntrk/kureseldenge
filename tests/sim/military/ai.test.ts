import { describe, expect, it } from 'vitest';
import { militaryAction } from '../../../src/sim/ai';
import { adjustRelation, pairKey } from '../../../src/sim/diplomacy/relations';
import { createGame, tick } from '../../../src/sim/game';
import { setDeployment } from '../../../src/sim/military/forces';
import { pendingTroops } from '../../../src/sim/military/recruit';
import { declareWar, isAtWar, warKey } from '../../../src/sim/military/war';
import { makeCountry } from '../../helpers';

const rivals = (aTroops: number, rel: number) =>
  adjustRelation(
    createGame([makeCountry({ id: 'P' }), makeCountry({ id: 'A', troops: aTroops }), makeCountry({ id: 'B', troops: 100_000 })], 'P', { A: ['B'], B: ['A'], P: [] }),
    'A',
    'B',
    rel,
  );

describe('yapay zekânın askeri kararları', () => {
  it('çok güçlü ve nefret eden yapay zekâ savaş ilan eder', () => {
    expect(isAtWar(militaryAction(rivals(1_000_000, -80), 'A'), 'A', 'B')).toBe(true);
  });

  it('yapay zekâ ilk yıl oyuncuya savaş ilan etmez, sonra edebilir', () => {
    const g = adjustRelation(createGame([makeCountry({ id: 'P', troops: 100_000 }), makeCountry({ id: 'A', troops: 1_000_000 })], 'P', { A: ['P'], P: ['A'] }), 'A', 'P', -80);
    expect(isAtWar(militaryAction(g, 'A'), 'A', 'P')).toBe(false);
    expect(isAtWar(militaryAction({ ...g, day: 364 }, 'A'), 'A', 'P')).toBe(false);
    expect(isAtWar(militaryAction({ ...g, day: 365 }, 'A'), 'A', 'P')).toBe(true);
  });

  it('yeterince güçlü değilse ya da nefret yoksa savaş ilan etmez', () => {
    expect(isAtWar(militaryAction(rivals(150_000, -80), 'A'), 'A', 'B')).toBe(false);
    expect(isAtWar(militaryAction(rivals(1_000_000, -40), 'A'), 'A', 'B')).toBe(false);
  });

  it('hasım komşu sınırına askerin %30’unu konuşlandırır', () => {
    expect(militaryAction(rivals(150_000, -40), 'A').deployments['A>B']).toBeCloseTo(45_000);
  });

  it('savaşta askerin %80’ini cepheye sürer', () => {
    const g = declareWar(rivals(150_000, -40), 'B', 'A');
    expect(militaryAction(g, 'A').deployments['A>B']).toBeCloseTo(120_000);
  });

  it('zayıfsa asker toplar', () => {
    expect(pendingTroops(militaryAction(rivals(10_000, -40), 'A'), 'A')).toBeGreaterThan(0);
  });

  it('kaybeden yapay zekâ barış ister; oyuncuya barış teklif etmez', () => {
    let g = declareWar(rivals(150_000, 40), 'A', 'B');
    g = { ...g, day: 800, wars: { [warKey('A', 'B')]: { ...g.wars[warKey('A', 'B')], control: -60 } } };
    expect(isAtWar(militaryAction(g, 'A'), 'A', 'B')).toBe(false);
    let p = createGame([makeCountry({ id: 'P' }), makeCountry({ id: 'A' })], 'P', { A: ['P'], P: ['A'] });
    p = declareWar(p, 'A', 'P');
    p = { ...p, wars: { [warKey('A', 'P')]: { ...p.wars[warKey('A', 'P')], control: -60 } } };
    expect(isAtWar(militaryAction(p, 'A'), 'A', 'P')).toBe(true);
  });

  it('savaşta cepheler, eski konuşlandırmanın sırasından etkilenmeden dağıtılır', () => {
    let g = createGame([makeCountry({ id: 'P' }), makeCountry({ id: 'A', troops: 100_000 }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })], 'P', { A: ['B', 'C'], B: ['A'], C: ['A'], P: [] });
    g = setDeployment(g, 'A', 'C', 80_000);
    g = declareWar(declareWar(g, 'B', 'A'), 'C', 'A');
    const n = militaryAction(g, 'A');
    expect(n.deployments['A>B']).toBeCloseTo(40_000);
    expect(n.deployments['A>C']).toBeCloseTo(40_000);
  });

  it('kabul edilen barıştan sonra eski cepheden askerler hemen çekilir', () => {
    let g = declareWar(rivals(150_000, 40), 'A', 'B');
    g = setDeployment(g, 'A', 'B', 120_000);
    g = { ...g, day: 800, wars: { [warKey('A', 'B')]: { ...g.wars[warKey('A', 'B')], control: -60 } } };
    const n = militaryAction(g, 'A');
    expect(isAtWar(n, 'A', 'B')).toBe(false);
    expect(n.deployments['A>B'] ?? 0).toBe(0);
  });

  it('211 ülkeli 10 yıl: çoğu ülke ayakta, oyuncunun ordusuna dokunulmaz, yıl başına < 3 sn', () => {
    const ids = Array.from({ length: 211 }, (_, i) => `K${String(i).padStart(3, '0')}`);
    const neighbors = Object.fromEntries(ids.map((id, i) => [id, [ids[(i + 1) % 211], ids[(i + 210) % 211]]]));
    const history = Object.fromEntries(ids.map((id, i) => [pairKey(id, ids[(i + 1) % 211]), ((i * 37) % 121) - 60]));
    let g = createGame(ids.map((id, i) => makeCountry({ id, gdp: 1e10 * ((i % 50) + 1), troops: 20_000 * ((i % 7) + 1) })), ids[0], neighbors, history);
    const player = g.countries[ids[0]];
    const t0 = performance.now();
    for (let d = 0; d < 3650 && g.countries[ids[0]]; d++) g = tick(g);
    expect((performance.now() - t0) / 10).toBeLessThan(3000);
    expect(Object.keys(g.countries).length).toBeGreaterThan(150);
    if (g.countries[ids[0]]) {
      expect(g.countries[ids[0]].spending).toEqual(player.spending);
      expect(Object.keys(g.deployments).some((k) => k.startsWith(`${ids[0]}>`))).toBe(false);
      expect(g.recruitment.some((r) => r.countryId === ids[0])).toBe(false);
    }
  }, 60_000);
});
