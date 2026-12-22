import { dayOffset } from '../stagger';
import { clamp, type GameState, type GoodId, type GoodSupply, type SellerLoss, type TradeState } from '../types';
import { barriersOf, blocksRoute, type Barriers } from './barriers';
import { link, restrictedSellers, sanctionPartners, warPartners, type Partners } from './cuts';
import { ADAPT_DAYS, AI_REFRESH_MONTHS, FILL_CUT_LIMIT, GOOD_IDS, GOODS, REFRESH_DAYS, STOCK_HOLDING, STOCK_MAX, STOCK_REFILL, SUBSTITUTE_MAX, SUBSTITUTE_MIN } from './goods';
import { dependency, exportTotals, importValue, needFrom, refreshShares } from './network';
import { expireRestrictions } from './restrictions';
import { basinsOf, pairsThrough, peaceRoute, routeBetween, sellersOf, warSignature } from './routes';
import { copyTable } from '../table';

export { CUT_CAUSE_NAMES, cutCause, type CutCause } from './cuts';

const FULL_CUT = 0.999;
const AI_REFRESH_DAYS = REFRESH_DAYS * AI_REFRESH_MONTHS;
const NO_ONE: readonly string[] = [];
const round = (x: number) => Math.round(x * 1e6) / 1e6;

/** Kesilen payın başka satıcılardan bulunan bölümü (0–1); açık satıcı kalmadıysa 0. */
export function substitution(g: Pick<GoodSupply, 'cut' | 'adapt'>): number {
  return g.cut >= FULL_CUT ? 0 : SUBSTITUTE_MIN + (SUBSTITUTE_MAX - SUBSTITUTE_MIN) * g.adapt;
}

/** Ülke ihtiyacının bugün kesik olan payı (telafiden önce, 0–1). */
export function needCut(state: GameState, id: string, good: GoodId): number {
  const g = state.trade?.supply[id]?.[good];
  return g && g.cut > 0 ? dependency(state, id, good) * g.cut : 0;
}

/** Karşılanamayan ihtiyaç payı (0–1): stok bitmeden kıtlık olmaz. */
export function shortage(state: GameState, id: string, good: GoodId): number {
  const g = state.trade?.supply[id]?.[good];
  return g && g.cut > 0 && g.stock <= 0 ? dependency(state, id, good) * g.cut * (1 - substitution(g)) : 0;
}

/** Stokun bugünkü kesintiye kaç gün yeteceği; kesinti yoksa null. */
export function stockDays(g: GoodSupply): number | null {
  return g.cut > 0 ? g.stock / (g.cut * (1 - substitution(g))) : null;
}

export function setStockTarget(state: GameState, id: string, good: GoodId, days: number): GameState {
  const goods = state.trade?.supply[id];
  if (!state.trade || !goods || !Number.isFinite(days)) return state;
  const target = clamp(Math.round(days), 0, STOCK_MAX);
  if (goods[good].target === target) return state;
  return { ...state, trade: { ...state.trade, supply: { ...state.trade.supply, [id]: { ...goods, [good]: { ...goods[good], target } } } } };
}

/** Telafi günde 1/180 ilerler; kesinti büyürse kazanılan yol yeni kesintiye yayılır. */
function advanceAdapt(adapt: number, before: number, now: number): number {
  if (now <= 0) return 0;
  const kept = before <= 0 ? 0 : now > before ? (adapt * before) / now : adapt;
  const next = kept + 1 / ADAPT_DAYS;
  return next > 1 - 1e-9 ? 1 : next;
}

const NO_LINKS: Partners = new Map();

/** Bugün yolu olmayan ya da uzayan çiftler (alıcı → satıcılar). */
interface Closed {
  all: Partners; // savaş yüzünden hiçbir malın geçemediği
  sea: Partners; // geçit ya da abluka yüzünden çipten başka malın geçemediği
  longer: Partners; // kapalı geçitten dolaşan
}

const ALL_OPEN: Closed = { all: NO_LINKS, sea: NO_LINKS, longer: NO_LINKS };
const closedRouteCache = new WeakMap<Record<string, string>, { neighbors: GameState['neighbors']; key: string; closed: Closed }>();

/** Engellerin kesebileceği çiftler: kapalı geçitten geçenler, adı geçenler, ablukadakiler ve onların limanını kullananlar. */
function eachBarredPair(state: GameState, barriers: Barriers, visit: (buyer: string, seller: string) => void): void {
  const sellers = sellersOf(state);
  for (const strait of barriers.full) for (const [buyer, seller] of pairsThrough(state, strait)) visit(buyer, seller);
  const inland = barriers.sealed.size > 0 ? Object.keys(state.countries).filter((id) => basinsOf(state, id).length === 0) : [];
  for (const id of new Set([...barriers.named.keys(), ...barriers.sealed, ...inland])) {
    for (const seller of sellers) visit(id, seller);
    if (sellers.has(id)) for (const buyer in state.countries) visit(buyer, id);
  }
}

/** Savaş ve engeller yüzünden yolu kapanan ya da uzayan çiftler; savaşlar ve engeller aynı kaldıkça saklanır. */
function closedRoutes(state: GameState): Closed {
  const fighting = warPartners(state);
  const barriers = barriersOf(state);
  if (fighting.size === 0 && !barriers) return ALL_OPEN;
  const key = `${warSignature(state)}|${barriers?.key ?? ''}`;
  const known = closedRouteCache.get(state.annexed);
  if (known && known.neighbors === state.neighbors && known.key === key) return known.closed;
  const closed: Closed = { all: new Map(), sea: new Map(), longer: new Map() };
  const sellers = sellersOf(state);
  const inland = (id: string) => basinsOf(state, id).length === 0;
  const exists = (buyer: string, seller: string) => buyer !== seller && state.countries[buyer] !== undefined && state.countries[seller] !== undefined;

  // Savaşın yolu kapatması ya da deniz engeline yöneltmesi yalnız geçilen ülke taraflardan biriyle savaşıyorsa olur
  const checkWar = (buyer: string, seller: string) => {
    if (!exists(buyer, seller)) return;
    const route = peaceRoute(state, buyer, seller);
    const hostile = route?.transits.some((t) => fighting.get(t)?.has(buyer) || fighting.get(t)?.has(seller));
    if (!route || (hostile && !routeBetween(state, buyer, seller, 'chips'))) link(closed.all, buyer, seller);
    else if (hostile && barriers && !routeBetween(state, buyer, seller)) link(closed.sea, buyer, seller);
  };
  for (const id of fighting.keys()) {
    const wide = barriers !== null || inland(id); // kıyısı olan ikili, engel yokken denizden ticaret yapar
    for (const seller of sellers) if (wide || inland(seller)) checkWar(id, seller);
    if (sellers.has(id)) for (const buyer in state.countries) if (wide || inland(buyer)) checkWar(buyer, id);
  }
  if (barriers) {
    eachBarredPair(state, barriers, (buyer, seller) => {
      if (!exists(buyer, seller) || closed.all.get(buyer)?.has(seller) || closed.sea.get(buyer)?.has(seller) || closed.longer.get(buyer)?.has(seller)) return;
      const route = peaceRoute(state, buyer, seller);
      if (route && blocksRoute(barriers, buyer, seller, route)) link(routeBetween(state, buyer, seller) ? closed.longer : closed.sea, buyer, seller);
    });
  }
  closedRouteCache.set(state.annexed, { neighbors: state.neighbors, key, closed });
  return closed;
}

/** Yolu uzayan ihtiyaçlar: çip dışındaki mallarda, bugün akışı süren payların toplamı. */
function detourNeeds(state: GameState, trade: TradeState, longer: Partners): Record<string, number> {
  const needs: Record<string, number> = {};
  const now = { ...state, trade };
  for (const [id, sellers] of longer) {
    let total = 0;
    for (const good of GOOD_IDS) {
      if (good === 'chips') continue;
      const { blocked } = trade.supply[id][good];
      for (const seller of sellers) if (!blocked.includes(seller)) total += needFrom(now, id, seller, good);
    }
    if (total > 0) needs[id] = round(total);
  }
  return needs;
}

function sumShares(g: GoodSupply, ids: readonly string[]): number {
  let total = 0;
  for (const id of ids) total += g.shares[id] ?? 0;
  return Math.min(1, round(total));
}

/** Tedarikçilerden, verilen kümelerden birinde olanlar (alfabetik). */
function blockedSellers(g: GoodSupply, sets: readonly (Set<string> | undefined)[]): readonly string[] {
  const out: string[] = [];
  for (const set of sets) if (set) for (const id of set) if (id in g.shares && !out.includes(id)) out.push(id);
  return out.length > 1 ? out.sort() : out;
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Kesintideyken stokun ne hızla doldurulabileceği (0–1). */
export function fillRate(cut: number): number {
  return Math.max(0, 1 - cut / FILL_CUT_LIMIT);
}

/** Stokun günü: kesintinin yediği, dolan ve hedefin üstünde kaldığı için kullanılıp azalan bölüm. */
function stepStock(state: GameState, id: string, good: GoodId, g: GoodSupply, treasury: number): { stock: number; cost: number } {
  const { startStock } = GOODS[good];
  const level = Math.max(startStock, g.target); // bunun üstü fazladır: bedeli yoktur, kesinti yokken kullanılıp azalır
  let left = g.stock - (g.cut > 0 ? g.cut * (1 - substitution(g)) : 0);
  let cost = 0;
  if (g.stock > level && g.cut === 0) left = Math.max(level, g.stock - 1);
  if (g.stock >= startStock && g.target > startStock) {
    const day = importValue(state, id, good) / 365;
    const holding = (STOCK_HOLDING * (Math.min(g.stock, g.target) - startStock) * day) / 365;
    const fill = clamp(g.target - left, 0, fillRate(g.cut));
    if (holding + fill * day <= treasury) {
      cost = holding + fill * day;
      left += fill;
    }
  } else {
    const free = Math.min(startStock, g.target);
    if (left < free) left = Math.min(free, left + STOCK_REFILL * fillRate(g.cut));
  }
  return { stock: left < 1e-6 ? 0 : left, cost };
}

/** Bir malın günü: kesinti, telafi, payların yenilenmesi (`months` > 0 ise o kadar aylık) ve stok. `cost` hazineden çıkan paradır. */
function stepGood(state: GameState, id: string, good: GoodId, g: GoodSupply, blocked: readonly string[], months: number, treasury: number): { next: GoodSupply; cost: number } {
  let next = g;
  let cut = blocked.length > 0 ? sumShares(g, blocked) : 0;
  if (cut > 0 || g.cut > 0 || !same(blocked, g.blocked)) {
    const adapt = advanceAdapt(g.adapt, g.cut, cut);
    if (cut !== g.cut || adapt !== g.adapt || !same(blocked, g.blocked)) next = { ...g, blocked: [...blocked], cut, adapt };
  }
  if (months > 0) {
    const fresh = refreshShares(state, id, good, next, months);
    if (fresh !== next) {
      const still = fresh.blocked.filter((x) => fresh.shares[x] !== undefined);
      cut = sumShares(fresh, still);
      next = { ...fresh, blocked: still, cut, adapt: cut > 0 ? fresh.adapt : 0 };
    }
  }

  const { stock, cost } = stepStock(state, id, good, next, treasury);
  return { next: stock === next.stock ? next : { ...next, stock }, cost };
}

/** Satıcıların kesilen ihracat payları. */
function sellerLosses(state: GameState, trade: TradeState, cutBuyers: readonly [string, GoodId][]): TradeState['losses'] {
  if (cutBuyers.length === 0) return Object.keys(trade.losses).length === 0 ? trade.losses : {};
  const lost: Record<string, Partial<Record<GoodId, number>>> = {};
  for (const [id, good] of cutBuyers) {
    const g = trade.supply[id][good];
    const value = importValue(state, id, good);
    for (const seller of g.blocked) (lost[seller] ??= {})[good] = (lost[seller][good] ?? 0) + value * (g.shares[seller] ?? 0);
  }
  const out: TradeState['losses'] = {};
  for (const seller in lost) {
    const goods: Partial<Record<GoodId, SellerLoss>> = {};
    for (const good of GOOD_IDS) {
      const total = trade.exports[good][seller] ?? 0;
      const share = total > 0 ? Math.min(1, round((lost[seller][good] ?? 0) / total)) : 0;
      if (share <= 0) continue;
      const before = trade.losses[seller]?.[good];
      goods[good] = { lost: share, adapt: advanceAdapt(before?.adapt ?? 0, before?.lost ?? 0, share) };
    }
    if (Object.keys(goods).length > 0) out[seller] = goods;
  }
  return out;
}

/** Ülke kesintide ya da stoku/hedefi başlangıçtan farklı: her gün işlenmesi gerekir. */
function unsettled(goods: Record<GoodId, GoodSupply>): boolean {
  for (const good of GOOD_IDS) {
    const g = goods[good];
    if (g.self < 1 && (g.cut > 0 || g.stock !== GOODS[good].startStock || g.target > g.stock)) return true;
  }
  return false;
}

const unsettledCache = new WeakMap<TradeState['supply'], Set<string>>();
let latest: { supply: TradeState['supply']; ids: Set<string> } | null = null; // günde binlerce kez aynı kayıt sorulur

/** Günlük adım bu kümeyi yeni kayda taşır; başka yerde değişen kayıt (ilhak, stok hedefi) baştan taranır. */
export function unsettledCountries(supply: TradeState['supply']): Set<string> {
  if (latest?.supply === supply) return latest.ids;
  let out = unsettledCache.get(supply);
  if (!out) {
    out = new Set();
    for (const id in supply) if (unsettled(supply[id])) out.add(id);
    unsettledCache.set(supply, out);
  }
  latest = { supply, ids: out };
  return out;
}

const slotCache = new WeakMap<Record<string, string>, string[][]>();

/** Ülkelerin yenileme günleri: 180 günlük döngünün her günü için o gün sırası gelenler. */
function refreshSlots(state: GameState): string[][] {
  let slots = slotCache.get(state.annexed);
  if (!slots) {
    slots = Array.from({ length: AI_REFRESH_DAYS }, () => []);
    for (const id in state.trade!.supply) slots[dayOffset(id, AI_REFRESH_DAYS)].push(id);
    slotCache.set(state.annexed, slots);
  }
  return slots;
}

/** Ticaretin günlük adımı: `state.day` yeni gündür. Yalnız etkilenen ülkeler işlenir; ötekilerin kaydı aynı nesne kalır. */
export function stepTrade(previous: GameState): GameState {
  const state = expireRestrictions(previous);
  const before = state.trade;
  if (!before) return state;
  const sanctions = sanctionPartners(state);
  const wars = warPartners(state);
  const closed = closedRoutes(state);
  const restricted = restrictedSellers(state);
  const restless = unsettledCountries(before.supply);
  const today = (state.day + REFRESH_DAYS / 2) % AI_REFRESH_DAYS;
  const due = refreshSlots(state)[(AI_REFRESH_DAYS - today) % AI_REFRESH_DAYS];

  const ids = new Set<string>([...restless, ...due, ...sanctions.keys(), ...wars.keys(), ...closed.all.keys(), ...closed.sea.keys()]);
  for (const id of restricted.keys()) ids.add(id);
  if (state.playerId) ids.add(state.playerId);

  let supply = before.supply;
  let countries = state.countries;
  const settledNow: string[] = [];
  const unsettledNow: string[] = [];
  const cutBuyers: [string, GoodId][] = [];
  for (const id of ids) {
    const country = countries[id];
    const goods = before.supply[id];
    if (!country || !goods) continue;
    const slot = (today + dayOffset(id, AI_REFRESH_DAYS)) % AI_REFRESH_DAYS;
    const months = id === state.playerId ? (slot % REFRESH_DAYS === 0 ? 1 : 0) : slot === 0 ? AI_REFRESH_MONTHS : 0;
    const enemies = wars.get(id);
    const sanctioned = sanctions.get(id);
    const lost = closed.all.get(id);
    const shut = closed.sea.get(id);
    const limits = restricted.get(id);
    let changed: Record<GoodId, GoodSupply> | null = null;
    let treasury = country.treasury;
    for (const good of GOOD_IDS) {
      const g = goods[good];
      if (g.self >= 1) continue;
      const barred = limits?.get(good);
      const away = good === 'chips' ? undefined : shut;
      const blocked = enemies || sanctioned || lost || barred || away ? blockedSellers(g, [enemies, sanctioned, lost, barred, away]) : NO_ONE;
      const { next, cost } = stepGood(state, id, good, g, blocked, months, treasury);
      treasury -= cost;
      if (next.cut > 0) cutBuyers.push([id, good]);
      if (next !== g) (changed ??= { ...goods })[good] = next;
    }
    if (changed) {
      if (supply === before.supply) supply = copyTable(supply);
      supply[id] = changed;
      (unsettled(changed) ? unsettledNow : settledNow).push(id);
    }
    if (treasury !== country.treasury) {
      if (countries === state.countries) countries = copyTable(countries);
      countries[id] = { ...country, treasury };
    }
  }
  if (supply !== before.supply) {
    const next = new Set(restless);
    for (const id of settledNow) next.delete(id);
    for (const id of unsettledNow) next.add(id);
    unsettledCache.set(supply, next);
  }

  let trade: TradeState = supply === before.supply ? before : { ...before, supply };
  if (state.day % REFRESH_DAYS === 0) trade = { ...trade, exports: exportTotals({ ...state, trade }) };
  const losses = sellerLosses(state, trade, cutBuyers);
  if (losses !== trade.losses) trade = { ...trade, losses };
  const barriers = barriersOf(state);
  if (!barriers && trade.detours) {
    const { detours: _over, ...rest } = trade;
    trade = rest;
  } else if (barriers && (trade.detours?.key !== barriers.key || state.day % REFRESH_DAYS === 0)) {
    trade = { ...trade, detours: { key: barriers.key, needs: detourNeeds(state, trade, closed.longer) } };
  }
  return trade === before && countries === state.countries ? state : { ...state, countries, trade };
}
