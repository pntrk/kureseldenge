import { createNuclear } from './nuclear/catalog';
import { stepNuclear } from './nuclear/program';
import { standoffOf } from './nuclear/standoff';
import { assignPersonalities } from './personality';
import { initVictory, stepVictory } from './victory';
import { AI_PERIOD_DAYS, aiActsToday, runAi, topCountriesByGdp } from './ai';
import { buildInitialBlocs, stepDiplomacyMaintenance } from './diplomacy/actions';
import { buildDiplomacyIndex, diplomaticFiscalMods, diplomaticGrowth, driftRelations, SANCTION_LOSS_LABEL } from './diplomacy/effects';
import { DIFFICULTY_PROFILES } from './diplomacy/geopolitics';
import { stepEconomy } from './economy';
import { resourceGrowth, stepEnergy } from './energy';
import { eventGrowth, eventStability, expireEvents } from './events/apply';
import { rollEvents } from './events/engine';
import { appendLog } from './log';
import { resolveCombat } from './military/combat';
import { militaryGrowth, militaryStability } from './military/effects';
import { initialPlayerGroups } from './military/groups';
import { stepMaterials } from './military/materials';
import { stepPartOrders } from './military/parts';
import { stepPrograms } from './military/programs';
import { processRecruitment } from './military/recruit';
import { buildStrategicIndex, stepCoalitionsAndProxyAid, stepStrategicDynamics } from './military/strategy';
import { stepPolitics, supportStability } from './politics';
import { dropStaleWarCalls } from './military/war';
import { ensureCountryFields } from './military/units';
import { dayOffset } from './stagger';
import { stepResearch } from './tech/engine';
import { noteTradeAlerts } from './trade/alerts';
import { importUnemployment, tradeGrowth, tradeHit, tradeStability } from './trade/effects';
import { applyWorld } from './startWorld';
import { stepUpkeep } from './military/upkeep';
import { armyGrowth, armyJobs, armyShortfall, settleArmy, stepArmyBudget } from './military/armyBudget';
import { stepTrade } from './trade/flow';
import { stepPriorities } from './priorities/engine';
import { stepUn } from './un/agenda';
import { createFinance, financeGrowth, financeStability, withFinance } from './finance/books';
import { stepFinance } from './finance/step';
import { stepElections } from './elections/player';
import { stepYearbook } from './yearbook';
import { createUn } from './un/council';
import { buildTrade } from './trade/network';
import { stepStraits } from './trade/straits';
import type { Change, Country, DifficultyId, GameState, LogEntry, Reason, StartWorld } from './types';

const UNREST_THRESHOLD = 30;
const NO_REASONS: Reason[] = [];

/** Bugün karar verecek yapay zekâ ülkeleri (her ülke 30 günde bir). */
export function aiActorsToday(state: GameState, day: number): string[] {
  return Object.keys(state.countries).filter((id) => id !== state.playerId && aiActsToday(day, dayOffset(id, AI_PERIOD_DAYS)));
}
const DRIFT_INTERVAL = 7;

export function createGame(
  countries: Country[],
  playerId: string | null,
  neighbors: Record<string, string[]> = {},
  history: Record<string, number> = {},
  owners: Record<string, string> = {}, // bağımlı toprak → bağlı ülke (haritada sahibinin renginde)
  seed = 1, // olayların tohumu
  difficulty: DifficultyId = 'standard',
  options: { personalities?: boolean; world?: StartWorld } = {}, // gerçek oyunda yapay zekâ tutumları açılır; `world` ülkelerin tanıştığı dünyadır
): GameState {
  const byId: Record<string, Country> = {};
  const diff = DIFFICULTY_PROFILES[difficulty] ?? DIFFICULTY_PROFILES.standard;
  for (const c of countries) {
    const initialized = ensureCountryFields(c, (neighbors[c.id] ?? []).length);
    byId[c.id] =
      c.id === playerId
        ? { ...initialized, diplomaticCapital: diff.startingCapital }
        : initialized;
  }
  const armyGroups = playerId && byId[playerId] ? initialPlayerGroups(byId[playerId]) : [];
  const state: GameState = {
    day: 0,
    countries: byId,
    playerId,
    difficulty,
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
    pendingWarCall: null,
    lastDecisionDay: -1000,
    recentEvents: [],
    energyPrice: 1,
    energyShock: 0,
    scheduledEvents: [],
    customModels: {},
    occupations: {},
    reparations: [],
    truces: {},
    coalitions: {},
    guarantees: {},
    envoys: [],
    blocs: buildInitialBlocs(byId),
    incomingProposals: [],
    secondarySanctions: {},
  };
  const withPersonalities: GameState = options.personalities
    ? { ...state, personalities: assignPersonalities(Object.keys(byId).filter((id) => id !== playerId), seed) }
    : state;
  const settled = settleArmy(options.world ? applyWorld(withPersonalities, options.world, seed) : withPersonalities);
  const withNuclear: GameState = options.personalities ? { ...settled, nuclear: createNuclear(settled), un: createUn() } : settled;
  const traded: GameState = { ...withNuclear, trade: buildTrade(withNuclear) };
  const withTrade: GameState = options.personalities ? { ...traded, finance: createFinance(traded) } : traded;
  return playerId && byId[playerId] ? stepYearbook(stepPriorities({ ...withTrade, victory: initVictory(withTrade) })) : withTrade;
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

/** Ticaret adımında ödenen stok bedelini hazinenin günlük değişimine adıyla ekler. */
const withCost = (changes: Change[], label: string, cost: number): Change[] => (cost <= 0 ? changes : withFlow(changes, label, -cost));

function withFlow(changes: Change[], label: string, amount: number): Change[] {
  if (amount === 0) return changes;
  const reason = { label, amount };
  if (!changes.some((c) => c.stat === 'treasury')) return [...changes, { stat: 'treasury', delta: amount, reasons: [reason] }];
  return changes.map((c) => (c.stat === 'treasury' ? { ...c, delta: c.delta + amount, reasons: [...c.reasons, reason] } : c));
}

export function tick(previous: GameState): GameState {
  const day = previous.day + 1;
  const today = { ...previous, day };
  const state = stepArmyBudget(stepUpkeep(stepPartOrders(stepMaterials(noteTradeAlerts(today, stepTrade(stepStraits(today)))))));
  const countries: Record<string, Country> = {};
  let lastChanges: Change[] = [];
  let events: LogEntry[] = [];
  let worldGdp = 0;
  for (const id in state.countries) worldGdp += state.countries[id].gdp;
  const index = buildDiplomacyIndex(state);
  const stratIdx = buildStrategicIndex(state);
  for (const id in state.countries) {
    const country = state.countries[id];
    const g1 = diplomaticGrowth(state, id, worldGdp, index);
    const g2 = militaryGrowth(state, id, stratIdx);
    const g3 = eventGrowth(state, id);
    const g4 = resourceGrowth(state, id, index);
    const hit = tradeHit(state, id);
    const g5 = hit ? tradeGrowth(state, id, g1.find((r) => r.label === SANCTION_LOSS_LABEL)?.amount) : NO_REASONS;
    const g6 = financeGrowth(state, id);
    const g7 = armyGrowth(country);
    const growth =
      g2.length === 0 && g3.length === 0 && g4.length === 0 && g5.length === 0 && g6.length === 0 && g7.length === 0
        ? g1
        : g1.length === 0 && g3.length === 0 && g4.length === 0 && g5.length === 0 && g6.length === 0 && g7.length === 0
          ? g2
          : [...g1, ...g2, ...g3, ...g4, ...g5, ...g6, ...g7];
    const s1 = militaryStability(state, id, stratIdx);
    const s2 = eventStability(state, id);
    const s3 = supportStability(country);
    const s4 = hit ? tradeStability(state, id) : NO_REASONS;
    const s5 = financeStability(state, id);
    const stab = s1.length === 0 && s2.length === 0 && s4.length === 0 && s5.length === 0 ? s3 : [...s1, ...s2, ...s3, ...s4, ...s5];
    const isPlayer = id === state.playerId;
    const importUnemp = hit ? importUnemployment(state, id) : 0;
    const mods = withFinance(state, id, diplomaticFiscalMods(state, id, index));
    const army = armyShortfall(country);
    const industry = armyJobs(country);
    const fiscal = importUnemp > 0 || army > 0 || industry < 0 ? { ...mods, importUnemployment: importUnemp, army, industryJobs: industry } : mods;
    const { next, changes } = stepEconomy(country, growth, stab, isPlayer, fiscal);
    countries[id] = next;
    if (isPlayer) {
      lastChanges = withCost(changes, 'Stok doldurma ve tutma', previous.countries[id].treasury - country.treasury);
      events = playerEvents(day, country, next);
    }
  }
  const planned = stepResearch(expireEvents(appendLog({ ...state, countries, lastChanges }, events)), index);
  let next = stepNuclear(stepPrograms(planned));
  const me = next.playerId;
  if (me && next.countries[me]) next = { ...next, lastChanges: withCost(lastChanges, 'Silah programları', planned.countries[me].treasury - next.countries[me].treasury) };
  const lentOut = next;
  next = stepFinance(next);
  if (me && next.countries[me] && lentOut.countries[me]) next = { ...next, lastChanges: withFlow(next.lastChanges, 'Dış kredi ve yatırım', next.countries[me].treasury - lentOut.countries[me].treasury) };
  next = stepDiplomacyMaintenance(stepCoalitionsAndProxyAid(stepStrategicDynamics(stepElections(stepPolitics(stepEnergy(resolveCombat(processRecruitment(next))))))));
  if (next.playerId && !next.countries[next.playerId]) next = { ...next, lastChanges: [] };
  if (day % DRIFT_INTERVAL === 1) next = driftRelations(next, DRIFT_INTERVAL);
  const actors = aiActorsToday(next, day);
  if (actors.length > 0) {
    const top = topCountriesByGdp(next);
    for (const id of actors) next = runAi(next, id, top);
  }
  return stepVictory(dropStaleWarCalls(rollEvents(stepYearbook(stepPriorities(stepUn(next))))));
}

/** n gün ilerletir; oyuncudan karar veya acil savaş çağrısı yanıtı beklenirse o gün durur. */
export function advanceDays(state: GameState, days: number): GameState {
  let next = state;
  for (let i = 0; i < days && !next.pendingDecision && !next.pendingWarCall && !standoffOf(next); i++) next = tick(next);
  return next;
}
