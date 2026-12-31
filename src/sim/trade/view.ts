import { zaman } from '../clock';
import { STRAITS } from '../../data/trade';
import { capitalCostFor } from '../diplomacy/geopolitics';
import { getRelation, isSanctioning, RELATION_LIMITS } from '../diplomacy/relations';
import { isAtWar, warsOf } from '../military/war';
import { clamp, type GameState, type GoodId, type StraitId } from '../types';
import { barriersOf } from './barriers';
import { cutCause, cutNote, type CutCause } from './cuts';
import { fillRate, needCut, shortage, stockDays, substitution } from './flow';
import { AI_STOCK_DAYS, ALERT_NEED, blockadeKey, closureKey, DOMESTIC_STEP, GOOD_IDS, GOODS, NOTABLE_NEED, restrictionKey, sellerWeight, SHOCK_CAP, STOCK_HOLDING, STRAIT_NAMES } from './goods';
import { dependency, importValue, needFrom, targetShares } from './network';
import { restrictionBlock } from './restrictions';
import { routeBetween, survivesWithout } from './routes';
import { COLD_RELATION, domesticBlock, domesticCost, domesticGain } from './selfReliance';
import { blockadeBlock, blockadeRatio, canControl, closeBlock, closureCredibility, closureRelationLoss, closuresAgainst, controllersOf, forceBlock, straitNeed, THREAT_ON_CLOSE } from './straits';
import { locale, tx } from '../../i18n';

/** Arayüzün okuduğu ticaret özetleri. Bütün paylar ihtiyacın payıdır (0–1). */

const MAX_ROWS = 6;
const TENSE_RELATION = -25;
const MIN_DEPENDENT = 0.01;
const LOSING_CONTROL = -25; // savaşta hâkimiyeti buna inen kıyıdaş, geçidi herkese kapatmaya yaklaşmıştır
const RELIANT_NEED = 0.4;
const LOW_STOCK = 30; // gün
const RISKY_ROUTE_NEED = 0.1;

export interface GoodNeed {
  good: GoodId;
  label: string;
  need: number;
}

export interface SupplierRow {
  id: string;
  name: string;
  need: number;
  route: string;
  status: 'open' | 'risk' | 'cut';
  note: string;
  preferred?: boolean; // alıcı yıldız vermiş
}

export interface SupplyRow extends GoodNeed {
  stock: number;
  target: number;
  startStock: number; // buraya kadarı bedelsiz
  daysLeft: number | null; // stokun bugünkü kesintiye kaç gün yeteceği; kesinti yoksa null
  cutNeed: number; // kesik pay (telafiden önce)
  shortage: number; // karşılanamayan pay
  suppliers: SupplierRow[];
  other: number; // listelenmeyen tedarikçilerin toplamı
  fillCost: number; // hedefe ulaşmanın bedeli ($); başlangıç stokuna kadar 0
  holdCost: number; // hedefteki stoku tutmanın yıllık bedeli ($)
  filling: boolean; // kesinti, dolumu durduracak kadar büyük değil
}

export interface DependentRow {
  id: string;
  name: string;
  good: GoodId;
  label: string;
  need: number;
  exportShare: number; // bu alıcının, satıcının o maldaki ihracatı içindeki payı
  restricted: boolean;
  cause: CutCause | null;
  block: string | null; // kısıtlama neden konamaz; zaten kısıtlıysa null
}

const nameOf = (state: GameState, id: string) => state.countries[id]?.name ?? id;

/** Yol, malın geliş yönünde: "kara", "deniz" ya da geçitler; ara ülke ve kapalı geçitten dolaşma ayraç içinde. Kapalıysa olağan yol yazılır. */
function routeText(state: GameState, buyer: string, seller: string, good: GoodId): string {
  const usual = routeBetween(state, buyer, seller, 'chips'); // engelsiz yol
  const route = routeBetween(state, buyer, seller, good) ?? usual;
  if (!route) return tx('yol yok');
  if (good === 'chips' && !route.land) return tx('hava'); // çip uçakla taşınır: geçitler onu ilgilendirmez
  const way = route.land ? tx('kara') : route.straits.length > 0 ? [...route.straits].reverse().map((s) => STRAIT_NAMES[s]).join(', ') : tx('deniz');
  const extra = [...(route.via ? [nameOf(state, route.via)] : []), ...(route !== usual ? [tx('uzayan yol')] : [])];
  return extra.length > 0 ? `${way} (${extra.join(', ')})` : way;
}

export interface RouteRisk {
  note: string;
  strait: StraitId | null;
}

const losing = (state: GameState, id: string) => warsOf(state, id).some((w) => (w.attacker === id ? w.control : -w.control) <= LOSING_CONTROL);

/** Geçidi kapatabilecekler: kıyıdaşlar ve bağlı oldukları güç. */
function closersOf(state: GameState, strait: StraitId): string[] {
  const owners = controllersOf(state, strait);
  return [...new Set(owners.flatMap((id) => [id, state.countries[id].overlordId ?? id]))].filter((id) => state.countries[id]);
}

/** Yarın gerçekten kesebilecek şey: arası açık ara ülke, geçidi kapatabilecek gergin ya da savaşı kaybeden ülke. Dolaşılabiliyorsa risk yoktur. */
export function routeRisk(state: GameState, buyer: string, seller: string, good: GoodId): RouteRisk | null {
  const route = routeBetween(state, buyer, seller, good);
  if (!route) return null;
  const tense = (id: string) => getRelation(state, buyer, id) < TENSE_RELATION;
  const transit = route.transits.find((id) => tense(id) && !survivesWithout(state, buyer, seller, good, { transit: id }));
  if (transit) return { note: tx`${nameOf(state, transit)} ile ilişki gergin`, strait: null };
  if (good === 'chips') return null; // uçakla taşınır
  for (const strait of route.straits) {
    const threats = closersOf(state, strait).filter((id) => id !== buyer && (tense(id) || losing(state, id)));
    if (threats.length === 0 || survivesWithout(state, buyer, seller, good, { strait })) continue;
    for (const id of threats) {
      if (tense(id)) return { note: tx`${STRAIT_NAMES[strait]}: ${nameOf(state, id)} ile ilişki gergin`, strait };
      return { note: tx`${STRAIT_NAMES[strait]}: ${nameOf(state, id)} savaşı kaybediyor`, strait };
    }
  }
  return null;
}

function supplierRow(state: GameState, buyer: string, seller: string, good: GoodId): SupplierRow {
  const cause = cutCause(state, seller, buyer, good);
  const risk = cause ? null : getRelation(state, buyer, seller) < TENSE_RELATION ? tx('ilişki gergin') : (routeRisk(state, buyer, seller, good)?.note ?? null);
  return {
    id: seller,
    name: nameOf(state, seller),
    need: needFrom(state, buyer, seller, good),
    route: routeText(state, buyer, seller, good),
    status: cause ? 'cut' : risk ? 'risk' : 'open',
    note: cause ? cutNote(state, seller, buyer, good)! : (risk ?? tx('açık')),
    preferred: state.trade?.supply[buyer][good].preferred?.includes(seller) ?? false,
  };
}

export interface TradeLine {
  seller: string;
  good: GoodId; // bu satıcıdan en çok muhtaç olunan mal
  need: number;
  land: boolean;
  status: SupplierRow['status'];
  straits: readonly StraitId[]; // malın geliş yönünde; çipte boş
}

const MIN_LINE_NEED = 0.02;

/** Haritada çizilecek tedarik yolları: satıcı başına en yüksek mal, paya göre azalan. Kesik yolun olağan geçitleri yazılır. */
export function tradeLines(state: GameState, id: string, max = 12): TradeLine[] {
  const goods = state.trade?.supply[id];
  if (!goods || !state.countries[id]) return [];
  const best = new Map<string, { good: GoodId; need: number }>();
  for (const good of GOOD_IDS) {
    for (const seller in goods[good].shares) {
      const need = needFrom(state, id, seller, good);
      if (need >= MIN_LINE_NEED && need > (best.get(seller)?.need ?? 0) && state.countries[seller]) best.set(seller, { good, need });
    }
  }
  return [...best]
    .sort(([a, x], [b, y]) => y.need - x.need || (a < b ? -1 : 1))
    .slice(0, max)
    .map(([seller, { good, need }]) => {
      const route = routeBetween(state, id, seller, good) ?? routeBetween(state, id, seller, 'chips');
      return { seller, good, need, land: route?.land ?? false, status: supplierRow(state, id, seller, good).status, straits: good === 'chips' ? [] : [...(route?.straits ?? [])].reverse() };
    });
}

/** Ülkenin dört maldaki tedarik durumu. */
export function supplyRows(state: GameState, id: string): SupplyRow[] {
  const goods = state.trade?.supply[id];
  if (!goods) return [];
  return GOOD_IDS.map((good) => {
    const g = goods[good];
    const need = dependency(state, id, good);
    const sellers = Object.keys(g.shares).sort((a, b) => g.shares[b] - g.shares[a] || (a < b ? -1 : 1));
    const suppliers = need > 0 ? sellers.slice(0, MAX_ROWS).map((seller) => supplierRow(state, id, seller, good)) : [];
    const extra = Math.max(0, g.target - GOODS[good].startStock);
    const day = (importValue(state, id, good) / 365) * (state.market?.goods[good].price ?? 1);
    return {
      good,
      label: GOODS[good].label,
      need,
      stock: g.stock,
      target: g.target,
      startStock: GOODS[good].startStock,
      daysLeft: stockDays(g),
      cutNeed: needCut(state, id, good),
      shortage: shortage(state, id, good),
      suppliers,
      other: Math.max(0, need - suppliers.reduce((sum, s) => sum + s.need, 0)),
      fillCost: day * Math.max(0, g.target - Math.max(g.stock, GOODS[good].startStock)),
      holdCost: day * STOCK_HOLDING * extra,
      filling: fillRate(g.cut) > 0,
    };
  });
}

/** Tedariki kesik mallar; %5'in altındaki kesinti sayılmaz. */
export const cutGoods = (state: GameState, id: string): GoodId[] => GOOD_IDS.filter((good) => needCut(state, id, good) >= ALERT_NEED);

export interface SellerChoice extends Omit<SupplierRow, 'need' | 'route'> {
  preferred: boolean;
  now: number; // bugünkü ihtiyaç payı
  then: number; // yıldızla ulaşacağı pay; kesikken bugünkü
}

/** Yıldız verilebilecek satıcılar: bugün en çok alınabilecekler ve yıldızlılar, bugünkü paya göre. */
export function sellerChoices(state: GameState, id: string, good: GoodId, max = 8): SellerChoice[] {
  const g = state.trade?.supply[id]?.[good];
  if (!g || g.self >= 1) return [];
  const stars = g.preferred ?? [];
  const goal = targetShares(state, id, good, g.blocked);
  const held = g.adapt < 1 ? g.blocked.reduce((sum, x) => sum + (g.shares[x] ?? 0), 0) : 0; // kesik pay telafi bitene dek yerinde durur
  const need = dependency(state, id, good) * (1 - held);
  const best = Object.keys(goal).sort((a, b) => goal[b] - goal[a] || (a < b ? -1 : 1));
  const ids = [...stars, ...best.filter((x) => !stars.includes(x))].slice(0, max);
  return ids
    .map((seller) => {
      const { need: now, route: _route, ...row } = supplierRow(state, id, seller, good);
      const preferred = stars.includes(seller);
      const share = preferred ? goal[seller] : targetShares(state, id, good, g.blocked, [...stars, seller])[seller];
      return { ...row, preferred, now, then: row.status === 'cut' ? now : need * (share ?? 0) };
    })
    .sort((a, b) => b.now - a.now || (a.id < b.id ? -1 : 1));
}

export interface DomesticView {
  cost: number;
  gain: number; // bağımlılıktan düşecek pay (0–1)
  done: number; // tamamlanan program
  steps: number; // bu malda en çok program
  block: string | null;
  running: { good: GoodId; progress: number; daysLeft: number } | null; // ülkenin süren programı, hangi malda olursa olsun
}

export function domesticView(state: GameState, id: string, good: GoodId): DomesticView {
  const program = state.trade?.programs?.[id];
  const block = domesticBlock(state, id, good);
  return {
    cost: domesticCost(state, id),
    gain: domesticGain(state, id, good),
    done: Math.round((state.trade?.supply[id]?.[good].built ?? 0) / DOMESTIC_STEP),
    steps: Math.round(GOODS[good].domesticMax / DOMESTIC_STEP),
    block: block && program ? tx`${GOODS[program.good].label} programı sürüyor` : block,
    running: program ? { good: program.good, progress: clamp((state.day - program.since) / (program.until - program.since), 0, 1), daysLeft: Math.max(0, program.until - state.day) } : null,
  };
}

export interface SupplyRisks {
  reliance: { row: SupplyRow; seller: SupplierRow } | null; // soğuk ilişkili tek satıcı
  low: SupplyRow | null; // satıcılarından biri riskliyken azalmış stok
  route: ({ row: SupplyRow; need: number } & RouteRisk) | null; // aynı nedene bağlı riskli yollar
}

/** Oyuncu bu malda önlemini almış: satıcısını seçmiş, yüksek stok hedefi koymuş ya da yerli üretime başlamış. */
function handled(state: GameState, id: string, good: GoodId): boolean {
  const g = state.trade!.supply[id][good];
  return (g.preferred?.length ?? 0) > 0 || g.target >= AI_STOCK_DAYS || state.trade!.programs?.[id]?.good === good;
}

/** Henüz kesilmemiş tedarikin zayıf yerleri; kesik mallar ve önlemi alınmış olanlar burada sayılmaz. */
export function supplyRisks(state: GameState, id: string): SupplyRisks {
  const out: SupplyRisks = { reliance: null, low: null, route: null };
  for (const row of supplyRows(state, id)) {
    if (row.need <= 0 || row.cutNeed >= ALERT_NEED || handled(state, id, row.good)) continue;
    const [top] = row.suppliers;
    if (top && top.status !== 'cut' && top.need > RELIANT_NEED && top.need > (out.reliance?.seller.need ?? 0) && getRelation(state, id, top.id) < COLD_RELATION) out.reliance = { row, seller: top };
    if (row.need >= ALERT_NEED && row.stock < Math.min(LOW_STOCK, row.target) && row.stock < (out.low?.stock ?? Infinity) && row.suppliers.some((s) => s.status === 'risk')) out.low = row;
    const causes = new Map<string, { need: number } & RouteRisk>();
    for (const s of row.suppliers) {
      const risk = s.status === 'risk' ? routeRisk(state, id, s.id, row.good) : null;
      if (risk) causes.set(risk.note, { ...risk, need: (causes.get(risk.note)?.need ?? 0) + s.need });
    }
    for (const cause of causes.values()) if (cause.need >= RISKY_ROUTE_NEED && cause.need > (out.route?.need ?? 0)) out.route = { row, ...cause };
  }
  return out;
}

export const SHORT_SUPPLY_DAYS = 15;

/** Tedariki kesik mallar içinde stoku en önce bitecek olan. */
export function supplyAlert(state: GameState, id: string): { row: SupplyRow; days: number } | null {
  let worst: { good: GoodId; days: number } | null = null;
  for (const good of cutGoods(state, id)) {
    const days = shortage(state, id, good) > 0 ? 0 : (stockDays(state.trade!.supply[id][good]) ?? 0);
    if (!worst || days < worst.days) worst = { good, days };
  }
  return worst && { row: supplyRows(state, id).find((r) => r.good === worst.good)!, days: worst.days };
}

/** Malı bugün kesik olan satıcıların en büyüğü ve nedeni; kesinti bugün kalktıysa null. */
export function mainCut(state: GameState, id: string, good: GoodId): { seller: string; cause: CutCause; note: string } | null {
  const shares = state.trade?.supply[id]?.[good].shares ?? {};
  let best: { seller: string; cause: CutCause } | null = null;
  for (const seller in shares) {
    if (best && shares[seller] <= shares[best.seller]) continue;
    const cause = cutCause(state, seller, id, good);
    if (cause) best = { seller, cause };
  }
  return best && { ...best, note: cutNote(state, best.seller, id, good)! };
}

/** Bu ülkeye en çok muhtaç alıcılar; kısıtlananların satırı, payları erise de kalır. */
export function dependentRows(state: GameState, id: string, max = 20): DependentRow[] {
  const { trade } = state;
  if (!trade) return [];
  const found: { buyer: string; good: GoodId; need: number; restricted: boolean }[] = [];
  for (const buyer in trade.supply) {
    if (buyer === id || !state.countries[buyer]) continue;
    for (const good of GOOD_IDS) {
      const need = needFrom(state, buyer, id, good);
      const restricted = restrictionKey(id, buyer, good) in trade.restrictions;
      if (need >= MIN_DEPENDENT || restricted) found.push({ buyer, good, need, restricted });
    }
  }
  found.sort((a, b) => b.need - a.need || (a.buyer < b.buyer ? -1 : a.buyer > b.buyer ? 1 : 0) || GOOD_IDS.indexOf(a.good) - GOOD_IDS.indexOf(b.good));
  return found
    .filter((row, i) => i < max || row.restricted)
    .map(({ buyer, good, need, restricted }) => {
      const total = trade.exports[good][id] ?? 0;
      const sold = importValue(state, buyer, good) * (trade.supply[buyer][good].shares[id] ?? 0);
      return {
        id: buyer,
        name: nameOf(state, buyer),
        good,
        label: GOODS[good].label,
        need,
        exportShare: total > 0 ? Math.min(1, sold / total) : 0,
        restricted,
        cause: cutCause(state, id, buyer, good),
        block: restricted ? null : restrictionBlock(state, id, buyer, good),
      };
    });
}

/** Bugün açık olan ve aradaki ilişki kopunca kesilecek paylar. */
function openNeeds(state: GameState, buyer: string, seller: string): GoodNeed[] {
  const out: GoodNeed[] = [];
  for (const good of GOOD_IDS) {
    const need = needFrom(state, buyer, seller, good);
    if (need > 0 && !cutCause(state, seller, buyer, good)) out.push({ good, label: GOODS[good].label, need });
  }
  return out;
}

/** Satıcının, bu alıcıya bugün açık olan satışları kesilince ilk günkü yıllık büyüme kaybı (0–1). */
function salesLoss(state: GameState, seller: string, needs: GoodNeed[], buyer: string): number {
  let loss = 0;
  for (const { good } of needs) {
    const total = state.trade!.exports[good][seller] ?? 0;
    if (total <= 0) continue;
    const share = Math.min(1, (importValue(state, buyer, good) * state.trade!.supply[buyer][good].shares[seller]) / total);
    const lost = Math.min(1, share + (state.trade!.losses[seller]?.[good]?.lost ?? 0));
    loss += sellerWeight(state.countries[seller], good) * share * (1 - substitution({ cut: lost, adapt: 0 }));
  }
  return Math.min(SHOCK_CAP, loss);
}

export interface SanctionImpact {
  theirs: GoodNeed[]; // hedefin ihtiyacında açılacak kesinti
  ours: GoodNeed[];
  theirLoss: number; // kesilen satışların yıllık büyüme kaybı (0–1)
  ourLoss: number;
  cutAlready: boolean; // savaş ya da karşı yaptırım yüzünden aradaki ticaret bugün de kapalı
}

/** Yaptırımın iki tarafta açacağı yeni kesinti ve satış kaybı. */
export function sanctionImpact(state: GameState, by: string, target: string): SanctionImpact {
  const theirs = openNeeds(state, target, by);
  const ours = openNeeds(state, by, target);
  return {
    theirs,
    ours,
    theirLoss: salesLoss(state, target, ours, by),
    ourLoss: salesLoss(state, by, theirs, target),
    cutAlready: isAtWar(state, by, target) || isSanctioning(state, target, by),
  };
}

function mainNeed(state: GameState, buyer: string, seller: string): GoodNeed | null {
  let best: GoodNeed | null = null;
  for (const good of GOOD_IDS) {
    const need = needFrom(state, buyer, seller, good);
    if (need >= NOTABLE_NEED && need > (best?.need ?? 0)) best = { good, label: GOODS[good].label, need };
  }
  return best;
}

/** İki ülkenin birbirine en çok muhtaç olduğu mallar; kayda değer değilse null. */
export function mutualDependency(state: GameState, a: string, b: string): { aOnB: GoodNeed | null; bOnA: GoodNeed | null } {
  return { aOnB: mainNeed(state, a, b), bOnA: mainNeed(state, b, a) };
}

export type StraitStatus = 'open' | 'limited' | 'closed' | 'forced';

export interface StraitRow {
  strait: StraitId;
  name: string;
  status: StraitStatus;
  note: string;
  controllers: { id: string; name: string }[];
  need: number; // ülkenin bu geçitten geçen en yüksek ihtiyacı
  good: GoodId | null;
  mine: boolean; // ülke geçidi kapatabilir
  shut: boolean; // ülke geçidi herkese kapattı
  targets: { id: string; name: string; war: boolean }[]; // ülkenin adıyla kapattıkları
  closeBlock: string | null; // herkese neden kapatamaz
  namedBlock: string | null; // tek ülkeye neden kapatamaz
  against: boolean; // geçit bu ülkeye kapalı
  forceBlock: string | null;
}

const STRAIT_IDS = Object.keys(STRAITS) as StraitId[];
const MIN_TARGET_NEED = 0.005;
const WORST_SHOWN = 5;
const NAMES_IN_NOTE = 3;
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, locale());

export function straitStatus(state: GameState, strait: StraitId): StraitStatus {
  if ((state.trade?.forced?.[strait]?.until ?? 0) > state.day) return 'forced';
  const barriers = barriersOf(state);
  if (barriers?.full.includes(strait)) return 'closed';
  return Object.values(state.trade?.closures ?? {}).some((c) => c.strait === strait) ? 'limited' : 'open';
}

function straitNote(state: GameState, strait: StraitId, id: string, status: StraitStatus): string {
  const closures = Object.values(state.trade?.closures ?? {}).filter((c) => c.strait === strait);
  const names = (ids: string[]) => [...new Set(ids)].map((x) => nameOf(state, x)).join(', ');
  if (status === 'forced') {
    const { by, until } = state.trade!.forced![strait]!;
    return tx`${nameOf(state, by)} açık tutuyor (${zaman(until - state.day)})`;
  }
  if (status === 'closed') return tx`herkese kapalı (${names(closures.filter((c) => !c.targets).map((c) => c.by))})`;
  if (status === 'open') return tx('açık');
  const againstMe = closures.filter((c) => c.targets && id in c.targets);
  if (againstMe.length > 0) return tx`sana kapalı (${names(againstMe.map((c) => c.by))})`;
  const barred = [...new Set(closures.flatMap((c) => Object.keys(c.targets ?? {})))].sort();
  const rest = barred.length - NAMES_IN_NOTE;
  return tx`${names(barred.slice(0, NAMES_IN_NOTE))}${rest > 0 ? tx` ve ${rest} ülkenin` : ''} gemilerine kapalı`;
}

/** Yedi geçidin bu ülke için durumu ve verebileceği kararlar. */
export function straitRows(state: GameState, id: string): StraitRow[] {
  return STRAIT_IDS.map((strait) => {
    const status = straitStatus(state, strait);
    const mine = canControl(state, strait, id);
    const own = state.trade?.closures?.[closureKey(strait, id)];
    const targets = Object.entries(own?.targets ?? {}).map(([target, kind]) => ({ id: target, name: nameOf(state, target), war: kind === 'war' }));
    const other = Object.keys(state.countries).find((c) => c !== id && !(c in (own?.targets ?? {})));
    return {
      strait,
      name: STRAIT_NAMES[strait],
      status,
      note: straitNote(state, strait, id, status),
      controllers: controllersOf(state, strait).map((c) => ({ id: c, name: nameOf(state, c) })),
      ...straitNeed(state, id, strait),
      mine,
      shut: own !== undefined && own.targets === null,
      targets: targets.sort(byName),
      closeBlock: closeBlock(state, strait, id, null),
      namedBlock: other ? closeBlock(state, strait, id, other) : tx('Geçersiz hedef'),
      against: closuresAgainst(state, strait, id).length > 0,
      forceBlock: forceBlock(state, strait, id),
    };
  });
}

/** Geçidin adıyla kapatılabileceği ülkeler: önce savaştaki düşmanlar, sonra geçide en muhtaç olanlar. */
export function straitTargets(state: GameState, strait: StraitId, by: string): { id: string; name: string; need: number; war: boolean }[] {
  return Object.keys(state.countries)
    .filter((id) => id !== by)
    .map((id) => ({ id, name: nameOf(state, id), need: straitNeed(state, id, strait).need, war: isAtWar(state, by, id) }))
    .filter((t) => t.war || t.need >= MIN_TARGET_NEED)
    .sort((a, b) => Number(b.war) - Number(a.war) || b.need - a.need || (a.id < b.id ? -1 : 1));
}

export interface ClosureImpact {
  countries: number; // ilişkisi düşecek ülke sayısı
  worst: { id: string; name: string; loss: number }[];
  credibility: number; // değişim (eksi)
  threat: number;
  price: number; // enerji fiyatı hedefindeki artış (0–1)
  start: number; // sermaye: kapatırken
  hold: number; // sermaye: 30 günde bir
}

/** Geçidi herkese kapatmanın bugünkü bedeli; uygulanınca olacak değişimle aynıdır. */
export function closureImpact(state: GameState, strait: StraitId, by: string): ClosureImpact {
  const hurt: ClosureImpact['worst'] = [];
  for (const id in state.countries) {
    if (id === by) continue;
    const relation = getRelation(state, by, id);
    const loss = relation - clamp(relation - closureRelationLoss(straitNeed(state, id, strait).need), ...RELATION_LIMITS);
    if (loss > 0) hurt.push({ id, name: nameOf(state, id), loss });
  }
  hurt.sort((a, b) => b.loss - a.loss || (a.id < b.id ? -1 : 1));
  const { credibility = 75, threat = 0 } = state.countries[by];
  return {
    countries: hurt.length,
    worst: hurt.slice(0, WORST_SHOWN),
    credibility: clamp(credibility + closureCredibility(state, strait, by), 0, 100) - credibility,
    threat: clamp(threat + THREAT_ON_CLOSE, 0, 100) - threat,
    price: barriersOf(state)?.full.includes(strait) ? 0 : STRAITS[strait].price,
    start: capitalCostFor(state, 'closeStrait'),
    hold: capitalCostFor(state, 'holdStrait'),
  };
}

export interface BlockadeRow {
  id: string;
  name: string;
  on: boolean; // ülke bu düşmanı ablukaya aldı
  ratio: number;
  block: string | null; // abluka neden kurulamaz; sürüyorsa null
  against: boolean; // bu ülke seni ablukada tutuyor
}

/** Savaştaki düşmanlar ve seni ablukaya alanlar. */
export function blockadeRows(state: GameState, id: string): BlockadeRow[] {
  const blockades = state.trade?.blockades ?? {};
  const ids = new Set(warsOf(state, id).map((w) => (w.attacker === id ? w.defender : w.attacker)));
  for (const b of Object.values(blockades)) if (b.target === id) ids.add(b.by);
  return [...ids]
    .filter((x) => state.countries[x])
    .map((enemy) => {
      const on = blockadeKey(id, enemy) in blockades;
      return {
        id: enemy,
        name: nameOf(state, enemy),
        on,
        ratio: blockadeRatio(state, id, enemy),
        block: on ? null : blockadeBlock(state, id, enemy),
        against: blockadeKey(enemy, id) in blockades,
      };
    })
    .sort(byName);
}
