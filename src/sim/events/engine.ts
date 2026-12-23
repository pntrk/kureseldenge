import { nextRandom, pick } from '../rng';
import type { EventKind, GameState } from '../types';
import { getRelation } from '../diplomacy/relations';
import { strength } from '../military/forces';
import { applyEvent, eventOther } from './apply';
import { processScheduled } from './effects';
import { EVENTS, eventWeight } from './catalog';

export const WORLD_DAILY_CHANCE = 0.1; // ≈ ayda 3 dünya olayı
export const PLAYER_DAILY_CHANCE = 6 / 365; // oyuncuya yılda ≈ 6 ek olay
export const DECISION_SPACING_DAYS = 60; // oyuncuya karar sorusu en fazla 60 günde bir

/** Bir ülkede olay oluşturur: uygun türlerden ağırlıkla seçer; oyuncuya karar gerekirse bekletir. */
function happen(state: GameState, id: string, rng: number): { state: GameState; rng: number } {
  const kinds = (Object.keys(EVENTS) as EventKind[]).filter((k) => !EVENTS[k].chainOnly && EVENTS[k].eligible(state, id));
  if (kinds.length === 0) return { state, rng };
  const isPlayer = id === state.playerId;
  const total = kinds.reduce((s, k) => s + eventWeight(k, isPlayer), 0);
  const r = nextRandom(rng);
  let roll = r.value * total;
  const kind = kinds.find((k) => (roll -= eventWeight(k, isPlayer)) < 0) ?? kinds[kinds.length - 1];
  const other = eventOther(state, kind, id, r.rng);
  if (id === state.playerId && EVENTS[kind].options.length > 0) {
    // Oyuncu adına asla seçilmez: aralık dolmadıysa olay atlanır.
    if (state.day - state.lastDecisionDay < DECISION_SPACING_DAYS) return { state, rng: other.rng };
    return { state: { ...state, pendingDecision: { kind, countryId: id, otherId: other.otherId, day: state.day } }, rng: other.rng };
  }
  return { state: applyEvent(state, kind, id, other.otherId, aiOption(state, kind, id, other.otherId)), rng: other.rng };
}

/** Yapay zekânın olay seçimi: sınır olayında yalnızca güçlüyse (1,2×) ve dargınsa sert karşılık, değilse özür. */
export function aiOption(state: GameState, kind: EventKind, id: string, otherId: string | null): number {
  if (kind !== 'border' || !otherId || !state.countries[otherId]) return 0;
  const stronger = strength(state.countries[id], state.customModels) >= 1.2 * strength(state.countries[otherId], state.customModels);
  return stronger && getRelation(state, id, otherId) < 0 ? 0 : 1;
}

/** Günlük olay çekimi: önce günü gelen zincir olayları, sonra rastgele olaylar. Oyuncunun kararı beklenirken hiçbir şey yapmaz. */
export function rollEvents(state: GameState): GameState {
  if (state.pendingDecision) return state;
  let next = processScheduled(state);
  let rng = next.rng;
  const world = nextRandom(rng);
  rng = world.rng;
  if (world.value < WORLD_DAILY_CHANCE) {
    const target = pick(rng, Object.keys(next.countries).sort());
    ({ state: next, rng } = happen(next, target.item, target.rng));
  }
  const player = next.playerId;
  if (player && next.countries[player] && !next.pendingDecision) {
    const p = nextRandom(rng);
    rng = p.rng;
    if (p.value < PLAYER_DAILY_CHANCE) ({ state: next, rng } = happen(next, player, rng));
  }
  return { ...next, rng };
}

/** Oyuncunun seçimini uygular. Geçersiz seçenek ya da bekleyen karar yoksa durum aynı kalır. */
export function resolveDecision(state: GameState, option: number): GameState {
  const pending = state.pendingDecision;
  if (!pending) return state;
  if (!state.countries[pending.countryId]) return { ...state, pendingDecision: null };
  if (!Number.isInteger(option) || option < 0 || option >= EVENTS[pending.kind].options.length) return state;
  const applied = applyEvent({ ...state, pendingDecision: null }, pending.kind, pending.countryId, pending.otherId, option);
  return { ...applied, lastDecisionDay: state.day };
}
