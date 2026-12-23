import { describe, expect, it } from 'vitest';
import { adjustRelation, getRelation } from '../../src/sim/diplomacy/relations';
import { settleElections, termOf } from '../../src/sim/elections/engine';
import { callBlock, callElection, CAMPAIGN_DAYS, endorse, endorseBlock, makePromise, promiseBlock, promiseChoices, PROMISES, restoreElections, stepElections } from '../../src/sim/elections/player';
import { stepPolitics } from '../../src/sim/politics';
import type { Country, GameState } from '../../src/sim/types';
import { realStart } from '../realStart';

const patch = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
const tur = realStart('TUR');
const me = (s: GameState) => s.countries.TUR;
/** Oyuncunun seçimine `days` gün var. */
const before = (days: number, p: Partial<Country> = {}): GameState => patch({ ...tur, day: 1000 }, 'TUR', { nextElection: 1000 + days, ...p });
const vote = (s: GameState, support: number) => stepPolitics(patch({ ...s, day: me(s).nextElection! }, 'TUR', { support }));

describe('seçim vaadi', () => {
  it('yalnız seçime 180 gün kala, bir kez; destek o gün +6', () => {
    expect(promiseBlock(before(CAMPAIGN_DAYS + 5))).toBe('5 gün sonra');
    const s = before(100, { support: 48 });
    expect(promiseBlock(s)).toBeNull();
    const next = makePromise(s, 'health');
    expect(me(next).support).toBe(54);
    expect(next.elections!.promise).toMatchObject({ kind: 'health', from: me(s).spending.health, day: 1000, due: null });
    expect(promiseBlock(next)).toBe('Söz verildi');
    expect(makePromise(next, 'works')).toBe(next);
    expect(promiseBlock(patch(tur, 'TUR', { regime: 'authoritarian', nextElection: null }))).toBe('Seçim yok');
  });

  it('en çok üç seçenek, ülkenin durumundan: savaşta barış, borçluda borç', () => {
    const calm = promiseChoices(before(100)).map((c) => c.kind);
    expect(calm).toHaveLength(3);
    expect(calm).not.toContain('peace');
    const [key, war] = Object.entries(tur.wars)[0];
    const fighting = { ...before(100, { debt: me(tur).gdp }), wars: { [key.replace('UKR', 'TUR')]: { ...war, defender: 'TUR' } } };
    expect(promiseChoices(fighting).map((c) => c.kind)).toEqual(expect.arrayContaining(['peace', 'debt']));
    for (const c of promiseChoices(fighting)) expect(c.goal).not.toBe(c.from);
  });

  it('kazanınca hesap günü bir yıl sonradır; kaybedince söz düşer', () => {
    const s = makePromise(before(30), 'health');
    const won = vote(s, 70);
    expect(won.elections!.promise!.due).toBe(1030 + 365);
    expect(won.elections!.past.find((r) => r.id === 'TUR')).toMatchObject({ won: true });
    expect(vote(s, 5).elections!.promise).toBeUndefined();
  });

  it('en az 90 gündür tutulan söz ödül, tutulmayan bedel getirir; hesap bir kez görülür', () => {
    const won = vote(makePromise(before(30), 'health'), 70);
    const { goal, due } = won.elections!.promise!;
    const run = (s: GameState, days: number[]) => days.reduce((g, day) => stepElections({ ...g, day }), s);
    const kept = run(patch(won, 'TUR', { spending: { ...me(won).spending, health: goal }, support: 50, stability: 50 }), [1100, 1200, due!]);
    expect([me(kept).support, me(kept).stability]).toEqual([55, 52]);
    expect(kept.elections).toMatchObject({ kept: { kind: 'health', ok: true, day: due } });
    expect(kept.elections!.promise).toBeUndefined();
    expect(stepElections({ ...kept, day: due! + 1 }).countries).toBe(kept.countries);
    const broken = run(patch(won, 'TUR', { support: 50, stability: 50 }), [1100, due!]);
    expect([me(broken).support, me(broken).stability]).toEqual([40, 47]);
    expect(broken.elections!.kept!.ok).toBe(false);
    // Son hafta göstermelik uyum söz tutmak değildir.
    const late = run(patch(won, 'TUR', { support: 50, stability: 50 }), [1100, due! - 7]);
    const show = run(patch(late, 'TUR', { spending: { ...me(late).spending, health: goal } }), [due! - 6, due!]);
    expect(show.elections!.kept!.ok).toBe(false);
  });

  it('her vaadin adı kısa, hedefi bugünkünden başka ve sınırların içindedir', () => {
    for (const p of Object.values(PROMISES)) {
      expect(p.name.split(' ').length).toBeLessThanOrEqual(4);
      for (const id of ['TUR', 'USA', 'NOR', 'TON']) {
        const c = p.find(tur, tur.countries[id]);
        if (c) expect(Number.isFinite(c.from) && Number.isFinite(c.goal) && c.goal !== c.from, `${p.name} ${id}`).toBe(true);
      }
    }
  });
});

describe('erken seçim', () => {
  it('koşulları, bedeli ve yeni takvim', () => {
    const s = before(600, { diplomaticCapital: 50, stability: 55 });
    expect(callBlock(s)).toBeNull();
    const next = callElection(s);
    expect(me(next).nextElection).toBe(1060);
    expect(me(next).diplomaticCapital).toBeLessThan(50);
    expect(promiseBlock(next)).toBeNull();
    const after = vote(next, 70);
    expect(me(after).nextElection).toBe(1060 + termOf(after, 'TUR'));
    expect(callBlock({ ...after, day: 1160 })).toBe('265 gün sonra');
    expect(callElection({ ...after, day: 1160 })).toMatchObject({ day: 1160, countries: after.countries });
  });

  it('seçim yakınken, istikrarsızken, savaşta, parasızken ve otoriter rejimde çağrılamaz', () => {
    expect(callBlock(before(100))).toBe('Seçim yakın');
    expect(callBlock(before(600, { stability: 30 }))).toBe('İstikrar 40’ın altında');
    expect(callBlock(before(600, { diplomaticCapital: 0 }))).toMatch(/sermaye eksik$/);
    expect(callBlock(before(600, { regime: 'authoritarian', nextElection: null }))).toBe('Seçim yok');
    const [, war] = Object.entries(tur.wars)[0];
    expect(callBlock({ ...before(600), wars: { 'RUS|TUR': { ...war, defender: 'TUR' } } })).toBe('Savaşta seçim yok');
  });
});

describe('başka ülkede taraf tutmak', () => {
  const soon = (id = 'GRC', p: Partial<Country> = {}) => patch({ ...tur, day: 1000 }, id, { nextElection: 1100, support: 50, ...p });

  it('iktidarı destekle: destek +3, ilişki +6; muhalefeti: −3, −12; seçime bir kez', () => {
    const s = soon();
    const r = getRelation(s, 'TUR', 'GRC');
    const gov = endorse(s, 'GRC', 1);
    expect(gov.countries.GRC.support).toBe(53);
    expect(getRelation(gov, 'TUR', 'GRC')).toBe(r + 6);
    expect(me(gov).diplomaticCapital).toBeLessThan(me(s).diplomaticCapital);
    expect(endorseBlock(gov, 'GRC')).toBe('Taraf tuttun');
    expect(endorse(gov, 'GRC', -1)).toBe(gov);
    const opp = endorse(s, 'GRC', -1);
    expect(opp.countries.GRC.support).toBe(47);
    expect(getRelation(opp, 'TUR', 'GRC')).toBe(r - 12);
  });

  it('tuttuğun kazanırsa ilişki +15, kaybederse −10; kayıt sonuçla silinir', () => {
    const day = 1100;
    const settle = (side: 1 | -1, won: boolean) => {
      const s = { ...endorse(adjustRelation(soon(), 'TUR', 'GRC', -getRelation(tur, 'TUR', 'GRC')), 'GRC', side), day };
      return [getRelation(s, 'TUR', 'GRC'), settleElections(s, [{ id: 'GRC', day, share: 50, needed: 45, won }])] as const;
    };
    const [a, kept] = settle(1, true);
    expect(getRelation(kept, 'TUR', 'GRC')).toBe(a + 15);
    expect(kept.elections!.backed).toEqual({});
    expect(kept.elections!.past[0].backed).toBe(1);
    const [b, turned] = settle(-1, false);
    expect(getRelation(turned, 'TUR', 'GRC')).toBeCloseTo(b * 0.85 + 15, 5);
    const [c, lost] = settle(-1, true);
    expect(getRelation(lost, 'TUR', 'GRC')).toBe(c - 10);
  });

  it('engeller: kendi ülken, seçimsiz rejim, kampanya öncesi, savaşta ertelenen, soğuk ilişki, sermaye', () => {
    const s = { ...tur, day: 1000 };
    expect(endorseBlock(s, 'TUR')).toBe('Kendi ülken');
    expect(endorseBlock(s, 'CHN')).toBe('Seçim yok');
    expect(endorseBlock(patch(s, 'GRC', { nextElection: 1200 }), 'GRC')).toBe('20 gün sonra');
    expect(endorseBlock(patch(s, 'UKR', { nextElection: 1010 }), 'UKR')).toBe('Savaşta seçim yok');
    expect(endorseBlock(adjustRelation(soon(), 'TUR', 'GRC', -200), 'GRC')).toBe('Seni dinlemezler');
    expect(endorseBlock(patch(soon(), 'TUR', { diplomaticCapital: 0 }), 'GRC')).toMatch(/sermaye eksik$/);
  });

  it('seçimden önce silinen ya da rejimi değişen ülkenin kaydı temizlenir', () => {
    const s = endorse(soon(), 'GRC', 1);
    const { GRC: _, ...countries } = s.countries;
    expect(stepElections({ ...s, countries }).elections!.backed).toEqual({});
    expect(stepElections(patch(s, 'GRC', { regime: 'authoritarian', nextElection: null })).elections!.backed).toEqual({});
    expect(stepElections(s)).toBe(s);
  });
});

describe('kayıt', () => {
  it('geri yüklenir; bozuk alan ayıklanır; eski kayıtta boş başlar', () => {
    let s = makePromise(before(30), 'health');
    s = endorse(patch(s, 'GRC', { nextElection: 1100 }), 'GRC', -1);
    s = vote(s, 70);
    expect(restoreElections(JSON.parse(JSON.stringify(s.elections)), s)).toEqual(s.elections);
    expect(restoreElections(undefined, s)).toBeUndefined();
    expect(restoreElections({ promise: { kind: 'uzay' }, backed: { YOK: { side: 1, day: 3 }, GRC: { side: 5, day: 1 } }, past: [null, { id: 'GRC' }], last: 'x' }, s)).toEqual({ backed: {}, past: [] });
  });
});
