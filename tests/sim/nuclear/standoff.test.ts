import { describe, expect, it } from 'vitest';
import { getRelation } from '../../../src/sim/diplomacy/relations';
import { eventGrowth } from '../../../src/sim/events/apply';
import { advanceDays } from '../../../src/sim/game';
import { annex, resolveCombat, respondToStandoff, settlePeace } from '../../../src/sim/military/combat';
import { evaluatePeaceOption, truceUntil } from '../../../src/sim/military/strategy';
import { isAtWar, warKey } from '../../../src/sim/military/war';
import { restoreNuclear } from '../../../src/sim/nuclear/catalog';
import { isArmed } from '../../../src/sim/nuclear/shield';
import { nextRedLine, standoffOf, standoffRisk } from '../../../src/sim/nuclear/standoff';
import { nextRandom } from '../../../src/sim/rng';
import type { GameState, War } from '../../../src/sim/types';
import { patch } from '../ambition/world';
import { arm, nuclearWorld } from './world';

const war = (s: GameState, attacker: string, defender: string, control: number, extra: Partial<War> = {}): GameState => ({
  ...s,
  wars: { ...s.wars, [warKey(attacker, defender)]: { attacker, defender, since: 0, control, kind: 'land', attackerStance: 'balanced', defenderStance: 'balanced', attackerCasualties: 0, defenderCasualties: 0, ...extra } },
  deployments: { ...s.deployments, [`${attacker}>${defender}`]: 50_000, [`${defender}>${attacker}`]: 20_000 },
});
/** Oyuncu OYN, silahlı UZK'ye karşı `control` kadar ilerlemiş. */
const push = (control: number, extra: Partial<War> = {}) => war(arm(nuclearWorld(), 'UZK'), 'OYN', 'UZK', control, extra);
const raised = (control: number, extra: Partial<War> = {}) => resolveCombat(push(control, extra));
/** İlk zarı `test`e uyan tohum. */
const seeded = (s: GameState, test: (roll: number) => boolean): GameState => {
  for (let rng = 1; rng < 500; rng++) if (test(nextRandom(rng).value)) return { ...s, rng };
  throw new Error('tohum yok');
};
const survive = (s: GameState) => respondToStandoff(seeded(s, (r) => r > 0.9), true);
const collapse = (s: GameState) => respondToStandoff(seeded(s, (r) => r < 0.05), true);

describe('ilerleyen yapay zekâ', () => {
  it('silahlı ülkenin yarısında durur: beyaz barış ve ateşkes', () => {
    const before = war(arm(nuclearWorld(), 'ZAY'), 'MER', 'ZAY', 55);
    const s = resolveCombat(before);
    expect(isAtWar(s, 'MER', 'ZAY')).toBe(false);
    expect(truceUntil(s, 'MER', 'ZAY')).toBe(1095);
    expect(s.log.at(-1)!.text).toBe('MER, ZAY ülkesinin nükleer eşiğinde durdu');
    expect(isAtWar(resolveCombat(war(nuclearWorld(), 'MER', 'ZAY', 55)), 'MER', 'ZAY')).toBe(true);
    expect(isAtWar(resolveCombat(war(arm(nuclearWorld(), 'ZAY'), 'MER', 'ZAY', 30)), 'MER', 'ZAY')).toBe(true);
  });

  it('savunan ilerliyorsa da durur; silahlı oyuncuyu da korur', () => {
    expect(isAtWar(resolveCombat(war(arm(nuclearWorld(), 'MER'), 'MER', 'ZAY', -55)), 'MER', 'ZAY')).toBe(false);
    expect(isAtWar(resolveCombat(war(arm(nuclearWorld(), 'OYN'), 'UZK', 'OYN', 55)), 'UZK', 'OYN')).toBe(false);
  });

  it('iki silahlı arasında cephe geri dönerse yapay zekâ yine yarıda durur', () => {
    expect(isAtWar(resolveCombat(war(arm(nuclearWorld(), 'OYN', 'UZK'), 'OYN', 'UZK', -55, { redLine: 2 })), 'UZK', 'OYN')).toBe(false);
  });
});

describe('oyuncu kırmızı çizgide', () => {
  it('%50de kriz açılır ve oyun durur', () => {
    expect(standoffOf(raised(40))).toBeNull();
    const s = raised(52);
    expect(standoffOf(s)).toEqual({ enemy: 'UZK', line: 0, day: 0, since: 0 });
    expect(s.wars[warKey('OYN', 'UZK')].control).toBe(52);
    expect(advanceDays(s, 5).day).toBe(s.day);
    expect(standoffOf(resolveCombat(war(nuclearWorld(), 'OYN', 'UZK', 52)))).toBeNull();
  });

  it('bir sonraki çizgiyi söyler', () => {
    const line = (control: number, redLine?: number) => {
      const s = push(control, { redLine });
      return nextRedLine(s, s.wars[warKey('OYN', 'UZK')], 'UZK');
    };
    expect([line(10), line(60, 1), line(80, 2), line(100, 3)]).toEqual([50, 75, 100, null]);
    const s = push(10);
    expect(nextRedLine(s, s.wars[warKey('OYN', 'UZK')], 'OYN')).toBeNull();
  });

  it('dur: tazminatla barış', () => {
    const s = respondToStandoff(raised(52), false);
    expect(isAtWar(s, 'OYN', 'UZK')).toBe(false);
    expect(s.reparations[0]).toMatchObject({ payer: 'UZK', receiver: 'OYN' });
    expect(standoffOf(s)).toBeNull();
    expect(isArmed(s, 'UZK')).toBe(true);
  });

  it('diren ve atlat: savaş sürer, çizgi ileri taşınır, tehdit artar', () => {
    const before = raised(52);
    const s = survive(before);
    expect(isAtWar(s, 'OYN', 'UZK')).toBe(true);
    expect(standoffOf(s)).toBeNull();
    expect(s.wars[warKey('OYN', 'UZK')].redLine).toBe(1);
    expect(s.countries.OYN.threat).toBeGreaterThan(before.countries.OYN.threat);
    expect(s.rng).not.toBe(before.rng);
    expect(standoffOf(resolveCombat(s))).toBeNull();
  });

  it('kriz çizgiyi atlamışsa bir kez açılır', () => {
    const s = raised(82);
    expect(standoffOf(s)!.line).toBe(1);
    const after = survive(s);
    expect(after.wars[warKey('OYN', 'UZK')].redLine).toBe(2);
    expect(standoffOf(resolveCombat(after))).toBeNull();
  });

  it('risk her çizgide büyür; rejim, başlatan ve kendi silahın değiştirir', () => {
    const risk = (control: number, change: (s: GameState) => GameState = (s) => s) => standoffRisk(change(raised(control)), 'UZK');
    const neutral = (s: GameState) => patch(s, 'UZK', { regime: 'democracy' });
    expect([risk(52, neutral), risk(80, neutral), risk(100, neutral)]).toEqual([0.12, 0.25, 0.4]);
    expect(risk(52, (s) => patch(s, 'UZK', { regime: 'authoritarian' }))).toBeCloseTo(0.17, 9);
    expect(risk(52, (s) => arm(neutral(s), 'OYN'))).toBeCloseTo(0.08, 9);
    const defended = resolveCombat(war(patch(arm(nuclearWorld(), 'UZK'), 'UZK', { regime: 'democracy' }), 'UZK', 'OYN', -52));
    expect(standoffRisk(defended, 'UZK')).toBeCloseTo(0.08, 9);
  });

  it('felaket: savaş biter, iki ülke de yıkılır, dünya etkilenir', () => {
    const before = raised(52);
    const s = collapse(before);
    expect(isAtWar(s, 'OYN', 'UZK')).toBe(false);
    for (const id of ['OYN', 'UZK']) {
      const [a, b] = [before.countries[id], s.countries[id]];
      expect(b.gdp).toBeCloseTo(a.gdp * 0.55, 0);
      expect(b.stability).toBe(Math.max(0, a.stability - 45));
      expect(b.support).toBe(Math.max(0, a.support - 40));
      expect(b.forces.infantry).toBeCloseTo(a.forces.infantry / 2, -1);
    }
    expect(s.countries.UZK.threat).toBe(100);
    expect(getRelation(s, 'UZK', 'MER')).toBe(getRelation(before, 'UZK', 'MER') - 40);
    expect(s.countries.OYN.credibility).toBe((before.countries.OYN.credibility ?? 75) - 30);
    expect(eventGrowth(s, 'MER')).toEqual([{ label: 'Nükleer felaket', amount: -0.03 }]);
    expect(eventGrowth({ ...s, day: s.day + 731 }, 'MER')).toEqual([]);
    expect(s.armyGroups.filter((g) => g.ownerId === 'OYN').reduce((n, g) => n + g.forces.infantry, 0)).toBeLessThanOrEqual(s.countries.OYN.forces.infantry + 1);
    expect(s.log.at(-1)!.text).toContain('nükleer');
  });

  it('yarıda kalan kriz aynı ülkeyle sonraki savaşta geri gelmez', () => {
    const s = raised(52);
    const later = war({ ...s, wars: {}, day: 2000 }, 'OYN', 'UZK', 0, { since: 2000 });
    expect(standoffOf(later)).toBeNull();
    expect(respondToStandoff(later, false)).toBe(later);
    expect(advanceDays(later, 1).day).toBe(2001);
    const pushed = resolveCombat({ ...later, wars: { [warKey('OYN', 'UZK')]: { ...later.wars[warKey('OYN', 'UZK')], control: 55 } } });
    expect(standoffOf(pushed)).toMatchObject({ enemy: 'UZK', line: 0, day: 2000 });
    expect(restoreNuclear(JSON.parse(JSON.stringify(s.nuclear)), s).standoff).toEqual(s.nuclear!.standoff);
  });

  it('kriz yokken yanıt boşa düşer', () => {
    const s = push(40);
    expect(respondToStandoff(s, true)).toBe(s);
  });

  it('savaş başka yoldan biterse kriz kapanır, oyun sürer', () => {
    const s = raised(52);
    const over = { ...s, wars: {} };
    expect(standoffOf(over)).toBeNull();
    expect(respondToStandoff(over, true)).toBe(over);
    expect(advanceDays(over, 1).day).toBe(s.day + 1);
    expect(standoffOf(annex(s, 'GUC', 'UZK'))).toBeNull();
  });
});

describe('barış masası', () => {
  const option = (s: GameState, o: Parameters<typeof evaluatePeaceOption>[3]) => evaluatePeaceOption(s, 'OYN', 'UZK', o);

  it('nükleer güç ilhak edilemez, uydu olmaz; silahsızlandırma son çizgiden sonra', () => {
    const top = push(100, { redLine: 3 });
    expect(option(top, 'annex')).toMatchObject({ available: false, reason: 'Nükleer güç ilhak edilemez' });
    expect(option(top, 'vassal')).toMatchObject({ available: false, reason: 'Nükleer güç uydu olmaz' });
    expect(option(top, 'demilitarize').available).toBe(true);
    expect(option(push(80, { redLine: 2 }), 'demilitarize')).toMatchObject({ available: false, reason: 'Önce son kırmızı çizgi aşılmalı' });
    expect(option(push(80, { redLine: 2 }), 'reparations').available).toBe(true);
    expect(option(war(nuclearWorld(), 'OYN', 'UZK', 100), 'annex').available).toBe(true);
  });

  it('silahsızlandırma nükleer silahı ve programı da alır', () => {
    const s = settlePeace(push(100, { redLine: 3 }), 'OYN', 'UZK', 'demilitarize').state;
    expect(isArmed(s, 'UZK')).toBe(false);
    const p = push(100);
    const program = { ...p, nuclear: { ...p.nuclear!, arms: {}, programs: { UZK: { since: 0, progress: 0.5 } } } };
    expect(settlePeace(program, 'OYN', 'UZK', 'demilitarize').state.nuclear!.programs).toEqual({});
  });
});

it('kayıtta bekleyen kriz korunur, bozuğu atılır', () => {
  const s = raised(52);
  expect(restoreNuclear(JSON.parse(JSON.stringify(s.nuclear)), s).standoff).toEqual({ enemy: 'UZK', line: 0, day: 0, since: 0 });
  expect(restoreNuclear({ ...s.nuclear, standoff: { enemy: 'YOK', line: 0, day: 0 } }, s).standoff).toBeUndefined();
  expect(restoreNuclear({ ...s.nuclear, standoff: { enemy: 'UZK', line: 7, day: 0 } }, s).standoff).toBeUndefined();
});
