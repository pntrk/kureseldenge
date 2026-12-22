import { BASIN_COASTS, PRODUCTION, SEA_LANES, type BasinId } from '../../data/trade';
import { isAtWar } from '../military/war';
import type { GameState, GoodId, StraitId, War } from '../types';
import { barriersOf, blocksRoute, closedStraits } from './barriers';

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

/** Bir havzadan ötekilere, kapalı geçitleri kullanmayan en kısa deniz yolları. */
function seaPathsFrom(start: BasinId, closed: readonly StraitId[]): Partial<Record<BasinId, SeaPath>> {
  const best: Partial<Record<BasinId, SeaPath>> = { [start]: { cost: 0, straits: [] } };
  for (let changed = true; changed; ) {
    changed = false;
    for (const [a, b, strait, length] of SEA_LANES) {
      if (strait && closed.includes(strait)) continue;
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
type Sea = Record<BasinId, Partial<Record<BasinId, SeaPath>>>;
const seaWithout = (closed: readonly StraitId[]) => Object.fromEntries(BASINS.map((b) => [b, seaPathsFrom(b, closed)])) as Sea;
const OPEN_SEA = seaWithout([]);
const closedSeas = new Map<string, Sea>(); // kapalı geçit kümesi → yollar

/** Kıyı kümesi; aynı havzalar için hep aynı nesnedir, deniz yolları bu nesnelere göre saklanır. */
interface Coast {
  basins: readonly BasinId[];
  paths: Map<Coast, SeaPath | null>;
}

const coasts = new Map<string, Coast>();

function coastOf(basins: readonly BasinId[]): Coast {
  const sorted = BASINS.filter((b) => basins.includes(b));
  const key = sorted.join();
  let coast = coasts.get(key);
  if (!coast) coasts.set(key, (coast = { basins: sorted, paths: new Map() }));
  return coast;
}

function shortest(sea: Sea, from: Coast, to: Coast): SeaPath | null {
  let best: SeaPath | null = null;
  for (const a of from.basins) {
    for (const b of to.basins) {
      const path = sea[a][b];
      if (path && (!best || path.cost < best.cost)) best = path;
    }
  }
  return best;
}

/** İki kıyı kümesi arasındaki en kısa deniz yolu; kapalı geçitlerden dolaşılır. */
function seaPath(from: Coast, to: Coast, closed: readonly StraitId[]): SeaPath | null {
  if (closed.length > 0) {
    const key = [...closed].sort().join();
    let sea = closedSeas.get(key);
    if (!sea) closedSeas.set(key, (sea = seaWithout(closed)));
    return shortest(sea, from, to);
  }
  let best = from.paths.get(to);
  if (best === undefined) from.paths.set(to, (best = shortest(OPEN_SEA, from, to)));
  return best;
}

const INLAND = coastOf([]);
const HOME_COASTS = new Map<string, Coast>();
for (const id of new Set(BASINS.flatMap((b) => BASIN_COASTS[b]))) HOME_COASTS.set(id, coastOf(BASINS.filter((b) => BASIN_COASTS[b].includes(id))));

const mergedCoasts = new WeakMap<Record<string, string>, Map<string, Coast>>();

function coastlineOf(state: GameState, id: string): Coast {
  let merged = mergedCoasts.get(state.annexed);
  if (!merged) {
    merged = new Map(HOME_COASTS);
    for (const [region, owner] of Object.entries(state.annexed)) {
      const gained = HOME_COASTS.get(region);
      if (gained) merged.set(owner, coastOf([...(merged.get(owner) ?? INLAND).basins, ...gained.basins]));
    }
    mergedCoasts.set(state.annexed, merged);
  }
  return merged.get(id) ?? INLAND;
}

/** Ülkenin ve elindeki bölgelerin kıyısı olan havzalar. */
export function basinsOf(state: GameState, id: string): readonly BasinId[] {
  return coastlineOf(state, id).basins;
}

/** Yol ve kullandığı bütün ara ülkeler (iki taraf da kıyısızsa iki liman). */
export interface Found extends Route {
  transits: readonly string[];
}

type Usable = (transit: string) => boolean;

interface Harbour {
  coast: Coast;
  via: string | null;
}

/** Kıyısız ülkenin denize çıkışları: komşusunun, o da yoksa komşusunun komşusunun limanı. */
function harbours(state: GameState, id: string, usable: Usable): Harbour[] {
  const ports = (ids: readonly string[]): Harbour[] =>
    ids.filter((n) => n !== id && state.countries[n] && usable(n) && coastlineOf(state, n) !== INLAND).map((n) => ({ coast: coastlineOf(state, n), via: n }));
  const near = (state.neighbors[id] ?? []).filter((n) => state.countries[n] && usable(n));
  const own = ports(near);
  return own.length > 0 ? own : ports(near.flatMap((n) => state.neighbors[n] ?? []));
}

const NO_TRANSIT: readonly string[] = [];
const ALL_OPEN: readonly StraitId[] = [];

/** `closed`: bu çifte kapalı geçitler; null ise deniz tümüyle kapalıdır (abluka). */
function findRoute(state: GameState, buyer: string, seller: string, usable: Usable, portsOf: (id: string) => Harbour[], closed: readonly StraitId[] | null = ALL_OPEN): Found | null {
  const near = state.neighbors[buyer] ?? NO_TRANSIT;
  if (near.includes(seller)) return { land: true, via: null, cost: LAND_DIRECT, straits: [], transits: NO_TRANSIT };
  const beyond = state.neighbors[seller] ?? NO_TRANSIT;
  const transit = near.find((n) => beyond.includes(n) && state.countries[n] && usable(n));
  if (transit) return { land: true, via: transit, cost: LAND_TRANSIT, straits: [], transits: [transit] };
  if (!closed) return null;
  const [from, to] = [coastlineOf(state, buyer), coastlineOf(state, seller)];
  if (from !== INLAND && to !== INLAND) {
    const path = seaPath(from, to, closed);
    return path && { land: false, via: null, cost: path.cost + PORT_COST, straits: path.straits, transits: NO_TRANSIT };
  }
  let best: Found | null = null;
  for (const a of from !== INLAND ? [{ coast: from, via: null }] : portsOf(buyer)) {
    for (const b of to !== INLAND ? [{ coast: to, via: null }] : portsOf(seller)) {
      const path = seaPath(a.coast, b.coast, closed);
      if (!path || (best && best.cost <= path.cost + PORT_COST)) continue;
      best = { land: false, via: a.via ?? b.via, cost: path.cost + PORT_COST, straits: path.straits, transits: [a.via, b.via].filter((v) => v !== null) };
    }
  }
  return best;
}

/** alıcı → satıcı → yol */
type Routes = Map<string, Map<string, Found | null>>;

interface RouteTable {
  neighbors: Record<string, string[]>;
  peace: Routes;
  ports: Map<string, Harbour[]>; // kıyısız ülkelerin barıştaki limanları
  through: Map<StraitId, [string, string][]> | null; // geçit → barıştaki yolu ondan geçen alıcı–satıcı çiftleri
  wars: string; // `wartime` hangi savaşlar ve engeller için geçerli
  wartime: Routes;
}

const routeTables = new WeakMap<Record<string, string>, RouteTable>();
const warKeys = new WeakMap<Record<string, War>, string>();

/** Süren savaşların imzası: `wars` nesnesi her gün yenilense de savaşan çiftler aynıysa aynıdır. */
export function warSignature(state: GameState): string {
  let key = warKeys.get(state.wars);
  if (key === undefined) warKeys.set(state.wars, (key = Object.keys(state.wars).sort().join(' ')));
  return key;
}

function rowOf(routes: Routes, buyer: string): Map<string, Found | null> {
  let row = routes.get(buyer);
  if (!row) routes.set(buyer, (row = new Map()));
  return row;
}

const ALWAYS: Usable = () => true;

function tableOf(state: GameState): RouteTable {
  let table = routeTables.get(state.annexed);
  if (!table || table.neighbors !== state.neighbors) {
    table = { neighbors: state.neighbors, peace: new Map(), ports: new Map(), through: null, wars: '', wartime: new Map() };
    routeTables.set(state.annexed, table);
  }
  return table;
}

/** Savaş yokken kullanılan yol; yalnız ilhakla değişir. İki taraf da hayatta ve farklı olmalıdır. */
export function peaceRoute(state: GameState, buyer: string, seller: string): Found | null {
  const table = tableOf(state);
  const { ports } = table;
  const peacePorts = (id: string) => {
    let list = ports.get(id);
    if (!list) ports.set(id, (list = harbours(state, id, ALWAYS)));
    return list;
  };
  const row = rowOf(table.peace, buyer);
  let route = row.get(seller);
  if (route === undefined) row.set(seller, (route = findRoute(state, buyer, seller, ALWAYS, peacePorts)));
  return route;
}

const sellerCache = new WeakMap<Record<string, string>, ReadonlySet<string>>();

/** Bugün en az bir malın satıcısı olanlar; ilhak edilen bölgenin üretimi sahibinindir. */
export function sellersOf(state: GameState): ReadonlySet<string> {
  let out = sellerCache.get(state.annexed);
  if (!out) {
    out = new Set(Object.values(PRODUCTION).flatMap((byId) => Object.keys(byId).map((id) => state.annexed[id] ?? id)));
    sellerCache.set(state.annexed, out);
  }
  return out;
}

const NO_PAIRS: readonly (readonly [string, string])[] = [];

/** Barıştaki yolu bu geçitten geçen alıcı–satıcı çiftleri. */
export function pairsThrough(state: GameState, strait: StraitId): readonly (readonly [string, string])[] {
  const table = tableOf(state);
  if (!table.through) {
    table.through = new Map();
    const sellers = [...sellersOf(state)].filter((id) => state.countries[id]);
    for (const buyer in state.countries) {
      for (const seller of sellers) {
        if (buyer === seller) continue;
        for (const s of peaceRoute(state, buyer, seller)?.straits ?? []) {
          const list = table.through.get(s);
          if (list) list.push([buyer, seller]);
          else table.through.set(s, [[buyer, seller]]);
        }
      }
    }
  }
  return table.through.get(strait) ?? NO_PAIRS;
}

/**
 * Alıcı ile satıcı arasındaki yol; yol yoksa null. Ara ülke taraflardan biriyle savaştaysa kullanılamaz.
 * Kapalı geçitten dolaşılır, ablukadakinin denizi kapalıdır; bunlar uçakla taşınan çipi (`good`) etkilemez.
 */
export function routeBetween(state: GameState, buyer: string, seller: string, good?: GoodId): Found | null {
  if (buyer === seller || !state.countries[buyer] || !state.countries[seller]) return null;
  const route = peaceRoute(state, buyer, seller);
  if (!route) return null;
  const barriers = good === 'chips' ? null : barriersOf(state);
  const barred = barriers !== null && blocksRoute(barriers, buyer, seller, route);
  if (route.transits.length === 0 && !barred) return route;
  const wars = warSignature(state);
  if (wars === '' && !barred) return route;
  const table = tableOf(state);
  const key = barriers ? `${wars}|${barriers.key}` : wars;
  if (table.wars !== key) {
    table.wars = key;
    table.wartime = new Map();
  }
  const wartime = rowOf(table.wartime, buyer);
  let now = wartime.get(seller);
  if (now === undefined) {
    const friendly: Usable = (n) => !isAtWar(state, n, buyer) && !isAtWar(state, n, seller);
    if (!barred && route.transits.every(friendly)) now = route;
    else {
      const port: Usable = barriers ? (n) => friendly(n) && !barriers.sealed.has(n) : friendly;
      const closed = !barriers ? ALL_OPEN : barriers.sealed.has(buyer) || barriers.sealed.has(seller) ? null : closedStraits(barriers, buyer, seller);
      now = findRoute(state, buyer, seller, friendly, (id) => harbours(state, id, port), closed);
    }
    wartime.set(seller, now);
  }
  return now;
}
