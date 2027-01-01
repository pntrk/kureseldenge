import { unitCostMult, unitDaysMult } from '../course';
import { buildPace } from '../output';
import { GENERIC_MODEL } from '../../data/models';
import { logForPlayer } from '../log';
import { aggregateTechEffects } from '../tech/engine';
import type { ClassId, Country, EliteId, GameState, ModelBranch, ModelId, UnitType } from '../types';
import { addToInventory, modelDef } from './models';
import { bestProducible, buyParts, canProduce, productionCost, productionDays } from './parts';
import { armsMoney, payForArms } from './fund';
import { crewLimit, manpowerTotal, UNITS, vehiclesOf } from './units';
import { copyTable } from '../table';
import { isHuman } from '../seats';
import { diluted, graduate } from './elite';
import { RECOVERY, recovering } from './recovery';
import { CLASS_BRANCH, mixIn } from './arsenal';
import { num, tx } from '../../i18n';

export const RECRUIT_DAYS = 60;
const MAX_ORDER_SHARE = 0.01; // tek siparişte nüfusun en fazla %1'i personel eşdeğeri
const MAX_ARMY_SHARE = 0.03; // toplam personel eşdeğeri (bekleyenler dahil) nüfusun en fazla %5'i

export function unitCost(c: Country, unitType: UnitType = 'infantry'): number {
  const spec = UNITS[unitType];
  const gdpPerCap = c.gdp / Math.max(c.population, 1);
  const raw = Math.max(spec.minUnitCostUsd, gdpPerCap * spec.costMultiplier);
  const discount = Math.min(0.4, aggregateTechEffects(c.techs).productionCostCut);
  return raw * (1 - discount) * unitCostMult(c);
}

export function unitBuildDays(c: Country, unitType: UnitType): number {
  const spec = UNITS[unitType];
  const cut = Math.min(0.4, aggregateTechEffects(c.techs).productionTimeCut);
  return Math.max(20, Math.round((spec.buildDays * (1 - cut) * unitDaysMult(c)) / buildPace(c)));
}

/** Toparlanan ülkede sipariş daha çabuk biter. */
export const hurried = (c: Country, days: number): number => (recovering(c) ? Math.max(1, Math.round(days / RECOVERY.pace)) : days);

export function recruitCost(c: Country, count: number, unitType: UnitType = 'infantry'): number {
  return count * unitCost(c, unitType);
}

export function pendingTroops(state: GameState, id: string): number {
  return state.recruitment.reduce((s, r) => (r.countryId === id && !r.elite ? s + r.count * UNITS[r.unitType].manpowerPerUnit : s), 0);
}

/** Mürettebatı hazır kaç araç daha alınabilir; yoldaki siparişler yer tutar, yoldaki piyade sayılmaz. */
export const crewRoom = (state: GameState, id: string): number => { const f = state.countries[id].forces; return Math.max(0, Math.floor(crewLimit(f) - vehiclesOf(f) - state.recruitment.reduce((n, r) => (r.countryId === id && r.unitType !== 'infantry' ? n + r.count : n), 0) + 1e-6)); };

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
  const affordable = cost > 0 ? armsMoney(c) / cost : 0;
  return Math.max(0, Math.floor(Math.min(count, maxByManpower, affordable, unitType === 'infantry' ? Infinity : crewRoom(state, id))));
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
  const days = hurried(c, productionDays(state, id, modelId));
  const { state: paid, parts } = buyParts(state, id, modelId, actual);
  return {
    ...paid,
    countries: { ...paid.countries, [id]: payForArms(c, actual * cost) },
    recruitment: [
      ...state.recruitment,
      { countryId: id, unitType: def.branch, modelId, count: actual, arrives: state.day + days, startedDay: state.day, source: 'domestic', ...(parts ? { parts } : {}) },
    ],
  };
}

export function orderUnits(state: GameState, id: string, unitType: UnitType, count: number, cls?: ClassId): GameState {
  const c = state.countries[id];
  if (!c) return state;
  if (cls && CLASS_BRANCH[cls] === unitType) {
    const next = orderUnits(state, id, unitType, count);
    return next === state ? state : { ...next, recruitment: next.recruitment.map((r, i) => (i === next.recruitment.length - 1 ? { ...r, cls } : r)) };
  }
  if (unitType !== 'infantry') return orderModel(state, id, bestProducible(state, id, unitType as ModelBranch), count);
  const actual = recruitableCount(state, id, count, unitType);
  if (actual < 1) return state;
  const cost = unitCost(c, unitType);
  const days = hurried(c, unitBuildDays(c, unitType));
  return {
    ...state,
    countries: { ...state.countries, [id]: payForArms(c, actual * cost) },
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
  const playerArrived: Record<string, Record<string, { unitType: UnitType; modelId?: ModelId; n: number }>> = {};

  const trained: [string, EliteId, number][] = [];
  const custom = state.customModels;
  const recruitment = state.recruitment.filter((r) => {
    if (r.arrives > state.day) return true;
    const c = countries[r.countryId];
    if (c && r.elite) {
      countries[r.countryId] = graduate(c, r.elite, r.count);
      if (isHuman(state, r.countryId)) trained.push([r.countryId, r.elite, r.count]);
    } else if (c) {
      // modelsiz ya da bilinmeyen model kimliği: kolun genel modeli
      const modelId =
        r.unitType === 'infantry'
          ? undefined
          : r.modelId && modelDef(r.modelId, custom)
            ? r.modelId
            : GENERIC_MODEL[r.unitType as ModelBranch];
      if (modelId) {
        countries[r.countryId] = addToInventory({ ...c, kit: mixIn(c, r.unitType, r.cls, r.count) }, modelId, r.count, custom); // forces'u da günceller
      } else {
        const nextForces = { ...c.forces, [r.unitType]: (c.forces[r.unitType] ?? 0) + r.count };
        countries[r.countryId] = { ...c, forces: nextForces, troops: manpowerTotal(nextForces), elite: r.unitType === 'infantry' ? diluted(c, r.count) : c.elite };
      }
      if (isHuman(state, r.countryId)) {
        const mine = (playerArrived[r.countryId] ??= {});
        const key = modelId ?? r.unitType;
        const prev = mine[key];
        mine[key] = { unitType: r.unitType, modelId, n: (prev?.n ?? 0) + r.count };
      }
    }
    return false;
  });

  let next: GameState = { ...state, countries, recruitment };
  for (const [who, e, n] of trained) {
    const say = num(n, { maximumFractionDigits: 0 });
    next = logForPlayer(next, [who], e === 'commando' ? tx`${say} asker komando eğitimini bitirdi` : tx`${say} asker özel kuvvet eğitimini bitirdi`);
  }
  for (const player in playerArrived) {
    const parts = Object.values(playerArrived[player])
      .filter((a) => a.n > 0)
      .map((a) => `${num(a.n, { maximumFractionDigits: 0 })} ${UNITS[a.unitType].unitLabel} (${(a.modelId && modelDef(a.modelId, custom)?.name) || UNITS[a.unitType].short})`);
    if (parts.length > 0) {
      next = logForPlayer(next, [player], tx`Birlik teslimatı tamamlandı: ${parts.join(', ')}`);
    }
  }
  return next;
}
