import { isSanctioning } from '../diplomacy/relations';
import { isAtWar } from '../military/war';
import type { GameState, GoodId } from '../types';
import { restrictionKey } from './goods';
import { routeBetween } from './routes';

export type CutCause = 'war' | 'sanction' | 'restriction' | 'route';

export const CUT_CAUSE_NAMES: Record<CutCause, string> = {
  war: 'savaş',
  sanction: 'yaptırım',
  restriction: 'ihracat kısıtlaması',
  route: 'yol kapalı',
};

/** Satıcıdan alıcıya bu malın akışını bugün kesen neden; akış açıksa null. */
export function cutCause(state: GameState, seller: string, buyer: string, good: GoodId): CutCause | null {
  if (isAtWar(state, seller, buyer)) return 'war';
  if (isSanctioning(state, seller, buyer) || isSanctioning(state, buyer, seller)) return 'sanction';
  if (state.trade && restrictionKey(seller, buyer, good) in state.trade.restrictions) return 'restriction';
  return routeBetween(state, buyer, seller) ? null : 'route';
}
