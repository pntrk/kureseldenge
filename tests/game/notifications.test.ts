import { describe, expect, it } from 'vitest';
import { noticesBetween, playerEventNotices } from '../../src/game/notifications';
import { treatyKey } from '../../src/sim/diplomacy/relations';
import { createGame } from '../../src/sim/game';
import { noteTradeAlerts } from '../../src/sim/trade/alerts';
import { stepTrade } from '../../src/sim/trade/flow';
import { declareWar } from '../../src/sim/military/war';
import type { GameState } from '../../src/sim/types';
import { makeCountry } from '../helpers';
import { setSupply, tradeWorld, war as atWar } from '../sim/trade/world';

const world = () =>
  createGame(
    [makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' }), makeCountry({ id: 'BGR', name: 'Bulgaristan' }), makeCountry({ id: 'ROU', name: 'Romanya' })],
    'TUR',
    { TUR: ['GRC', 'BGR'], GRC: ['TUR', 'BGR'], BGR: ['TUR', 'GRC', 'ROU'], ROU: ['BGR'] },
  );
const sign = (g: GameState, a: string, b: string): GameState => {
  const [x, y] = a < b ? [a, b] : [b, a];
  return { ...g, treaties: { ...g.treaties, [treatyKey('trade', x, y)]: { type: 'trade', a: x, b: y, since: g.day } } };
};

describe('bildirimler', () => {
  it('oyuncuyu içeren savaşın başlaması ve bitmesi', () => {
    const g = world();
    const war = declareWar(g, 'GRC', 'TUR');
    const start = noticesBetween(g, war);
    expect(start).toHaveLength(1);
    expect(start[0]).toMatchObject({ tone: 'alert', title: 'Savaş başladı', countryId: 'GRC' });
    expect(start[0].text).toContain('Yunanistan');
    const end = noticesBetween(war, { ...war, wars: {} });
    expect(end).toHaveLength(1);
    expect(end[0]).toMatchObject({ tone: 'good', title: 'Savaş sona erdi', countryId: 'GRC' });
  });

  it('oyuncuyu içermeyen savaş ve anlaşmalar bildirim üretmez', () => {
    const g = world();
    expect(noticesBetween(g, declareWar(g, 'BGR', 'ROU'))).toEqual([]);
    expect(noticesBetween(g, sign(g, 'BGR', 'ROU'))).toEqual([]);
  });

  it('oyuncunun anlaşması imzalanınca ve bitince', () => {
    const g = world();
    const signed = sign(g, 'TUR', 'BGR');
    expect(noticesBetween(g, signed)).toEqual([expect.objectContaining({ tone: 'good', title: 'Anlaşma imzalandı', countryId: 'BGR' })]);
    expect(noticesBetween(g, signed)[0].text).toContain('Ticaret anlaşması');
    expect(noticesBetween(signed, g)).toEqual([expect.objectContaining({ tone: 'info', title: 'Anlaşma sona erdi', countryId: 'BGR' })]);
  });

  it('ekonomik ya da barış koşulu sağlanmaya başlayınca kilometre taşı bildirimi', () => {
    const g = world();
    const v = g.victory!;
    const met = { ...g, victory: { ...v, streaks: { economic: 1, peace: 0 } } };
    expect(noticesBetween(g, met)).toEqual([expect.objectContaining({ id: 'milestone-economic', tone: 'good' })]);
    const peace = { ...g, victory: { ...v, streaks: { economic: 0, peace: 1 } } };
    expect(noticesBetween(g, peace)).toEqual([expect.objectContaining({ id: 'milestone-peace' })]);
    expect(noticesBetween(met, { ...met, victory: { ...v, streaks: { economic: 2, peace: 0 } } })).toEqual([]);
  });

  it('aynı durumda bildirim yok', () => {
    const g = world();
    expect(noticesBetween(g, g)).toEqual([]);
  });
});

describe('tedarik kesintisi bildirimleri', () => {
  const day = (s: GameState, n: number): GameState => noteTradeAlerts({ ...s, day: n }, stepTrade({ ...s, day: n }));
  const all = { self: 0.2, shares: { IRQ: 0.4, RUS: 0.35, DEU: 0.25 } };
  const g = tradeWorld({ energy: all, food: all, industry: all, chips: all });
  const fight = (s: GameState) => atWar(atWar(atWar(s, 'TUR', 'RUS'), 'TUR', 'IRQ'), 'TUR', 'DEU');
  const tradeCards = (a: GameState, b: GameState) => noticesBetween(a, b).filter((n) => n.id.startsWith('trade-'));

  it('aynı gün üç satıcı ve dört mal kesilince tek pencere açılır, kart çıkmaz', () => {
    const cut = day(fight(g), 1);
    const list = playerEventNotices(g, cut);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ kind: 'tradeCut', countryId: 'TUR', day: 1, label: 'Tedarik kesintisi' });
    expect(list[0].effects.split('\n')).toHaveLength(4);
    expect(list[0].effects).toContain('Çip kesintisi: IRQ ile savaş yüzünden');
    expect(list[0].effects).toContain('2 satıcı daha');
    expect(tradeCards(g, cut)).toEqual([]);
    expect(playerEventNotices(cut, day(cut, 2))).toEqual([]);
  });

  it('60 gün sonra aynı neden pencere değil kart olur; 91 gün sonra yine pencere', () => {
    const one = (s: GameState) => atWar(s, 'TUR', 'RUS');
    const only = tradeWorld({ food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } });
    const first = day(one(only), 1);
    const again = (n: number) => {
      const calm = day({ ...first, wars: {} }, n - 1);
      return [calm, day(one(calm), n)] as const;
    };
    const [a, b] = again(61);
    expect(playerEventNotices(a, b)).toEqual([]);
    expect(tradeCards(a, b)).toEqual([expect.objectContaining({ tone: 'alert', title: 'Tedarik kesintisi', countryId: 'RUS', text: expect.stringContaining('%36') })]);
    const [c, d] = again(92);
    expect(playerEventNotices(c, d)).toHaveLength(1);
    expect(tradeCards(c, d)).toEqual([]);
  });

  it('yalnız stok bitince pencere bunu söyler', () => {
    const only = tradeWorld({ food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } });
    const cut = setSupply(day(atWar(only, 'TUR', 'RUS'), 1), 'TUR', { energy: { stock: 0.1 } });
    const list = playerEventNotices(cut, day(cut, 2));
    expect(list).toEqual([expect.objectContaining({ kind: 'stockOut', label: 'Stok tükendi', effects: expect.stringContaining('karşılanamıyor') })]);
  });
});
