import { describe, expect, it } from 'vitest';
import { NON_MEMBERS } from '../../../src/data/un2025';
import { cardsFor } from '../../../src/game/actionCards';
import { adviseFor } from '../../../src/game/advisor';
import { noticesBetween } from '../../../src/game/notifications';
import { councilCall, UN_EFFECTS, unView } from '../../../src/game/un';
import { capitalCostFor } from '../../../src/sim/diplomacy/geopolitics';
import { getRelation, isSanctioning } from '../../../src/sim/diplomacy/relations';
import { tick } from '../../../src/sim/game';
import { evaluatePeaceOption } from '../../../src/sim/military/strategy';
import { declareWar, proposePeace } from '../../../src/sim/military/war';
import type { Country, GameState, UnDraft } from '../../../src/sim/types';
import { openDraft, resolveDraft, stepUn } from '../../../src/sim/un/agenda';
import { draftOf, unOf } from '../../../src/sim/un/council';
import { candidacyBlock, raiseBlock, raiseDraft, standForCouncil } from '../../../src/sim/un/player';
import { voteReasons } from '../../../src/sim/un/vote';
import { quiet, realStart } from '../../realStart';

const war = (s: GameState, a: string, b: string): GameState => declareWar({ ...s, truces: {} }, a, b);
const patch = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
const without = (s: GameState, id: string): GameState => ({ ...s, countries: Object.fromEntries(Object.entries(s.countries).filter(([k]) => k !== id)) });
const run = (s: GameState, until: number): GameState => {
  while (s.day < until) s = stepUn({ ...s, day: s.day + 1 });
  return s;
};
const tur = realStart('TUR');

describe('silinen taraf (gün geçmeden)', () => {
  it('hedefi ilhak edilen tasarı ekranı ve danışmanı düşürmez', () => {
    const dji = openDraft(war(quiet(realStart('DJI')), 'ERI', 'DJI'), 'SOM', 'condemn', 'ERI', 'DJI');
    for (const gone of ['ERI', 'SOM']) {
      const s = without(dji, gone);
      expect(draftOf(s)).toBeNull();
      expect(councilCall(s)).toBeNull();
      expect(unView(s).draft).toBeNull();
      expect(() => [adviseFor(s), cardsFor(s, new Map())]).not.toThrow();
    }
    expect(draftOf(dji)).not.toBeNull();
  });
});

describe('adaylık', () => {
  it('BM üyesi olmayan, bağlı ya da istikrarsız ülke aday olamaz', () => {
    expect(NON_MEMBERS.has('XKX')).toBe(true);
    expect(candidacyBlock(realStart('XKX'))).toBe('BM üyesi değil');
    expect(candidacyBlock(patch(tur, 'TUR', { overlordId: 'USA' }))).toBe('Bağlı ülke seçilmez');
    expect(candidacyBlock(patch(tur, 'TUR', { stability: 20 }))).toBe('İstikrar 30’un altında');
  });

  it('adaylık bölgenin koltuğu boşalana dek sürer; pencere o günü yazar', () => {
    let s = standForCouncil(tur);
    expect(unView(s).membership.text).toContain('2027'); // Batı grubunun koltukları 2026 sonunda boşalıyor
    s = run(s, 365);
    expect(unOf(s).candidate).toBe(true);
    expect(noticesBetween(tur, s).some((n) => n.title.includes('kaybedildi'))).toBe(false);
    s = run(s, 730);
    expect(unOf(s).candidate).toBeUndefined();
  });

  it('aday olmak seçimi kolaylaştırır, garanti etmez', () => {
    let won = 0;
    for (let seed = 1; seed <= 60; seed++) if ('TUR' in unOf(run({ ...standForCouncil(tur), rng: seed * 7919, day: 729 }, 730)).elected) won++;
    expect(won).toBeGreaterThan(24);
    expect(won).toBeLessThan(54);
  });
});

describe('gündem', () => {
  it('yeni savaş, sırada daha büyük konular olsa da kınanmadan geçmez', () => {
    for (const day of [60, 90, 120, 150, 180]) {
      const s = run(war(run(tur, day), 'TUR', 'SYR'), day + 160);
      expect(unOf(s).past.concat(unOf(s).draft ? [unOf(s).draft as never] : []).some((r) => r.target === 'TUR' && r.kind === 'condemn'), String(day)).toBe(true);
    }
  });

  it('oyuncunun tasarısı dünyanın gündemini ertelemez', () => {
    const base = { ...war(quiet(tur), 'ERI', 'DJI') };
    const before = unOf(base).nextDay;
    const s = resolveDraft(openDraft(base, 'TUR', 'condemn', 'ERI', 'DJI'));
    expect(unOf(s).nextDay).toBe(before);
    expect(unOf(resolveDraft(openDraft(base, 'SOM', 'condemn', 'ERI', 'DJI'))).nextDay).toBe(base.day + 60);
  });

  it('tasarı getirmek hedefle arayı açar', () => {
    const s = raiseDraft(tur, 'RUS', 'condemn');
    expect(getRelation(s, 'TUR', 'RUS')).toBeLessThan(getRelation(tur, 'TUR', 'RUS'));
  });

  it('Genel Kurul aynı ülkeyi iki yıl içinde ikinci kez cezalandırmaz', () => {
    const once = resolveDraft(openDraft(tur, 'GBR', 'condemn', 'RUS', 'UKR'));
    expect(once.countries.RUS.credibility).toBeLessThan(tur.countries.RUS.credibility);
    const twice = resolveDraft(openDraft({ ...once, day: 200 }, 'GBR', 'condemn', 'RUS', 'UKR'));
    expect(unOf(twice).past[0]).toMatchObject({ outcome: 'vetoed', assembly: { passed: true, repeat: true } });
    expect(twice.countries.RUS.credibility).toBe(once.countries.RUS.credibility);
    expect(twice.countries.RUS.threat).toBe(once.countries.RUS.threat);
  });

  it('barıştaki yapay zekânın itibarı yavaşça toparlanır; savaştakinin toparlanmaz', () => {
    let s = patch(patch(tur, 'BRA', { credibility: 40 }), 'RUS', { credibility: 40 });
    for (let i = 0; i < 60; i++) s = tick(s);
    expect(s.countries.BRA.credibility).toBeGreaterThan(40.5);
    expect(s.countries.BRA.credibility).toBeLessThan(43);
    expect(s.countries.RUS.credibility).toBeLessThanOrEqual(40);
  });

  it('programı biten ülkeye ambargo tasarısı düşer', () => {
    const program = { ...quiet(tur), nuclear: { ...tur.nuclear!, programs: { IRN: { since: 0, progress: 0.4, known: true as const } } } };
    const s = openDraft(program, 'USA', 'embargo', 'IRN', null);
    expect(unOf(stepUn({ ...s, day: 1 })).draft).not.toBeNull();
    expect(unOf(stepUn({ ...s, day: 1, nuclear: { ...s.nuclear!, programs: {} } })).draft).toBeNull();
  });

  it('savunma bloğundaki ortak hedefin koruyucusudur ve ambargoya katılmaz', () => {
    const draft: UnDraft = { kind: 'embargo', target: 'TUR', victim: null, by: 'SOM', day: 0, voteDay: 21, lobbied: { USA: 1 } };
    const usa = realStart('USA');
    expect(voteReasons(usa, draft, 'FRA')).toContainEqual({ label: 'Hedefin koruyucusu', amount: -50 });
    const forced = resolveDraft({ ...usa, countries: { ...usa.countries }, un: { ...unOf(usa), draft } });
    expect(isSanctioning(forced, 'FRA', 'TUR')).toBe(false);
  });
});

describe('ateşkes çağrısı ve saldıran', () => {
  const called = (attacker: string, control: number): GameState => {
    const s = war(quiet(tur), attacker, attacker === 'TUR' ? 'SYR' : 'TUR');
    const [key] = Object.keys(s.wars).filter((k) => k.includes('TUR'));
    return { ...s, wars: { ...s.wars, [key]: { ...s.wars[key], control } }, un: { ...unOf(s), calls: { [key]: s.day + 180 } } };
  };

  it('savunan −50’ye, saldıran yalnız −30’a dek beyaz barış alır', () => {
    expect(evaluatePeaceOption(called('SYR', 45), 'TUR', 'SYR', 'whitePeace').available).toBe(true);
    expect(evaluatePeaceOption(called('TUR', -25), 'TUR', 'SYR', 'whitePeace').available).toBe(true);
    expect(evaluatePeaceOption(called('TUR', -40), 'TUR', 'SYR', 'whitePeace').available).toBe(false);
  });

  it('barış yapma imkânı yokken çağrıya uymamak itibar düşürmez', () => {
    const late = (s: GameState): GameState => stepUn({ ...s, day: s.day + 60 });
    const stuck = called('TUR', -60);
    expect(late(stuck).countries.TUR.credibility).toBe(stuck.countries.TUR.credibility);
    const able = called('TUR', 20);
    expect(late(able).countries.TUR.credibility).toBeLessThan(able.countries.TUR.credibility);
  });

  it('günlük üç yıllık ateşkesi doğru yazar', () => {
    const s = called('SYR', 0);
    const peace = proposePeace(s, 'TUR', 'SYR');
    expect(peace.result.accepted).toBe(true);
    expect(peace.state.log.at(-1)!.text).toContain('3 yıl ateşkes');
  });
});

describe('oyuncuya söylenenler', () => {
  it('ülke kartından gelen konu her zaman listededir', () => {
    const tense = ['CHN', 'DEU', 'JPN', 'IND', 'BRA', 'MEX', 'ITA'].reduce((s, id) => patch(s, id, { threat: 60 }), war(quiet(tur), 'ERI', 'DJI'));
    expect(unView(tense).topics.some((t) => t.target === 'ERI')).toBe(false);
    expect(unView(tense, 'ERI').topics[0].target).toBe('ERI');
  });

  it('konu, tasarının ele alacağı savaşı yazar', () => {
    const first = war(quiet(tur), 'ERI', 'ETH');
    const both = war({ ...first, day: 30 }, 'ERI', 'DJI');
    const [topic] = unView(both, 'ERI').topics;
    expect(topic.victim).toBe('DJI');
    expect(unOf(raiseDraft(both, 'ERI', 'ceasefire')).draft!.victim).toBe('DJI');
  });

  it('her türün etkisi rozetle yazılıdır', () => {
    expect(UN_EFFECTS.condemn.map((c) => c.text)).toEqual(['−10', '+8']);
    expect(UN_EFFECTS.embargo).toHaveLength(1);
    expect(UN_EFFECTS.ceasefire[0].text).toBe('3 yıl');
  });

  it('hedefteki oyuncunun kendiliğinden sayılan oyu görünür', () => {
    const s = openDraft(war(quiet(realStart('RUS')), 'RUS', 'GEO'), 'GBR', 'condemn', 'RUS', 'GEO');
    expect(unView(s).draft).toMatchObject({ canVote: true, myVote: 'no' });
  });

  it('Genel Kurul oyuncuyu kınarsa bildirim uyarıdır ve kaybı yazar', () => {
    const rus = realStart('RUS');
    const s = openDraft(rus, 'GBR', 'condemn', 'RUS', 'UKR');
    const notice = noticesBetween(s, resolveDraft(s)).find((n) => n.id.startsWith('council-result'))!;
    expect(notice).toMatchObject({ tone: 'alert', title: 'Genel Kurul seni kınadı' });
    expect(notice.text).toContain('İtibar −5, tehdit +4');
  });

  it('dayanağı kalmayan oyuncu tasarısı bildirilir, sermayesi geri verilir', () => {
    const base = war(quiet(tur), 'ERI', 'DJI');
    const s = raiseDraft(base, 'ERI', 'ceasefire');
    const next = stepUn({ ...s, day: s.day + 1, wars: {} });
    expect(next.countries.TUR.diplomaticCapital).toBe(s.countries.TUR.diplomaticCapital + capitalCostFor(s, 'unRaise'));
    expect(noticesBetween(s, next).find((n) => n.id.startsWith('council-dropped'))).toMatchObject({ tone: 'info', title: 'Tasarın düştü' });
    expect(raiseBlock(next, 'ERI', 'ceasefire')).toBe('Savaşta değil');
  });
});
