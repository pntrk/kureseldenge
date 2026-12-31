import { clamp, type GameState, type TreatyType } from '../types';
import { copyTable } from '../table';
import { tx } from '../../i18n';

export const RELATION_LIMITS = [-100, 100] as const;

const pairKeys = new Map<string, Map<string, string>>();
let lastId = '';
let lastRow = new Map<string, string>(); // çoğu döngü bir ülkeyi sırayla ötekilerle sorar

/** İki ülkenin sırasız anahtarı. Günde binlerce kez sorulur: üretilen metin saklanır, yeniden kurulmaz. */
export function pairKey(a: string, b: string): string {
  if (a !== lastId) {
    let row = pairKeys.get(a);
    if (!row) pairKeys.set(a, (row = new Map()));
    lastRow = row;
    lastId = a;
  }
  let key = lastRow.get(b);
  if (key === undefined) lastRow.set(b, (key = a < b ? `${a}|${b}` : `${b}|${a}`));
  return key;
}

const treatyKeys = new Map<TreatyType, Map<string, string>>();

/** Anlaşma anahtarı; `pairKey` gibi saklanır: birleştirilen metin her aramada yeniden özetlenmesin. */
export function treatyKey(type: TreatyType, a: string, b: string): string {
  let row = treatyKeys.get(type);
  if (!row) treatyKeys.set(type, (row = new Map()));
  const pair = pairKey(a, b);
  let key = row.get(pair);
  if (key === undefined) row.set(pair, (key = `${type}:${pair}`));
  return key;
}

const directedKeys = new Map<string, Map<string, string>>();

/** Yönlü anahtar ("kimden>kime"); aynı nedenle saklanır. */
function directedKey(from: string, to: string): string {
  let row = directedKeys.get(from);
  if (!row) directedKeys.set(from, (row = new Map()));
  let key = row.get(to);
  if (key === undefined) row.set(to, (key = `${from}>${to}`));
  return key;
}

export function sanctionKey(by: string, target: string): string {
  return directedKey(by, target);
}

export function getRelation(state: GameState, a: string, b: string): number {
  return relationByKey(state, pairKey(a, b));
}

/** Anahtarı (`pairKey`) elinde tutan sık çağrılar için: metni yeniden kurmaz. */
export function relationByKey(state: GameState, key: string): number {
  // Çoğu çiftin kaydı yoktur; `in` denetimi, olmayan anahtarı okumaktan birkaç kat hızlıdır
  if (key in state.relations) return state.relations[key];
  return key in state.history ? state.history[key] : 0;
}

export function adjustRelation(state: GameState, a: string, b: string, delta: number): GameState {
  if (a === b || !Number.isFinite(delta) || !state.countries[a] || !state.countries[b]) return state;
  const key = pairKey(a, b);
  const value = clamp(getRelation(state, a, b) + delta, ...RELATION_LIMITS);
  if (state.relations[key] === value) return state; // sınırdaki ilişki: büyük tabloyu kopyalamaya gerek yok
  const relations = copyTable(state.relations);
  relations[key] = value;
  return { ...state, relations };
}

export function relationLabel(value: number): string {
  if (value < -50) return tx('Düşmanca');
  if (value < -10) return tx('Gergin');
  if (value <= 10) return tx('Nötr');
  if (value < 50) return tx('Dostane');
  return tx('Çok yakın');
}

export function hasTreaty(state: GameState, a: string, b: string, type: TreatyType): boolean {
  return treatyKey(type, a, b) in state.treaties;
}

export function isSanctioning(state: GameState, by: string, target: string): boolean {
  return sanctionKey(by, target) in state.sanctions;
}

export function guaranteeKey(guarantor: string, target: string): string {
  return directedKey(guarantor, target);
}

export function isGuaranteeing(state: GameState, guarantor: string, target: string): boolean {
  return Boolean(state.guarantees && guaranteeKey(guarantor, target) in state.guarantees);
}
