import { describe, expect, it } from 'vitest';
import { enqueueIncomingProposal, expireIncomingProposals, pickIncomingOfferForPlayer, respondToProposal } from '../../../src/sim/diplomacy/actions';
import { canOffer, LAPSED_DAYS, OFFER_GAP_DAYS, REFUSED_DAYS } from '../../../src/sim/diplomacy/offerPace';
import { adjustRelation } from '../../../src/sim/diplomacy/relations';
import { resolveDecision } from '../../../src/sim/events/engine';
import { createGame, tick } from '../../../src/sim/game';
import type { GameState, IncomingProposal } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';
import { realStart } from '../../realStart';

const offer = (from: string, more: Partial<IncomingProposal> = {}): IncomingProposal => ({ id: `p-${from}-${more.treatyType ?? more.kind ?? 'trade'}`, from, kind: 'treaty', treatyType: 'trade', createdDay: 0, expiresDay: 60, summary: 'x', ...more });
const protect = (from: string) => offer(from, { kind: 'protect', treatyType: undefined });
const world = (): GameState => {
  let g = createGame([makeCountry({ id: 'BEN', gdp: 1e12 }), makeCountry({ id: 'KOM', gdp: 2e10 }), makeCountry({ id: 'BUY', gdp: 2e11 }), makeCountry({ id: 'UFA', gdp: 5e10 })], 'BEN', { BEN: ['KOM'], KOM: ['BEN'] });
  for (const id of ['KOM', 'BUY', 'UFA']) g = adjustRelation(g, 'BEN', id, 70);
  return { ...g, day: 100 };
};
const at = (g: GameState, day: number): GameState => ({ ...g, day });

describe('teklif aralığı', () => {
  it('iki olağan teklif arasında bekler; acil olan sırayı beklemez ama acillerin de aralığı var', () => {
    const g = enqueueIncomingProposal(world(), offer('BUY'));
    expect(canOffer(g, offer('KOM', { treatyType: 'researchPact' }))).toBe(false);
    expect(canOffer(at(g, 100 + OFFER_GAP_DAYS), offer('KOM', { treatyType: 'researchPact' }))).toBe(true);
    expect(canOffer(g, protect('KOM'))).toBe(true);
    const urgent = enqueueIncomingProposal(g, protect('KOM'));
    expect(canOffer(urgent, offer('UFA', { treatyType: 'alliance', against: 'BUY' }))).toBe(false);
    expect(canOffer(at(urgent, 100 + OFFER_GAP_DAYS), offer('UFA', { treatyType: 'alliance', against: 'BUY' }))).toBe(true);
  });

  it('reddedilen konu bir yıl kimseden gelmez, başka konu gelir; reddedilen ülke bir yıl susar', () => {
    const g = at(respondToProposal(enqueueIncomingProposal(world(), offer('BUY')), 'p-BUY-trade', false), 100 + OFFER_GAP_DAYS);
    expect(canOffer(g, offer('KOM'))).toBe(false);
    expect(canOffer(g, offer('KOM', { treatyType: 'researchPact' }))).toBe(true);
    expect(canOffer(g, offer('BUY', { treatyType: 'researchPact' }))).toBe(false);
    expect(canOffer(at(g, 100 + REFUSED_DAYS), offer('BUY'))).toBe(true);
  });

  it('kabul edilen konu başka ülkeden yeniden gelebilir', () => {
    const g = at(respondToProposal(enqueueIncomingProposal(world(), offer('BUY')), 'p-BUY-trade', true), 100 + OFFER_GAP_DAYS);
    expect(canOffer(g, offer('KOM'))).toBe(true);
  });

  it('yanıtsız kalan teklif hemen yinelenmez', () => {
    const g = expireIncomingProposals(at(enqueueIncomingProposal(world(), offer('BUY')), 170));
    expect(g.incomingProposals).toEqual([]);
    expect(canOffer(g, offer('KOM'))).toBe(false);
    expect(canOffer(g, offer('KOM', { treatyType: 'researchPact' }))).toBe(true);
    expect(canOffer(at(g, 170 + LAPSED_DAYS), offer('KOM'))).toBe(true);
  });

  it('olağan anlaşmayı komşu ya da ekonomisi önemli ülke önerir', () => {
    expect(pickIncomingOfferForPlayer(world(), 'KOM')).not.toBeNull();
    expect(pickIncomingOfferForPlayer(world(), 'BUY')).not.toBeNull();
    expect(pickIncomingOfferForPlayer(world(), 'UFA')).toBeNull();
  });

  it('koruma isteğini de uzaktaki küçük ülke göndermez', () => {
    expect(canOffer(world(), protect('KOM'))).toBe(true);
    expect(canOffer(world(), protect('UFA'))).toBe(false);
  });

  it('oyuncu yokken ya da ilhak edilmişken kimse teklif götürmez, dünya işler', () => {
    const { BEN: _, ...rest } = world().countries;
    for (const g of [{ ...world(), playerId: null }, { ...world(), countries: rest }] as GameState[]) for (const p of [protect('KOM'), offer('KOM')]) expect(canOffer(g, p)).toBe(false);
    let s = realStart(null as unknown as string);
    for (let d = 0; d < 32; d++) s = tick(s);
    expect(s.day).toBeGreaterThan(30);
  }, 20_000);

  it('gerçek dünyada her teklifi reddeden oyuncuya yılda bir avuç teklif gelir', () => {
    let s = realStart('TUR');
    let n = 0;
    for (let d = 0; d < 365; d++) {
      s = tick(s);
      if (s.pendingDecision) s = resolveDecision(s, 0);
      for (const p of [...s.incomingProposals]) {
        n++;
        s = respondToProposal(s, p.id, false);
      }
    }
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThanOrEqual(8); // önce 200'den çok
  }, 30_000);
});
