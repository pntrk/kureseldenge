import { KNOWN_FLOWS, PRODUCTION, SELF_SUFFICIENCY } from '../../data/trade';
import { buildDiplomacyIndex } from '../diplomacy/effects';
import { pairKey, relationByKey } from '../diplomacy/relations';
import type { Country, GameState, GoodId, GoodSupply, StraitClosure, StraitId, TradeState } from '../types';
import { barriersOf, blocksRoute } from './barriers';
import { restrictedSellers, sanctionPartners, warPartners } from './cuts';
import { blockadeKey, closureKey, DOMESTIC_DAYS, GOOD_IDS, GOODS, MAX_PREFERRED, MAX_SUPPLIERS, MIN_SHARE, PRIORITY_MULT, REFRESH_SHIFT, restrictionKey, STOCK_MAX, STRAIT_NAMES } from './goods';
import { peaceRoute, routeBetween, type Found } from './routes';

const NO_ONE: readonly string[] = [];

const TRADE_TREATY_MULT = 1.5;
const ENERGY_PACT_MULT = 2;
const MIN_RELATION_MULT = 0.05;

type Producers = Record<GoodId, Record<string, number>>;
const producerCache = new WeakMap<Record<string, string>, Producers>();

/** Her malın bugünkü satıcıları: ilhak edilen bölgenin üretimi sahibinindir. */
function producersOf(state: GameState): Producers {
  let out = producerCache.get(state.annexed);
  if (!out) {
    out = {} as Producers;
    for (const good of GOOD_IDS) {
      const byOwner: Record<string, number> = {};
      for (const id in PRODUCTION[good]) {
        const owner = state.annexed[id] ?? id;
        byOwner[owner] = (byOwner[owner] ?? 0) + PRODUCTION[good][id];
      }
      out[good] = byOwner;
    }
    producerCache.set(state.annexed, out);
  }
  return out;
}

/** Ülkenin (elindeki bölgeler dahil) bu maldaki ihracat ağırlığı. */
export function productionOf(state: GameState, id: string, good: GoodId): number {
  return producersOf(state)[good][id] ?? 0;
}

/** Başlangıç öz yeterliliği: tablodan; yoksa üretiminden ve ana ihracatından tahmin. */
function baseSelfSufficiency(c: Country, good: GoodId): number {
  const known = SELF_SUFFICIENCY[good][c.id];
  if (known !== undefined) return known;
  const output = PRODUCTION[good][c.id] ?? 0;
  switch (good) {
    case 'energy':
      return output >= 0.3 ? 1 : 0.35;
    case 'food':
      return output >= 1 ? 1 : c.exports.includes('agriculture') ? 0.85 : 0.6;
    case 'industry':
      return output > 0 ? 0.65 : 0.35;
    case 'chips':
      return output > 0 ? 0.3 : 0.03;
  }
}

/** En büyük payları tutar, 4 haneye yuvarlar ve toplamı 1'e tamamlar. */
function tidy(weights: [string, number][]): Record<string, number> {
  weights.sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
  const kept = weights.slice(0, MAX_SUPPLIERS);
  let total = 0;
  for (const [, w] of kept) total += w;
  if (total <= 0) return {};
  const out: Record<string, number> = {};
  let rounded = 0;
  for (const [id, w] of kept) {
    const share = Math.round((w / total) * 1e4) / 1e4;
    if (share <= 0) continue;
    out[id] = share;
    rounded += share;
  }
  const first = kept[0][0];
  out[first] = Math.round((out[first] + 1 - rounded) * 1e4) / 1e4;
  return out;
}

interface Offer {
  seller: string;
  base: number; // üretim × yakınlık × bilinen hat
  pair: string; // ilişki tablosundaki anahtar
  route: Found; // barıştaki yol: ara ülke savaşırsa ya da geçidi kapanırsa değişir
}

const offerCache = new WeakMap<Record<string, string>, { neighbors: GameState['neighbors']; byBuyer: Map<string, Offer[]> }>();

function baseWeight(state: GameState, buyer: string, seller: string, good: GoodId, cost: number): number {
  const flow = good === 'energy' ? (KNOWN_FLOWS[`${seller}>${buyer}`] ?? 1) : 1;
  return producersOf(state)[good][seller] * Math.exp(-cost / GOODS[good].distanceScale) * flow;
}

/** Barıştaki yollarla satıcıların temel ağırlıkları; yalnız ilhakla değişir. */
function offersFor(state: GameState, buyer: string, good: GoodId): Offer[] {
  let cache = offerCache.get(state.annexed);
  if (!cache || cache.neighbors !== state.neighbors) offerCache.set(state.annexed, (cache = { neighbors: state.neighbors, byBuyer: new Map() }));
  const key = `${buyer}:${good}`;
  let offers = cache.byBuyer.get(key);
  if (!offers) {
    offers = [];
    for (const seller in producersOf(state)[good]) {
      const route = seller === buyer || !state.countries[seller] ? null : peaceRoute(state, buyer, seller);
      if (route) offers.push({ seller, base: baseWeight(state, buyer, seller, good, route.cost), pair: pairKey(buyer, seller), route });
    }
    cache.byBuyer.set(key, offers);
  }
  return offers;
}

/** Bugünkü koşullarda payların yöneldiği değerler; akışı kesik olanlar ve `exclude` dışarıda kalır. `stars` verilmezse alıcının kendi öncelikleri geçerlidir. */
export function targetShares(
  state: GameState,
  buyer: string,
  good: GoodId,
  exclude: readonly string[] = NO_ONE,
  stars: readonly string[] | undefined = state.trade?.supply[buyer]?.[good].preferred,
): Record<string, number> {
  const wars = warPartners(state);
  const enemies = wars.get(buyer);
  const sanctioned = sanctionPartners(state).get(buyer);
  const restricted = restrictedSellers(state).get(buyer)?.get(good);
  const partners = buildDiplomacyIndex(state).partnersByType;
  const trade = partners.trade?.[buyer];
  const customs = partners.customsUnion?.[buyer];
  const energy = good === 'energy' ? partners.energyPact?.[buyer] : undefined;
  const barriers = good === 'chips' ? null : barriersOf(state);
  const weights: [string, number][] = [];
  let total = 0;
  for (const offer of offersFor(state, buyer, good)) {
    const { seller } = offer;
    if (!state.countries[seller] || enemies?.has(seller) || sanctioned?.has(seller) || restricted?.has(seller) || exclude.includes(seller)) continue;
    let w = offer.base;
    const { transits } = offer.route;
    const foes = transits.length > 0 ? wars.get(seller) : undefined;
    if ((transits.length > 0 && (enemies || foes) && transits.some((t) => enemies?.has(t) || foes?.has(t))) || (barriers && blocksRoute(barriers, buyer, seller, offer.route))) {
      const route = routeBetween(state, buyer, seller, good);
      if (!route) continue;
      w = baseWeight(state, buyer, seller, good, route.cost);
    }
    w *= Math.max(MIN_RELATION_MULT, 1 + relationByKey(state, offer.pair) / 100);
    if (trade?.includes(seller) || customs?.includes(seller)) w *= TRADE_TREATY_MULT;
    if (energy?.includes(seller)) w *= ENERGY_PACT_MULT;
    if (stars?.includes(seller)) w *= PRIORITY_MULT;
    weights.push([seller, w]);
    total += w;
  }
  return tidy(weights.filter(([, w]) => w >= MIN_SHARE * total));
}

/** Payları `months` aylık yenileme kadar hedefe yaklaştırır. Kesik tedarikçinin payı telafi tamamlanana dek yerinde kalır, sonra eriyip açık satıcılara geçer. */
export function refreshShares(state: GameState, buyer: string, good: GoodId, g: GoodSupply, months = 1): GoodSupply {
  if (g.self >= 1) return g;
  const open = targetShares(state, buyer, good, g.blocked);
  if (Object.keys(open).length === 0) return g;
  const shift = 1 - (1 - REFRESH_SHIFT) ** months;
  const held = g.adapt < 1 ? g.blocked : [];
  let heldShare = 0;
  for (const id of held) heldShare += g.shares[id] ?? 0;
  const next: [string, number][] = [];
  for (const id of new Set([...Object.keys(g.shares), ...Object.keys(open)])) {
    const was = g.shares[id] ?? 0;
    if (held.includes(id)) {
      next.push([id, was]);
      continue;
    }
    const goal = (open[id] ?? 0) * (1 - heldShare);
    const share = was + (goal - was) * shift;
    if (share >= MIN_SHARE || goal >= MIN_SHARE) next.push([id, share]);
  }
  return { ...g, shares: tidy(next) };
}

/** Dışa bağımlılık: ihtiyacın ithal edilen payı (0–1). Ağ yoksa 0. */
export function dependency(state: GameState, id: string, good: GoodId): number {
  const g = state.trade?.supply[id]?.[good];
  return g ? Math.max(0, 1 - g.self) : 0;
}

/** Alıcının bu maldaki ihtiyacı içinde bu satıcının payı (0–1). */
export function needFrom(state: GameState, buyer: string, seller: string, good: GoodId): number {
  const share = state.trade?.supply[buyer]?.[good].shares[seller];
  return share ? dependency(state, buyer, good) * share : 0;
}

/** Yıllık ithalatın dolar değeri. */
export function importValue(state: GameState, id: string, good: GoodId): number {
  return GOODS[good].importShare * dependency(state, id, good) * (state.countries[id]?.gdp ?? 0);
}

/** Her satıcının yıllık ihracatı (dolar). */
export function exportTotals(state: GameState): TradeState['exports'] {
  const out = {} as TradeState['exports'];
  for (const good of GOOD_IDS) out[good] = {};
  const supply = state.trade?.supply;
  if (!supply) return out;
  for (const id in supply) {
    for (const good of GOOD_IDS) {
      const value = importValue(state, id, good);
      if (value <= 0) continue;
      const { shares } = supply[id][good];
      for (const seller in shares) out[good][seller] = (out[good][seller] ?? 0) + value * shares[seller];
    }
  }
  return out;
}

function newSupply(state: GameState, id: string, good: GoodId): GoodSupply {
  const self = baseSelfSufficiency(state.countries[id], good);
  const stock = GOODS[good].startStock;
  return { self, shares: self >= 1 ? {} : targetShares(state, id, good, NO_ONE, NO_ONE), stock, target: stock, blocked: [], cut: 0, adapt: 0 };
}

/** Ağı baştan kurar (yeni oyun ya da ağı olmayan eski kayıt). */
export function buildTrade(state: GameState): TradeState {
  const supply: TradeState['supply'] = {};
  for (const id in state.countries) {
    const goods = {} as Record<GoodId, GoodSupply>;
    for (const good of GOOD_IDS) goods[good] = newSupply(state, id, good);
    supply[id] = goods;
  }
  const trade: TradeState = { supply, exports: { energy: {}, food: {}, industry: {}, chips: {} }, losses: {}, restrictions: {}, alerts: {} };
  return { ...trade, exports: exportTotals({ ...state, trade }) };
}

function withoutStar(g: GoodSupply, id: string): GoodSupply {
  if (!g.preferred?.includes(id)) return g;
  const { preferred, ...rest } = g;
  const left = preferred.filter((x) => x !== id);
  return left.length > 0 ? { ...rest, preferred: left } : rest;
}

/** İlhak: kurbanın üretimi, stoku ve alıcılardaki payı ilhak edene geçer; kurbanı gösteren kayıt kalmaz. `before` ilhaktan önceki durumdur. */
export function mergeTrade(before: GameState, trade: TradeState, conqueror: string, victim: string): TradeState {
  const supply: TradeState['supply'] = {};
  for (const id in trade.supply) {
    if (id === victim) continue;
    const goods = trade.supply[id];
    let changed: Record<GoodId, GoodSupply> | null = null;
    for (const good of GOOD_IDS) {
      const g = goods[good];
      const share = g.shares[victim];
      if (share === undefined && !g.blocked.includes(victim) && !g.preferred?.includes(victim)) continue;
      const { [victim]: _gone, ...shares } = g.shares;
      if (id !== conqueror && share !== undefined) shares[conqueror] = (shares[conqueror] ?? 0) + share;
      const blocked = g.blocked.filter((x) => x !== victim);
      const kept = id === conqueror ? tidy(Object.entries(shares)) : shares;
      changed ??= { ...goods };
      changed[good] = { ...withoutStar(g, victim), shares: kept, blocked, cut: blocked.reduce((s, x) => s + (kept[x] ?? 0), 0), adapt: blocked.length > 0 ? g.adapt : 0 };
    }
    supply[id] = changed ?? goods;
  }

  const mine = supply[conqueror];
  const theirs = trade.supply[victim];
  if (mine && theirs) {
    const [gdpMine, gdpTheirs] = [before.countries[conqueror].gdp, before.countries[victim].gdp];
    const merged = {} as Record<GoodId, GoodSupply>;
    for (const good of GOOD_IDS) {
      const [a, b] = [mine[good], theirs[good]];
      const need = GOODS[good].importShare;
      const self = Math.min(1, (a.self * gdpMine + b.self * gdpTheirs + (trade.exports[good][victim] ?? 0) / need) / (gdpMine + gdpTheirs));
      const [importsMine, importsTheirs] = [(1 - a.self) * gdpMine, (1 - b.self) * gdpTheirs];
      const stock = importsMine > 0 ? Math.min(STOCK_MAX, a.stock + (b.stock * importsTheirs) / importsMine) : a.stock;
      const { preferred: _stars, ...plain } = a;
      merged[good] = self >= 1 ? { ...plain, self, stock, shares: {}, blocked: [], cut: 0, adapt: 0 } : { ...a, self, stock };
    }
    supply[conqueror] = merged;
  }

  const exports = {} as TradeState['exports'];
  for (const good of GOOD_IDS) {
    const { [victim]: gone, ...rest } = trade.exports[good];
    if (gone !== undefined) rest[conqueror] = (rest[conqueror] ?? 0) + gone;
    exports[good] = rest;
  }
  const { [victim]: _loss, ...losses } = trade.losses;
  const { [victim]: _program, ...programs } = trade.programs ?? {};
  return {
    supply,
    exports,
    losses,
    restrictions: Object.fromEntries(Object.entries(trade.restrictions).filter(([, r]) => r.by !== victim && r.target !== victim)),
    alerts: Object.fromEntries(Object.entries(trade.alerts).filter(([k]) => !k.split(':').includes(victim))),
    ...(Object.keys(programs).length > 0 ? { programs } : {}),
    ...(trade.closures ? { closures: closuresWithout(trade.closures, victim) } : {}),
    ...(trade.blockades ? { blockades: Object.fromEntries(Object.entries(trade.blockades).filter(([, b]) => b.by !== victim && b.target !== victim)) } : {}),
    ...(trade.forced ? { forced: Object.fromEntries(Object.entries(trade.forced).filter(([, f]) => f.by !== victim && f.against !== victim)) } : {}),
  };
}

/** İlhak edilenin kapattığı geçitler açılır, adı hedeflerden çıkar. */
function closuresWithout(closures: Record<string, StraitClosure>, victim: string): Record<string, StraitClosure> {
  const kept: Record<string, StraitClosure> = {};
  for (const [key, c] of Object.entries(closures)) {
    if (c.by === victim) continue;
    if (!c.targets || !(victim in c.targets)) {
      kept[key] = c;
      continue;
    }
    const { [victim]: _gone, ...targets } = c.targets;
    if (Object.keys(targets).length > 0) kept[key] = { ...c, targets };
  }
  return kept;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isAmount = (x: unknown, max = Number.MAX_VALUE): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= max;

function isTradeState(raw: unknown, state: GameState): raw is TradeState {
  if (!isRecord(raw) || ![raw.supply, raw.exports, raw.losses, raw.restrictions, raw.alerts].every(isRecord)) return false;
  const known = (id: unknown) => typeof id === 'string' && id in state.countries;
  const amounts = (x: unknown, max?: number) => isRecord(x) && Object.entries(x).every(([id, v]) => known(id) && isAmount(v, max));
  const { supply, exports, losses, restrictions, alerts } = raw as Record<'supply' | 'exports' | 'losses' | 'restrictions' | 'alerts', Record<string, unknown>>;
  const ids = Object.keys(state.countries);
  if (Object.keys(supply).length !== ids.length || !GOOD_IDS.every((good) => amounts(exports[good]))) return false;
  for (const id of ids) {
    const goods = supply[id];
    if (!isRecord(goods)) return false;
    for (const good of GOOD_IDS) {
      const g = goods[good];
      if (!isRecord(g) || !isAmount(g.self, 1) || !isAmount(g.cut, 1) || !isAmount(g.adapt, 1) || !isAmount(g.stock) || !isAmount(g.target, STOCK_MAX)) return false;
      if (!amounts(g.shares, 1) || !Array.isArray(g.blocked) || !g.blocked.every(known)) return false;
    }
  }
  return (
    Object.entries(losses).every(([id, l]) => known(id) && isRecord(l) && Object.values(l).every((x) => isRecord(x) && isAmount(x.lost, 1) && isAmount(x.adapt, 1))) &&
    Object.values(restrictions).every(
      (r) => isRecord(r) && known(r.by) && known(r.target) && GOOD_IDS.includes(r.good as GoodId) && isAmount(r.since) && (r.until === null || isAmount(r.until)),
    ) &&
    Object.values(alerts).every((a) => isRecord(a) && isAmount(a.day) && isAmount(a.shown))
  );
}

/** Geçit ve abluka kayıtları (varsa) sağlam mı? Bozuksa ağ değil, yalnız bunlar atılır. */
function hasValidGates(trade: unknown, state: GameState): boolean {
  if (!isRecord(trade)) return false;
  const { closures = {}, blockades = {}, forced = {}, detours = { key: '', needs: {} } } = trade;
  const known = (id: unknown): id is string => typeof id === 'string' && id in state.countries;
  const every = (x: unknown, ok: (value: Record<string, unknown>, key: string) => boolean) => isRecord(x) && Object.entries(x).every(([key, v]) => isRecord(v) && ok(v, key));
  return (
    every(
      closures,
      (c, key) =>
        typeof c.strait === 'string' &&
        c.strait in STRAIT_NAMES &&
        known(c.by) &&
        key === closureKey(c.strait as StraitId, c.by) &&
        isAmount(c.since) &&
        (c.targets === null || (isRecord(c.targets) && Object.entries(c.targets).every(([id, why]) => known(id) && (why === 'war' || why === 'peace')))),
    ) &&
    every(blockades, (b, key) => known(b.by) && known(b.target) && key === blockadeKey(b.by, b.target) && isAmount(b.since)) &&
    every(forced, (f, key) => key in STRAIT_NAMES && known(f.by) && known(f.against) && isAmount(f.until)) &&
    isRecord(detours) &&
    typeof detours.key === 'string' &&
    isRecord(detours.needs) &&
    Object.entries(detours.needs).every(([id, need]) => known(id) && isAmount(need))
  );
}

/** Yıldız, yerli üretim ve teknoloji kayıtları; bozuk olan atılır, ağ korunur. */
function withValidPlans(trade: TradeState, state: GameState): TradeState {
  const known = (id: unknown) => typeof id === 'string' && id in state.countries;
  const validStars = (stars: unknown, id: string) => Array.isArray(stars) && stars.length <= MAX_PREFERRED && new Set(stars).size === stars.length && stars.every((x) => known(x) && x !== id);
  const validGood = (g: GoodSupply, good: GoodId, id: string) =>
    (g.preferred === undefined || validStars(g.preferred, id)) &&
    (g.built === undefined || isAmount(g.built, GOODS[good].domesticMax)) &&
    (g.tech === undefined || isAmount(g.tech, 1));
  let { supply } = trade;
  for (const id in trade.supply) {
    for (const good of GOOD_IDS) {
      const g = supply[id][good];
      if (validGood(g, good, id)) continue;
      const { preferred: _p, built: _b, tech: _t, ...core } = g;
      supply = { ...supply, [id]: { ...supply[id], [good]: core } };
    }
  }
  const { programs, ...rest } = trade;
  const validPrograms =
    programs === undefined ||
    (isRecord(programs) && Object.entries(programs).every(([id, p]) => known(id) && isRecord(p) && GOOD_IDS.includes(p.good as GoodId) && isAmount(p.since) && isAmount(p.until) && p.since < p.until && p.until <= p.since + DOMESTIC_DAYS));
  if (validPrograms) return supply === trade.supply ? trade : { ...trade, supply };
  return { ...rest, supply };
}

/**
 * Kayıttaki ağ; yoksa ya da bozuksa baştan kurulur. Eski kayıtlarda süren enerji şantajı (`legacyLeverage`)
 * aynı süreyle enerji kısıtlamasına çevrilir.
 */
export function restoreTrade(raw: unknown, legacyLeverage: unknown, state: GameState): TradeState {
  if (isTradeState(raw, state)) {
    const trade = withValidPlans(raw, state);
    if (hasValidGates(raw, state)) return trade;
    const { closures: _c, blockades: _b, forced: _f, detours: _d, ...core } = trade;
    return core;
  }
  const trade = buildTrade(state);
  if (!isRecord(legacyLeverage)) return trade;
  const restrictions: TradeState['restrictions'] = {};
  for (const l of Object.values(legacyLeverage)) {
    if (!isRecord(l) || typeof l.supplier !== 'string' || typeof l.target !== 'string' || !isAmount(l.untilDay) || l.untilDay <= state.day) continue;
    if (!state.countries[l.supplier] || !state.countries[l.target]) continue;
    restrictions[restrictionKey(l.supplier, l.target, 'energy')] = { by: l.supplier, target: l.target, good: 'energy', since: state.day, until: l.untilDay };
  }
  return { ...trade, restrictions };
}
