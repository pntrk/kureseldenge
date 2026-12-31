import type { GameState, LogEntry } from './types';

export const MAX_LOG = 200;

/** Günlüğe kayıt ekler; en eski kayıtlar sınırı aşınca atılır. Çok oyunculu dünyada her koltuğa ayrıca yer vardır. */
export function appendLog(state: GameState, entries: LogEntry[]): GameState {
  if (entries.length === 0) return state;
  const room = state.seats ? MAX_LOG * (1 + Object.keys(state.seats).length) : MAX_LOG;
  return { ...state, log: [...state.log, ...entries].slice(-room) };
}

/** Kimin gözünden yazıldığına göre değişen metin; `me` okuyan ülke. */
export type Told = string | ((me: string | null) => string);

const tell = (text: Told, me: string | null): string => (typeof text === 'string' ? text : text(me));

/** Yalnızca oyuncuyu ilgilendiren olayları günlüğe yazar; çok oyunculu dünyada ilgili her koltuğa kendi gözünden. */
export function logForPlayer(state: GameState, involved: string[], text: Told): GameState {
  if (state.seats) {
    const seats = [...new Set(involved)].filter((id) => Object.hasOwn(state.seats!, id));
    return appendLog(state, seats.map((id) => ({ day: state.day, countryId: id, text: tell(text, id), to: id })));
  }
  const player = state.playerId;
  if (!player || !involved.includes(player)) return state;
  return appendLog(state, [{ day: state.day, countryId: player, text: tell(text, player) }]);
}

/** Herkesin gördüğü haber; çok oyunculu dünyada kimsenin gözünden yazılmaz. */
export const publicText = (state: GameState, text: (me: string | null) => string): string => text(state.seats ? null : state.playerId);

/** Yalnız bu ülkeyi yönetenin göreceği kayıt satırı. */
export const privateEntry = (state: GameState, id: string, text: string): LogEntry => ({ day: state.day, countryId: id, text, ...(state.seats ? { to: id } : {}) });
