import { settleTies } from './diplomacy/consistency';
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
import { stepOutput } from './output';
import { resourceGrowth, stepEnergy } from './energy';
import { eventGrowth, eventStability, expireEvents } from './events/apply';
import { rollEvents } from './events/engine';
import { stepEventFlows } from './events/active';
import { appendLog, privateEntry } from './log';
import { stepAims } from './military/aim';
import { stepWill } from './military/will';
import { stepAid } from './military/links';
import { resolveCombat } from './military/combat';
import { stepWear } from './military/wear';
import { militaryGrowth, militaryStability } from './military/effects';
import { initialPlayerGroups } from './military/groups';
import { stepMaterials } from './military/materials';
import { stepPartOrders } from './military/parts';
import { stepPrograms } from './military/programs';
import { processRecruitment } from './military/recruit';
import { buildStrategicIndex, stepCoalitionsAndProxyAid, stepStrategicDynamics } from './military/strategy';
import { stepPolitics, supportStability } from './politics';
import { dropStaleWarCalls, stepWarReactions } from './military/war';
import { recallInvalidGroups } from './military/groups';
import { ensureCountryFields } from './military/units';
import { dayOffset } from './stagger';
import { stepResearch } from './tech/engine';
import { noteTradeAlerts } from './trade/alerts';
import { importUnemployment, tradeGrowth, tradeHit, tradeStability } from './trade/effects';
import { applyWorld } from './startWorld';
import { stepUpkeep } from './military/upkeep';
import { stepProvinces } from './military/province';
import { stepTables } from './military/table';
import { stepRecovery } from './military/recovery';
import { armyGrowth, armyJobs, armyNet, settleArmy, stepArmyBudget } from './military/armyBudget';
import { stepTrade } from './trade/flow';
import { stepPriorities } from './priorities/engine';
import { stepUn } from './un/agenda';
import { createFinance, financeGrowth, financeStability, withFinance } from './finance/books';
import { stepFinance } from './finance/step';
import { stepFortune } from './fortune/step';
import { stepElections } from './elections/player';
import { stepYearbook } from './yearbook';
import { createUn } from './un/council';
import { buildTrade } from './trade/network';
import { stepSiege } from './siege';
import { stepStraits } from './trade/straits';
import type { Change, Country, DifficultyId, GameState, LogEntry, Reason, StartWorld } from './types';
import { asSeat, eachSeat, emptySeat, humans, isHuman } from './seats';
import { stepAbsence } from './absence';
import { createFacilities, facilityDailyUpkeep, facilityGrowthRate, stepFacilities } from './sru/facilities';
import { createWorldMarket, stepWorldMarket } from './sru/market';
import { createLogistics, stepLogistics } from './sru/logistics';
import { stepStrikes } from './sru/strikes';
import { tx } from '../i18n';

const UNREST_THRESHOLD = 30;
const NO_REASONS: Reason[] = [];

/** Bugün karar verecek yapay zekâ ülkeleri (her ülke 30 günde bir). */
export function aiActorsToday(state: GameState, day: number): string[] {
  return Object.keys(state.countries).filter((id) => !isHuman(state, id) && aiActsToday(day, dayOffset(id, AI_PERIOD_DAYS)));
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
  options: { personalities?: boolean; world?: StartWorld; seats?: readonly string[] } = {}, // gerçek oyunda yapay zekâ tutumları açılır; `world` ülkelerin tanıştığı dünyadır
): GameState {
  const seats = options.seats && Object.fromEntries(options.seats.map((id) => [id, emptySeat()]));
  if (seats) playerId = null; // koltuklu dünyada oyuncu yalnız `asSeat` içinde vardır
  const byId: Record<string, Country> = {};
  const diff = DIFFICULTY_PROFILES[difficulty] ?? DIFFICULTY_PROFILES.standard;
  for (const c of countries) {
    const initialized = ensureCountryFields(c, (neighbors[c.id] ?? []).length);
    byId[c.id] =
      c.id === playerId || (seats && c.id in seats)
        ? { ...initialized, diplomaticCapital: diff.startingCapital }
        : initialized;
  }
  const players = seats ? Object.keys(seats) : playerId ? [playerId] : [];
  const armyGroups = players.flatMap((id) => (byId[id] ? initialPlayerGroups(byId[id]) : []));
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
    ...(seats ? { seats } : {}),
  };
  const withPersonalities: GameState = options.personalities
    ? { ...state, personalities: assignPersonalities(Object.keys(byId).filter((id) => !players.includes(id)), seed) }
    : state;
  const settled = settleArmy(options.world ? applyWorld(withPersonalities, options.world, seed) : withPersonalities);
  const withNuclear: GameState = options.personalities ? { ...settled, nuclear: createNuclear(settled), un: createUn() } : settled;
  const traded: GameState = { ...withNuclear, trade: buildTrade(withNuclear) };
  const withFinance: GameState = options.personalities ? { ...traded, finance: createFinance(traded) } : traded;
  const withFac: GameState = { ...withFinance, facilities: createFacilities(withFinance) };
  const withSru: GameState = { ...withFac, market: createWorldMarket(withFac), logistics: createLogistics(withFac) };
  if (!seats && !(playerId && byId[playerId])) return withSru;
  return eachSeat(withSru, (s) => stepYearbook(stepPriorities({ ...s, victory: initVictory(s) })));
}

/** Oyuncu ülkesinin önceki ve sonraki hâline bakarak günlük olaylarını üretir. */
function playerEvents(state: GameState, before: Country, after: Country): LogEntry[] {
  const texts: string[] = [];
  const startedBorrowing = (before.treasury > 0 && after.treasury === 0) || (before.debt === 0 && after.debt > 0);
  if (startedBorrowing) texts.push(tx('Hazine tükendi: açık borçla kapatılıyor'));
  if (before.stability >= UNREST_THRESHOLD && after.stability < UNREST_THRESHOLD) {
    texts.push(tx`Halk huzursuz: istikrar ${UNREST_THRESHOLD}'un altına düştü`);
  }
  if (before.stability < UNREST_THRESHOLD && after.stability >= UNREST_THRESHOLD) texts.push(tx('İstikrar yeniden sağlandı'));
  return texts.map((text) => privateEntry(state, after.id, text));
}

/** İnsan ülkelerinin günlük değişimlerini yerine yazar. */
function putChanges(state: GameState, changes: Record<string, Change[]>): GameState {
  if (!state.seats) return { ...state, lastChanges: (state.playerId && changes[state.playerId]) || [] };
  const seats = { ...state.seats };
  for (const id in changes) seats[id] = { ...seats[id], lastChanges: changes[id] };
  return { ...state, seats };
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
  const stocked = stepLogistics(stepWorldMarket(stepFacilities(stepArmyBudget(stepRecovery(stepUpkeep(stepPartOrders(stepMaterials(eachSeat(stepTrade(stepStraits(stepSiege(today))), (s) => noteTradeAlerts(today, s))))))))));
  const countries: Record<string, Country> = {};
  const lastChanges: Record<string, Change[]> = {}; // insan ülkelerinin günlük değişimleri
  const events: LogEntry[] = [];
  let worldGdp = 0;
  for (const id in stocked.countries) worldGdp += stocked.countries[id].gdp;
  const index = buildDiplomacyIndex(stocked);
  const stratIdx = buildStrategicIndex(stocked);
  const state = stepOutput(stocked, index, stratIdx);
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
    const facG = facilityGrowthRate(state, id);
    const g8 = Math.abs(facG) > 0.0005 ? [{ label: tx('Ulusal tesis üretimi'), amount: facG }] : NO_REASONS;
    const growth =
      g2.length === 0 && g3.length === 0 && g4.length === 0 && g5.length === 0 && g6.length === 0 && g7.length === 0 && g8.length === 0
        ? g1
        : g1.length === 0 && g3.length === 0 && g4.length === 0 && g5.length === 0 && g6.length === 0 && g7.length === 0 && g8.length === 0
          ? g2
          : [...g1, ...g2, ...g3, ...g4, ...g5, ...g6, ...g7, ...g8];
    const s1 = militaryStability(state, id, stratIdx);
    const s2 = eventStability(state, id);
    const s3 = supportStability(country);
    const s4 = hit ? tradeStability(state, id) : NO_REASONS;
    const s5 = financeStability(state, id);
    const stab = s1.length === 0 && s2.length === 0 && s4.length === 0 && s5.length === 0 ? s3 : [...s1, ...s2, ...s3, ...s4, ...s5];
    const isPlayer = isHuman(state, id);
    const importUnemp = hit ? importUnemployment(state, id) : 0;
    const mods = withFinance(state, id, diplomaticFiscalMods(state, id, index));
    const army = armyNet(country);
    const industry = armyJobs(country);
    const fiscal = importUnemp > 0 || army !== 0 || industry < 0 ? { ...mods, importUnemployment: importUnemp, army, industryJobs: industry } : mods;
    const { next, changes } = stepEconomy(country, growth, stab, isPlayer, fiscal);
    countries[id] = next;
    if (isPlayer) {
      const spent = previous.countries[id].treasury - country.treasury, upkeep = Math.min(Math.max(0, spent), facilityDailyUpkeep(state, id));
      lastChanges[id] = withCost(withCost(changes, tx('Tesis bakımı'), upkeep), tx('Stok doldurma ve tutma'), spent - upkeep);
      events.push(...playerEvents(state, country, next));
    }
  }
  const planned = stepResearch(expireEvents(appendLog(putChanges({ ...state, countries }, lastChanges), events)), index);
  let next = stepNuclear(stepPrograms(planned));
  const programmed = next;
  next = putChanges(next, Object.fromEntries(humans(next).map((me) => [me, withCost(lastChanges[me], tx('Silah programları'), planned.countries[me].treasury - programmed.countries[me].treasury)])));
  const lentOut = next;
  next = stepFinance(next);
  for (const me of humans(next)) {
    const flow = next.countries[me].treasury - lentOut.countries[me].treasury;
    if (flow !== 0) next = asSeat(next, me, (s) => ({ ...s, lastChanges: withFlow(s.lastChanges, tx('Dış kredi ve yatırım'), flow) }));
  }
  const flowed = stepEventFlows(next);
  next = flowed.state;
  for (const me of humans(next)) if (flowed.flows[me]) next = asSeat(next, me, (s) => ({ ...s, lastChanges: withFlow(s.lastChanges, tx('Süren kararlar'), flowed.flows[me]) }));
  next = stepDiplomacyMaintenance(stepCoalitionsAndProxyAid(stepStrategicDynamics(stepProvinces(eachSeat(stepPolitics(stepEnergy(stepWarReactions(stepAid(stepWill(stepAims(stepWear(resolveCombat(recallInvalidGroups(processRecruitment(next)))))))))), stepElections)))));
  if (next.playerId && !next.countries[next.playerId]) next = { ...next, lastChanges: [] };
  if (day % DRIFT_INTERVAL === 1) next = driftRelations(next, DRIFT_INTERVAL);
  const actors = aiActorsToday(next, day);
  if (actors.length > 0) {
    const top = topCountriesByGdp(next);
    for (const id of actors) next = runAi(next, id, top);
  }
  next = stepTables(next);
  next = eachSeat(stepUn(next), (s) => stepYearbook(stepPriorities(s)));
  next = eachSeat(settleTies(rollEvents(stepFortune(stepStrikes(next)))), (s) => stepVictory(dropStaleWarCalls(s)));
  return next.seats ? stepAbsence(next) : next;
}

/** n gün ilerletir; oyuncudan karar veya acil savaş çağrısı yanıtı beklenirse o gün durur. */
export function advanceDays(state: GameState, days: number): GameState {
  let next = state;
  for (let i = 0; i < days && !next.pendingDecision && !next.pendingWarCall && !standoffOf(next); i++) next = tick(next);
  return next;
}
