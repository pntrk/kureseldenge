import type { AutoTask, GameState } from '../sim/types';
import { isUrgentOffer } from '../sim/diplomacy/offerPace';

/** Bu iş danışmanda mı. Teklifler oyuncu geri almadıkça danışmandadır; araştırma, oyuncu bırakırsa. */
export const isDelegated = (state: GameState, task: AutoTask): boolean => (task === 'offers' ? state.auto?.offers !== false : state.auto?.[task] === true);

/** Oyuncuya gösterilecek teklif sayısı: danışmandayken yalnız bekletilmeyecek olanlar. */
export const offersToShow = (state: GameState): number => {
  const all = state.incomingProposals ?? [];
  return isDelegated(state, 'offers') ? all.filter(isUrgentOffer).length : all.length;
};
