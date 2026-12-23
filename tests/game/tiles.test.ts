import { describe, expect, it } from 'vitest';
import { lockReason, powerText, shortReason } from '../../src/game/shortReason';
import { aidAmount, allTiles, findTile, mainTiles, treatyTile, type Tile } from '../../src/game/tiles';
import { sendEnvoy, ULTIMATUM_DEMANDS } from '../../src/sim/diplomacy/actions';
import { TRADABLE_UNITS } from '../../src/sim/diplomacy/arms';
import { capitalCostFor } from '../../src/sim/diplomacy/geopolitics';
import { adjustRelation, getRelation, pairKey } from '../../src/sim/diplomacy/relations';
import { ALL_TREATY_TYPES, evaluateProposal, grantTreatyDirect } from '../../src/sim/diplomacy/treaties';
import { createGame } from '../../src/sim/game';
import { canDeclareWar } from '../../src/sim/military/war';
import type { Country, GameState } from '../../src/sim/types';
import { makeCountry } from '../helpers';
import { sanction, war } from '../sim/trade/world';

const NAMES: Record<string, string> = { TUR: 'Türkiye', GRC: 'Yunanistan', BGR: 'Bulgaristan', JPN: 'Japonya', USA: 'Amerika' };
const patch = (g: GameState, id: string, c: Partial<Country>): GameState => ({ ...g, countries: { ...g.countries, [id]: { ...g.countries[id], ...c } } });
const relation = (g: GameState, id: string, value: number) => adjustRelation(g, 'TUR', id, value);
const base = createGame(
  Object.keys(NAMES).map((id) => makeCountry({ id, name: NAMES[id], gdp: id === 'USA' ? 2e13 : 4e11 })),
  'TUR',
  { TUR: ['GRC', 'BGR'], GRC: ['TUR'], BGR: ['TUR'] },
);
const friendly = relation(base, 'GRC', 43 - getRelation(base, 'TUR', 'GRC'));
const byId = (tiles: Tile[], id: string): Tile => tiles.find((t) => t.id === id)!;
const tile = (g: GameState, id: string, target = 'GRC') => byId(mainTiles(g, target), id);

describe('ana karolar', () => {
  it('altı karo: olağan ülkede ad, bedel ve durum', () => {
    const t = mainTiles(friendly, 'GRC');
    expect(t.map((x) => x.label)).toEqual(['Ticaret', 'Ar-Ge ortaklığı', 'Elçi', 'İttifak', 'Yaptırım', 'Savaş']);
    expect(t[0]).toMatchObject({ state: 'ready', confirm: false, cost: { icon: 'capital', text: String(capitalCostFor(friendly, 'trade')) }, command: { kind: 'treaty', target: 'GRC', type: 'trade' } });
    expect(t[2]).toMatchObject({ state: 'ready', confirm: false, command: { kind: 'envoy', mission: 'improve' } });
    expect(t[4]).toMatchObject({ state: 'ready', confirm: true, cost: null });
    expect(t[5]).toMatchObject({ state: 'ready', confirm: true, cost: null, command: { kind: 'war', target: 'GRC' } });
  });

  it('soğuk ilişkide ittifak eksik puanı yazar; sayı değerlendirmeyle aynıdır', () => {
    const g = relation(friendly, 'GRC', -40);
    const ev = evaluateProposal(g, 'TUR', 'GRC', 'alliance');
    const t = tile(g, 'alliance');
    expect(t).toMatchObject({ state: 'refused', note: `${Math.ceil(ev.threshold - ev.score)} puan eksik`, reasons: ev.reasons });
    expect(t.hint).toContain(`/ ${ev.threshold}`);
  });

  it('sermaye bitince anlaşma ve elçi kilitli, yaptırım ve savaş hazır', () => {
    const g = patch(friendly, 'TUR', { diplomaticCapital: 2 });
    expect(tile(g, 'trade')).toMatchObject({ state: 'locked', note: `${capitalCostFor(g, 'trade') - 2} sermaye eksik` });
    expect(tile(g, 'envoy')).toMatchObject({ state: 'locked', note: `${capitalCostFor(g, 'envoy') - 2} sermaye eksik` });
    expect([tile(g, 'sanction').state, tile(g, 'war').state]).toEqual(['ready', 'ready']);
  });

  it('ateşkes, sınır yokluğu, donanmasızlık ve silahsızlık savaş karosunu nedeniyle kilitler', () => {
    const truce = { ...friendly, truces: { [pairKey('TUR', 'GRC')]: 40 } };
    expect(tile(truce, 'war')).toMatchObject({ state: 'locked', note: 'ateşkes 40 gün', hint: canDeclareWar(truce, 'TUR', 'GRC') });
    expect(tile(base, 'war', 'JPN').note).toBe('sınır ve deniz yok');
    const coastal = patch(patch(base, 'JPN', { coastal: true }), 'TUR', { coastal: true, forces: { ...base.countries.TUR.forces, navy: 0 } });
    expect(tile(coastal, 'war', 'JPN').note).toBe('5 gemi gerekir');
    expect(tile(patch(friendly, 'TUR', { demilitarizedUntil: 90 }), 'war').note).toBe('silahsızlık 90 gün');
  });

  it('imzalı ticaret, görevdeki elçi ve yaptırım "var" olur ve onayla geri alınır', () => {
    const g = sendEnvoy(grantTreatyDirect(friendly, 'TUR', 'GRC', 'trade'), 'TUR', 'GRC').state;
    expect(tile(g, 'trade')).toMatchObject({ state: 'active', confirm: true, command: { kind: 'cancelTreaty', type: 'trade' } });
    expect(tile(g, 'envoy')).toMatchObject({ state: 'active', confirm: true, command: { kind: 'recallEnvoy' } });
    const s = sanction(friendly, 'TUR', 'GRC');
    expect(tile(s, 'sanction')).toMatchObject({ state: 'active', confirm: true, command: { kind: 'liftSanction' } });
    expect(tile(s, 'trade')).toMatchObject({ state: 'locked', note: 'yaptırım var' });
  });

  it('baskı elçisi görevdeyken elçi karosu hazır ve bedelsizdir', () => {
    const g = patch(sendEnvoy(friendly, 'TUR', 'GRC', 'undermine').state, 'TUR', { diplomaticCapital: 0 });
    expect(tile(g, 'envoy')).toMatchObject({ state: 'ready', cost: null });
  });

  it('savaşta barış masası, harekât odası, yaptırım; abluka yalnız kurulabiliyorken', () => {
    const w = war(friendly, 'TUR', 'GRC');
    expect(mainTiles(w, 'GRC').map((t) => t.id)).toEqual(['peaceTable', 'warRoom', 'sanction']);
    const forces = (navy: number) => ({ ...w.countries.TUR.forces, navy });
    const sea = patch(patch(w, 'TUR', { coastal: true, forces: forces(60) }), 'GRC', { coastal: true, forces: forces(5) });
    expect(tile(sea, 'blockade')).toMatchObject({ state: 'ready', confirm: true, command: { kind: 'blockade' } });
    const on = { ...sea, trade: { ...sea.trade!, blockades: { 'TUR>GRC': { by: 'TUR', target: 'GRC', since: 0 } } } };
    expect(tile(on, 'blockade')).toMatchObject({ state: 'active', command: { kind: 'liftBlockade' } });
  });

  it('uyduda ittifak ve savaş yerine uydu durumu', () => {
    const t = mainTiles(patch(friendly, 'GRC', { overlordId: 'TUR' }), 'GRC');
    expect(t.map((x) => x.id)).toEqual(['trade', 'researchPact', 'envoy', 'vassal', 'sanction']);
    expect(byId(t, 'vassal')).toMatchObject({ state: 'info', command: null, note: 'yıllık %5 pay' });
  });

  it('yan etkisi olan ticaret onay ister', () => {
    const g = sanction(relation(friendly, 'USA', 10), 'USA', 'GRC'); // büyük güç yaptırımı: ikincil yaptırım riski
    expect(tile(g, 'trade')).toMatchObject({ state: 'ready', confirm: true });
  });

  it('ülke yoksa ya da kendi ülkense karo yok', () => {
    expect(mainTiles(friendly, 'YOK')).toEqual([]);
    expect(mainTiles(friendly, 'TUR')).toEqual([]);
    expect(mainTiles({ ...friendly, playerId: null }, 'GRC')).toEqual([]);
  });
});

const every = (g: GameState, target = 'GRC') => allTiles(g, target).flatMap((x) => x.sections.flatMap((s) => s.tiles));
const withBloc = (g: GameState, members: string[]): GameState => ({ ...g, blocs: { birlik: { id: 'birlik', name: 'Ege Birliği', short: 'EGE', kind: 'economic', leaderId: 'TUR', members, foundedDay: 0, summary: '' } as unknown as GameState['blocs'][string] } });

describe('bütün eylemler', () => {
  it('bugünkü her eylemin karosu vardır, beş başlık altında', () => {
    expect(allTiles(friendly, 'GRC').map((x) => x.label)).toEqual(['Ekonomi', 'Savunma', 'Bilim', 'Baskı', 'Yardım']);
    const ids = every(friendly).map((t) => t.id);
    for (const t of ALL_TREATY_TYPES) expect(ids).toContain(t);
    for (const id of ['envoy', 'undermine', 'guarantee', 'sanction', 'aid', 'techTransfer', 'note', 'war']) expect(ids).toContain(id);
    for (const u of TRADABLE_UNITS) expect(ids).toEqual(expect.arrayContaining([`buy-${u}`, `sell-${u}`]));
    for (const d of ULTIMATUM_DEMANDS) expect(ids).toContain(`ultimatum-${d}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('uyduyla ittifak kurulabilir ve bozulabilir; uydu durumu da görünür', () => {
    const g = patch(friendly, 'GRC', { overlordId: 'TUR' });
    expect(findTile(g, 'GRC', 'alliance')?.command).toMatchObject({ kind: 'treaty', type: 'alliance' });
    expect(findTile(g, 'GRC', 'vassal')?.state).toBe('info');
    expect(findTile(grantTreatyDirect(g, 'TUR', 'GRC', 'alliance'), 'GRC', 'alliance')).toMatchObject({ state: 'active', command: { kind: 'cancelTreaty' } });
  });

  it('teknoloji transferi alınacak teknolojiyi karoda yazar; yaptırım varken nedenini', () => {
    const g = patch(patch(friendly, 'TUR', { techs: [], treasury: 1e12 }), 'GRC', { techs: ['eco_digital'] });
    expect(findTile(g, 'GRC', 'techTransfer')).toMatchObject({ state: 'ready', note: 'Dijital Maliye' });
    expect(findTile(sanction(g, 'TUR', 'GRC'), 'GRC', 'techTransfer')).toMatchObject({ state: 'locked', note: 'yaptırım var' });
  });

  it('elçi karoları günlük etkiyi sayıyla söyler', () => {
    expect(findTile(friendly, 'GRC', 'envoy')!.hint).toContain('0,35');
    expect(findTile(friendly, 'GRC', 'undermine')!.hint).toContain('0,30');
  });

  it('ad en çok üç kelime, not en çok 24 karakter ve kesilmemiş', () => {
    const poor = patch(friendly, 'TUR', { diplomaticCapital: 0, treasury: 0 });
    const worlds = [friendly, poor, war(friendly, 'TUR', 'GRC'), patch(friendly, 'GRC', { overlordId: 'TUR' }), patch(friendly, 'GRC', { overlordId: 'BGR' }), patch(friendly, 'TUR', { overlordId: 'GRC' }), sanction(friendly, 'GRC', 'TUR'), relation(friendly, 'GRC', -100), withBloc(friendly, ['TUR'])];
    for (const g of worlds) {
      for (const t of [...every(g), ...mainTiles(g, 'GRC')]) {
        expect(t.label.split(' ').length, t.label).toBeLessThanOrEqual(3);
        expect(t.note.length, t.note).toBeLessThanOrEqual(24);
        expect(t.note, t.id).not.toContain('…');
        if (t.state === 'locked' || t.state === 'refused') expect(t.note, t.id).not.toBe('');
      }
    }
  });

  it('savaşta anlaşmalar kilitli, abluka görünür; baskı elçisi elçinin görevini bedelsiz değiştirir', () => {
    const w = war(friendly, 'TUR', 'GRC');
    for (const t of ALL_TREATY_TYPES) expect(findTile(w, 'GRC', t)).toMatchObject({ state: 'locked', note: 'savaştasınız' });
    expect(findTile(w, 'GRC', 'blockade')).toMatchObject({ state: 'locked', note: 'kıyı gerekir' });
    expect(findTile(friendly, 'GRC', 'blockade')).toBeNull();
    const sent = patch(sendEnvoy(friendly, 'TUR', 'GRC').state, 'TUR', { diplomaticCapital: 0 });
    expect(findTile(sent, 'GRC', 'undermine')).toMatchObject({ state: 'ready', cost: null, command: { kind: 'envoy', mission: 'undermine' } });
  });

  it('liderliğindeki blok için davet karosu; üyeyse yok', () => {
    expect(findTile(withBloc(friendly, ['TUR']), 'GRC', 'invite-birlik')).toMatchObject({ label: 'EGE daveti', command: { kind: 'inviteBloc', blocId: 'birlik' } });
    expect(findTile(withBloc(friendly, ['TUR', 'GRC']), 'GRC', 'invite-birlik')).toBeNull();
  });

  it('yardım hazineyi aşmaz; hazine boşken kilitli', () => {
    expect(aidAmount(friendly)).toBe(4e8);
    expect(aidAmount(patch(friendly, 'TUR', { treasury: 1e6 }))).toBe(1e6);
    expect(findTile(patch(friendly, 'TUR', { treasury: 0 }), 'GRC', 'aid')).toMatchObject({ state: 'locked', note: 'hazine boş' });
  });
});

describe('kısa nedenler', () => {
  it('simülasyonun yazdığı engeller 24 karaktere kesilmeden sığar', () => {
    const expected: [string, string][] = [
      ['Yetersiz diplomatik sermaye (12/22)', '10 sermaye eksik'],
      ['Yaptırım varken anlaşma yapılamaz', 'yaptırım var'],
      ['Yaptırım varken silah ticareti yapılamaz', 'yaptırım var'],
      ['Yaptırım engeli', 'yaptırım var'],
      ['Savaş veya yaptırım engeli', 'savaş ya da yaptırım'],
      ['Önce ticaret anlaşması gerekir', 'önce ticaret'],
      ['Önce ittifak veya askeri geçiş hakkı gerekir', 'önce geçiş hakkı'],
      ['Taraflardan en az biri enerji ihracatçısı olmalı', 'enerji satıcısı yok'],
      ['Ticaret ortağı sınırı: Orta Afrika Cumhuriyeti (10/10)', 'ortak sınırı 10/10'],
      ['Kredi & swap hattı sınırı: Türkiye (3/3)', 'ortak sınırı 3/3'],
      ['Barış ateşkesi devam ediyor (40 gün kaldı)', 'ateşkes 40 gün'],
      ['Silahsızlandırma antlaşması yürürlükte (1095 gün kaldı)', 'silahsızlık 1095 gün'],
      ['Ortak kara sınırı yok ve denizaşırı erişim mümkün değil', 'sınır ve deniz yok'],
      ['Denizaşırı harekât için en az 5 savaş gemisi gerekir', '5 gemi gerekir'],
      ['En az 5 savaş gemisi gerekir', '5 gemi gerekir'],
      ['Soğuma süresi (40 gün)', '40 gün bekle'],
      ['Ültimatom soğuması (40 gün)', '40 gün bekle'],
      ['Silah ticareti bekleme süresi (40 gün kaldı)', '40 gün bekle'],
      ['Yeni nota için 40 gün bekle', '40 gün bekle'],
      ['Hazine yetersiz', 'hazine yetersiz'],
      ['Ortağın aktarabileceği ek teknolojisi yok', 'yeni teknoloji yok'],
      ['Savaştasınız', 'savaştasınız'],
      ['Zaten savaştasınız', 'savaştasınız'],
      ['Deniz paketi için iki ülkenin de kıyısı olmalı', 'kıyı gerekir'],
      ['Satıcının savunma sanayii kapasitesi yetersiz', 'satıcı üretemiyor'],
      ['İhracat için envanter veya Modüler Savunma Sanayii gerekir', 'envanter yetersiz'],
      ['Alıcının hazinesi bu paketi karşılamıyor', 'alıcının parası yok'],
      ['Bu ülke sana yaptırım uygulamıyor', 'yaptırımı yok'],
      ['Bağlı olduğun gücü uydu yapamazsın', 'hamin olan ülke'],
      ['Bağlı olduğun güce doğrudan savaş açılamaz', 'hamin olan ülke'],
      ['Zaten Orta Afrika Cumhuriyeti uydusu', 'başkasının uydusu'],
      ['Zaten uydu devletin', 'zaten uydun'],
      ['Hedefin blok kotası dolu', 'blok kotası dolu'],
      ['Elçi yuvası dolu', 'elçi yuvası dolu'],
      ['Kıyın yok', 'kıyı gerekir'],
      ['Hedefin kıyısı yok', 'kıyı gerekir'],
      ['Donanman yetersiz (×1,2 · gereken ×2)', 'donanman yetersiz'],
    ];
    for (const [long, short] of expected) expect(shortReason(long), long).toBe(short);
    for (const [, short] of expected) expect(short.length).toBeLessThanOrEqual(24);
  });

  it('tanınmayan uzun metin kesilir', () => {
    const s = shortReason('Tanınmayan ve çok uzun bir engel cümlesi');
    expect(s.length).toBeLessThanOrEqual(24);
    expect(s.endsWith('…')).toBe(true);
  });

  it('kilit nedeni ilişki sıfırken de engeldir, ilişki değil', () => {
    const g = relation(patch(friendly, 'TUR', { diplomaticCapital: 0 }), 'GRC', -43);
    expect(lockReason(evaluateProposal(g, 'TUR', 'GRC', 'customsUnion'))).toBe('Önce ticaret anlaşması gerekir');
    expect(treatyTile(g, 'GRC', 'customsUnion').note).toBe('önce ticaret');
  });

  it('güç karşılaştırması', () => {
    expect([0.05, 0.25, 0.33, 0.5, 0.75, 1, 1.4, 2.1, 12].map((r) => powerText(100, 100 * r))).toEqual(['çok zayıf', '¼ sen', '⅓ sen', '½ sen', '¾ sen', 'denk', '1,5 kat', '2 kat', 'çok güçlü']);
    expect(powerText(0, 0)).toBe('denk');
    expect(powerText(0, 50)).toBe('çok güçlü');
  });
});

it('lisansın ilişki şartı karoya sığar', () => {
  expect(shortReason('İlişki en az 30 olmalı')).toBe('ilişki 30 gerekir');
  expect(shortReason('4. nesil yalnız müttefike satılır')).toBe('yalnız müttefike');
});
