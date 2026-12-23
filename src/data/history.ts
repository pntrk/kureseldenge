import { pairKey } from '../sim/diplomacy/relations';

const HISTORY_RANGE = 60;

/** FNV-1a: aynı dizgiye her zaman aynı 32 bit sayıyı verir. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * Komşu ülke çiftleri için sabit, tekrarlanabilir bir "tarihsel ilişki" (−60…60).
 * Gerçek dünya ilişkilerini yansıtmaz; oyun dünyasına başlangıçta dostluk ve sürtüşme çeşitliliği verir.
 */
export function historicalRelations(neighbors: Record<string, string[]>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [a, list] of Object.entries(neighbors)) {
    for (const b of list) {
      const key = pairKey(a, b);
      if (key in out) continue;
      out[key] = Math.round(((hash(key) % 10001) / 10000) * 2 * HISTORY_RANGE - HISTORY_RANGE);
    }
  }
  return out;
}
