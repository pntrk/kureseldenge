import { describe, expect, it } from 'vitest';
import { cardsFor } from '../../src/game/actionCards';
import { adviseFor } from '../../src/game/advisor';
import { noticesBetween } from '../../src/game/notifications';
import { findTile } from '../../src/game/tiles';
import { unView } from '../../src/game/un';
import { capitalCostFor } from '../../src/sim/diplomacy/geopolitics';
import { declareWar } from '../../src/sim/military/war';
import type { GameState, UnDraft } from '../../src/sim/types';
import { openDraft, resolveDraft } from '../../src/sim/un/agenda';
import { unOf } from '../../src/sim/un/council';
import { castVote, lobby, standForCouncil } from '../../src/sim/un/player';
import { realStart } from '../realStart';

const quiet = (player: string): GameState => {
  const s = realStart(player);
  return { ...s, wars: {}, nuclear: { ...s.nuclear!, programs: {} } };
};
const war = (player: string): GameState => declareWar({ ...quiet(player), truces: {} }, 'ERI', 'DJI');
const table = (s: GameState, d: Partial<UnDraft> = {}): GameState => openDraft(s, d.by ?? 'SOM', d.kind ?? 'condemn', d.target ?? 'ERI', d.victim ?? 'DJI');

describe('Konsey görünümü', () => {
  it('masadaki tasarı: on beş koltuk, dokuz evet çizgisi, kalan gün ve sonuç sözü', () => {
    const v = unView(table(war('TUR')));
    expect(v.seats).toHaveLength(15);
    expect(v.seats.slice(0, 5).every((x) => x.permanent)).toBe(true);
    expect(v.draft).toMatchObject({ kind: 'condemn', title: 'Kınama', target: 'ERI', victim: 'DJI', by: 'SOM', days: 21, canVote: false });
    expect(v.draft!.yes).toBe(v.seats.filter((x) => x.vote === 'yes').length);
    expect(v.draft!.verdict).toMatchObject({ tone: 'good', text: 'Geçiyor' });
  });

  it('koltukta en etkili üç neden ve kulis düğmesinin bedeli; kulis yapılınca kilitlenir', () => {
    const s = table(war('TUR'));
    const seat = unView(s).seats.find((x) => x.id === 'PAN')!;
    expect(seat.reasons.length).toBeLessThanOrEqual(3);
    expect(seat.lobby).toMatchObject({ block: null, cost: { text: `${capitalCostFor(s, 'unLobby')}` } });
    const after = unView(lobby(s, 'PAN', -1)).seats.find((x) => x.id === 'PAN')!;
    expect(after.lobbied).toBe(-1);
    expect(after.lobby.block).toBe('Kulis yapıldı');
    expect(after.reasons.some((r) => r.label === 'Kulis')).toBe(true);
  });

  it('veto ve eksik oy söze dökülür', () => {
    expect(unView(table(realStart('TUR'), { target: 'RUS', victim: 'UKR' })).draft!.verdict).toMatchObject({ tone: 'bad', text: 'Veto: Rusya' });
    const v = unView(table(realStart('TUR'), { kind: 'embargo', target: 'RWA', victim: 'COD' })).draft!;
    expect(v.verdict).toMatchObject({ tone: 'mid', text: `${9 - v.yes} oy eksik` });
  });

  it('üye oyuncu oy kullanır; oyu görünür', () => {
    const s = table(war('PAK'));
    expect(unView(s).draft).toMatchObject({ canVote: true, myVote: null, veto: false });
    expect(unView(castVote(s, 'no')).draft!.myVote).toBe('no');
    expect(unView(table(war('USA'))).draft!.veto).toBe(true);
  });

  it('masa boşken getirilebilecek konular; tasarı varken liste boştur', () => {
    const v = unView(war('TUR'));
    expect(v.draft).toBeNull();
    expect(v.seats).toHaveLength(15);
    expect(v.seats[0].vote).toBeNull();
    const row = v.topics.find((t) => t.target === 'ERI')!;
    expect(row.options.map((o) => o.kind)).toEqual(['condemn', 'ceasefire']);
    expect(row.options.every((o) => o.block === null)).toBe(true);
    expect(unView(table(war('TUR'))).topics).toEqual([]);
    expect(unView(quiet('TUR')).topics).toEqual([]);
  });

  it('üyelik sözü: aday olunabilir, adaysın, üyesin, daimî üyesin', () => {
    const s = quiet('TUR');
    expect(unView(s).membership).toMatchObject({ text: 'Üye değilsin', canStand: true });
    expect(unView(standForCouncil(s)).membership).toMatchObject({ text: 'Adaysın: seçim 1 Ocak 2026', canStand: false });
    expect(unView(quiet('PAK')).membership).toMatchObject({ text: 'Üyesin: 1 Ocak 2027 gününe dek', canStand: false });
    expect(unView(quiet('CHN')).membership).toMatchObject({ text: 'Daimî üyesin: hayır oyun vetodur', canStand: false });
  });
});

describe('Konsey işaretleri', () => {
  it('oyu beklenen üye ile hedefteki ülke kart görür; ilgisiz ülke görmez', () => {
    const cardOf = (s: GameState) => cardsFor(s, new Map(), Infinity).find((c) => c.id.startsWith('council'));
    expect(cardOf(table(war('PAK')))).toMatchObject({ title: 'Konsey oyunu bekliyor', flags: ['ERI'], main: { label: 'Oy ver' } });
    expect(cardOf(castVote(table(war('PAK')), 'yes'))).toBeUndefined();
    expect(cardOf(table(war('ERI')))).toMatchObject({ title: 'Konsey seni görüşüyor', main: { label: 'Kulis yap' } });
    expect(cardOf(table(war('DJI')))).toMatchObject({ title: 'Konsey saldırıyı görüşüyor' });
    expect(cardOf(table(war('BRA')))).toBeUndefined();
    expect(cardOf(war('PAK'))).toBeUndefined();
    expect(adviseFor(table(war('PAK')), Infinity).find((a) => a.id.startsWith('council'))!.action).toEqual({ kind: 'council' });
  });

  it('ülke kartında yalnız nedeni olan ülkede "BM’ye taşı" karosu', () => {
    const s = war('TUR');
    expect(findTile(s, 'ERI', 'council')).toMatchObject({ state: 'ready', command: { kind: 'council', target: 'ERI' } });
    expect(findTile(s, 'BRA', 'council')).toBeNull();
    expect(findTile(table(s), 'ERI', 'council')).toMatchObject({ state: 'ready', note: 'Oylamada' });
    expect(findTile(table(s, { target: 'RWA', victim: 'COD' }), 'ERI', 'council')).toMatchObject({ state: 'locked', note: 'masada tasarı var' });
  });

  it('sonuç yalnız ilgili oyuncuya bildirilir', () => {
    const notice = (player: string) => {
      const s = table(war(player));
      return noticesBetween(s, resolveDraft(s)).find((n) => n.id.startsWith('council'));
    };
    expect(notice('ERI')).toMatchObject({ tone: 'alert', title: 'BM seni kınadı' });
    expect(notice('DJI')).toMatchObject({ tone: 'good', title: 'Kınama kabul edildi' });
    expect(notice('BRA')).toBeUndefined();
  });

  it('oyuncuya karşı tasarı gelince ve üyelik kazanılınca bildirilir', () => {
    const s = war('ERI');
    expect(noticesBetween(s, table(s)).find((n) => n.id.startsWith('council'))).toMatchObject({ tone: 'alert', title: 'Konsey’e taşındın' });
    const tur = quiet('TUR');
    const won = { ...tur, un: { ...unOf(tur), elected: { ...unOf(tur).elected, TUR: 1095 } } };
    expect(noticesBetween(tur, won).find((n) => n.id.startsWith('council'))).toMatchObject({ tone: 'good', title: 'Güvenlik Konseyi üyesisin' });
  });
});
