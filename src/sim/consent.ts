import { evaluateInviteToBloc } from './diplomacy/actions';
import { canAffordCapital, spendCapital, type DiplomaticActionKind } from './diplomacy/geopolitics';
import { evaluateProposal, TREATY_SPECS } from './diplomacy/treaties';
import { isAtWar } from './military/war';
import { asSeat, needsConsent } from './seats';
import type { GameState, IncomingProposal, TreatyType } from './types';
import { tx } from '../i18n';

/** Oyuncudan oyuncuya: teklif karşı koltuğa düşer, kararı o verir (`respondToProposal`). */
export const OFFER_DAYS = 48; // 48 saat
const MAX_WAITING = 10;

type Offer = Pick<IncomingProposal, 'kind' | 'treatyType' | 'blocId' | 'summary'>;

const same = (p: IncomingProposal, from: string, o: Offer): boolean => p.from === from && p.kind === o.kind && p.treatyType === o.treatyType && p.blocId === o.blocId;

function send(state: GameState, from: string, to: string, o: Offer): { state: GameState; error: string | null } {
  const waiting = state.seats![to].incomingProposals;
  if (waiting.some((p) => same(p, from, o))) return { state, error: tx('Teklifin yanıt bekliyor') };
  if (waiting.filter((p) => p.from in state.seats!).length >= MAX_WAITING) return { state, error: tx('Masasında çok teklif var') };
  const proposal: IncomingProposal = { id: `seat:${from}:${o.kind}:${o.treatyType ?? o.blocId ?? ''}:${state.day}`, from, ...o, createdDay: state.day, expiresDay: state.day + OFFER_DAYS };
  return { state: asSeat(state, to, (s) => ({ ...s, incomingProposals: [...s.incomingProposals, proposal] })), error: null };
}

function pay(state: GameState, from: string, to: string, action: DiplomaticActionKind, offer: Offer): { state: GameState; error: string | null } {
  const capital = canAffordCapital(state, from, action);
  if (!capital.ok) return { state, error: tx`Diplomatik sermaye yetersiz (${capital.have}/${capital.cost})` };
  const sent = send(state, from, to, offer);
  return sent.error ? sent : { state: spendCapital(sent.state, from, action), error: null };
}

const NOT_PLAYERS = tx('İki oyuncu arasında değil');

export function offerTreaty(state: GameState, from: string, to: string, type: TreatyType): { state: GameState; error: string | null } {
  if (!needsConsent(state, from, to)) return { state, error: NOT_PLAYERS };
  const { blocked } = evaluateProposal(state, from, to, type);
  if (blocked) return { state, error: typeof blocked === 'string' ? blocked : tx('Bu anlaşma şu an yapılamaz') };
  return pay(state, from, to, type, { kind: 'treaty', treatyType: type, summary: tx`${TREATY_SPECS[type].label} teklifi` });
}

export function offerBloc(state: GameState, from: string, to: string, blocId: string): { state: GameState; error: string | null } {
  if (!needsConsent(state, from, to)) return { state, error: NOT_PLAYERS };
  const { blocked } = evaluateInviteToBloc(state, from, to, blocId);
  if (blocked) return { state, error: typeof blocked === 'string' ? blocked : tx('Davet edilemez') };
  return pay(state, from, to, 'inviteBloc', { kind: 'blocInvite', blocId, summary: tx`${state.blocs[blocId].name} üyelik daveti` });
}

export function offerPeace(state: GameState, from: string, to: string): { state: GameState; error: string | null } {
  if (!needsConsent(state, from, to)) return { state, error: NOT_PLAYERS };
  if (!isAtWar(state, from, to)) return { state, error: tx('Savaşta değilsiniz') };
  return send(state, from, to, { kind: 'peace', summary: tx('Barış teklifi') });
}
