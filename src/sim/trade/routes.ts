import { BASIN_COASTS, SEA_LANES, type BasinId } from '../../data/trade';
import { isAtWar } from '../military/war';
import type { GameState, StraitId } from '../types';

export interface Route {
  land: boolean;
  via: string | null; // üzerinden geçilen ülke: kara yolunda ara ülke, denizde kıyısız tarafın limanı
  cost: number; // göreli uzaklık (küçük = yakın)
  straits: readonly StraitId[]; // alıcıdan satıcıya sırayla
}

const LAND_DIRECT = -1.5;
const LAND_TRANSIT = 0;
const PORT_COST = 1;

interface SeaPath {
  cost: number;
  straits: StraitId[];
}

/** Bir havzadan ötekilere en kısa deniz yolları. */
function seaPathsFrom(start: BasinId): Partial<Record<BasinId, SeaPath>> {
  const best: Partial<Record<BasinId, SeaPath>> = { [start]: { cost: 0, straits: [] } };
  for (let changed = true; changed; ) {
    changed = false;
    for (const [a, b, strait, length] of SEA_LANES) {
      for (const [from, to] of [[a, b], [b, a]] as const) {
        const path = best[from];
        if (!path || (best[to] && best[to].cost <= path.cost + length)) continue;
        best[to] = { cost: path.cost + length, straits: strait ? [...path.straits, strait] : path.straits };
        changed = true;
      }
    }
  }
  return best;
}

const BASINS = Object.keys(BASIN_COASTS) as BasinId[];
const SEA = Object.fromEntries(BASINS.map((b) => [b, seaPathsFrom(b)])) as Record<BasinId, Partial<Record<BasinId, SeaPath>>>;
const HOME_BASINS: Record<string, BasinId[]> = {};
for (const basin of BASINS) for (const id of BASIN_COASTS[basin]) (HOME_BASINS[id] ??= []).push(basin);
const NO_BASINS: readonly BasinId[] = [];

const mergedBasins = new WeakMap<Record<string, string>, Record<string, BasinId[]>>();

/** Ülkenin ve elindeki bölgelerin kıyısı olan havzalar. */
export function basinsOf(state: GameState, id: string): readonly BasinId[] {
  let merged = mergedBasins.get(state.annexed);
  if (!merged) {
    merged = {};
    for (const [region, owner] of Object.entries(state.annexed)) {
      if (!HOME_BASINS[region]) continue;
      merged[owner] = [...new Set([...(merged[owner] ?? HOME_BASINS[owner] ?? []), ...HOME_BASINS[region]])];
    }
    mergedBasins.set(state.annexed, merged);
  }
  return merged[id] ?? HOME_BASINS[id] ?? NO_BASINS;
}

/** Yol ve kullandığı bütün ara ülkeler (iki taraf da kıyısızsa iki liman). */
interface Found extends Route {
  transits: readonly string[];
}

type Usable = (transit: string) => boolean;

/** Denize çıkış yolları: kendi kıyısı; yoksa komşusunun, o da yoksa komşusunun komşusunun limanı. */
function harbours(state: GameState, id: string, usable: Usable): { basins: readonly BasinId[]; via: string | null }[] {
  const own = basinsOf(state, id);
  if (own.length > 0) return [{ basins: own, via: null }];
  const near = (state.neighbors[id] ?? []).filter((n) => state.countries[n] && usable(n));
  const ports = near.filter((n) => basinsOf(state, n).length > 0).map((n) => ({ basins: basinsOf(state, n), via: n }));
  if (ports.length > 0) return ports;
  return near.flatMap((n) =>
    (state.neighbors[n] ?? []).filter((m) => m !== id && state.countries[m] && usable(m) && basinsOf(state, m).length > 0).map((m) => ({ basins: basinsOf(state, m), via: m })),
  );
}

function findRoute(state: GameState, buyer: string, seller: string, usable: Usable): Found | null {
  const near = state.neighbors[buyer] ?? [];
  if (near.includes(seller)) return { land: true, via: null, cost: LAND_DIRECT, straits: [], transits: [] };
  const transit = near.find((n) => state.countries[n] && usable(n) && (state.neighbors[n] ?? []).includes(seller));
  if (transit) return { land: true, via: transit, cost: LAND_TRANSIT, straits: [], transits: [transit] };
  let best: Found | null = null;
  for (const from of harbours(state, buyer, usable)) {
    for (const to of harbours(state, seller, usable)) {
      for (const a of from.basins) {
        for (const b of to.basins) {
          const path = SEA[a][b];
          if (!path || (best && best.cost <= path.cost + PORT_COST)) continue;
          best = { land: false, via: from.via ?? to.via, cost: path.cost + PORT_COST, straits: path.straits, transits: [from.via, to.via].filter((v) => v !== null) };
        }
      }
    }
  }
  return best;
}

const peaceRoutes = new WeakMap<Record<string, string[]>, WeakMap<Record<string, string>, Map<string, Found | null>>>();

/** Alıcı ile satıcı arasındaki yol; ara ülke taraflardan biriyle savaştaysa kullanılamaz. Yol yoksa null. */
export function routeBetween(state: GameState, buyer: string, seller: string): Route | null {
  if (buyer === seller || !state.countries[buyer] || !state.countries[seller]) return null;
  let byOwner = peaceRoutes.get(state.neighbors);
  if (!byOwner) peaceRoutes.set(state.neighbors, (byOwner = new WeakMap()));
  let table = byOwner.get(state.annexed);
  if (!table) byOwner.set(state.annexed, (table = new Map()));
  const key = `${buyer}|${seller}`;
  let route = table.get(key);
  if (route === undefined) table.set(key, (route = findRoute(state, buyer, seller, () => true)));
  if (!route || route.transits.length === 0) return route;
  const usable: Usable = (n) => !isAtWar(state, n, buyer) && !isAtWar(state, n, seller);
  return route.transits.every(usable) ? route : findRoute(state, buyer, seller, usable);
}
