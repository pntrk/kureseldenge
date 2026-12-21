import { logForPlayer } from '../log';
import { aggregateTechEffects } from '../tech/engine';
import type { Country, GameState, UnitType } from '../types';
import { manpowerTotal, UNITS } from './units';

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

/** Siparişin sınırlar (kıyı, nüfus %1 / %5 ve hazine) doğrultusunda üretebileceği gerçek birim sayısı. */
export function recruitableCount(state: GameState, id: string, count: number, unitType: UnitType = 'infantry'): number {
  const c = state.countries[id];
  if (!c || !Number.isFinite(count) || count < 1) return 0;
  const spec = UNITS[unitType];
  if (spec.coastalOnly && !c.coastal) return 0;

  const cost = unitCost(c, unitType);
  const roomManpower = c.population * MAX_ARMY_SHARE - c.troops - pendingTroops(state, id);
  const maxOrderManpower = c.population * MAX_ORDER_SHARE;
  const maxByManpower = Math.max(0, Math.min(roomManpower, maxOrderManpower) / spec.manpowerPerUnit);
  const affordable = cost > 0 ? c.treasury / cost : 0;
  return Math.max(0, Math.floor(Math.min(count, maxByManpower, affordable)));
}

export function orderUnits(state: GameState, id: string, unitType: UnitType, count: number): GameState {
  const c = state.countries[id];
  const actual = recruitableCount(state, id, count, unitType);
  if (!c || actual < 1) return state;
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
  const countries = { ...state.countries };
  const playerArrived: Partial<Record<UnitType, number>> = {};

  const recruitment = state.recruitment.filter((r) => {
    if (r.arrives > state.day) return true;
    const c = countries[r.countryId];
    if (c) {
      const nextForces = { ...c.forces, [r.unitType]: (c.forces[r.unitType] ?? 0) + r.count };
      countries[r.countryId] = { ...c, forces: nextForces, troops: manpowerTotal(nextForces) };
      if (r.countryId === state.playerId) {
        playerArrived[r.unitType] = (playerArrived[r.unitType] ?? 0) + r.count;
      }
    }
    return false;
  });

  let next: GameState = { ...state, countries, recruitment };
  const player = state.playerId;
  if (player) {
    const parts = (Object.entries(playerArrived) as [UnitType, number][])
      .filter(([, n]) => n > 0)
      .map(([u, n]) => `${countFormat.format(n)} ${UNITS[u].unitLabel} (${UNITS[u].short})`);
    if (parts.length > 0) {
      next = logForPlayer(next, [player], `Birlik teslimatı tamamlandı: ${parts.join(', ')}`);
    }
  }
  return next;
}
