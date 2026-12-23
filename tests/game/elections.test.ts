import { describe, expect, it } from 'vitest';
import { adviseFor } from '../../src/game/advisor';
import { electionNotices, electionsView, freshElection, headline, pollOf, promiseView } from '../../src/game/elections';
import { makePromise, endorse, stepElections } from '../../src/sim/elections/player';
import { settleElections } from '../../src/sim/elections/engine';
import { stepPolitics } from '../../src/sim/politics';
import { allTiles } from '../../src/game/tiles';
import type { Country, GameState } from '../../src/sim/types';
import { quiet, realStart } from '../realStart';

const patch = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
const tur = quiet({ ...realStart('TUR'), day: 1000 });
const soon = (days: number, p: Partial<Country> = {}) => patch(tur, 'TUR', { nextElection: 1000 + days, ...p });
/** Yalnız sayılan ülkelerin seçimi yakındır. */
const calendar = (s: GameState, days: Record<string, number>): GameState => ({
  ...s,
  countries: Object.fromEntries(Object.entries(s.countries).map(([id, c]) => [id, c.nextElection === null ? c : { ...c, nextElection: 1000 + (days[id] ?? 900) }])),
});

describe('anket', () => {
  it('sapma payına göre önde, başa baş ya da geride', () => {
    expect(pollOf({ ...tur.countries.USA, support: 50 })).toMatchObject({ share: 50, needed: 45, tone: 'good', word: 'Önde' });
    expect(pollOf({ ...tur.countries.USA, support: 49 })).toMatchObject({ tone: 'mid', word: 'Başa baş' });
    expect(pollOf({ ...tur.countries.USA, support: 39 })).toMatchObject({ tone: 'bad', word: 'Geride' });
    expect(pollOf(tur.countries.TUR).needed).toBe(40);
  });
});

describe('seçimler görünümü', () => {
  it('kendi seçimin: gün, vaatler ve erken seçim', () => {
    const v = electionsView(soon(100));
    expect(v.mine).toMatchObject({ days: 100, postponed: false });
    expect(v.promise.block).toBeNull();
    expect(v.promise.options).toHaveLength(3);
    for (const o of v.promise.options) expect(o.from).not.toBe(o.goal);
    expect(v.promise.options.find((o) => o.kind === 'health')).toMatchObject({ from: '%6', goal: '%7' });
    expect(v.call.block).toBe('Seçim yakın');
    expect(electionsView(soon(400)).promise.block).toBe('220 gün sonra');
  });

  it('seçim olmayan rejimde kendi bölümü boştur', () => {
    expect(electionsView(patch(tur, 'TUR', { regime: 'authoritarian', nextElection: null })).mine).toBeNull();
  });

  it('verilen söz: seçimden önce bekler, sonra tutuluyor, süre daralıyor ya da geç kalındı', () => {
    const s = makePromise(soon(100), 'health');
    expect(electionsView(s).promise.made).toMatchObject({ kind: 'health', status: { text: 'seçimden sonra sayılır' } });
    const due = (day: number, met?: number): GameState => ({ ...s, day, elections: { ...s.elections!, promise: { ...s.elections!.promise!, due: 1465, ...(met ? { met } : {}) } } });
    expect(promiseView(due(1200))!.status).toEqual({ tone: 'mid', text: '175 gün içinde başla' });
    expect(promiseView(due(1200, 1150))!.status).toEqual({ tone: 'good', text: 'tutuluyor' });
    expect(promiseView(due(1400))!.status).toEqual({ tone: 'bad', text: 'geç kalındı' });
    expect(promiseView(due(1300, 1390))!.status.tone).toBe('bad');
  });

  it('dünya: 180 gün içindekiler, güne göre; ilgilendirenler ve büyükler önce seçilir; hedef ülke hep vardır', () => {
    const s = calendar(tur, { USA: 90, GRC: 30, TON: 10, DEU: 170 });
    expect(electionsView(s).world.map((w) => w.id)).toEqual(['TON', 'GRC', 'USA', 'DEU']);
    expect(electionsView(s, 'ITA').world.map((w) => w.id)).toEqual(['TON', 'GRC', 'USA', 'DEU', 'ITA']);
    const crowded = calendar(tur, Object.fromEntries(Object.keys(tur.countries).map((id) => [id, 50])));
    const ids = electionsView(crowded).world.map((w) => w.id);
    expect(ids).toHaveLength(8);
    expect(ids).toEqual(expect.arrayContaining(['GRC', 'BGR', 'USA']));
    expect(ids).not.toContain('TON');
    expect(ids).not.toContain('TUR');
  });

  it('taraf tutulan ülke işaretlidir ve engeli yoktur', () => {
    const s = endorse(calendar(tur, { GRC: 30 }), 'GRC', -1);
    expect(electionsView(s).world[0]).toMatchObject({ id: 'GRC', backed: -1 });
  });
});

describe('Diplomasi satırı', () => {
  it('önce kendi yakın seçimin, sonra seni ilgilendiren en yakın seçim', () => {
    expect(headline(calendar(tur, { TUR: 60, GRC: 30 }))).toEqual({ id: 'TUR', days: 60, call: true });
    expect(headline(makePromise(calendar(tur, { TUR: 60 }), 'health'))).toMatchObject({ id: 'TUR', call: false });
    expect(headline(calendar(tur, { GRC: 30, TON: 5 }))).toEqual({ id: 'GRC', days: 30, call: false });
    expect(headline(calendar(tur, {}))).toBeNull();
  });
});

describe('bildirimler ve seçim gecesi', () => {
  const night = (s: GameState, id: string, won: boolean) => settleElections(s, [{ id, day: 1000, share: won ? 60 : 30, needed: 45, won }]);

  it('ilgilendiren ülkede iktidar değişince yeni tutumla; kalınca bildirim yok', () => {
    const lost = night(tur, 'GRC', false);
    const [n] = electionNotices(tur, lost);
    expect(n).toMatchObject({ tone: 'info', title: 'Yunanistan: iktidar değişti', countryId: 'GRC' });
    expect(n.text).toMatch(/^Yeni hükümet: (dengeli|barışsever|tüccar|yayılmacı)/);
    expect(electionNotices(tur, night(tur, 'GRC', true))).toEqual([]);
    expect(electionNotices(tur, night(tur, 'TON', false))).toEqual([]);
  });

  it('tuttuğun taraf kazanınca iyi, kaybedince uyarı', () => {
    const s = endorse(calendar(tur, { TON: 30 }), 'TON', 1);
    expect(electionNotices(s, night(s, 'TON', true))[0]).toMatchObject({ tone: 'good', title: 'Tonga: iktidar kaldı' });
    expect(electionNotices(s, night(s, 'TON', false))[0]).toMatchObject({ tone: 'alert' });
    expect(electionNotices(s, night(s, 'TON', true))[0].text).toContain('+15');
  });

  it('kendi seçimin bildirim değil seçim gecesidir; aynı günün öteki seçimleri onu gizlemez', () => {
    const s = calendar(tur, { TUR: 0, GRC: 0, BGR: 0 });
    const next = stepPolitics(s);
    expect(freshElection(s, next)).toMatchObject({ id: 'TUR', day: 1000 });
    expect(electionNotices(s, next).some((n) => n.countryId === 'TUR')).toBe(false);
    expect(freshElection(next, next)).toBeNull();
    expect(freshElection(s, night(s, 'GRC', false))).toBeNull();
  });

  it('sözün sonucu bir kez bildirilir', () => {
    const p = makePromise(soon(100), 'health');
    const s: GameState = { ...p, day: 1465, elections: { ...p.elections!, promise: { ...p.elections!.promise!, due: 1465 } } };
    const next = stepElections(s);
    expect(electionNotices(s, next)[0]).toMatchObject({ tone: 'alert', title: 'Sözünü tutmadın' });
    expect(electionNotices(next, next)).toEqual([]);
  });
});

describe('uyarı ve karo', () => {
  const find = (s: GameState, id: string) => adviseFor(s).find((a) => a.id === id);
  it('kampanya açılınca vaat, söz verildiyse yalnız düşük destekte ekonomi', () => {
    expect(find(soon(170, { support: 70 }), 'election')).toMatchObject({ severity: 'opportunity', action: { kind: 'elections' } });
    expect(find(soon(80, { support: 38 }), 'election')).toMatchObject({ severity: 'warning', action: { kind: 'elections' } });
    const promised = makePromise(soon(80, { support: 30 }), 'health');
    expect(find(promised, 'election')).toMatchObject({ severity: 'warning', action: { kind: 'tab', tab: 'economy' } });
    expect(find(makePromise(soon(80, { support: 60 }), 'health'), 'election')).toBeUndefined();
    expect(find(soon(200, { support: 30 }), 'election')).toBeUndefined();
  });

  it('tutulmayan sözün süresi daralınca', () => {
    const p = makePromise(soon(100), 'health');
    const at = (day: number, met?: number): GameState => ({ ...p, day, elections: { ...p.elections!, promise: { ...p.elections!.promise!, due: 1465, ...(met ? { met } : {}) } } });
    expect(find(at(1200), 'promise')).toBeUndefined();
    expect(find(at(1300), 'promise')).toMatchObject({ severity: 'warning', action: { kind: 'tab', tab: 'economy' } });
    expect(find(at(1300, 1250), 'promise')).toBeUndefined();
    expect(find(at(1380), 'promise')).toBeUndefined();
  });

  it('seçimi yakın ülkede karo pencereyi açar', () => {
    const tile = (s: GameState) => allTiles(s, 'GRC').flatMap((t) => t.sections.flatMap((x) => x.tiles)).find((t) => t.id === 'elections');
    expect(tile(calendar(tur, { GRC: 30 }))).toMatchObject({ state: 'ready', note: '30 gün', command: { kind: 'elections', target: 'GRC' } });
    expect(tile(calendar(tur, { GRC: 300 }))).toBeUndefined();
    expect(tile(endorse(calendar(tur, { GRC: 30 }), 'GRC', 1))).toMatchObject({ state: 'ready', note: 'Taraf tuttun' });
  });
});
