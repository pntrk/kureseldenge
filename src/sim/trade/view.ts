import { getRelation } from '../diplomacy/relations';
import type { GameState, GoodId } from '../types';
import { CUT_CAUSE_NAMES, cutCause, type CutCause } from './cuts';
import { needCut, shortage, substitution } from './flow';
import { GOOD_IDS, GOODS, restrictionKey, STOCK_HOLDING, STRAIT_NAMES } from './goods';
import { dependency, importValue, needFrom } from './network';
import { restrictionBlock } from './restrictions';
import { routeBetween } from './routes';

/** Arayüzün okuduğu ticaret özetleri. Bütün paylar ihtiyacın payıdır (0–1). */

const MAX_ROWS = 6;
const TENSE_RELATION = -25;
const MIN_DEPENDENT = 0.01;
/** Bunun altındaki paylar ekranda anılmaz. */
export const NOTABLE_NEED = 0.005;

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
  daysLeft: number | null; // stokun bugünkü kesintiye kaç gün yeteceği; kesinti yoksa null
  cutNeed: number; // kesik pay (telafiden önce)
  shortage: number; // karşılanamayan pay
  suppliers: SupplierRow[];
  other: number; // listelenmeyen tedarikçilerin toplamı
  fillCost: number; // hedefe ulaşmanın bedeli ($); başlangıç stokuna kadar 0
  holdCost: number; // hedefteki stoku tutmanın yıllık bedeli ($)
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

/** Yol, malın geliş yönünde: "kara", "deniz" ya da geçitler; ara ülke varsa ayraç içinde. */
function routeText(state: GameState, buyer: string, seller: string): string {
  const route = routeBetween(state, buyer, seller);
  if (!route) return 'yol yok';
  const way = route.land ? 'kara' : route.straits.length > 0 ? [...route.straits].reverse().map((s) => STRAIT_NAMES[s]).join(', ') : 'deniz';
  return route.via ? `${way} (${nameOf(state, route.via)})` : way;
}

function supplierRow(state: GameState, buyer: string, seller: string, good: GoodId): SupplierRow {
  const cause = cutCause(state, seller, buyer, good);
  const risk = !cause && getRelation(state, buyer, seller) < TENSE_RELATION;
  return {
    id: seller,
    name: nameOf(state, seller),
    need: needFrom(state, buyer, seller, good),
    route: routeText(state, buyer, seller),
    status: cause ? 'cut' : risk ? 'risk' : 'open',
    note: cause ? CUT_CAUSE_NAMES[cause] : risk ? 'ilişki gergin' : 'açık',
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
      daysLeft: g.cut > 0 ? g.stock / (g.cut * (1 - substitution(g))) : null,
      cutNeed: needCut(state, id, good),
      shortage: shortage(state, id, good),
      suppliers,
      other: Math.max(0, need - suppliers.reduce((sum, s) => sum + s.need, 0)),
      fillCost: day * Math.max(0, g.target - Math.max(g.stock, GOODS[good].startStock)),
      holdCost: day * STOCK_HOLDING * extra,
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

/** Yaptırımın iki tarafta açacağı yeni kesinti. */
export function sanctionImpact(state: GameState, by: string, target: string): { theirs: GoodNeed[]; ours: GoodNeed[] } {
  return { theirs: openNeeds(state, target, by), ours: openNeeds(state, by, target) };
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
