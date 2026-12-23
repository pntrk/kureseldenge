import { describe, expect, it } from 'vitest';
import { getRelation, isSanctioning } from '../../../src/sim/diplomacy/relations';
import { tick } from '../../../src/sim/game';
import { evaluatePeaceOption } from '../../../src/sim/military/strategy';
import { declareWar, evaluatePeace, proposePeace, warKey } from '../../../src/sim/military/war';
import type { GameState, UnDraft } from '../../../src/sim/types';
import { causeOf, openDraft, resolveDraft, stepUn, UN_VOTE_DAYS } from '../../../src/sim/un/agenda';
import { ceasefireCall, createUn, unOf } from '../../../src/sim/un/council';
import { quiet, realStart } from '../../realStart';

const start = realStart('TUR');
const at = (s: GameState, day: number): GameState => ({ ...s, day });
const war = (s: GameState, attacker: string, defender: string): GameState => declareWar({ ...s, truces: {} }, attacker, defender);
const table = (s: GameState, d: Partial<UnDraft>): GameState => ({ ...s, un: { ...unOf(s), draft: { kind: 'condemn', target: 'ERI', victim: 'DJI', by: 'SOM', day: s.day, voteDay: s.day, lobbied: {}, ...d } } });
const untilDraft = (s: GameState, days = 40): GameState => {
  for (let i = 0; i < days && !unOf(s).draft; i++) s = stepUn(at(s, s.day + 1));
  return s;
};

describe('Konsey gündemi', () => {
  it('süren savaş ilk ayda kınamayla gündeme gelir; Rusya veto eder, Genel Kurul kınar', () => {
    let s = untilDraft(start);
    expect(unOf(s).draft).toMatchObject({ kind: 'condemn', target: 'RUS', victim: 'UKR' });
    expect(unOf(s).draft!.voteDay - unOf(s).draft!.day).toBe(UN_VOTE_DAYS);
    const before = s.countries.RUS;
    s = stepUn(at(s, unOf(s).draft!.voteDay));
    expect(unOf(s).draft).toBeNull();
    expect(unOf(s).past[0]).toMatchObject({ outcome: 'vetoed', vetoes: ['RUS'], assembly: { passed: true } });
    expect(s.countries.RUS.threat).toBeCloseTo(before.threat! + 4);
    expect(s.countries.RUS.credibility).toBeCloseTo(before.credibility - 5);
    expect(s.log.at(-1)!.text).toContain('BM kınama tasarısı');
  });

  it('barışta gündem boştur; yeni saldırı kınamayı, uzayan savaş ateşkesi, bilinen program ambargoyu getirir', () => {
    expect(unOf(untilDraft(quiet(start))).draft).toBeNull();
    const fresh = untilDraft(war(quiet(start), 'ERI', 'DJI'));
    expect(unOf(fresh).draft).toMatchObject({ kind: 'condemn', target: 'ERI', victim: 'DJI' });
    const long = untilDraft(at(war(quiet(start), 'ERI', 'DJI'), 150));
    expect(unOf(long).draft).toMatchObject({ kind: 'ceasefire', target: 'ERI', victim: 'DJI' });
    const nuke = untilDraft({ ...quiet(start), nuclear: { ...start.nuclear!, programs: { IRN: { since: 0, progress: 0.4, known: true } } } });
    expect(unOf(nuke).draft).toMatchObject({ kind: 'embargo', target: 'IRN', victim: null });
    const secret = untilDraft({ ...quiet(start), nuclear: { ...start.nuclear!, programs: { IRN: { since: 0, progress: 0.4 } } } });
    expect(unOf(secret).draft).toBeNull();
  });

  it('dünyayı tedirgin eden ülke savaşta olmasa da kınanmak üzere gündeme gelir; oyuncu da', () => {
    const loud = (player: string, id = 'IRN') => {
      const s = quiet(realStart(player));
      return { ...s, countries: { ...s.countries, [id]: { ...s.countries[id], threat: 50 } } };
    };
    for (const player of ['USA', 'IRN']) expect(unOf(untilDraft(loud(player))).draft).toMatchObject({ kind: 'condemn', target: 'IRN', victim: null });
    expect(causeOf(loud('USA'), 'IRN', 'condemn')).toBeNull();
    expect(causeOf(loud('USA'), 'IRN', 'ceasefire')).toBe('Savaşta değil');
  });

  it('aynı konu iki yıl içinde yeniden gelmez; iki tasarı arasında en az altmış gün geçer', () => {
    let s = untilDraft(war(quiet(start), 'ERI', 'DJI'));
    s = stepUn(at(s, unOf(s).draft!.voteDay));
    const ended = s.day;
    s = untilDraft(s, 59);
    expect(unOf(s).draft).toBeNull();
    s = untilDraft(s, 60);
    expect(unOf(s).draft?.kind).toBe('ceasefire');
    expect(s.day - ended).toBeGreaterThanOrEqual(60);
  });

  it('neden: kınama ve ambargo saldırgana ya da bilinen programa, ateşkes süren savaşa', () => {
    const s = war(quiet(start), 'ERI', 'DJI');
    expect(causeOf(s, 'ERI', 'condemn')).toBeNull();
    expect(causeOf(s, 'DJI', 'condemn')).toBe('Nedeni yok');
    expect(causeOf(s, 'ERI', 'ceasefire')).toBeNull();
    expect(causeOf(quiet(start), 'ERI', 'ceasefire')).toBe('Savaşta değil');
    expect(causeOf({ ...s, countries: { ...s.countries, ERI: { ...s.countries.ERI, threat: 10 } } }, 'ERI', 'embargo')).toBe('Tehdidi düşük');
  });
});

describe('kararların etkisi', () => {
  it('kabul edilen kınama tehdidi artırır, itibarı düşürür, evet diyenlerle arayı açar', () => {
    const s = table(war(quiet(start), 'ERI', 'DJI'), {});
    const next = resolveDraft(s);
    expect(unOf(next).past[0].outcome).toBe('passed');
    expect(next.countries.ERI.threat).toBeCloseTo(s.countries.ERI.threat! + 8);
    expect(next.countries.ERI.credibility).toBeCloseTo(s.countries.ERI.credibility - 10);
    expect(getRelation(next, 'ERI', 'DNK')).toBeCloseTo(getRelation(s, 'ERI', 'DNK') - 5);
  });

  it('kabul edilen ambargoda evet diyen yapay zekâ yaptırım başlatır; oyuncu evet dese de kendiliğinden yaptırıma girmez', () => {
    const usa = realStart('USA');
    const hated = war(quiet(usa), 'ERI', 'DJI');
    const relations = { ...hated.relations };
    for (const m of ['FRA', 'GBR', 'DNK', 'GRC', 'KOR', 'SVN', 'PAN', 'GUY', 'PAK', 'DZA']) relations[[m, 'ERI'].sort().join('|')] = -60;
    const next = resolveDraft(table({ ...hated, relations }, { kind: 'embargo', myVote: 'yes' }));
    expect(unOf(next).past[0].outcome).toBe('passed');
    expect(isSanctioning(next, 'FRA', 'ERI')).toBe(true);
    expect(isSanctioning(next, 'USA', 'ERI')).toBe(false);
  });

  it('ateşkes çağrısı o savaşta barışı kolaylaştırır ve süresi dolunca biter', () => {
    const s = table(war(quiet(start), 'ERI', 'DJI'), { kind: 'ceasefire' });
    const next = resolveDraft(s);
    expect(ceasefireCall(next, 'DJI', 'ERI')).toBeGreaterThan(0);
    expect(evaluatePeace(next, 'DJI', 'ERI').score - evaluatePeace(s, 'DJI', 'ERI').score).toBe(25);
    expect(ceasefireCall(at(next, next.day + 200), 'DJI', 'ERI')).toBe(0);
    expect(stepUn(at(next, next.day + 200)).un!.calls).toEqual({});
  });

  it('çağrı sürerken yapılan barış üç yıl bozulmaz', () => {
    const s = at(war(quiet(start), 'ERI', 'DJI'), 60);
    const called = resolveDraft(table(s, { kind: 'ceasefire' }));
    const done = proposePeace({ ...called, relations: { ...called.relations, 'DJI|ERI': 60 } }, 'DJI', 'ERI').state;
    expect(done.wars).toEqual({});
    expect(done.truces!['DJI|ERI']).toBe(60 + 1095);
  });

  it('çağrı, kaybeden oyuncuya beyaz barış kapısını açar', () => {
    const me = realStart('DJI');
    const s = war(quiet(me), 'ERI', 'DJI');
    const losing = { ...s, wars: { ...s.wars, [warKey('ERI', 'DJI')]: { ...s.wars[warKey('ERI', 'DJI')], control: 40 } } };
    expect(evaluatePeaceOption(losing, 'DJI', 'ERI', 'whitePeace').available).toBe(false);
    expect(evaluatePeaceOption(resolveDraft(table(losing, { kind: 'ceasefire' })), 'DJI', 'ERI', 'whitePeace').available).toBe(true);
  });

  it('çağrıya uymayan saldıran oyuncu altmış gün sonra itibar kaybeder; barışan kaybetmez', () => {
    const me = realStart('ERI');
    const called = resolveDraft(table(war(quiet(me), 'ERI', 'DJI'), { kind: 'ceasefire' }));
    const later = stepUn(at(called, called.day + 60));
    expect(later.countries.ERI.credibility).toBeCloseTo(called.countries.ERI.credibility - 10);
    const peace = stepUn(at({ ...called, wars: {} }, called.day + 60));
    expect(peace.countries.ERI.credibility).toBe(called.countries.ERI.credibility);
  });
});

describe('yarıda kalan tasarılar', () => {
  const s = war(quiet(start), 'ERI', 'DJI');
  const without = (g: GameState, id: string): GameState => ({ ...g, countries: Object.fromEntries(Object.entries(g.countries).filter(([k]) => k !== id)) });

  it('hedef ya da getiren silinince düşer; savaş bitince ateşkes tasarısı düşer, kınama sürer', () => {
    expect(unOf(stepUn(without(table(s, { voteDay: 99 }), 'ERI'))).draft).toBeNull();
    expect(unOf(stepUn(without(table(s, { voteDay: 99 }), 'SOM'))).draft).toBeNull();
    const over = { ...s, wars: {} };
    expect(unOf(stepUn(table(over, { kind: 'ceasefire', voteDay: 99 }))).draft).toBeNull();
    expect(unOf(stepUn(table(over, { voteDay: 99 }))).draft).not.toBeNull();
  });

  it('mağdur silinse de kınama oylanır', () => {
    const next = stepUn(without(table(s, {}), 'DJI'));
    expect(unOf(next).past).toHaveLength(1);
  });

  it('biten savaşın çağrısı aynı ikilinin sonraki savaşına geçmez', () => {
    const called = resolveDraft(table(s, { kind: 'ceasefire' }));
    const over = stepUn(at({ ...called, wars: {} }, called.day + 1));
    expect(over.un!.calls).toEqual({});
  });
});

describe('takvim', () => {
  it('yılbaşında seçim yapılır, tasarı masada kalır; tutumsuz eski dünyada Konsey çalışmaz', () => {
    const s = stepUn(at(table(quiet(start), { voteDay: 380, day: 360 }), 365));
    expect(Object.keys(unOf(s).elected)).not.toContain('DZA');
    expect(unOf(s).draft).not.toBeNull();
    const { personalities: _, ...old } = start;
    expect(stepUn(old as GameState)).toBe(old);
  });

  it('oyuncu taraf seçmez: tasarıyı onun adına kimse getirmez', () => {
    const me = realStart('DJI');
    const drafts = untilDraft(war(quiet(me), 'ERI', 'DJI'));
    expect(unOf(drafts).draft?.by).not.toBe('DJI');
    expect(openDraft(me, 'USA', 'condemn', 'ERI', 'DJI').un!.draft!.by).toBe('USA');
  });

  it('gerçek oyunda ilk yıl akar', () => {
    let g = start;
    for (let d = 0; d < 120; d++) g = tick(g);
    expect(unOf(g).past.length).toBeGreaterThan(0);
    expect(warKey('RUS', 'UKR') in g.wars).toBe(true);
    expect(createUn().past).toEqual([]);
  });
});
