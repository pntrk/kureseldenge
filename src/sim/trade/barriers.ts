import type { GameState, StraitId } from '../types';

/** Bugün deniz yollarını kesen kapatma ve ablukaların dizini. */
export interface Barriers {
  key: string; // aynı engeller hep aynı metni verir; yol ve kesinti önbelleklerinin anahtarı
  full: readonly StraitId[]; // herkese kapalı geçitler
  named: ReadonlyMap<string, readonly StraitId[]>; // ülke → yalnız ona (ve ondan) kapalı geçitler
  sealed: ReadonlySet<string>; // ablukadaki ülkeler
}

const NONE: readonly StraitId[] = [];
let latest: { closures: unknown; blockades: unknown; barriers: Barriers | null } | null = null; // günde binlerce kez aynı durum sorulur

function build(state: GameState): Barriers | null {
  const closures = Object.entries(state.trade?.closures ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
  const blockades = Object.values(state.trade?.blockades ?? {});
  if (closures.length === 0 && blockades.length === 0) return null;
  const full: StraitId[] = [];
  const named = new Map<string, StraitId[]>();
  const parts: string[] = [];
  for (const [key, { strait, targets }] of closures) {
    parts.push(targets ? `${key}=${Object.keys(targets).sort().join('+')}` : key);
    if (!targets) {
      if (!full.includes(strait)) full.push(strait);
      continue;
    }
    for (const id in targets) {
      const list = named.get(id);
      if (!list) named.set(id, [strait]);
      else if (!list.includes(strait)) list.push(strait);
    }
  }
  const sealed = new Set(blockades.map((b) => b.target));
  return { key: `${parts.join(' ')}/${[...sealed].sort().join(' ')}`, full, named, sealed };
}

/** Süren engeller; hiç yoksa null (yollar barıştaki gibidir). */
export function barriersOf(state: GameState): Barriers | null {
  const closures = state.trade?.closures;
  const blockades = state.trade?.blockades;
  if (!closures && !blockades) return null;
  if (latest?.closures !== closures || latest?.blockades !== blockades) latest = { closures, blockades, barriers: build(state) };
  return latest!.barriers;
}

/** Bu alıcı–satıcı çiftine kapalı geçitler. */
export function closedStraits(b: Barriers, buyer: string, seller: string): readonly StraitId[] {
  const [own, theirs] = [b.named.get(buyer) ?? NONE, b.named.get(seller) ?? NONE];
  return own.length === 0 && theirs.length === 0 ? b.full : [...new Set([...b.full, ...own, ...theirs])];
}

/** Engeller bu yolu kesiyor mu? Kara yolu hiç kesilmez. */
export function blocksRoute(b: Barriers, buyer: string, seller: string, route: { land: boolean; straits: readonly StraitId[]; transits: readonly string[] }): boolean {
  if (route.land) return false;
  if (b.sealed.size > 0 && (b.sealed.has(buyer) || b.sealed.has(seller) || route.transits.some((t) => b.sealed.has(t)))) return true;
  if (route.straits.length === 0) return false;
  const closed = closedStraits(b, buyer, seller);
  return route.straits.some((s) => closed.includes(s));
}
