import { canAffordCapital, spendCapital, type DiplomaticActionKind } from '../diplomacy/geopolitics';
import { NON_MEMBERS } from '../../data/un2025';
import { getRelation } from '../diplomacy/relations';
import type { GameState, UnKind, UnVote } from '../types';
import { causeOf, openDraft, victimOf } from './agenda';
import { councilOf, draftOf, FIT_STABILITY, nextVacancy, unOf, YEAR } from './council';

const LISTENS = -40; // ilişkisi bundan soğuk olan üyeye kulis yapılamaz

const broke = (state: GameState, me: string, action: DiplomaticActionKind): string | null => {
  const { ok, cost, have } = canAffordCapital(state, me, action);
  return ok ? null : `${cost - have} sermaye eksik`;
};

/** Oyuncu bu ülkeyi Konsey'e taşıyamıyorsa nedeni. */
export function raiseBlock(state: GameState, target: string, kind: UnKind): string | null {
  const me = state.playerId;
  if (!me || !state.countries[target]) return 'Ülke yok';
  if (me === target) return 'Kendi ülken';
  const un = unOf(state);
  if (draftOf(state)) return 'Masada tasarı var';
  const cause = causeOf(state, target, kind);
  if (cause) return cause;
  if (un.past.some((r) => r.target === target && r.kind === kind && r.day > state.day - YEAR)) return 'Yakında oylandı';
  return broke(state, me, 'unRaise');
}

export function raiseDraft(state: GameState, target: string, kind: UnKind): GameState {
  if (raiseBlock(state, target, kind) !== null) return state;
  return openDraft(spendCapital(state, state.playerId!, 'unRaise'), state.playerId!, kind, target, victimOf(state, target));
}

/** Oyuncu bu üyeye masadaki tasarı için kulis yapamıyorsa nedeni. */
export function lobbyBlock(state: GameState, member: string): string | null {
  const me = state.playerId;
  const draft = draftOf(state);
  if (!me || !draft) return 'Tasarı yok';
  if (member === me || !councilOf(state).includes(member)) return 'Üye değil';
  if (member === draft.target || member === draft.by || member === draft.victim) return 'Kararı kesin';
  if (draft.lobbied[member]) return 'Kulis yapıldı';
  if (getRelation(state, me, member) < LISTENS) return 'Seni dinlemez';
  return broke(state, me, 'unLobby');
}

export function lobby(state: GameState, member: string, side: 1 | -1): GameState {
  if (lobbyBlock(state, member) !== null) return state;
  const un = unOf(state);
  const draft = { ...un.draft!, lobbied: { ...un.draft!.lobbied, [member]: side } };
  return { ...spendCapital(state, state.playerId!, 'unLobby'), un: { ...un, draft } };
}

/** Oyuncunun oyu; oylama gününe kadar değiştirilebilir. */
export function castVote(state: GameState, vote: UnVote): GameState {
  const un = unOf(state);
  if (!un.draft || !draftOf(state) || !state.playerId || !councilOf(state).includes(state.playerId) || un.draft.myVote === vote) return state;
  return { ...state, un: { ...un, draft: { ...un.draft, myVote: vote } } };
}

export function candidacyBlock(state: GameState): string | null {
  const me = state.playerId;
  if (!me) return 'Ülke yok';
  if (councilOf(state).includes(me)) return 'Zaten üyesin';
  if (unOf(state).candidate) return 'Adaysın';
  if (NON_MEMBERS.has(me)) return 'BM üyesi değil';
  if (state.countries[me].overlordId) return 'Bağlı ülke seçilmez';
  if (state.countries[me].stability < FIT_STABILITY) return `İstikrar ${FIT_STABILITY}’un altında`;
  if (nextVacancy(state, me) === null) return 'Bölgene koltuk yok';
  return broke(state, me, 'unCandidacy');
}

export function standForCouncil(state: GameState): GameState {
  if (candidacyBlock(state) !== null) return state;
  return { ...spendCapital(state, state.playerId!, 'unCandidacy'), un: { ...unOf(state), candidate: true } };
}
