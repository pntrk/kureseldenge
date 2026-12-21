import { AI_PERIOD_DAYS, aiActsToday, runAi, topCountriesByGdp } from './ai';
import { buildDiplomacyIndex, diplomaticGrowth, driftRelations } from './diplomacy/effects';
import { stepEconomy } from './economy';
import { resourceGrowth, stepEnergy } from './energy';
import { eventGrowth, eventStability, expireEvents } from './events/apply';
import { rollEvents } from './events/engine';
import { appendLog } from './log';
import { resolveCombat } from './military/combat';
import { militaryGrowth, militaryStability } from './military/effects';
import { initialPlayerGroups } from './military/groups';
import { stepPrograms } from './military/programs';
import { processRecruitment } from './military/recruit';
import { stepPolitics, supportStability } from './politics';
import { ensureCountryFields } from './military/units';
import { stepResearch } from './tech/engine';
import type { Change, Country, GameState, LogEntry } from './types';

const UNREST_THRESHOLD = 30;

/** Ülke kimliğinden sabit bir gün kaydırması: ülke listesi değişse de karar günü kaymaz. */
function aiDayOffset(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % AI_PERIOD_DAYS;
  return h;
}

/** Bugün karar verecek yapay zekâ ülkeleri (her ülke 30 günde bir). */
export function aiActorsToday(state: GameState, day: number): string[] {
  return Object.keys(state.countries).filter((id) => id !== state.playerId && aiActsToday(day, aiDayOffset(id)));
}
const DRIFT_INTERVAL = 7;

export function createGame(
  countries: Country[],
  playerId: string | null,
  neighbors: Record<string, string[]> = {},
  history: Record<string, number> = {},
  owners: Record<string, string> = {}, // bağımlı toprak → bağlı ülke (haritada sahibinin renginde)
  seed = 1, // olayların tohumu
): GameState {
  const byId: Record<string, Country> = {};
  for (const c of countries) byId[c.id] = ensureCountryFields(c, (neighbors[c.id] ?? []).length);
  const armyGroups = playerId && byId[playerId] ? initialPlayerGroups(byId[playerId]) : [];
  return {
    day: 0,
    countries: byId,
    playerId,
    lastChanges: [],
    log: [],
    relations: {},
    treaties: {},
    sanctions: {},
    neighbors,
    history,
    recruitment: [],
    deployments: {},
    armyGroups,
    wars: {},
    annexed: { ...owners },
    cooldowns: {},
    rng: seed >>> 0 || 1,
    activeEvents: [],
    pendingDecision: null,
    lastDecisionDay: -1000,
    recentEvents: [],
    energyPrice: 1,
    energyShock: 0,
    scheduledEvents: [],
    customModels: {},
  };
}

/** Oyuncu ülkesinin önceki ve sonraki hâline bakarak günlük olaylarını üretir. */
function playerEvents(day: number, before: Country, after: Country): LogEntry[] {
  const texts: string[] = [];
  const startedBorrowing = (before.treasury > 0 && after.treasury === 0) || (before.debt === 0 && after.debt > 0);
  if (startedBorrowing) texts.push('Hazine tükendi: açık borçla kapatılıyor');
  if (before.stability >= UNREST_THRESHOLD && after.stability < UNREST_THRESHOLD) {
    texts.push(`Halk huzursuz: istikrar ${UNREST_THRESHOLD}'un altına düştü`);
  }
  if (before.stability < UNREST_THRESHOLD && after.stability >= UNREST_THRESHOLD) texts.push('İstikrar yeniden sağlandı');
  return texts.map((text) => ({ day, countryId: after.id, text }));
}

export function tick(state: GameState): GameState {
  const day = state.day + 1;
  const countries: Record<string, Country> = {};
  let lastChanges: Change[] = [];
  let events: LogEntry[] = [];
  const worldGdp = Object.values(state.countries).reduce((s, c) => s + c.gdp, 0);
  const index = buildDiplomacyIndex(state);
  for (const [id, country] of Object.entries(state.countries)) {
    const growth = [...diplomaticGrowth(state, id, worldGdp, index), ...militaryGrowth(state, id), ...eventGrowth(state, id), ...resourceGrowth(state, id)];
    const { next, changes } = stepEconomy(country, growth, [...militaryStability(state, id), ...eventStability(state, id), ...supportStability(country)]);
    countries[id] = next;
    if (id === state.playerId) {
      lastChanges = changes;
      events = playerEvents(day, country, next);
    }
  }
  let next = stepPolitics(stepEnergy(resolveCombat(processRecruitment(stepPrograms(stepResearch(expireEvents(appendLog({ ...state, day, countries, lastChanges }, events))))))));
  if (next.playerId && !next.countries[next.playerId]) next = { ...next, lastChanges: [] };
  if (day % DRIFT_INTERVAL === 1) next = driftRelations(next, DRIFT_INTERVAL);
  const actors = aiActorsToday(next, day);
  if (actors.length > 0) {
    const top = topCountriesByGdp(next);
    for (const id of actors) next = runAi(next, id, top);
  }
  return rollEvents(next);
}

/** n gün ilerletir; oyuncudan karar beklenirse o gün durur (pencere açıkken zaman akmaz). */
export function advanceDays(state: GameState, days: number): GameState {
  let next = state;
  for (let i = 0; i < days && !next.pendingDecision; i++) next = tick(next);
  return next;
}
