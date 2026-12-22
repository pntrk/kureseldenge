import { clamp, type GameState, type TreatyType } from '../types';

export const RELATION_LIMITS = [-100, 100] as const;

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function treatyKey(type: TreatyType, a: string, b: string): string {
  return `${type}:${pairKey(a, b)}`;
}

export function sanctionKey(by: string, target: string): string {
  return `${by}>${target}`;
}

export function getRelation(state: GameState, a: string, b: string): number {
  const key = pairKey(a, b);
  // Çoğu çiftin kaydı yoktur; `in` denetimi, olmayan anahtarı okumaktan birkaç kat hızlıdır
  if (key in state.relations) return state.relations[key];
  return key in state.history ? state.history[key] : 0;
}

export function adjustRelation(state: GameState, a: string, b: string, delta: number): GameState {
  if (a === b || !Number.isFinite(delta) || !state.countries[a] || !state.countries[b]) return state;
  const key = pairKey(a, b);
  const value = clamp(getRelation(state, a, b) + delta, ...RELATION_LIMITS);
  return { ...state, relations: { ...state.relations, [key]: value } };
}

export function relationLabel(value: number): string {
  if (value < -50) return 'Düşmanca';
  if (value < -10) return 'Gergin';
  if (value <= 10) return 'Nötr';
  if (value < 50) return 'Dostane';
  return 'Çok yakın';
}

export function hasTreaty(state: GameState, a: string, b: string, type: TreatyType): boolean {
  return treatyKey(type, a, b) in state.treaties;
}

export function isSanctioning(state: GameState, by: string, target: string): boolean {
  return sanctionKey(by, target) in state.sanctions;
}

export function guaranteeKey(guarantor: string, target: string): string {
  return `${guarantor}>${target}`;
}

export function isGuaranteeing(state: GameState, guarantor: string, target: string): boolean {
  return Boolean(state.guarantees && guaranteeKey(guarantor, target) in state.guarantees);
}
