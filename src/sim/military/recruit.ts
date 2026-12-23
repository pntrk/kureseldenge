import { GENERIC_MODEL } from '../../data/models';
import { logForPlayer } from '../log';
import { aggregateTechEffects } from '../tech/engine';
import type { Country, GameState, ModelBranch, ModelId, UnitType } from '../types';
import { addToInventory, modelDef } from './models';
import { bestProducible, buyParts, canProduce, productionCost, productionDays } from './parts';
import { manpowerTotal, UNITS } from './units';
import { copyTable } from '../table';

export const RECRUIT_DAYS = 60;
const MAX_ORDER_SHARE = 0.01; // tek siparişte nüfusun en fazla %1'i personel eşdeğeri
const MAX_ARMY_SHARE = 0.05; // toplam personel eşdeğeri (bekleyenler dahil) nüfusun en fazla %5'i
const countFormat = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });

export function unitCost(c: Country, unitType: UnitType = 'infantry'): number {
  const spec = UNITS[unitType];
  const gdpPerCap = c.gdp / Math.max(c.population, 1);
  const raw = Math.max(spec.minUnitCostUsd, gdpPerCap * spec.costMultiplier);
  const discount = Math.min(0.4, aggregateTechEffects(c.techs).productionCostCut);
  return raw * (1 - discount);
}

export function unitBuildDays(c: Country, unitType: UnitType): number {
  const spec = UNITS[unitType];
  const cut = Math.min(0.4, aggregateTechEffects(c.techs).productionTimeCut);
  return Math.max(20, Math.round(spec.buildDays * (1 - cut)));
}

export function recruitCost(c: Country, count: number, unitType: UnitType = 'infantry'): number {
  return count * unitCost(c, unitType);
}

export function pendingTroops(state: GameState, id: string): number {
  return state.recruitment.reduce((s, r) => (r.countryId === id ? s + r.count * UNITS[r.unitType].manpowerPerUnit : s), 0);
}

/** Bir kolun ya da modelin üretim hedefi: piyade modelsizdir; kol adı verilirse en iyi üretilebilir model seçilir. */
function resolveTarget(state: GameState, id: string, unitOrModel: UnitType | ModelId): { unitType: UnitType; modelId?: ModelId } {
  const def = modelDef(unitOrModel, state.customModels);
  if (def) return { unitType: def.branch, modelId: def.id };
  const unitType = unitOrModel as UnitType;
  if (unitType === 'infantry') return { unitType };
  return { unitType, modelId: bestProducible(state, id, unitType as ModelBranch) };
}

/** Siparişin sınırlar (kıyı, üretilebilirlik, nüfus %1 / %5 ve hazine) doğrultusunda üretebileceği gerçek birim sayısı. */
export function recruitableCount(state: GameState, id: string, count: number, unitOrModel: UnitType | ModelId = 'infantry'): number {
  const c = state.countries[id];
  if (!c || !Number.isFinite(count) || count < 1) return 0;
  const { unitType, modelId } = resolveTarget(state, id, unitOrModel);
  const spec = UNITS[unitType];
  if (spec.coastalOnly && !c.coastal) return 0;
  if ((c.demilitarizedUntil ?? 0) > state.day && unitType !== 'infantry') return 0;
  if (modelId && !canProduce(state, id, modelId).ok) return 0;

  const cost = modelId ? productionCost(state, id, modelId) : unitCost(c, unitType);
  const roomManpower = c.population * MAX_ARMY_SHARE - c.troops - pendingTroops(state, id);
  const maxOrderManpower = c.population * MAX_ORDER_SHARE;
  const maxByManpower = Math.max(0, Math.min(roomManpower, maxOrderManpower) / spec.manpowerPerUnit);
  const affordable = cost > 0 ? c.treasury / cost : 0;
  return Math.max(0, Math.floor(Math.min(count, maxByManpower, affordable)));
}

/** Belirli bir modelden yerli üretim siparişi; üretilemiyorsa durum değişmez. */
export function orderModel(state: GameState, id: string, modelId: ModelId, count: number): GameState {
  const c = state.countries[id];
  const custom = state.customModels;
  const def = modelDef(modelId, custom);
  if (!c || !def) return state;
  const actual = recruitableCount(state, id, count, modelId);
  if (actual < 1) return state;
  const cost = productionCost(state, id, modelId);
  const days = productionDays(state, id, modelId);
  const { state: paid, parts } = buyParts(state, id, modelId, actual);
  return {
    ...paid,
    countries: { ...paid.countries, [id]: { ...c, treasury: Math.max(0, c.treasury - actual * cost) } },
    recruitment: [
      ...state.recruitment,
      { countryId: id, unitType: def.branch, modelId, count: actual, arrives: state.day + days, startedDay: state.day, source: 'domestic', ...(parts ? { parts } : {}) },
    ],
  };
}

export function orderUnits(state: GameState, id: string, unitType: UnitType, count: number): GameState {
  const c = state.countries[id];
  if (!c) return state;
  if (unitType !== 'infantry') return orderModel(state, id, bestProducible(state, id, unitType as ModelBranch), count);
  const actual = recruitableCount(state, id, count, unitType);
  if (actual < 1) return state;
  const cost = unitCost(c, unitType);
  const days = unitBuildDays(c, unitType);
  return {
    ...state,
    countries: { ...state.countries, [id]: { ...c, treasury: Math.max(0, c.treasury - actual * cost) } },
    recruitment: [
      ...state.recruitment,
      { countryId: id, unitType, count: actual, arrives: state.day + days, startedDay: state.day, source: 'domestic' },
    ],
  };
}

/** Geriye dönük uyumluluk: piyade siparişi. */
export function orderTroops(state: GameState, id: string, count: number): GameState {
  return orderUnits(state, id, 'infantry', count);
}

/** Vakti gelen yerli üretim ve ithalat siparişlerini ordu envanterine ekler. */
export function processRecruitment(state: GameState): GameState {
  if (!state.recruitment.some((r) => r.arrives <= state.day)) return state;
  const countries = copyTable(state.countries);
  const playerArrived: Record<string, { unitType: UnitType; modelId?: ModelId; n: number }> = {};

  const custom = state.customModels;
  const recruitment = state.recruitment.filter((r) => {
    if (r.arrives > state.day) return true;
    const c = countries[r.countryId];
    if (c) {
      // modelsiz ya da bilinmeyen model kimliği: kolun genel modeli
      const modelId =
        r.unitType === 'infantry'
          ? undefined
          : r.modelId && modelDef(r.modelId, custom)
            ? r.modelId
            : GENERIC_MODEL[r.unitType as ModelBranch];
      if (modelId) {
        countries[r.countryId] = addToInventory(c, modelId, r.count, custom); // forces'u da günceller
      } else {
        const nextForces = { ...c.forces, [r.unitType]: (c.forces[r.unitType] ?? 0) + r.count };
        countries[r.countryId] = { ...c, forces: nextForces, troops: manpowerTotal(nextForces) };
      }
      if (r.countryId === state.playerId) {
        const key = modelId ?? r.unitType;
        const prev = playerArrived[key];
        playerArrived[key] = { unitType: r.unitType, modelId, n: (prev?.n ?? 0) + r.count };
      }
    }
    return false;
  });

  let next: GameState = { ...state, countries, recruitment };
  const player = state.playerId;
  if (player) {
    const parts = Object.values(playerArrived)
      .filter((a) => a.n > 0)
      .map((a) => `${countFormat.format(a.n)} ${UNITS[a.unitType].unitLabel} (${(a.modelId && modelDef(a.modelId, custom)?.name) || UNITS[a.unitType].short})`);
    if (parts.length > 0) {
      next = logForPlayer(next, [player], `Birlik teslimatı tamamlandı: ${parts.join(', ')}`);
    }
  }
  return next;
}
