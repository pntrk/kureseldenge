import { describe, expect, it } from 'vitest';
import { militaryAction } from '../../../src/sim/ai';
import { createGame } from '../../../src/sim/game';
import { isAtWar, warKey } from '../../../src/sim/military/war';
import type { GameState } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';

// Yüksek tehditli bir hedef ve ona karşı kurulmuş, müdahaleye hazır bir koalisyon (soğuma süresi dolmuş).
const coalitionWorld = (targetAttacking: boolean): GameState => {
  const g = createGame(
    [
      makeCountry({ id: 'AAA', name: 'Birinci', troops: 900_000 }),
      makeCountry({ id: 'BBB', name: 'İkinci', troops: 900_000 }),
      makeCountry({ id: 'TGT', name: 'Hedef', troops: 300_000 }),
      makeCountry({ id: 'VIC', name: 'Kurban', troops: 100_000 }),
      makeCountry({ id: 'PLR', name: 'Oyuncu' }),
    ],
    'PLR',
    { AAA: ['TGT'], TGT: ['AAA', 'VIC'], VIC: ['TGT'], BBB: [], PLR: [] },
  );
  const wars = targetAttacking
    ? {
        [warKey('TGT', 'VIC')]: {
          attacker: 'TGT',
          defender: 'VIC',
          since: 390,
          control: 10,
          kind: 'land' as const,
          attackerStance: 'balanced' as const,
          defenderStance: 'defense' as const,
          attackerCasualties: 0,
          defenderCasualties: 0,
        },
      }
    : {};
  return {
    ...g,
    day: 400,
    wars,
    countries: { ...g.countries, TGT: { ...g.countries.TGT, threat: 90 } },
    coalitions: { TGT: { targetId: 'TGT', members: ['AAA', 'BBB'], formedDay: 0, lastInterventionDay: -1000 } },
  };
};

describe('koalisyon müdahalesi', () => {
  it('saldırı savaşı yürüten yüksek tehditli hedefe müdahale eder', () => {
    const g = coalitionWorld(true);
    const next = militaryAction(g, 'AAA', Object.keys(g.countries));
    expect(isAtWar(next, 'AAA', 'TGT')).toBe(true);
    expect(next.coalitions?.TGT.lastInterventionDay).toBe(400);
  });

  it('barıştaki (ya da yalnızca savunan) hedefe tehdidi yüksek olsa da savaş açmaz', () => {
    const g = coalitionWorld(false);
    const next = militaryAction(g, 'AAA', Object.keys(g.countries));
    expect(isAtWar(next, 'AAA', 'TGT')).toBe(false);
    expect(next.coalitions?.TGT.lastInterventionDay).toBe(-1000);
  });
});
