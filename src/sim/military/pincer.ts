// Kıskaç: toprağında iki ayrı düşmanın birden ilerlediği ülke ordusunu besleyemez, bütün cephelerinde zayıflar.
import type { GameState } from '../types';

export const PINCER_DEPTH = 15; // iki cephenin de varması gereken ilerleme
export const PINCER_MULT = 0.9;

/** Kıskaçtaki ülkeler ve onu kıstıranlar. */
export function pincers(state: GameState): Map<string, string[]> {
  const by = new Map<string, string[]>();
  for (const k in state.wars) {
    const w = state.wars[k];
    if (Math.abs(w.control) < PINCER_DEPTH) continue;
    const [won, lost] = w.control > 0 ? [w.attacker, w.defender] : [w.defender, w.attacker], L = by.get(lost);
    if (L) L.push(won); else by.set(lost, [won]);
  }
  for (const [id, L] of by) if (L.length < 2) by.delete(id);
  return by;
}
