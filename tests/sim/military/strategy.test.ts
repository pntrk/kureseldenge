import { describe, expect, it } from 'vitest';
import { adjustRelation, getRelation, hasTreaty, isSanctioning } from '../../../src/sim/diplomacy/relations';
import { imposeSanction } from '../../../src/sim/diplomacy/treaties';
import { createGame, tick } from '../../../src/sim/game';
import { annex, resolveCombat, settlePeace } from '../../../src/sim/military/combat';
import { setDeployment } from '../../../src/sim/military/forces';
import { orderUnits, recruitableCount } from '../../../src/sim/military/recruit';
import {
  addThreat,
  coalitionAgainst,
  evaluatePeaceOption,
  fuelSupplyFactor,
  garrisonCoverage,
  occupationsOf,
  overextensionOf,
  setOccupationPolicy,
  stepCoalitionsAndProxyAid,
  stepStrategicDynamics,
  terrainForCountry,
  truceUntil,
  warScoreFor,
} from '../../../src/sim/military/strategy';
import { canDeclareWar, declareWar, warKey } from '../../../src/sim/military/war';
import { supportTarget } from '../../../src/sim/politics';
import type { GameState } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';

describe('stratejik derinlik, işgal, koalisyon ve barış masası', () => {
  it('dağlık arazi, açık ovaya kıyasla savunmayı güçlendirir ve ilerlemeyi yavaşlatır', () => {
    const run = (defTerrain: 'plains' | 'mountain') => {
      let g = createGame(
        [
          makeCountry({ id: 'A', troops: 300_000, gdp: 3e12, terrain: 'plains' }),
          makeCountry({ id: 'B', troops: 100_000, gdp: 1e12, terrain: defTerrain }),
        ],
        null,
        { A: ['B'], B: ['A'] },
      );
      g = declareWar(g, 'A', 'B');
      g = setDeployment(setDeployment(g, 'A', 'B', 300_000), 'B', 'A', 100_000);
      return resolveCombat(g).wars[warKey('A', 'B')].lastBreakdown!;
    };
    const plains = run('plains');
    const mountain = run('mountain');
    expect(mountain.defenderPower).toBeGreaterThan(plains.defenderPower * 1.15);
    expect(mountain.dailyDelta).toBeLessThan(plains.dailyDelta * 0.75);
    expect(terrainForCountry('TUR', true, 8)).toBe('mountain');
    expect(terrainForCountry('JPN', true, 0)).toBe('island');
    expect(terrainForCountry('RUS', true, 14)).toBe('vast');
  });

  it('yaptırımlar ve yüksek enerji fiyatı mekanize ordunun yakıt ikmalini düşürür', () => {
    const heavy = { infantry: 40_000, armor: 1500, air: 200, navy: 0, drones: 300 };
    let g = createGame(
      [
        makeCountry({ id: 'A', forces: heavy, exports: ['agriculture'] }),
        makeCountry({ id: 'B', exports: ['oil'] }),
        makeCountry({ id: 'C' }),
        makeCountry({ id: 'D' }),
      ],
      'A',
      { A: ['B', 'C', 'D'], B: ['A'], C: ['A'], D: ['A'] },
    );
    const baseline = fuelSupplyFactor(g, 'A');
    g = { ...g, energyPrice: 1.75 };
    g = imposeSanction(imposeSanction(imposeSanction(g, 'B', 'A'), 'C', 'A'), 'D', 'A');
    const squeezed = fuelSupplyFactor(g, 'A');
    const exporterFuel = fuelSupplyFactor(g, 'B');
    expect(squeezed).toBeLessThan(baseline - 0.15);
    expect(exporterFuel).toBeGreaterThan(squeezed);
  });

  it('uzayan savaş savaş yorgunluğunu biriktirir, halk desteğini ve muharebe gücünü düşürür', () => {
    let g = createGame(
      [
        makeCountry({ id: 'A', troops: 150_000, regime: 'democracy' }),
        makeCountry({ id: 'B', troops: 150_000, regime: 'authoritarian' }),
      ],
      'A',
      { A: ['B'], B: ['A'] },
    );
    const supportBefore = supportTarget(g, 'A');
    g = declareWar(g, 'A', 'B');
    g = setDeployment(setDeployment(g, 'A', 'B', 150_000), 'B', 'A', 150_000);
    for (let i = 0; i < 200; i++) {
      g = stepStrategicDynamics(resolveCombat({ ...g, day: i + 1 }));
    }
    expect(g.countries.A.warExhaustion).toBeGreaterThan(10);
    expect(g.countries.A.warExhaustion).toBeGreaterThan(g.countries.B.warExhaustion);
    expect(supportTarget(g, 'A')).toBeLessThan(supportBefore - 5);
  });

  it('ilhak hemen %25 GSYİH verir, yüksek direnişli işgal kaydı ve garnizon yükü oluşturur; politika direniş/uyum hızını belirler', () => {
    const base = createGame(
      [
        makeCountry({ id: 'A', troops: 200_000, gdp: 1e12 }),
        makeCountry({ id: 'B', troops: 50_000, gdp: 1e12, population: 40e6 }),
        makeCountry({ id: 'C', gdp: 1e12 }),
      ],
      'A',
      { A: ['B'], B: ['A', 'C'], C: ['B'] },
    );
    const g0 = annex(declareWar(base, 'A', 'B'), 'A', 'B');
    expect(g0.countries.B).toBeUndefined();
    expect(g0.countries.A.gdp).toBeCloseTo(1.25e12, -6);
    expect(occupationsOf(g0, 'A').length).toBe(1);
    expect(g0.occupations.B.resistance).toBeGreaterThan(50);
    expect(g0.occupations.B.garrisonNeeded).toBeGreaterThan(0);
    expect(overextensionOf(g0, 'A')).toBeGreaterThan(20);
    expect(g0.countries.A.threat).toBeGreaterThan(20);
    expect(garrisonCoverage(g0, 'A')).toBe(1);

    let harsh = setOccupationPolicy(g0, 'A', 'B', 'harsh');
    let lenient = setOccupationPolicy(g0, 'A', 'B', 'lenient');
    for (let i = 0; i < 60; i++) {
      harsh = stepStrategicDynamics({ ...harsh, day: i + 1 });
      lenient = stepStrategicDynamics({ ...lenient, day: i + 1 });
    }
    expect(harsh.occupations.B.resistance).toBeLessThan(lenient.occupations.B.resistance);
    expect(lenient.occupations.B.compliance).toBeGreaterThan(harsh.occupations.B.compliance);
    expect(lenient.countries.A.gdp).toBeGreaterThan(g0.countries.A.gdp);
  });

  it('yüksek tehditte koalisyon kurulur, ortak ambargo uygulanır ve saldırganın kurbanına silah yardımı gider', () => {
    let g = createGame(
      [
        makeCountry({ id: 'AGG', gdp: 3e12, troops: 300_000 }),
        makeCountry({ id: 'VIC', gdp: 5e11, troops: 80_000 }),
        makeCountry({ id: 'GP1', gdp: 8e12, troops: 400_000 }),
        makeCountry({ id: 'GP2', gdp: 7e12, troops: 350_000 }),
        makeCountry({ id: 'NB1', gdp: 1e12, troops: 150_000 }),
      ],
      'AGG',
      { AGG: ['VIC', 'NB1'], VIC: ['AGG'], NB1: ['AGG'], GP1: [], GP2: [] },
    );
    g = declareWar(g, 'AGG', 'VIC');
    g = addThreat(g, 'AGG', 60, true);
    g = adjustRelation(adjustRelation(adjustRelation(g, 'GP1', 'AGG', -40), 'GP2', 'AGG', -40), 'NB1', 'AGG', -40);
    const victimArmorBefore = g.countries.VIC.forces.armor;
    const victimDronesBefore = g.countries.VIC.forces.drones;

    g = stepCoalitionsAndProxyAid({ ...g, day: 15 });
    const col = coalitionAgainst(g, 'AGG');
    expect(col).not.toBeNull();
    expect(col!.members.length).toBeGreaterThanOrEqual(2);
    expect(col!.members.some((m) => isSanctioning(g, m, 'AGG'))).toBe(true);
    expect(g.countries.VIC.forces.armor).toBeGreaterThan(victimArmorBefore);
    expect(g.countries.VIC.forces.drones).toBeGreaterThan(victimDronesBefore);
  });

  it('oyuncu %100 zafer kazanınca otomatik ilhak yerine Barış Masasını bekler ve 5 seçenek eksiksiz işler', () => {
    const setup = (control: number): GameState => {
      let g = createGame(
        [
          makeCountry({ id: 'A', troops: 400_000, gdp: 3e12, treasury: 5e10 }),
          makeCountry({ id: 'B', troops: 100_000, gdp: 1e12, treasury: 4e10, forces: { infantry: 60_000, armor: 500, air: 80, navy: 10, drones: 200 } }),
          makeCountry({ id: 'C', gdp: 2e12 }),
        ],
        'A',
        { A: ['B'], B: ['A', 'C'], C: ['B'] },
      );
      g = declareWar(g, 'A', 'B');
      g = setDeployment(setDeployment(g, 'A', 'B', 400_000), 'B', 'A', 100_000);
      return { ...g, wars: { ...g.wars, [warKey('A', 'B')]: { ...g.wars[warKey('A', 'B')], control } } };
    };

    // 1) Oyuncu zaferinde 99.99 -> 100'de bekler, otomatik ilhak etmez
    const held = resolveCombat(setup(99.99));
    expect(held.countries.B).toBeDefined();
    expect(held.wars[warKey('A', 'B')].control).toBe(100);
    expect(warScoreFor(held, held.wars[warKey('A', 'B')], 'A')).toBeGreaterThanOrEqual(90);

    // 2) Beyaz Barış: savaş biter, 3 yıl ateşkes yazılır
    const wp = settlePeace(setup(10), 'A', 'B', 'whitePeace');
    expect(wp.ok).toBe(true);
    expect(wp.state.wars[warKey('A', 'B')]).toBeUndefined();
    expect(truceUntil(wp.state, 'A', 'B')).toBeGreaterThan(0);
    expect(canDeclareWar(wp.state, 'A', 'B')).toContain('ateşkes');

    // 3) Savaş Tazminatı: acil nakit + 3 yıllık tazminat kaydı
    const rep = settlePeace(setup(40), 'A', 'B', 'reparations');
    expect(rep.ok).toBe(true);
    expect(rep.state.countries.A.treasury).toBeGreaterThan(setup(40).countries.A.treasury);
    expect(rep.state.reparations.length).toBe(1);

    // 4) Silahsızlandırma: ağır silahlar düşer, 5 yıl savaş/ağır üretim engellenir
    const demil = settlePeace(setup(55), 'A', 'B', 'demilitarize');
    expect(demil.ok).toBe(true);
    expect(demil.state.countries.B.forces.armor).toBeLessThan(300);
    expect(demil.state.countries.B.demilitarizedUntil).toBeGreaterThan(1000);
    expect(canDeclareWar(demil.state, 'B', 'C')).toContain('Silahsızlandırma');
    expect(recruitableCount(demil.state, 'B', 10, 'armor')).toBe(0);
    expect(orderUnits(demil.state, 'B', 'armor', 10)).toBe(demil.state);

    // 5) Uydu Devlet: ittifak + overlordId + haraç akışı + işgal direnişi yok
    const vas = settlePeace(setup(80), 'A', 'B', 'vassal');
    expect(vas.ok).toBe(true);
    expect(vas.state.countries.B.overlordId).toBe('A');
    expect(hasTreaty(vas.state, 'A', 'B', 'alliance')).toBe(true);
    expect(occupationsOf(vas.state, 'A').length).toBe(0);
    expect(getRelation(vas.state, 'A', 'B')).toBeGreaterThan(-10);
    const treasuryBeforeTribute = vas.state.countries.A.treasury;
    const afterTribute = stepStrategicDynamics({ ...vas.state, day: 1 });
    expect(afterTribute.countries.A.treasury).toBeGreaterThan(treasuryBeforeTribute);

    // 6) Tam İlhak: skor yeterli değilken reddedilir, %100'de kabul edilir
    expect(evaluatePeaceOption(setup(50), 'A', 'B', 'annex').available).toBe(false);
    const anx = settlePeace(held, 'A', 'B', 'annex');
    expect(anx.ok).toBe(true);
    expect(anx.state.countries.B).toBeUndefined();
    expect(anx.state.occupations.B).toBeDefined();
    expect(() => tick(anx.state)).not.toThrow();
  });
});
