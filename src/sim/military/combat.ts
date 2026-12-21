import { appendLog } from '../log';
import { clamp, type GameState, type War } from '../types';
import { deployedTotal, frontKey, isNeighbor, quality, reserve, strength } from './forces';
import { warsOf } from './war';

const DEFENDER_BONUS = 1.2;
const RESERVE_SHARE = 0.25;
const CONTROL_RATE = 2;
const CASUALTY_RATE = 0.002;
const ANNEX_GDP_SHARE = 0.8;

/** Konuşlandırmalar toplamı askeri aşarsa orantılı küçültür. */
function fitDeployments(state: GameState, id: string): GameState {
  const troops = state.countries[id]?.troops ?? 0;
  const total = deployedTotal(state, id);
  if (total <= troops) return state;
  const factor = total > 0 ? troops / total : 0;
  const deployments = { ...state.deployments };
  for (const key of Object.keys(deployments)) {
    if (!key.startsWith(`${id}>`)) continue;
    const value = Math.min(troops, deployments[key] * factor);
    if (value > 0) deployments[key] = value;
    else delete deployments[key];
  }
  return { ...state, deployments };
}

function activeWarCount(state: GameState, id: string): number {
  return warsOf(state, id).filter((w) => isNeighbor(state, w.attacker, w.defender)).length;
}

function fight(state: GameState, key: string, war: War): GameState {
  const att = state.countries[war.attacker];
  const def = state.countries[war.defender];
  if (!att || !def || !isNeighbor(state, war.attacker, war.defender)) return state;
  const aFront = state.deployments[frontKey(war.attacker, war.defender)] ?? 0;
  const dFront = state.deployments[frontKey(war.defender, war.attacker)] ?? 0;
  const dReserve = (RESERVE_SHARE * reserve(state, war.defender)) / Math.max(1, activeWarCount(state, war.defender));
  const sA = aFront * quality(att);
  const sD = (dFront + dReserve) * quality(def) * DEFENDER_BONUS;
  if (sA + sD <= 0) return state;

  const r = sA / (sA + sD);
  // İlerleme, kazanan cephenin gücünün kaybedenin TÜM ordusuna oranıyla sınırlıdır:
  // bir ülkeyi ilhak etmek, onun bütün ordusuyla boy ölçüşecek bir kuvvet ister (tek zayıf cephe yetmez).
  const [winnerFront, loser] = r >= 0.5 ? [sA, def] : [sD, att];
  const reach = clamp(winnerFront / Math.max(strength(loser), 1), 0, 1) ** 2; // yarı güçle dörtte bir hız
  const lossA = CASUALTY_RATE * aFront * (1 - r);
  const lossD = CASUALTY_RATE * (dFront + dReserve) * r;
  const fromFront = Math.min(dFront, lossD);
  const deployments = { ...state.deployments };
  const setFront = (key: string, value: number) => (value > 0 ? (deployments[key] = value) : delete deployments[key]);
  if (aFront > 0) setFront(frontKey(war.attacker, war.defender), aFront - lossA);
  if (dFront > 0) setFront(frontKey(war.defender, war.attacker), dFront - fromFront);
  let next: GameState = {
    ...state,
    deployments,
    countries: {
      ...state.countries,
      [war.attacker]: { ...att, troops: Math.max(0, att.troops - lossA) },
      [war.defender]: { ...def, troops: Math.max(0, def.troops - lossD) },
    },
    wars: { ...state.wars, [key]: { ...war, control: clamp(war.control + CONTROL_RATE * (r - 0.5) * reach, -100, 100) } },
  };
  next = fitDeployments(fitDeployments(next, war.attacker), war.defender);
  const control = next.wars[key].control;
  if (control >= 100) return annex(next, war.attacker, war.defender);
  if (control <= -100) return annex(next, war.defender, war.attacker);
  return next;
}

/** Tüm savaşlar için bir günlük çatışma; cephe ±100'e ulaşırsa ilhak. */
export function resolveCombat(state: GameState): GameState {
  let next = state;
  for (const key of Object.keys(state.wars).sort()) {
    const war = next.wars[key];
    if (war) next = fight(next, key, war);
  }
  return next;
}

const involves = (key: string, id: string) => key.split(/[:|>]/).includes(id);
const unique = (ids: string[]) => [...new Set(ids)].sort();

export function annex(state: GameState, conqueror: string, victim: string): GameState {
  const winner = state.countries[conqueror];
  const loser = state.countries[victim];
  if (!winner || !loser || conqueror === victim) return state;

  const countries = { ...state.countries };
  delete countries[victim];
  countries[conqueror] = {
    ...winner,
    population: winner.population + loser.population,
    gdp: winner.gdp + ANNEX_GDP_SHARE * loser.gdp,
    treasury: winner.treasury + loser.treasury,
    debt: winner.debt + loser.debt,
  };
  const without = <T>(record: Record<string, T>) => Object.fromEntries(Object.entries(record).filter(([k]) => !involves(k, victim)));

  const neighbors: Record<string, string[]> = {};
  for (const [id, list] of Object.entries(state.neighbors)) {
    if (id === victim) continue;
    neighbors[id] = unique(list.map((x) => (x === victim ? conqueror : x)).filter((x) => x !== id));
  }
  neighbors[conqueror] = unique([...(neighbors[conqueror] ?? []), ...(state.neighbors[victim] ?? [])].filter((x) => x !== conqueror && x !== victim));

  const annexed: Record<string, string> = {};
  for (const [k, v] of Object.entries(state.annexed)) annexed[k] = v === victim ? conqueror : v;
  annexed[victim] = conqueror;

  const next: GameState = {
    ...state,
    countries,
    treaties: without(state.treaties),
    sanctions: without(state.sanctions),
    deployments: without(state.deployments),
    relations: without(state.relations),
    history: without(state.history),
    cooldowns: without(state.cooldowns),
    activeEvents: state.activeEvents.filter((e) => e.countryId !== victim),
    recentEvents: state.recentEvents.filter((e) => e.countryId !== victim),
    pendingDecision: state.pendingDecision && (state.pendingDecision.countryId === victim || state.pendingDecision.otherId === victim) ? null : state.pendingDecision,
    wars: Object.fromEntries(Object.entries(state.wars).filter(([, w]) => w.attacker !== victim && w.defender !== victim)),
    recruitment: state.recruitment.filter((r) => r.countryId !== victim),
    neighbors,
    annexed,
  };
  const text =
    victim === state.playerId
      ? `Ülken ${winner.name} tarafından ilhak edildi`
      : conqueror === state.playerId
        ? `${loser.name} ülkesini ilhak ettin`
        : `${winner.name}, ${loser.name} ülkesini ilhak etti`;
  return appendLog(next, [{ day: state.day, countryId: conqueror, text }]);
}
