import { describe, expect, it } from 'vitest';
import { noticesBetween } from '../../src/game/notifications';
import { treatyKey } from '../../src/sim/diplomacy/relations';
import { createGame } from '../../src/sim/game';
import { declareWar } from '../../src/sim/military/war';
import type { GameState } from '../../src/sim/types';
import { makeCountry } from '../helpers';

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
