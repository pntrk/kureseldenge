// Kara yolu: birlik yalnız kendi toprağından ve izinli ülkelerden geçer. İttifak, savunma birliği, askeri üs, uydu bağı ve aynı düşmana
// karşı savaş izni kendiliğinden verir; ötekiler için askeri geçiş hakkı gerekir. Kara yolu yoksa iki kıyı ülkesi denizden ulaşır.
import { hasTreaty, pairKey } from '../diplomacy/relations';
import type { GameState } from '../types';

const borders = (s: GameState, a: string): string[] => s.neighbors[a] ?? [];

/** `who` birlikleri `land` toprağından geçebilir mi? `foe`: gidilen düşman; ona karşı savaşan ülke yol verir. */
export function mayPass(s: GameState, who: string, land: string, foe = ''): boolean {
  if (who === land) return true;
  const a = s.countries[who], b = s.countries[land];
  if (!a || !b || pairKey(who, land) in s.wars) return false;
  if (a.overlordId === land || b.overlordId === who) return true;
  if (hasTreaty(s, who, land, 'alliance') || hasTreaty(s, who, land, 'militaryAccess') || hasTreaty(s, who, land, 'militaryBase')) return true;
  for (const id in s.blocs) { const { kind, members } = s.blocs[id]; if (kind === 'defense' && members.includes(who) && members.includes(land)) return true; }
  return !!foe && pairKey(land, foe) in s.wars && pairKey(who, foe) in s.wars;
}

/** İzinli ülkelerden geçen en kısa kara yolu: aradaki ülkeler. Komşuda boş dizi, yol yoksa null. */
export function landRoute(s: GameState, from: string, to: string): string[] | null {
  if (borders(s, from).includes(to)) return [];
  const prev = new Map<string, string>([[from, '']]), queue = [from];
  for (let n = 0; n < queue.length; n++) for (const x of borders(s, queue[n])) {
    if (prev.has(x) || !mayPass(s, from, x, to)) continue;
    prev.set(x, queue[n]);
    if (borders(s, x).includes(to)) { const via: string[] = []; for (let k = x; k !== from; k = prev.get(k)!) via.unshift(k); return via; }
    queue.push(x);
  }
  return null;
}

/** Kara yolunun açılması için izin alınacak en az sayıda ülke; kara bağlantısı hiç yoksa null. */
export function missingPasses(s: GameState, from: string, to: string): string[] | null {
  const cost = new Map<string, string[]>([[from, []]]), rings: string[][] = [[from]];
  for (let d = 0; d < rings.length; d++) for (let n = 0; n < (rings[d]?.length ?? 0); n++) {
    const at = rings[d][n], need = cost.get(at)!;
    if (need.length !== d) continue;
    if (borders(s, at).includes(to)) return need;
    for (const x of borders(s, at)) {
      if (!s.countries[x] || pairKey(from, x) in s.wars) continue;
      const next = mayPass(s, from, x, to) ? need : [...need, x], old = cost.get(x);
      if (old && old.length <= next.length) continue;
      cost.set(x, next); (rings[next.length] ??= []).push(x);
    }
  }
  return null;
}

const bySea = (s: GameState, a: string, b: string): boolean => !!s.countries[a]?.coastal && !!s.countries[b]?.coastal;
/** İki ülkenin orduları karşılaşabilir mi? Birinin yolu yeter: cephe onun vardığı yerde kurulur. */
export const canMeet = (s: GameState, a: string, b: string): boolean => bySea(s, a, b) || landRoute(s, a, b) !== null || landRoute(s, b, a) !== null;
