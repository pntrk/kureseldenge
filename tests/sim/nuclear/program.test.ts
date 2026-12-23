import { describe, expect, it } from 'vitest';
import { evaluateUltimatum, sendUltimatum } from '../../../src/sim/diplomacy/actions';
import { getRelation, isSanctioning } from '../../../src/sim/diplomacy/relations';
import { grantTreatyDirect, imposeSanction } from '../../../src/sim/diplomacy/treaties';
import { tick } from '../../../src/sim/game';
import { abandonNuclear, nuclearAction, PROGRAM_SHARE, programBlock, programKnown, programYears, revealPoint, startNuclear, stepNuclear, strikeBlock, strikeSite } from '../../../src/sim/nuclear/program';
import { isArmed, warheadsOf } from '../../../src/sim/nuclear/shield';
import type { GameState } from '../../../src/sim/types';
import { at, patch, withAmbition } from '../ambition/world';
import { arm, nuclearWorld, withProgram } from './world';

const days = (s: GameState, n: number): GameState => {
  let next = s;
  for (let i = 0; i < n; i++) next = stepNuclear({ ...next, day: next.day + 1 });
  return next;
};
const rich = (s: GameState, id: string) => patch(s, id, { treasury: 1e12 });
const air = (s: GameState, id: string, n: number) => patch(s, id, { forces: { ...s.countries[id].forces, air: n } });

describe('program', () => {
  it('silahlı, uydu, yoksul, silahsızlandırılmış ya da programı süren başlatamaz', () => {
    const s = nuclearWorld();
    expect(programBlock(s, 'OYN')).toBeNull();
    expect(programBlock(arm(s, 'OYN'), 'OYN')).toBe('Zaten nükleer güçsün');
    expect(programBlock(withProgram(s, 'OYN'), 'OYN')).toBe('Program sürüyor');
    expect(programBlock(patch(s, 'OYN', { overlordId: 'GUC' }), 'OYN')).toBe('Bağlı olduğun güç izin vermez');
    expect(programBlock(patch(s, 'OYN', { gdp: 1.9e11 }), 'OYN')).toBe('En az 200 milyar $ GSYİH gerekir');
    expect(programBlock(patch(s, 'OYN', { demilitarizedUntil: 50 }), 'OYN')).toBe('Silahsızlandırma antlaşması sürüyor');
    expect(programBlock({ ...s, nuclear: undefined }, 'OYN')).not.toBeNull();
    expect(startNuclear(s, 'OYN').nuclear!.programs.OYN).toEqual({ since: 0, progress: 0 });
  });

  it('dört yılda biter, teknoloji iki buçuk yıla kadar kısaltır, bedeli hazineden çıkar', () => {
    const s = rich(nuclearWorld(), 'OYN');
    expect(programYears(s.countries.OYN)).toBe(4);
    const one = days(startNuclear(s, 'OYN'), 365);
    expect(one.nuclear!.programs.OYN.progress).toBeCloseTo(0.25, 6);
    expect(s.countries.OYN.treasury - one.countries.OYN.treasury).toBeCloseTo(s.countries.OYN.gdp * PROGRAM_SHARE, -3);
    const done = days(startNuclear(s, 'OYN'), 4 * 365 + 1);
    expect(isArmed(done, 'OYN')).toBe(true);
    expect(warheadsOf(done, 'OYN')).toBe(8);
    expect(done.nuclear!.programs).toEqual({});
    expect(done.log.at(-1)!.text).toBe('OYN nükleer silaha sahip oldu');
  });

  it('hazine yetmezse durur', () => {
    const s = patch(startNuclear(nuclearWorld(), 'OYN'), 'OYN', { treasury: 0 });
    expect(days(s, 30).nuclear!.programs.OYN.progress).toBe(0);
    expect(days(s, 30).countries.OYN.treasury).toBe(0);
  });

  it('silahlı bir ülkenin yaptırımı programı yavaşlatır', () => {
    const s = rich(startNuclear(arm(nuclearWorld(), 'GUC'), 'OYN'), 'OYN');
    const speed = (x: GameState) => days(x, 10).nuclear!.programs.OYN.progress;
    expect(speed(imposeSanction(s, 'GUC', 'OYN'))).toBeCloseTo(speed(s) * 0.6, 9);
    expect(speed(imposeSanction(s, 'MER', 'OYN'))).toBeCloseTo(speed(s), 9);
  });

  it('gizli başlar; ülkeye göre sabit bir noktada ortaya çıkar', () => {
    for (const id of ['OYN', 'MER', 'ZAY', 'GUC']) for (const since of [0, 40, 900]) {
      expect(revealPoint(id, since)).toBeGreaterThanOrEqual(0.25);
      expect(revealPoint(id, since)).toBeLessThanOrEqual(0.75);
    }
    const base = rich(at(at(arm(nuclearWorld(), 'GUC'), 'GUC', 'MER', -50), 'MER', 'ZAY', 20), 'MER');
    const point = revealPoint('MER', 0);
    const before = days(withProgram(base, 'MER', { since: 0, progress: point - 0.002 }), 1);
    expect(before.nuclear!.programs.MER.known).toBeUndefined();
    const s = days(before, 4);
    expect(s.nuclear!.programs.MER.known).toBe(true);
    expect(s.log.some((l) => l.text === 'MER ülkesinin gizli nükleer programı ortaya çıktı')).toBe(true);
    expect(getRelation(s, 'MER', 'ZAY')).toBe(8);
    expect(isSanctioning(s, 'GUC', 'MER')).toBe(true);
    expect(isSanctioning(s, 'ZAY', 'MER')).toBe(false);
    expect(s.countries.MER.threat).toBe(before.countries.MER.threat + 12);
  });

  it('ortaya çıkınca müttefik tepki göstermez', () => {
    const base = rich(grantTreatyDirect(arm(nuclearWorld(), 'GUC'), 'GUC', 'MER', 'alliance'), 'MER');
    const s = days(withProgram(base, 'MER', { since: 0, progress: 0.75 }), 1);
    expect(s.nuclear!.programs.MER.known).toBe(true);
    expect(getRelation(s, 'MER', 'GUC')).toBe(getRelation(base, 'MER', 'GUC'));
  });

  it('oyuncu gizli programı müttefikse, istihbarat paylaşıyorsa ya da elçisi varsa bilir', () => {
    const s = withProgram(nuclearWorld(), 'UZK');
    expect(programKnown(s, 'UZK')).toBe(false);
    expect(programKnown(s, 'MER')).toBe(false);
    expect(programKnown(grantTreatyDirect(s, 'OYN', 'UZK', 'alliance'), 'UZK')).toBe(true);
    expect(programKnown(grantTreatyDirect(s, 'OYN', 'UZK', 'intelSharing'), 'UZK')).toBe(true);
    expect(programKnown(withProgram(s, 'UZK', { known: true }), 'UZK')).toBe(true);
    expect(programKnown(withProgram(s, 'OYN'), 'OYN')).toBe(true);
  });

  it('bırakmak bilinen programda itibar ve ilişki kazandırır, gizlide kazandırmaz; beş yıl yeniden başlanmaz', () => {
    const s = patch(withProgram(arm(nuclearWorld(), 'GUC'), 'OYN', { known: true }), 'OYN', { credibility: 60 });
    const quit = abandonNuclear(s, 'OYN');
    expect(quit.nuclear!.programs).toEqual({});
    expect(quit.countries.OYN.credibility).toBe(66);
    expect(getRelation(quit, 'OYN', 'GUC')).toBe(getRelation(s, 'OYN', 'GUC') + 8);
    expect(programBlock(quit, 'OYN')).toBe('Program yeni bırakıldı');
    expect(programBlock({ ...quit, day: 5 * 365 + 1 }, 'OYN')).toBeNull();
    expect(abandonNuclear(withProgram(patch(nuclearWorld(), 'OYN', { credibility: 60 }), 'OYN'), 'OYN').countries.OYN.credibility).toBe(60);
  });
});

describe('tesise baskın', () => {
  const base = air(air(at(withProgram(nuclearWorld(), 'MER', { known: true, progress: 0.4 }), 'OYN', 'MER', -60), 'OYN', 300), 'MER', 50);

  it('ilerlemeyi yarılar, ilişkiyi ve vuranın tehdidini bozar; yılda bir kez', () => {
    expect(strikeBlock(base, 'OYN', 'MER')).toBeNull();
    const s = strikeSite(base, 'OYN', 'MER');
    expect(s.nuclear!.programs.MER.progress).toBeCloseTo(0.2, 9);
    expect(getRelation(s, 'OYN', 'MER')).toBeLessThanOrEqual(-95);
    expect(s.countries.OYN.threat).toBeGreaterThan(base.countries.OYN.threat);
    expect(s.countries.OYN.diplomaticCapital).toBeLessThan(base.countries.OYN.diplomaticCapital);
    expect(s.log.at(-1)!.text).toBe('OYN, MER ülkesinin nükleer tesisini vurdu');
    expect(strikeBlock(s, 'OYN', 'MER')).toBe('Tesis yeni vuruldu');
    expect(strikeBlock({ ...s, day: 366 }, 'OYN', 'MER')).toBeNull();
  });

  it('engelleri söyler', () => {
    expect(strikeBlock(withProgram(base, 'MER'), 'OYN', 'MER')).toBe('Bilinen bir programı yok');
    expect(strikeBlock(air(base, 'MER', 400), 'OYN', 'MER')).toBe('Hava üstünlüğün yok');
    expect(strikeBlock(grantTreatyDirect(base, 'OYN', 'MER', 'alliance'), 'OYN', 'MER')).toBe('Müttefikin');
    expect(strikeSite(air(base, 'MER', 400), 'OYN', 'MER')).toEqual(air(base, 'MER', 400));
    expect(strikeBlock(at(base, 'OYN', 'MER', -40), 'OYN', 'MER')).toBe('İlişki −50 altında olmalı');
  });

  it('gideri hazinenin günlük değişiminde görünür', () => {
    const before = patch(withProgram(nuclearWorld(), 'OYN', { progress: 0.1 }), 'OYN', { treasury: 1e12, gdp: 1e12 });
    const after = tick(before);
    const change = after.lastChanges.find((c) => c.stat === 'treasury')!;
    expect(change.delta).toBeCloseTo(after.countries.OYN.treasury - before.countries.OYN.treasury, 0);
    expect(change.reasons.some((r) => r.label === 'Silah programları')).toBe(true);
  });

  it('uydu olan ülkenin programı biter', () => {
    const s = stepNuclear(patch(withProgram(nuclearWorld(), 'MER', { progress: 0.98, known: true }), 'MER', { overlordId: 'OYN' }));
    expect(s.nuclear!.programs).toEqual({});
    expect(s.nuclear!.arms).toEqual({});
    expect(s.log.at(-1)!.text).toBe('MER nükleer programını bıraktı');
    const secret = stepNuclear(patch(withProgram(nuclearWorld(), 'MER', { progress: 0.1 }), 'MER', { overlordId: 'GUC' }));
    expect(secret.nuclear!.programs).toEqual({});
    expect(secret.log).toEqual(nuclearWorld().log);
  });
});

describe('yapay zekâ', () => {
  const hostile = at(arm(nuclearWorld(), 'GUC'), 'MER', 'GUC', -70);
  const starts = (s: GameState, id = 'MER') => nuclearAction(s, id).nuclear!.programs[id] !== undefined;

  it('düşman komşusu silahlıysa ve kalkanı yoksa başlar', () => {
    expect(starts(hostile)).toBe(true);
    expect(starts(at(hostile, 'MER', 'GUC', -30))).toBe(false);
    expect(starts({ ...hostile, personalities: { ...hostile.personalities, MER: 'pacifist' } })).toBe(false);
    expect(starts(patch(hostile, 'MER', { population: 1.5e7 }))).toBe(false); // küçük ülke kalkışmaz
    expect(starts(grantTreatyDirect(arm(hostile, 'UZK'), 'UZK', 'MER', 'alliance'))).toBe(false);
  });

  it('korunma isteği iki yıl karşılanmazsa başlar', () => {
    const s = withAmbition(patch(at(nuclearWorld(), 'ZAY', 'MER', -60), 'ZAY', { gdp: 2.2e11 }), 'ZAY', { kind: 'shelter', target: 'MER', since: 0 });
    expect(starts({ ...s, day: 700 }, 'ZAY')).toBe(false);
    expect(starts({ ...s, day: 731 }, 'ZAY')).toBe(true);
  });

  it('aynı anda en çok iki yapay zekâ programı', () => {
    expect(starts(withProgram(withProgram(hostile, 'ZAY'), 'UZK'))).toBe(false);
    expect(starts(withProgram(withProgram(hostile, 'ZAY'), 'OYN'))).toBe(true);
  });

  it('şemsiye bulan programı bırakır', () => {
    const s = withProgram(grantTreatyDirect(arm(hostile, 'UZK'), 'UZK', 'MER', 'alliance'), 'MER', { known: true });
    expect(nuclearAction(s, 'MER').nuclear!.programs).toEqual({});
  });

  it('silahlı ya da komşu düşman bilinen tesisi vurur; şemsiye altındakini vurmaz', () => {
    const known = air(air(withProgram(hostile, 'MER', { known: true, progress: 0.6 }), 'GUC', 900), 'MER', 20);
    const hit = (s: GameState) => nuclearAction(s, 'GUC').nuclear!.programs.MER.progress < (s.nuclear!.programs.MER.progress);
    expect(hit(known)).toBe(true);
    expect(hit(withProgram(known, 'MER', { known: true, progress: 0.45 }))).toBe(false); // bitmeye yakın değil
    expect(hit({ ...known, day: 700, nuclear: { ...known.nuclear!, strikes: { MER: 0 } } })).toBe(false); // iki yılda bir
    expect(hit(at(known, 'MER', 'GUC', -40))).toBe(false);
    expect(hit(withProgram(known, 'MER', { progress: 0.6 }))).toBe(false);
    expect(hit(grantTreatyDirect(arm(known, 'UZK'), 'UZK', 'MER', 'alliance'))).toBe(false);
  });

  it('oyuncunun tesisini hazırlık süresi bitmeden vurmaz', () => {
    const s = air(air(at(withProgram(arm(nuclearWorld(), 'UZK'), 'OYN', { known: true, progress: 0.6 }), 'UZK', 'OYN', -80), 'UZK', 900), 'OYN', 20);
    expect(nuclearAction(s, 'UZK').nuclear!.strikes).toEqual({});
    expect(nuclearAction({ ...s, day: 2000 }, 'UZK').nuclear!.strikes).toEqual({ OYN: 2000 });
  });
});

describe('programı bırak ültimatomu', () => {
  const s = withProgram(nuclearWorld(), 'ZAY', { known: true, progress: 0.5 });

  it('yalnız bilinen programa; kabul eden bırakır', () => {
    expect(evaluateUltimatum(nuclearWorld(), 'OYN', 'ZAY', 'endProgram')).toMatchObject({ blocked: true, reasons: [{ label: 'Bilinen bir programı yok' }] });
    expect(evaluateUltimatum(withProgram(s, 'ZAY'), 'OYN', 'ZAY', 'endProgram').blocked).toBe(true);
    const strong = patch(s, 'OYN', { forces: { ...s.countries.OYN.forces, infantry: 9_000_000 }, diplomaticCapital: 100 });
    const r = sendUltimatum(strong, 'OYN', 'ZAY', 'endProgram');
    expect(r.result.accepted).toBe(true);
    expect(r.state.nuclear!.programs).toEqual({});
    expect(r.state.countries.ZAY.overlordId).toBeFalsy();
  });

  it('program sona yaklaştıkça zorlaşır', () => {
    const score = (progress: number) => evaluateUltimatum(withProgram(s, 'ZAY', { known: true, progress }), 'OYN', 'ZAY', 'endProgram').score;
    expect(score(0.2)).toBeGreaterThan(score(0.8));
  });
});

it('günlük adım programı ilerletir', () => {
  const s = rich(startNuclear(nuclearWorld(), 'OYN'), 'OYN');
  expect(tick(s).nuclear!.programs.OYN.progress).toBeGreaterThan(0);
});
