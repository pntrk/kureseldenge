import type { GameState, Seat } from './types';

/**
 * Çok oyunculu dünya: her insan ülkesinin kendi alanları `state.seats` içinde durur ve `playerId` boştur. Oyuncuya özgü
 * bir adım ya da hamle `asSeat` ile o koltuğun gözünden çalışır. Koltuk yoksa (tek kişilik oyun) hepsi `playerId`'ye iner.
 */
const BLANK = { lastChanges: [], pendingDecision: null, pendingWarCall: null, lastDecisionDay: -1000, incomingProposals: [] } satisfies Partial<GameState>;
const OPTIONAL = ['warCallQueue', 'priorities', 'auto', 'moves', 'elections', 'yearbook', 'victory'] as const;
const NO_ALERTS = {};

export const emptySeat = (): Seat => ({ ...BLANK });

/** Bu ülkeyi bir insan mı yönetiyor? */
export const isHuman = (state: GameState, id: string | null | undefined): boolean => id !== null && id !== undefined && (id === state.playerId || (state.seats !== undefined && Object.hasOwn(state.seats, id)));

/** Haritadaki insan ülkeleri, hep aynı sırada. */
export function humans(state: GameState): string[] {
  if (!state.seats) return state.playerId && state.countries[state.playerId] ? [state.playerId] : [];
  return Object.keys(state.seats).filter((id) => state.countries[id]).sort();
}

function lift(state: GameState, id: string): GameState {
  const { standoff, alerts, away: _away, ...fields } = state.seats![id];
  return {
    ...state,
    ...fields,
    playerId: id,
    ...(standoff && state.nuclear ? { nuclear: { ...state.nuclear, standoff } } : {}),
    ...(alerts && state.trade ? { trade: { ...state.trade, alerts } } : {}),
  };
}

function stow(state: GameState): GameState {
  const id = state.playerId!;
  const { away } = state.seats![id];
  const { lastChanges, pendingDecision, pendingWarCall, lastDecisionDay, incomingProposals } = state;
  const seat: Seat = { lastChanges, pendingDecision, pendingWarCall, lastDecisionDay, incomingProposals, ...(away ? { away } : {}) };
  const next: GameState = { ...state, ...BLANK, playerId: null };
  for (const key of OPTIONAL) {
    if (state[key] !== undefined) (seat as unknown as Record<string, unknown>)[key] = state[key];
    delete next[key];
  }
  if (state.nuclear?.standoff) {
    const { standoff, ...nuclear } = state.nuclear;
    seat.standoff = standoff;
    next.nuclear = nuclear;
  }
  if (state.trade && Object.keys(state.trade.alerts).length > 0) {
    seat.alerts = state.trade.alerts;
    next.trade = { ...state.trade, alerts: NO_ALERTS };
  }
  next.seats = { ...state.seats, [id]: seat };
  return next;
}

/** `fn`'i o koltuğun gözünden çalıştırır. İç içe çağrılabilir: dıştaki koltuk önce yerine konur, sonra geri alınır. */
export function asSeat(state: GameState, id: string, fn: (state: GameState) => GameState): GameState {
  if (!state.seats || state.playerId === id) return fn(state);
  if (!state.seats[id]) return state;
  const outer = state.playerId;
  const lifted = lift(outer ? stow(state) : state, id);
  const after = fn(lifted);
  if (after === lifted) return state;
  const stowed = stow(after);
  return outer ? lift(stowed, outer) : stowed;
}

/** O koltuğun gözünden okur; durum değişmez. */
export function inSeat<T>(state: GameState, id: string, read: (state: GameState) => T): T {
  if (!state.seats || state.playerId === id || !state.seats[id]) return read(state);
  return read(lift(state.playerId ? stow(state) : state, id));
}

/** Günlük oyuncu adımı: her koltuk için bir kez, tek kişilik oyunda olduğu gibi. */
export function eachSeat(state: GameState, fn: (state: GameState) => GameState): GameState {
  if (!state.seats) return fn(state);
  return humans(state).reduce((s, id) => asSeat(s, id, fn), state);
}

/** İki farklı oyuncu arasında: karşı tarafın kararı kendi koltuğundan gelir, kural onun adına karar vermez. */
export const needsConsent = (state: GameState, a: string, b: string): boolean => state.seats !== undefined && a !== b && Object.hasOwn(state.seats, a) && Object.hasOwn(state.seats, b);
