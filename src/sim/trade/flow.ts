import { dayOffset } from '../stagger';
import { clamp, type GameState, type GoodId, type GoodSupply, type SellerLoss, type TradeState } from '../types';
import { barriersOf, blocksRoute, type Barriers } from './barriers';
import { restrictedSellers, sanctionPartners, warPartners } from './cuts';
import { ADAPT_DAYS, AI_REFRESH_MONTHS, FILL_CUT_LIMIT, GOOD_IDS, GOODS, REFRESH_DAYS, STOCK_HOLDING, STOCK_MAX, STOCK_REFILL, SUBSTITUTE_MAX, SUBSTITUTE_MIN } from './goods';
import { dependency, exportTotals, importValue, needFrom, refreshShares } from './network';
import { expireRestrictions } from './restrictions';
import { finishDomestic, withTechSelf } from './selfReliance';
import { peaceRoute, routeBetween, warSignature, type Found } from './routes';
import { copyTable } from '../table';
import { humans, isHuman } from '../seats';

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

/** Yolların bugünkü koşulları: savaşlar, engeller ve ilhaklar aynı kaldıkça aynı nesnedir. */
interface Conditions {
  neighbors: GameState['neighbors'];
  key: string;
}

const conditionsCache = new WeakMap<Record<string, string>, Conditions>();

/** Savaş ya da engel yoksa null: bütün yollar açıktır. */
function conditionsOf(state: GameState): Conditions | null {
  const barriers = barriersOf(state);
  const wars = warSignature(state);
  if (wars === '' && !barriers) return null;
  const key = `${wars}|${barriers?.key ?? ''}`;
  let out = conditionsCache.get(state.annexed);
  if (!out || out.neighbors !== state.neighbors || out.key !== key) conditionsCache.set(state.annexed, (out = { neighbors: state.neighbors, key }));
  return out;
}

/** Bir pay tablosunun tedarikçileri ve barıştaki yolları; ilhaka kadar aynı kalır. */
interface Links {
  annexed: GameState['annexed'];
  neighbors: GameState['neighbors'];
  lines: readonly { seller: string; route: Found | null }[];
  routes: Conditions | null; // `closed` hangi koşullar için geçerli
  closed: readonly string[]; // yolu bugün kapalı olanlar
  longer: readonly string[]; // bugün kapalı geçitten dolaşanlar
  cuts: Cuts | null; // `blocked` hangi nedenler için geçerli
  blocked: readonly string[];
}

const linksCache = new WeakMap<GoodSupply['shares'], Links>();

function linksOf(state: GameState, id: string, g: GoodSupply): Links {
  let out = linksCache.get(g.shares);
  if (!out || out.annexed !== state.annexed || out.neighbors !== state.neighbors) {
    const lines: { seller: string; route: Found | null }[] = [];
    for (const seller in g.shares) if (state.countries[seller]) lines.push({ seller, route: peaceRoute(state, id, seller) });
    out = { annexed: state.annexed, neighbors: state.neighbors, lines, routes: null, closed: NO_ONE, longer: NO_ONE, cuts: null, blocked: NO_ONE };
    linksCache.set(g.shares, out);
  }
  return out;
}

/** `closed` ve `longer`'ı bugünkü koşullara getirir; yalnız savaşan ara ülkeden ya da engelden geçen yollar yeniden aranır. */
function checkRoutes(state: GameState, id: string, good: GoodId, links: Links, routes: Conditions | null): void {
  if (links.routes === routes) return;
  const barriers = good === 'chips' ? null : barriersOf(state);
  const wars = warPartners(state);
  const closed: string[] = [];
  const longer: string[] = [];
  for (const { seller, route } of links.lines) {
    const barred = route !== null && barriers !== null && blocksRoute(barriers, id, seller, route);
    if (!barred && route && (route.transits.length === 0 || !route.transits.some((t) => wars.get(t)?.has(id) || wars.get(t)?.has(seller)))) continue;
    if (!routeBetween(state, id, seller, good)) closed.push(seller);
    else if (barred) longer.push(seller);
  }
  links.routes = routes;
  links.closed = closed;
  links.longer = longer;
  links.cuts = null;
}

/** Yolu uzayan ihtiyaçlar: çip dışındaki mallarda, bugün akışı süren payların toplamı. */
function detourNeeds(state: GameState, trade: TradeState, routes: Conditions | null): Record<string, number> {
  const needs: Record<string, number> = {};
  const now = { ...state, trade };
  for (const id in trade.supply) {
    let total = 0;
    for (const good of GOOD_IDS) {
      const g = trade.supply[id][good];
      if (good === 'chips' || g.self >= 1) continue;
      const links = linksOf(state, id, g);
      checkRoutes(state, id, good, links, routes);
      for (const seller of links.longer) if (!g.blocked.includes(seller)) total += needFrom(now, id, seller, good);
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

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

type Foes = Set<string> | undefined;

/** Bir ülkenin bir maldaki tedarikçilerini bugün kesebilecek her şey. */
interface Cuts {
  enemies: Foes;
  sanctioned: Foes;
  barred: Foes; // ihracatını kısıtlayanlar
  routes: Conditions | null;
}

/** Bugün akışı kesik tedarikçiler (alfabetik); paylar ve nedenler aynı kaldıkça saklanır. */
function blockedSellers(state: GameState, id: string, good: GoodId, g: GoodSupply, cuts: Cuts): readonly string[] {
  const { enemies, sanctioned, barred, routes } = cuts;
  if (!enemies && !sanctioned && !barred && !routes) return NO_ONE;
  const links = linksOf(state, id, g);
  checkRoutes(state, id, good, links, routes);
  const known = links.cuts;
  if (known && known.enemies === enemies && known.sanctioned === sanctioned && known.barred === barred) return links.blocked;
  const blocked: string[] = [];
  for (const seller in g.shares) if (enemies?.has(seller) || sanctioned?.has(seller) || barred?.has(seller) || links.closed.includes(seller)) blocked.push(seller);
  if (blocked.length > 1) blocked.sort();
  links.cuts = cuts;
  return (links.blocked = blocked);
}

/** Kesintideyken stokun ne hızla doldurulabileceği (0–1). */
export function fillRate(cut: number): number {
  return Math.max(0, 1 - cut / FILL_CUT_LIMIT);
}

/** Stokun günü: kesintinin yediği, dolan ve hedefin üstünde kaldığı için kullanılıp azalan bölüm. `held`: tutma bedelinin alınacağı gün sayısı. */
function stepStock(state: GameState, id: string, good: GoodId, g: GoodSupply, treasury: number, held: number): { stock: number; cost: number } {
  const { startStock } = GOODS[good];
  const level = Math.max(startStock, g.target); // bunun üstü fazladır: bedeli yoktur, kesinti yokken kullanılıp azalır
  let left = g.stock - (g.cut > 0 ? g.cut * (1 - substitution(g)) : 0);
  let cost = 0;
  if (g.stock > level && g.cut === 0) left = Math.max(level, g.stock - 1);
  if (g.stock >= startStock && g.target > startStock) {
    const day = (importValue(state, id, good) / 365) * (state.market?.goods[good].price ?? 1); // stok dünya fiyatından dolar
    const holding = (held * STOCK_HOLDING * (Math.min(g.stock, g.target) - startStock) * day) / 365;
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
function stepGood(state: GameState, id: string, good: GoodId, g: GoodSupply, blocked: readonly string[], months: number, treasury: number, held: number): { next: GoodSupply; cost: number } {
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

  const { stock, cost } = stepStock(state, id, good, next, treasury, held);
  return { next: stock === next.stock ? next : { ...next, stock }, cost };
}

/** Satıcıların kesilen ihracat payları. */
function sellerLosses(state: GameState, trade: TradeState, cutBuyers: readonly [string, GoodId][]): TradeState['losses'] {
  if (cutBuyers.length === 0) return Object.keys(trade.losses).length === 0 ? trade.losses : {};
  const lost = new Map<string, Partial<Record<GoodId, number>>>();
  for (const [id, good] of cutBuyers) {
    const g = trade.supply[id][good];
    const value = importValue(state, id, good);
    for (const seller of g.blocked) {
      let goods = lost.get(seller);
      if (!goods) lost.set(seller, (goods = {}));
      goods[good] = (goods[good] ?? 0) + value * (g.shares[seller] ?? 0);
    }
  }
  const out: TradeState['losses'] = {};
  for (const [seller, values] of lost) {
    const goods: Partial<Record<GoodId, SellerLoss>> = {};
    for (const good of GOOD_IDS) {
      const total = trade.exports[good][seller] ?? 0;
      const share = total > 0 ? Math.min(1, round((values[good] ?? 0) / total)) : 0;
      if (share <= 0) continue;
      const before = trade.losses[seller]?.[good];
      goods[good] = { lost: share, adapt: advanceAdapt(before?.adapt ?? 0, before?.lost ?? 0, share) };
    }
    if (Object.keys(goods).length > 0) out[seller] = goods;
  }
  return out;
}

/** Ülke kesintide ya da stoku hedefine varmamış: her gün işlenmesi gerekir. */
function unsettled(goods: Record<GoodId, GoodSupply>): boolean {
  for (const good of GOOD_IDS) {
    const g = goods[good];
    if (g.self < 1 && (g.cut > 0 || g.stock !== Math.max(GOODS[good].startStock, g.target))) return true;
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

/** Son günlük adımın bıraktığı tablo ve kesinti nedenleri: ülkenin nedenleri aynıysa kesik tedarikçileri de dünkülerdir. */
let lastStep: { supply: TradeState['supply']; routes: Conditions | null; causes: readonly ReadonlyMap<string, unknown>[] } | null = null;

/** Ticaretin günlük adımı: `state.day` yeni gündür. Yalnız etkilenen ülkeler işlenir; ötekilerin kaydı aynı nesne kalır. */
export function stepTrade(previous: GameState): GameState {
  const state = finishDomestic(expireRestrictions(previous));
  const before = state.trade;
  if (!before) return state;
  const sanctions = sanctionPartners(state);
  const wars = warPartners(state);
  const routes = conditionsOf(state);
  const restricted = restrictedSellers(state);
  const restless = unsettledCountries(before.supply);
  const today = (state.day + REFRESH_DAYS / 2) % AI_REFRESH_DAYS;
  const due = refreshSlots(state)[(AI_REFRESH_DAYS - today) % AI_REFRESH_DAYS];

  const causes = [wars, sanctions, restricted];
  const known = lastStep?.supply === before.supply && lastStep.routes === routes ? lastStep.causes : null;
  const calm = known !== null && causes.every((map, i) => map === known[i]);
  const isCalm = (id: string) => calm || (known !== null && causes.every((map, i) => map.get(id) === known[i].get(id)));

  const ids = new Set<string>(restless); // kesintide olan herkes buradadır
  for (const id of due) ids.add(id);
  if (!calm) for (const id in before.supply) if (!isCalm(id)) ids.add(id);
  for (const id of humans(state)) ids.add(id);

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
    const months = isHuman(state, id) ? (slot % REFRESH_DAYS === 0 ? 1 : 0) : slot === 0 ? AI_REFRESH_MONTHS : 0;
    const held = isHuman(state, id) || restless.has(id) ? 1 : months * REFRESH_DAYS; // beklemedeki ülke tutma bedelini toplu öder
    const enemies = wars.get(id);
    const sanctioned = sanctions.get(id);
    const limits = restricted.get(id);
    const settled = isCalm(id);
    let changed: Record<GoodId, GoodSupply> | null = null;
    let treasury = country.treasury;
    for (const good of GOOD_IDS) {
      let g = goods[good];
      if (g.self >= 1) continue;
      if (months > 0 || isHuman(state, id)) {
        const improved = withTechSelf(g, country.techs, good);
        if (improved !== g) (changed ??= { ...goods })[good] = g = improved;
        if (g.self >= 1) continue;
      }
      const blocked = settled ? g.blocked : blockedSellers(state, id, good, g, { enemies, sanctioned, barred: limits?.get(good), routes });
      const { next, cost } = stepGood(state, id, good, g, blocked, months, treasury, held);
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
    let next = restless;
    if (settledNow.some((id) => restless.has(id)) || unsettledNow.some((id) => !restless.has(id))) {
      next = new Set(restless);
      for (const id of settledNow) next.delete(id);
      for (const id of unsettledNow) next.add(id);
    }
    unsettledCache.set(supply, next);
  }
  lastStep = { supply, routes, causes };

  let trade: TradeState = supply === before.supply ? before : { ...before, supply };
  if (state.day % REFRESH_DAYS === 0) trade = { ...trade, exports: exportTotals({ ...state, trade }) };
  const losses = sellerLosses(state, trade, cutBuyers);
  if (losses !== trade.losses) trade = { ...trade, losses };
  const barriers = barriersOf(state);
  if (!barriers && trade.detours) {
    const { detours: _over, ...rest } = trade;
    trade = rest;
  } else if (barriers && (trade.detours?.key !== barriers.key || state.day % REFRESH_DAYS === 0)) {
    trade = { ...trade, detours: { key: barriers.key, needs: detourNeeds(state, trade, routes) } };
  }
  return trade === before && countries === state.countries ? state : { ...state, countries, trade };
}
