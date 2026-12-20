import type { GameState, LogEntry } from './types';

export const MAX_LOG = 200;

/** Günlüğe kayıt ekler; en eski kayıtlar MAX_LOG'u aşınca atılır. */
export function appendLog(state: GameState, entries: LogEntry[]): GameState {
  if (entries.length === 0) return state;
  return { ...state, log: [...state.log, ...entries].slice(-MAX_LOG) };
}

/** Yalnızca oyuncuyu ilgilendiren olayları günlüğe yazar. */
export function logForPlayer(state: GameState, involved: string[], text: string): GameState {
  const player = state.playerId;
  if (!player || !involved.includes(player)) return state;
  return appendLog(state, [{ day: state.day, countryId: player, text }]);
}
