import { nextRandom, pick } from '../rng';
import type { EventKind, GameState } from '../types';
import { getRelation } from '../diplomacy/relations';
import { strength } from '../military/forces';
import { applyEvent, eventOther } from './apply';
import { processScheduled } from './effects';
import { EVENTS, eventWeight } from './catalog';
import { fitOf } from './fit';
import { asSeat, humans, inSeat, isHuman } from '../seats';
import { moodOf } from '../fortune/mood';
import { hash01 } from '../personality';

export const WORLD_DAILY_CHANCE = 0.1; // ≈ ayda 3 dünya olayı
export const PLAYER_DAILY_CHANCE = 6 / 365; // oyuncuya yılda ≈ 6 ek olay
const FIRST_ASK = [16, 20] as const; // ilk karar sorusu: en erken gün ve üstüne eklenen
const ASK_GAP = [42, 34] as const; // sonraki sorular: 2–3 sezon gününde bir
const ASK_MEMORY = 7; // son bu kadar konu tekrar sorulmaz
export const DECISION_SPACING_DAYS = 180; // oyuncuya karar sorusu en fazla yılda iki

/** Bir ülkede olay oluşturur: uygun türlerden ağırlıkla seçer; oyuncuya karar gerekirse bekletir. */
function happen(state: GameState, id: string, rng: number, ask?: boolean): { state: GameState; rng: number } {
  const isPlayer = isHuman(state, id);
  const asked = state.fortune?.asked[id] ?? [];
  // `ask`: doğru ise yalnız karar soruları, yanlış ise yalnız sorusuz olaylar; yoksa hepsi
  const weigh = (k: EventKind) => eventWeight(k, isPlayer) * (moodOf(state)?.events[k] ?? 1) * (isPlayer && asked.includes(k) ? 0 : 1) * (isPlayer && EVENTS[k].options.length ? fitOf(state, id, k).weight : 1);
  const kinds = (Object.keys(EVENTS) as EventKind[]).filter((k) => !EVENTS[k].chainOnly && (ask === undefined || EVENTS[k].options.length > 0 === ask) && weigh(k) > 0 && EVENTS[k].eligible(state, id));
  if (kinds.length === 0) return { state, rng };
  const total = kinds.reduce((s, k) => s + weigh(k), 0);
  const r = nextRandom(rng);
  let roll = r.value * total;
  const kind = kinds.find((k) => (roll -= weigh(k)) < 0) ?? kinds[kinds.length - 1];
  const other = eventOther(state, kind, id, r.rng);
  if (isPlayer && EVENTS[kind].options.length > 0) {
    // Oyuncu adına asla seçilmez: aralık dolmadıysa olay atlanır.
    const put = (s: GameState): GameState => (s.pendingDecision || (!s.fortune && s.day - s.lastDecisionDay < DECISION_SPACING_DAYS) ? s : { ...s, pendingDecision: { kind, countryId: id, otherId: other.otherId, day: s.day } });
    const next = asSeat(state, id, put);
    return { state: next.fortune && next !== state ? { ...next, fortune: { ...next.fortune, asked: { ...next.fortune.asked, [id]: [kind, ...asked].slice(0, ASK_MEMORY) } } } : next, rng: other.rng };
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
    ({ state: next, rng } = happen(next, target.item, target.rng, next.fortune && isHuman(next, target.item) ? false : undefined));
  }
  for (const player of humans(next)) {
    if (inSeat(next, player, (s) => s.pendingDecision !== null)) continue;
    const p = nextRandom(rng);
    rng = p.rng;
    if (next.fortune) {
      // Karar soruları düzensiz ama sık gelir; aralığı tohumdan çekilir
      const last = inSeat(next, player, (s) => s.lastDecisionDay);
      const due = last < 0 ? FIRST_ASK[0] + hash01(next.fortune.seed, `ilk${player}`) * FIRST_ASK[1] : last + ASK_GAP[0] + hash01(next.fortune.seed, `ara${player}${last}`) * ASK_GAP[1];
      if (next.day >= due) ({ state: next, rng } = happen(next, player, rng, true));
      else if (p.value < PLAYER_DAILY_CHANCE) ({ state: next, rng } = happen(next, player, rng, false));
      continue;
    }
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
