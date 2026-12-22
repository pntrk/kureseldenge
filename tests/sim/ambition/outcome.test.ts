import { describe, expect, it } from 'vitest';
import { annex, resolveCombat } from '../../../src/sim/military/combat';
import { warKey } from '../../../src/sim/military/war';
import type { GameState } from '../../../src/sim/types';
import { ambitionWorld, at, patch, withAmbition } from './world';

/** Cephesi bitmek üzere bir savaş: `winner` bir gün sonra tam üstünlük sağlar. */
function nearlyWon(s: GameState, attacker: string, defender: string, winner: string): GameState {
  const control = winner === attacker ? 100 : -100;
  const war = { attacker, defender, since: s.day, control, kind: 'land' as const, attackerStance: 'balanced' as const, defenderStance: 'balanced' as const, attackerCasualties: 0, defenderCasualties: 0 };
  return { ...s, deployments: { 'MER>ZAY': 2_000_000 }, wars: { [warKey(attacker, defender)]: war } };
}
const armed = (s: GameState) => {
  const forces = { infantry: 3_000_000, armor: 20_000, air: 6000, navy: 0, drones: 9000 };
  return patch(patch(s, 'MER', { forces, troops: 3_000_000 }), 'ZAY', { forces: { infantry: 1000, armor: 0, air: 0, navy: 0, drones: 0 }, troops: 1000 });
};
const base = armed(at(ambitionWorld(), 'MER', 'ZAY', -60));
const none = (s: GameState): GameState => ({ ...s, ambitions: { active: {}, rest: {} } });
const wants = (s: GameState) => withAmbition(s, 'MER', { kind: 'dominate', target: 'ZAY' });

describe('zaferin biçimi hedefe bağlıdır', () => {
  it('boyun eğdirmek isteyen kendinden çok küçük ülkeyi ilhak eder', () => {
    const s = resolveCombat(nearlyWon(wants(base), 'MER', 'ZAY', 'MER'));
    expect(s.countries.ZAY).toBeUndefined();
    expect(s.annexed.ZAY).toBe('MER');
  });

  it('... kendine yakın büyüklükteki ülkeyi yutamaz, uydusu yapar', () => {
    const s = resolveCombat(nearlyWon(wants(patch(base, 'ZAY', { gdp: 8e11 })), 'MER', 'ZAY', 'MER'));
    expect(s.countries.ZAY.overlordId).toBe('MER');
    expect(s.wars).toEqual({});
  });

  it('hedefi bu olmayan saldıran tazminatla yetinir', () => {
    const s = resolveCombat(nearlyWon(none(base), 'MER', 'ZAY', 'MER'));
    expect(s.countries.ZAY).toBeDefined();
    expect(s.countries.ZAY.overlordId ?? null).toBeNull();
    expect(s.reparations).toEqual([expect.objectContaining({ payer: 'ZAY', receiver: 'MER' })]);
    expect(s.wars).toEqual({});
  });

  it('yenilen saldırgan ve herkesin tehdit saydığı ülke silahsızlandırılır', () => {
    const beaten = resolveCombat(nearlyWon(none(base), 'ZAY', 'MER', 'MER'));
    expect(beaten.countries.ZAY.demilitarizedUntil).toBeGreaterThan(beaten.day);
    const menace = resolveCombat(nearlyWon(none(patch(base, 'ZAY', { threat: 60 })), 'MER', 'ZAY', 'MER'));
    expect(menace.countries.ZAY.demilitarizedUntil).toBeGreaterThan(menace.day);
  });

  it('oyuncu da aynı kurala uyar: onu gözüne kestiren ilhak eder, ötekiler etmez', () => {
    const me = { ...base, playerId: 'ZAY', personalities: { MER: 'balanced' as const } };
    expect(resolveCombat(nearlyWon(wants(patch(me, 'ZAY', { gdp: 8e11 })), 'MER', 'ZAY', 'MER')).countries.ZAY).toBeUndefined();
    const spared = resolveCombat(nearlyWon(none(me), 'MER', 'ZAY', 'MER'));
    expect(spared.countries.ZAY).toBeDefined();
    expect(spared.log.at(-1)!.text).toMatch(/tazminat/);
  });

  it('hedeflerin olmadığı dünyada tam zafer eskisi gibi ilhaktır', () => {
    const s = nearlyWon({ ...base, ambitions: undefined }, 'MER', 'ZAY', 'MER');
    expect(resolveCombat(s).annexed.ZAY).toBe('MER');
    expect(annex(s, 'MER', 'ZAY').countries.ZAY).toBeUndefined();
  });
});
