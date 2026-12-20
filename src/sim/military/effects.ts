import type { GameState, Reason, War } from '../types';
import { warsOf } from './war';

const WAR_GROWTH = -0.02; // savaş başına yıllık büyüme
const OCCUPATION_GROWTH = -0.05; // tam işgalde yıllık büyüme
const WAR_STABILITY_PER_DAY = -0.03; // savaş başına günlük istikrar
const OCCUPATION_STABILITY_PER_DAY = -0.2; // tam işgalde günlük istikrar

/** Ülkenin aleyhine olan cephe değerlerinin en büyüğü / 100 (0…1). */
export function occupationShare(wars: War[], id: string): number {
  let worst = 0;
  for (const w of wars) worst = Math.max(worst, w.attacker === id ? -w.control : w.control);
  return Math.max(0, worst) / 100;
}

/** Yıllık büyüme oranı nedenleri. */
export function militaryGrowth(state: GameState, id: string): Reason[] {
  const wars = warsOf(state, id);
  if (wars.length === 0) return [];
  const reasons: Reason[] = [{ label: 'Savaş', amount: WAR_GROWTH * wars.length }];
  const share = occupationShare(wars, id);
  if (share > 0) reasons.push({ label: 'İşgal', amount: OCCUPATION_GROWTH * share });
  return reasons;
}

/** Günlük istikrar değişimi nedenleri. */
export function militaryStability(state: GameState, id: string): Reason[] {
  const wars = warsOf(state, id);
  if (wars.length === 0) return [];
  const reasons: Reason[] = [{ label: 'Savaş yorgunluğu', amount: WAR_STABILITY_PER_DAY * wars.length }];
  const share = occupationShare(wars, id);
  if (share > 0) reasons.push({ label: 'İşgal', amount: OCCUPATION_STABILITY_PER_DAY * share });
  return reasons;
}
