import { describe, expect, it } from 'vitest';
import { militaryAction } from '../../../src/sim/ai';
import { adjustRelation, pairKey } from '../../../src/sim/diplomacy/relations';
import { createGame, tick } from '../../../src/sim/game';
import { setDeployment } from '../../../src/sim/military/forces';
import { bestBuildableModel, modelUnitCost } from '../../../src/sim/military/models';
import { pendingTroops, recruitableCount, unitCost } from '../../../src/sim/military/recruit';
import { UNITS } from '../../../src/sim/military/units';
import { conquestKey, declareWar, isAtWar, warKey } from '../../../src/sim/military/war';
import { makeCountry } from '../../helpers';

const rivals = (aTroops: number, rel: number, aGdp = 1e12) =>
  adjustRelation(
    createGame([makeCountry({ id: 'P' }), makeCountry({ id: 'A', troops: aTroops, gdp: aGdp }), makeCountry({ id: 'B', troops: 100_000 })], 'P', { A: ['B'], B: ['A'], P: [] }),
    'A',
    'B',
    rel,
  );

describe('yapay zekânın askeri kararları', () => {
  it('çok güçlü ve nefret eden yapay zekâ savaş ilan eder', () => {
    expect(isAtWar(militaryAction(rivals(1_000_000, -80, 5e12), 'A', []), 'A', 'B')).toBe(true);
  });

  it('en az 3 kat güç ister: aynı ekonomiyle 10 kat asker (~2,6 kat güç) yetmez', () => {
    expect(isAtWar(militaryAction(rivals(1_000_000, -80), 'A', []), 'A', 'B')).toBe(false);
  });

  it('ilhaktan sonra iki yıl yeni savaş açmaz', () => {
    const g = rivals(1_000_000, -80, 5e12);
    const resting = { ...g, cooldowns: { [conquestKey('A')]: 730 } };
    expect(isAtWar(militaryAction(resting, 'A', []), 'A', 'B')).toBe(false);
    expect(isAtWar(militaryAction({ ...resting, day: 730 }, 'A', []), 'A', 'B')).toBe(true);
  });

  it('yapay zekâ ilk yıl oyuncuya savaş ilan etmez, sonra edebilir', () => {
    const g = adjustRelation(createGame([makeCountry({ id: 'P', troops: 100_000 }), makeCountry({ id: 'A', troops: 1_000_000, gdp: 5e12 })], 'P', { A: ['P'], P: ['A'] }), 'A', 'P', -80);
    expect(isAtWar(militaryAction(g, 'A', []), 'A', 'P')).toBe(false);
    expect(isAtWar(militaryAction({ ...g, day: 364 }, 'A', []), 'A', 'P')).toBe(false);
    expect(isAtWar(militaryAction({ ...g, day: 365 }, 'A', []), 'A', 'P')).toBe(true);
  });

  it('yeterince güçlü değilse ya da nefret yoksa savaş ilan etmez', () => {
    expect(isAtWar(militaryAction(rivals(150_000, -80), 'A', []), 'A', 'B')).toBe(false);
    expect(isAtWar(militaryAction(rivals(1_000_000, -40), 'A', []), 'A', 'B')).toBe(false);
  });

  it('hasım komşu sınırına askerin %30’unu konuşlandırır', () => {
    expect(militaryAction(rivals(150_000, -40), 'A', []).deployments['A>B']).toBeCloseTo(45_000);
  });

  it('savaşta askerin %80’ini cepheye sürer', () => {
    const g = declareWar(rivals(150_000, -40), 'B', 'A');
    expect(militaryAction(g, 'A', []).deployments['A>B']).toBeCloseTo(120_000);
  });

  it('yedek akçe kontrolü siparişi verilecek modelin maliyetiyle yapılır (kol maliyetiyle değil)', () => {
    // Hava açığı en büyük: hava kolu boş, diğer kollar dolu; ABD'nin en iyi uçağı 4. nesil (maliyet ×2,6)
    const forces = { infantry: 200_000, armor: 4_000, air: 0, navy: 0, drones: 300 };
    const game = (treasury: number) =>
      adjustRelation(
        createGame(
          [makeCountry({ id: 'P' }), makeCountry({ id: 'USA', forces, troops: 1, treasury, coastal: false }), makeCountry({ id: 'B', troops: 2_000_000 })],
          'P',
          { USA: ['B'], B: ['USA'], P: [] },
        ),
        'USA',
        'B',
        -40,
      );
    const probe = game(1e15);
    const usa = probe.countries.USA;
    const model = bestBuildableModel(usa, 'air');
    const n = UNITS.air.orderSizes[0];
    expect(modelUnitCost(usa, model)).toBeGreaterThan(2 * unitCost(usa, 'air'));
    // hazine: 2,2 × kol maliyeti < hazine < 2,2 × model maliyeti (sipariş adedi tam n)
    const between = 3.3 * n * unitCost(usa, 'air');
    expect(recruitableCount(game(between), 'USA', n, 'air')).toBe(n);
    expect(between).toBeLessThan(2.2 * n * modelUnitCost(usa, model));
    const airOrders = (g: ReturnType<typeof game>) => militaryAction(g, 'USA', []).recruitment.filter((r) => r.countryId === 'USA' && r.unitType === 'air');
    expect(airOrders(game(between))).toHaveLength(0);
    // yeterli hazinede hava siparişi verilir (kurgu doğru)
    expect(airOrders(game(2.3 * n * modelUnitCost(usa, model)))).toHaveLength(1);
  });

  it('zayıfsa asker toplar', () => {
    expect(pendingTroops(militaryAction(rivals(10_000, -40), 'A', []), 'A')).toBeGreaterThan(0);
  });

  it('kaybeden yapay zekâ barış ister; oyuncuya barış teklif etmez', () => {
    let g = declareWar(rivals(150_000, 40), 'A', 'B');
    g = { ...g, day: 800, wars: { [warKey('A', 'B')]: { ...g.wars[warKey('A', 'B')], control: -60 } } };
    expect(isAtWar(militaryAction(g, 'A', []), 'A', 'B')).toBe(false);
    let p = createGame([makeCountry({ id: 'P' }), makeCountry({ id: 'A' })], 'P', { A: ['P'], P: ['A'] });
    p = declareWar(p, 'A', 'P');
    p = { ...p, wars: { [warKey('A', 'P')]: { ...p.wars[warKey('A', 'P')], control: -60 } } };
    expect(isAtWar(militaryAction(p, 'A', []), 'A', 'P')).toBe(true);
  });

  it('savaşta cepheler, eski konuşlandırmanın sırasından etkilenmeden dağıtılır', () => {
    let g = createGame([makeCountry({ id: 'P' }), makeCountry({ id: 'A', troops: 100_000 }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })], 'P', { A: ['B', 'C'], B: ['A'], C: ['A'], P: [] });
    g = setDeployment(g, 'A', 'C', 80_000);
    g = declareWar(declareWar(g, 'B', 'A'), 'C', 'A');
    const n = militaryAction(g, 'A', []);
    expect(n.deployments['A>B']).toBeCloseTo(40_000);
    expect(n.deployments['A>C']).toBeCloseTo(40_000);
  });

  it('kabul edilen barıştan sonra eski cepheden askerler hemen çekilir', () => {
    let g = declareWar(rivals(150_000, 40), 'A', 'B');
    g = setDeployment(g, 'A', 'B', 120_000);
    g = { ...g, day: 800, wars: { [warKey('A', 'B')]: { ...g.wars[warKey('A', 'B')], control: -60 } } };
    const n = militaryAction(g, 'A', []);
    expect(isAtWar(n, 'A', 'B')).toBe(false);
    expect(n.deployments['A>B'] ?? 0).toBe(0);
  });

});
