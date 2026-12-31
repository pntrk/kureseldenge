import { getRelation, isSanctioning } from '../diplomacy/relations';
import { shortageOf } from '../trade/effects';
import type { Country, DefenseStock, GameState, GoodId, ModelBranch, UnitType } from '../types';
import { buildableModels, modelDef } from './models';
import { isAtWar } from './war';
import { copyTable } from '../table';
import { isHuman } from '../seats';

export type MaterialId = GoodId | 'minerals';

/** Nadir toprak, titanyum ve tungstenin dünya üretimindeki payları (kabaca; oyun dengesi için). */
export const MINERAL_SOURCES: Record<string, number> = { CHN: 0.6, RUS: 0.08, KAZ: 0.07, AUS: 0.07, CAN: 0.05, USA: 0.04, COD: 0.04, ZAF: 0.03, BRA: 0.02 };

const ADVANCED = 3; // çip ve mineral isteyen ilk nesil
const SLOWDOWN = 0.6; // tam eksikte yitirilen hız
const MIN_SPEED = 0.4;
const SPARE = 0.15; // geri dönüşüm ve aracılar bu kadar kesintiyi kapatır
const OWN_WEIGHT = 3; // kendi madeni önce kendi fabrikasına gider
const STOCK_COST = 0.01; // 90 günlük stokun yıllık bedeli, savunma bütçesinin payı
const COLD_RELATION = -20;
const STOCK_STEP = 10; // yapay zekânın stoku on günde bir yürür
const BRANCHES: readonly ModelBranch[] = ['armor', 'air', 'navy', 'drones'];
export const STOCK_TARGETS: readonly DefenseStock['target'][] = [90, 180];

/** Bir hattın malzemeleri. */
export function materialsFor(unit: UnitType, generation: number): MaterialId[] {
  const out: MaterialId[] = ['industry'];
  if (unit === 'armor' || unit === 'navy') out.push('energy');
  if (generation >= ADVANCED || (generation === 2 && (unit === 'air' || unit === 'drones'))) out.push('chips');
  if (generation >= ADVANCED) out.push('minerals');
  return out;
}

/** Sanayi ürünü ya da çip kısıtlaması aynı satıcının minerallerini de keser. İlhak edilen ülkenin madeni yeni sahibinden akar. */
const mineralsCut = (state: GameState, buyer: string, seller: string): boolean =>
  seller !== buyer &&
  (isAtWar(state, buyer, seller) ||
    isSanctioning(state, buyer, seller) ||
    isSanctioning(state, seller, buyer) ||
    Object.values(state.trade?.restrictions ?? {}).some((r) => r.by === seller && r.target === buyer && (r.good === 'industry' || r.good === 'chips')));

/** Madenlerin bugünkü sahipleri ve payları, büyükten küçüğe; sahibi bilinmeyen maden akar. */
function mineOwners(state: GameState): [owner: string, share: number][] {
  const out = new Map<string, number>();
  for (const [source, share] of Object.entries(MINERAL_SOURCES)) {
    const owner = state.countries[source] ? source : state.annexed[source];
    if (owner && state.countries[owner]) out.set(owner, (out.get(owner) ?? 0) + share);
  }
  return [...out].sort((a, b) => b[1] - a[1]);
}

/** Mineral akışı kesik üretici ülkeler, büyükten küçüğe. */
export const mineralCuts = (state: GameState, id: string): string[] => mineOwners(state).flatMap(([owner]) => (mineralsCut(state, id, owner) ? [owner] : []));

/** Mineral ihtiyacının karşılanamayan payı, 0–1. */
export function mineralShortage(state: GameState, id: string): number {
  let cut = 0;
  let own = 0;
  for (const [owner, share] of mineOwners(state)) {
    if (owner === id) own = share;
    else if (mineralsCut(state, id, owner)) cut += share;
  }
  return Math.max(0, cut - SPARE - OWN_WEIGHT * own);
}

const stocked = (m: MaterialId) => m === 'chips' || m === 'minerals';
const lack = (state: GameState, id: string, m: MaterialId): number => (m === 'minerals' ? mineralShortage(state, id) : shortageOf(state, id, m));

/** Eksik; savunma stoku çip ve minerali karşılar. */
export const materialShortage = (state: GameState, id: string, m: MaterialId): number => (stocked(m) && (state.countries[id]?.defenseStock?.days ?? 0) > 0 ? 0 : lack(state, id, m));

/** Hattın bugünkü hızı (0,4–1) ve onu belirleyen en eksik malzeme. */
export function orderSpeed(state: GameState, id: string, unit: UnitType, generation: number): { speed: number; short: MaterialId | null } {
  let worst = 0;
  let short: MaterialId | null = null;
  for (const m of materialsFor(unit, generation)) {
    const missing = materialShortage(state, id, m);
    if (missing > worst) [worst, short] = [missing, m];
  }
  return { speed: Math.max(MIN_SPEED, 1 - SLOWDOWN * worst), short };
}

/** Yerli siparişler malzeme eksiği kadar ertelenir; savunma stokları dolar ya da erir. */
export function stepMaterials(state: GameState): GameState {
  const speeds = new Map<string, number>();
  const eaters = new Map<string, number>(); // stoku olan ülkelerin üretiminde stoktan karşılanan eksik
  let changed = false;
  const recruitment = state.recruitment.map((r) => {
    if (r.source === 'import' || r.waiting || !state.countries[r.countryId]) return r;
    const generation = r.modelId ? (modelDef(r.modelId, state.customModels)?.generation ?? 1) : 1;
    const key = `${r.countryId}:${r.unitType}:${generation}`;
    let speed = speeds.get(key);
    if (speed === undefined) {
      speeds.set(key, (speed = orderSpeed(state, r.countryId, r.unitType, generation).speed));
      if (state.countries[r.countryId].defenseStock) eaters.set(r.countryId, Math.max(eaters.get(r.countryId) ?? 0, ...materialsFor(r.unitType, generation).filter(stocked).map((m) => lack(state, r.countryId, m))));
    }
    if (speed >= 1) return r;
    changed = true;
    return { ...r, arrives: r.arrives + 1 - speed };
  });
  const next = changed ? { ...state, recruitment } : state;
  return stepStocks(next, eaters);
}

export const stockYearCost = (state: GameState, id: string, target: number): number => (state.countries[id].gdp * state.countries[id].spending.military * STOCK_COST * target) / STOCK_TARGETS[0];

function stepStocks(state: GameState, eaters: ReadonlyMap<string, number>): GameState {
  let countries: GameState['countries'] | null = null;
  for (const id in state.countries) {
    const c = state.countries[id];
    const span = isHuman(state, id) ? 1 : STOCK_STEP;
    if (!c.defenseStock || state.day % span !== 0) continue;
    const { days, target } = c.defenseStock;
    const missing = eaters.get(id) ?? 0;
    const paid = c.treasury > 0;
    const left = missing > 0 ? Math.max(0, days - missing * span) : paid ? Math.min(target, days + span) : days;
    if (!paid && left === days) continue;
    countries ??= copyTable(state.countries);
    countries[id] = { ...c, treasury: paid ? Math.max(0, c.treasury - (stockYearCost(state, id, target) * span) / 365) : c.treasury, defenseStock: { days: left, target } };
  }
  return countries ? { ...state, countries } : state;
}

/** Çip ve mineral için tutulacak stok; 0 stoku bırakır. */
export function setDefenseStock(state: GameState, id: string, target: 0 | DefenseStock['target']): GameState {
  const c = state.countries[id];
  if (!c || (c.defenseStock?.target ?? 0) === target) return state;
  const next: Country = { ...c, defenseStock: target === 0 ? undefined : { days: Math.min(c.defenseStock?.days ?? 0, target), target } };
  return { ...state, countries: { ...state.countries, [id]: next } };
}

/** Yapay zekânın stok kararı: ileri silah üreten ve en büyük mineral satıcısıyla arası soğuk ülke 90 gün tutar. */
export function wantsStock(state: GameState, id: string): 0 | 90 {
  const c = state.countries[id];
  const [main] = Object.keys(MINERAL_SOURCES);
  if (!c || id === main || !state.countries[main] || getRelation(state, id, main) >= COLD_RELATION) return 0;
  return BRANCHES.some((b) => (buildableModels(c, b, state.customModels)[0]?.generation ?? 1) >= ADVANCED) ? 90 : 0;
}
