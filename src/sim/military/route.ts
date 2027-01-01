// Kara yolu: birlik yalnız kendi toprağından ve izinli ülkelerden geçer. İttifak, savunma birliği, askeri üs, uydu bağı ve aynı düşmana
// karşı savaş izni kendiliğinden verir; ötekiler için askeri geçiş hakkı gerekir. Kara yolu yoksa iki kıyı ülkesi denizden ulaşır.
// Hedef denize kıyısızsa kıyı ülkesi önce izinli bir ülkeye gemiyle çıkar, oradan karadan ilerler (çıkarma).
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

const bySea = (s: GameState, a: string, b: string): boolean => !!s.countries[a]?.coastal && !!s.countries[b]?.coastal;
/** `from` ülkesinin gemiyle çıkabileceği izinli kıyı ülkeleri. */
const ports = (s: GameState, from: string, to: string): string[] => (s.countries[from]?.coastal ? Object.keys(s.countries).filter((x) => x !== from && x !== to && s.countries[x].coastal && mayPass(s, from, x, to)).sort() : []);

/** İzinli ülkelerden geçen en kısa kara yolu: aradaki ülkeler. Komşuda boş dizi, yol yoksa null. */
export function landRoute(s: GameState, from: string, to: string): string[] | null {
  return borders(s, from).includes(to) ? [] : walk(s, from, to, [from]);
}
/** Kıyısız hedefe çıkarma: gemiyle varılan ülkeden başlayıp hedefin komşusunda biten yol. Denizden doğrudan ulaşılan hedefte null. */
export function landingRoute(s: GameState, from: string, to: string): string[] | null {
  return bySea(s, from, to) || !s.countries[to] ? null : walk(s, from, to, ports(s, from, to));
}
/** Birliğin karada yürüyerek vardığı yol: baştan sona kara ya da çıkarma. */
export const marchRoute = (s: GameState, from: string, to: string): string[] | null => landRoute(s, from, to) ?? landingRoute(s, from, to);

function walk(s: GameState, from: string, to: string, starts: readonly string[]): string[] | null {
  const prev = new Map<string, string>(starts.map((x) => [x, '']));
  const back = (x: string) => { const via: string[] = []; for (let k = x; k && k !== from; k = prev.get(k)!) via.unshift(k); return via; };
  for (const x of starts) if (x !== from && borders(s, x).includes(to)) return [x];
  const queue = [...starts];
  for (let n = 0; n < queue.length; n++) for (const x of borders(s, queue[n])) {
    if (prev.has(x) || !mayPass(s, from, x, to)) continue;
    prev.set(x, queue[n]);
    if (borders(s, x).includes(to)) return back(x);
    queue.push(x);
  }
  return null;
}

/** Tek başına izin verse yolu açacak ülkeler. */
export function gateways(s: GameState, from: string, to: string): string[] {
  const spread = (starts: string[]) => { const seen = new Set(starts), q = [...starts]; for (let n = 0; n < q.length; n++) for (const x of borders(s, q[n])) if (!seen.has(x) && mayPass(s, from, x, to)) { seen.add(x); q.push(x); } return seen; };
  const near = spread([from, ...(bySea(s, from, to) ? [] : ports(s, from, to))]), end = spread([to]), sea = !!s.countries[from]?.coastal && !bySea(s, from, to);
  return Object.keys(s.countries).filter((x) => x !== from && x !== to && !(pairKey(from, x) in s.wars) && !mayPass(s, from, x, to) && ((sea && s.countries[x].coastal) || borders(s, x).some((y) => near.has(y))) && borders(s, x).some((y) => end.has(y))).sort();
}

/** Yolun açılması için izin alınacak en az sayıda ülke; kara bağlantısı hiç yoksa null. Kıyısız hedefte çıkarma yolu da sayılır. */
export function missingPasses(s: GameState, from: string, to: string): string[] | null {
  const shores = s.countries[from]?.coastal && !bySea(s, from, to) ? Object.keys(s.countries).filter((x) => x !== from && x !== to && s.countries[x].coastal).sort() : [];
  const cost = new Map<string, string[]>([[from, []]]), rings: string[][] = [[from]];
  for (let d = 0; d < rings.length; d++) for (let n = 0; n < (rings[d]?.length ?? 0); n++) {
    const at = rings[d][n], need = cost.get(at)!;
    if (need.length !== d) continue;
    if (borders(s, at).includes(to)) return need;
    for (const x of at === from ? [...borders(s, at), ...shores] : borders(s, at)) {
      if (!s.countries[x] || pairKey(from, x) in s.wars) continue;
      const next = mayPass(s, from, x, to) ? need : [...need, x], old = cost.get(x);
      if (old && old.length <= next.length) continue;
      cost.set(x, next); (rings[next.length] ??= []).push(x);
    }
  }
  return null;
}

/** İki ülkenin orduları karşılaşabilir mi? Birinin yolu yeter: cephe onun vardığı yerde kurulur. */
export const canMeet = (s: GameState, a: string, b: string): boolean => bySea(s, a, b) || marchRoute(s, a, b) !== null || marchRoute(s, b, a) !== null;
