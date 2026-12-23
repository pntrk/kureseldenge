import { hasTreaty, isGuaranteeing } from '../diplomacy/relations';
import type { GameState, NuclearState } from '../types';
import { MAX_NEW_WARHEADS, YEARLY_WARHEADS } from './catalog';

export const UMBRELLA_RATIO = 1.5; // şemsiye altındakine saldırmak için istenen ek üstünlük

export const RED_LINES: readonly number[] = [50, 75, 100]; // silahlı ülkenin aleyhine cephe yüzdesi: burada nükleer kriz çıkar

export const isArmed = (state: GameState, id: string): boolean => state.nuclear?.arms[id] !== undefined;

/** Ülkenin bugünkü envanteri; sonradan silahlananınki yıllar içinde büyür. */
export function warheadsOf(state: GameState, id: string): number {
  const a = state.nuclear?.arms[id];
  if (!a) return 0;
  if (a.since <= 0) return a.base;
  return Math.max(a.base, Math.min(MAX_NEW_WARHEADS, a.base + Math.floor((state.day - a.since) / 365) * YEARLY_WARHEADS));
}

/** Ülkenin silahı ve programı elinden alınmış durum. */
export function disarmed(n: NuclearState, id: string): NuclearState {
  const { [id]: _a, ...arms } = n.arms;
  const { [id]: _p, ...programs } = n.programs;
  return { ...n, arms, programs };
}

export interface Shield {
  by: string;
  own: boolean;
}

/** `keeper` ülkesi `id`yi `against`e karşı şemsiyesi altına alır mı? */
function covers(state: GameState, keeper: string, id: string, against?: string): boolean {
  if (keeper === against || (against && hasTreaty(state, keeper, against, 'alliance'))) return false;
  if (state.countries[id].overlordId === keeper || hasTreaty(state, keeper, id, 'alliance') || isGuaranteeing(state, keeper, id)) return true;
  for (const key in state.blocs) {
    const b = state.blocs[key];
    if (b.kind === 'defense' && b.members.includes(keeper) && b.members.includes(id) && !(against && b.members.includes(against))) return true;
  }
  return false;
}

/** Ülkenin nükleer kalkanı: kendi silahı ya da koruyucusununki (en büyük envanterlisi). */
export function shieldOf(state: GameState, id: string, against?: string): Shield | null {
  if (!state.nuclear || !state.countries[id]) return null;
  if (isArmed(state, id)) return { by: id, own: true };
  let by: string | null = null;
  for (const keeper in state.nuclear.arms) {
    if (state.countries[keeper] && covers(state, keeper, id, against) && (by === null || warheadsOf(state, keeper) > warheadsOf(state, by))) by = keeper;
  }
  return by === null ? null : { by, own: false };
}

/** Yapay zekânın saldırmak için istediği güç üstünlüğünün çarpanı; silahlı ülkeye karşı sonsuz. */
export function dares(state: GameState, attacker: string, target: string): number {
  const shield = shieldOf(state, target, attacker);
  return shield === null ? 1 : shield.own ? Infinity : UMBRELLA_RATIO;
}
