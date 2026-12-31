import { getRelation } from '../diplomacy/relations';
import { strength } from '../military/forces';
import type { GameState } from '../types';
import type { EventEffect } from './effectText';

const NEED = { stability: 50, credibility: 70, relation: 0, power: 0 } as const;

/** Şartlı seçimin sonucu: şans yok, ülkenin o anki durumu şartı tutuyor mu ona bakılır. Oyuncuya şart, kendi sayısı ve çıkacak sonuç gösterilir. */
export function gambleTest(state: GameState, id: string, other: string | null, e: Extract<EventEffect, { type: 'gamble' }>): { won: boolean; have: number; need: number } {
  const me = state.countries[id], need = NEED[e.tilt];
  if (!me) return { won: false, have: 0, need };
  if (e.tilt === 'power') {
    const o = other ? state.countries[other] : undefined;
    return { won: !o || strength(me, state.customModels) >= strength(o, state.customModels), have: 0, need };
  }
  const have = Math.floor(e.tilt === 'stability' ? me.stability : e.tilt === 'credibility' ? (me.credibility ?? 75) : other ? getRelation(state, id, other) : 0);
  return { won: have >= need, have, need };
}
