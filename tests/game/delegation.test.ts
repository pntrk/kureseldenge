import { describe, expect, it } from 'vitest';
import { screenCards } from '../../src/game/actionCards';
import { restoreAuto, runAuto, toggleAuto } from '../../src/game/autopilot';
import { isDelegated, offersToShow } from '../../src/game/delegation';
import { dueMove } from '../../src/game/journal';
import { menuBadges } from '../../src/game/indicators';
import { stopReason } from '../../src/game/skip';
import { adjustRelation } from '../../src/sim/diplomacy/relations';
import { createGame } from '../../src/sim/game';
import type { GameState, IncomingProposal } from '../../src/sim/types';
import { makeCountry } from '../helpers';

const offer = (from: string, more: Partial<IncomingProposal> = {}): IncomingProposal => ({ id: `o-${from}`, from, kind: 'treaty', treatyType: 'alliance', createdDay: 0, expiresDay: 60, summary: 'x', ...more });
const world = (...list: IncomingProposal[]): GameState => {
  const g = createGame(['TUR', 'GRC', 'BGR'].map((id) => makeCountry({ id, debt: 0 })), 'TUR', { TUR: ['GRC', 'BGR'], GRC: ['TUR'], BGR: ['TUR'] });
  return { ...g, incomingProposals: list };
};
const ids = (g: GameState) => screenCards(g, new Map()).map((c) => c.id);
const asked = (g: GameState): GameState => ({ ...g, auto: { offers: false } });

describe('teklifler varsayılan olarak danışmanda', () => {
  it('yeni oyunda ve eski kayıtta sorulmaz; oyuncu geri alınca sorulur ve bu kayıtta kalır', () => {
    const g = world(offer('GRC'));
    expect(isDelegated(g, 'offers')).toBe(true);
    expect(isDelegated(g, 'research')).toBe(false);
    expect([ids(g).includes('proposals'), offersToShow(g), menuBadges(g).diplomacy, stopReason(world(), g)]).toEqual([false, 0, 0, null]);
    const mine = toggleAuto(g, 'offers');
    expect(restoreAuto(mine.auto)).toEqual({ offers: false });
    expect([isDelegated(mine, 'offers'), offersToShow(mine), menuBadges(mine).diplomacy]).toEqual([false, 1, 1]);
    expect(isDelegated(toggleAuto(mine, 'offers'), 'offers')).toBe(true);
  });

  it('zararsız teklif kendiliğinden imzalanır, yükümlülük getiren sessizce bekler', () => {
    const { state } = runAuto(world(offer('GRC', { treatyType: 'researchPact' }), offer('BGR')));
    expect(state.incomingProposals.map((p) => p.from)).toEqual(['BGR']);
    expect(dueMove({ ...state, day: state.day + 90 })).toBeNull(); // kendi imzasını sonradan da duyurmaz
    expect(runAuto(asked(world(offer('GRC', { treatyType: 'researchPact' })))).done).toEqual([]);
  });

  it('acil teklif yine kart olur', () => {
    const g = world(offer('GRC', { kind: 'protect', treatyType: undefined }));
    expect(ids(g)).toEqual(['proposals']);
    expect(menuBadges(g).diplomacy).toBe(1);
  });

  it('öneri kartı teklif gibi araya girmez: ticaret fırsatı ekrana çıkmaz', () => {
    const g = adjustRelation({ ...world(), auto: { research: true } }, 'TUR', 'BGR', 60);
    const busy: GameState = { ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, research: [{ techId: 'eco_digital', progress: 0 }] as never } } };
    expect(ids(busy).filter((id) => /^(trade|secret|proposals)/.test(id))).toEqual([]);
  });
});
