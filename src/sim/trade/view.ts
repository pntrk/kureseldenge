import { getRelation, isSanctioning } from '../diplomacy/relations';
import { isAtWar } from '../military/war';
import type { GameState, GoodId } from '../types';
import { cutCause, cutNote, type CutCause } from './cuts';
import { fillRate, needCut, shortage, stockDays, substitution } from './flow';
import { GOOD_IDS, GOODS, NOTABLE_NEED, restrictionKey, sellerWeight, SHOCK_CAP, STOCK_HOLDING, STRAIT_NAMES } from './goods';
import { dependency, importValue, needFrom } from './network';
import { restrictionBlock } from './restrictions';
import { routeBetween } from './routes';

/** Arayüzün okuduğu ticaret özetleri. Bütün paylar ihtiyacın payıdır (0–1). */

const MAX_ROWS = 6;
const TENSE_RELATION = -25;
const MIN_DEPENDENT = 0.01;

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
  if (!route) return 'yol yok';
  const way = route.land ? 'kara' : route.straits.length > 0 ? [...route.straits].reverse().map((s) => STRAIT_NAMES[s]).join(', ') : 'deniz';
  const extra = [...(route.via ? [nameOf(state, route.via)] : []), ...(route !== usual ? ['uzayan yol'] : [])];
  return extra.length > 0 ? `${way} (${extra.join(', ')})` : way;
}

function supplierRow(state: GameState, buyer: string, seller: string, good: GoodId): SupplierRow {
  const cause = cutCause(state, seller, buyer, good);
  const risk = !cause && getRelation(state, buyer, seller) < TENSE_RELATION;
  return {
    id: seller,
    name: nameOf(state, seller),
    need: needFrom(state, buyer, seller, good),
    route: routeText(state, buyer, seller, good),
    status: cause ? 'cut' : risk ? 'risk' : 'open',
    note: cause ? cutNote(state, seller, buyer, good)! : risk ? 'ilişki gergin' : 'açık',
  };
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
    const day = importValue(state, id, good) / 365;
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
