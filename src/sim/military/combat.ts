import { appendLog } from '../log';
import { aggregateTechEffects } from '../tech/engine';
import {
  clamp,
  UNIT_TYPES,
  type CombatBreakdown,
  type Country,
  type Forces,
  type FrontStance,
  type GameState,
  type ModelId,
  type TraitId,
  type UnitType,
  type War,
} from '../types';
import { canDeployTo, deployedTotal, frontKey, isNeighbor, navalPower, quality, reserve, strength } from './forces';
import { branchProfile, combatTraitShares, distributeBranchLoss, modelDef, syncInventory, type CustomModels } from './models';
import { applyCasualtiesToGroups, forcesPower, frontBranchForces, recallInvalidGroups, zeroForces } from './groups';
import { DOCTRINES, manpowerTotal, STANCE_DEFS, UNITS } from './units';
import { CONQUEST_REST_DAYS, conquestKey, endAllyWars, warsOf } from './war';

const DEFENDER_BONUS = 1.1; // çatışma hangi tarafın topraklarındaysa o tarafa
const RESERVE_SHARE = 0.25;
const CONTROL_RATE = 0.28; // güç oranı 2:1 iken günlük ≈ 0,28 puan (tam erişimde): ezici üstünlükle bile ilhak aylar sürer
const MAX_LOG_RATIO = 2; // 4:1 üstü fark hızı artırmaz
const CASUALTY_RATE = 0.0022;
const ANNEX_GDP_SHARE = 0.8;

/** Konuşlandırmalar toplamı personel eşdeğerini aşarsa orantılı küçültür. */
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
  return warsOf(state, id).filter((w) => canDeployTo(state, w.attacker, w.defender)).length;
}

/**
 * Cephe lojistik ve tedarik yeterliliği (0.40..1.0):
 * Altyapı + savunma bütçesi + Sanayi teknolojisi + doktrin + (denizaşırıysa deniz üstünlüğü).
 */
function supplyEfficiency(c: Country, stance: FrontStance, isNaval: boolean, navalRatio: number): number {
  const tech = aggregateTechEffects(c.techs);
  const doc = DOCTRINES[c.doctrine];
  const st = STANCE_DEFS[stance];
  const budgetBase = 0.68 + c.spending.infrastructure * 3.5 + c.spending.military * 2.4 + tech.supplyBonus;
  const base = budgetBase * doc.supplyFactor * st.supplyMult;
  if (!isNaval) return clamp(base, 0.5, 1.0);
  const seaBridge = 0.35 + 0.65 * navalRatio;
  return clamp(base * seaBridge, 0.4, 1.0);
}

/**
 * Müşterek harekât sinerjisi (0..+0.16):
 * Piyade + Zırhlı + Hava + SİHA dengesi kurulduğunda bonus verir.
 */
function combinedArmsSynergy(shares: Record<UnitType, number>): number {
  const activeBranches = (['infantry', 'armor', 'air', 'drones'] as const).filter((u) => shares[u] >= 0.08).length;
  if (activeBranches >= 4) return 0.16;
  if (activeBranches === 3) return 0.1;
  if (activeBranches === 2) return 0.04;
  return 0;
}

/**
 * Birlik karşılaştırma matrisi (−0.30..+0.30); model özellikleri (tanksavar, hava savunma) iki terim ekler.
 * Hava savunma, hayalet modellere yarım uygulanır: traits.stealth hava+SİHA içindeki hayalet payıdır.
 */
export function counterAdvantage(
  mine: Record<UnitType, number>,
  enemy: Record<UnitType, number>,
  mineTraits: Record<TraitId, number>,
  enemyTraits: Record<TraitId, number>,
): number {
  const advantage =
    mine.armor * enemy.infantry * 0.48 +
    mine.air * enemy.armor * 0.58 +
    mine.drones * (enemy.air * 0.55 + enemy.armor * 0.42) +
    mine.infantry * enemy.drones * 0.25 +
    mineTraits.antiArmor * enemy.armor * 0.3 +
    mineTraits.antiAir * (enemy.air + enemy.drones) * (1 - 0.5 * enemyTraits.stealth) * 0.3;
  const vulnerability =
    enemy.armor * mine.infantry * 0.48 +
    enemy.air * mine.armor * 0.58 +
    enemy.drones * (mine.air * 0.55 + mine.armor * 0.42) +
    enemy.infantry * mine.drones * 0.25 +
    enemyTraits.antiArmor * mine.armor * 0.3 +
    enemyTraits.antiAir * (mine.air + mine.drones) * (1 - 0.5 * mineTraits.stealth) * 0.3;
  return clamp(advantage - vulnerability, -0.3, 0.3);
}

function unitPowerFromForces(c: Country, forces: Forces, unit: UnitType, custom?: CustomModels): number {
  const count = Math.max(0, forces[unit] ?? 0);
  if (count <= 0) return 0;
  const tech = aggregateTechEffects(c.techs);
  const techMult =
    unit === 'infantry'
      ? 1 + tech.infantryBonus
      : unit === 'armor'
        ? 1 + tech.armorBonus
        : unit === 'air'
          ? 1 + tech.airBonus
          : unit === 'navy'
            ? 1 + tech.navyBonus
            : 1 + tech.dronesBonus;
  const docMult = 1 + (DOCTRINES[c.doctrine]?.unitBonus[unit] ?? 0);
  return count * UNITS[unit].powerPerUnit * techMult * docMult * branchProfile(c, unit, custom).powerMult;
}

/** Cephede savaşan 5 birlik kolunun güç paylarını hesaplar. */
function branchSharesFromForces(c: Country, forces: Forces, includeNavy: boolean, custom?: CustomModels): Record<UnitType, number> {
  const raw: Record<UnitType, number> = {
    infantry: unitPowerFromForces(c, forces, 'infantry', custom),
    armor: unitPowerFromForces(c, forces, 'armor', custom),
    air: unitPowerFromForces(c, forces, 'air', custom),
    navy: includeNavy ? unitPowerFromForces(c, forces, 'navy', custom) : 0,
    drones: unitPowerFromForces(c, forces, 'drones', custom),
  };
  const total = Math.max(1, UNIT_TYPES.reduce((s, u) => s + raw[u], 0));
  return {
    infantry: raw.infantry / total,
    armor: raw.armor / total,
    air: raw.air / total,
    navy: raw.navy / total,
    drones: raw.drones / total,
  };
}

/** Cephede savaşan birlik dağılımına göre kayıpları kol bazında uygular. */
function applyBranchCasualties(
  c: Country,
  fightingForces: Forces,
  lostManpower: number,
  includeNavy: boolean,
  custom?: CustomModels,
): { forces: Forces; troops: number; losses: Forces; inventory: Record<ModelId, number> } {
  const losses = zeroForces();
  if (lostManpower <= 0 || c.troops <= 0) return { forces: c.forces, troops: c.troops, losses, inventory: c.inventory };
  const fightingMp = Math.max(1, manpowerTotal(fightingForces));
  const lossRatio = clamp(lostManpower / fightingMp, 0, 0.25);

  const weights: Record<UnitType, number> = {
    infantry: 1.1,
    armor: 0.9,
    air: 0.65,
    navy: includeNavy ? 0.45 : 0,
    drones: 1.05,
  };

  const forces: Forces = { ...c.forces };
  const inventory: Record<ModelId, number> = { ...c.inventory };
  for (const u of UNIT_TYPES) {
    // Ağır zırhlı modeller kolun kayıp ağırlığını düşürür (kolun kendi özellik payı)
    const armoredShare = branchProfile(c, u, custom).traitShare.armored;
    const rawLoss = (fightingForces[u] ?? 0) * lossRatio * weights[u] * (1 - 0.25 * armoredShare);
    const actualLoss = Math.min(forces[u] ?? 0, Math.max(0, rawLoss));
    losses[u] = actualLoss;
    forces[u] = Math.max(0, (forces[u] ?? 0) - actualLoss);
    if (u !== 'infantry' && actualLoss > 0) {
      for (const [id, n] of Object.entries(distributeBranchLoss(c, u, actualLoss, custom))) inventory[id] = Math.max(0, (inventory[id] ?? 0) - n);
    }
  }
  const synced = syncInventory({ ...c, forces, inventory }, custom);
  return { forces, troops: manpowerTotal(forces), losses, inventory: synced.inventory };
}

function fight(state: GameState, key: string, war: War): GameState {
  const att = state.countries[war.attacker];
  const def = state.countries[war.defender];
  if (!att || !def || !canDeployTo(state, war.attacker, war.defender)) return state;

  const isNaval = war.kind === 'naval' || !isNeighbor(state, war.attacker, war.defender);
  const coastalShared = att.coastal && def.coastal;
  const aFront = state.deployments[frontKey(war.attacker, war.defender)] ?? 0;
  const dFront = state.deployments[frontKey(war.defender, war.attacker)] ?? 0;
  const dReserve = (RESERVE_SHARE * reserve(state, war.defender)) / Math.max(1, activeWarCount(state, war.defender));

  if (aFront + dFront + dReserve <= 0) return state;

  const attFrontInfo = frontBranchForces(state, war.attacker, war.defender, aFront);
  const defFrontInfo = frontBranchForces(state, war.defender, war.attacker, dFront + dReserve);
  const attFrontForces = attFrontInfo.forces;
  const defFrontForces = defFrontInfo.forces;

  const attTech = aggregateTechEffects(att.techs);
  const defTech = aggregateTechEffects(def.techs);
  const attDoc = DOCTRINES[att.doctrine];
  const defDoc = DOCTRINES[def.doctrine];
  const attStance = STANCE_DEFS[war.attackerStance ?? 'balanced'];
  const defStance = STANCE_DEFS[war.defenderStance ?? 'defense'];

  // Elektronik harp, düşmanın Hava + SİHA etkinliğini kırar
  const attEwSuppress = clamp(attTech.electronicWarfare * (1 - defTech.cyberDefense), 0, 0.25);
  const defEwSuppress = clamp(defTech.electronicWarfare * (1 - attTech.cyberDefense), 0, 0.25);

  const custom = state.customModels;
  const aTraits = combatTraitShares(att, attFrontForces, custom);
  const dTraits = combatTraitShares(def, defFrontForces, custom);

  const aAirEff =
    (unitPowerFromForces(att, attFrontForces, 'air', custom) + unitPowerFromForces(att, attFrontForces, 'drones', custom) * 0.5) *
    quality(att) *
    (1 + 0.15 * aTraits.stealth) *
    (1 - defEwSuppress);
  const dAirEff =
    (unitPowerFromForces(def, defFrontForces, 'air', custom) + unitPowerFromForces(def, defFrontForces, 'drones', custom) * 0.5) *
    quality(def) *
    (1 + 0.15 * dTraits.stealth) *
    (1 - attEwSuppress);
  const airRatio = aAirEff + dAirEff > 0 ? aAirEff / (aAirEff + dAirEff) : 0.5;
  const airAdvantage = (airRatio - 0.5) * 2; // -1..+1

  // Deniz üstünlüğü (cepheye atanan filo + ulusal kıyı savunma desteği)
  const aNav =
    (attFrontInfo.fromGroups
      ? Math.max(unitPowerFromForces(att, attFrontForces, 'navy', custom) * quality(att), navalPower(att, custom) * 0.3)
      : navalPower(att, custom)) *
    (1 + 0.2 * aTraits.antiShip);
  const dNav =
    (defFrontInfo.fromGroups
      ? Math.max(unitPowerFromForces(def, defFrontForces, 'navy', custom) * quality(def), navalPower(def, custom) * 0.35)
      : navalPower(def, custom)) *
    (1 + 0.2 * dTraits.antiShip);
  const navalRatio = aNav + dNav > 0 ? aNav / (aNav + dNav) : att.coastal ? 0.5 : 0;
  const navalSupport = coastalShared || isNaval ? (navalRatio - 0.5) * 2 : 0;

  const aShares = branchSharesFromForces(att, attFrontForces, isNaval || coastalShared, custom);
  const dShares = branchSharesFromForces(def, defFrontForces, isNaval || coastalShared, custom);
  const counterBonus = counterAdvantage(aShares, dShares, aTraits, dTraits);
  const aSynergy = combinedArmsSynergy(aShares);
  const dSynergy = combinedArmsSynergy(dShares);
  const synergyBonus = aSynergy - dSynergy;

  const attSupply = supplyEfficiency(att, war.attackerStance ?? 'balanced', isNaval, navalRatio);
  const defSupply = supplyEfficiency(def, war.defenderStance ?? 'defense', false, 1 - navalRatio);

  const attBasePower = forcesPower(att, attFrontForces, custom);
  const defBasePower = forcesPower(def, defFrontForces, custom);

  const hasCarrier = isNaval && Object.entries(att.inventory ?? {}).some(([id, n]) => n >= 1 && modelDef(id, custom)?.traits.includes('carrier'));
  const seaAttackFactor =
    (isNaval ? (att.forces.navy >= 1 ? 0.4 + 0.85 * navalRatio : 0.15) : 1 + Math.max(0, navalSupport) * 0.12) + (hasCarrier ? 0.1 : 0);
  const seaDefenseFactor = isNaval ? 1.15 + Math.max(0, -navalSupport) * 0.25 : 1 + Math.max(0, -navalSupport) * 0.12;

  // Cephe çizgisi savunanın topraklarındaysa saldıran ilerleyen taraftır; geri itildiyse roller değişir:
  // taarruz/savunma çarpanları, o an kimin ilerlediğine göre uygulanır.
  const attAdvancing = war.control >= 0;
  const sA =
    attBasePower *
    attSupply *
    (attAdvancing ? 1 : DEFENDER_BONUS * (1 + 0.12 * aTraits.defensive)) * // cephe saldıranın topraklarına kaydıysa toprak savunması avantajı (ve savunmacı modeller) ona geçer
    (attAdvancing ? (1 + attDoc.attackBonus) * attStance.attackMult : (1 + attDoc.defenseBonus) * attStance.defenseMult) *
    (1 + aSynergy + Math.max(0, counterBonus) + Math.max(0, airAdvantage) * 0.16) *
    seaAttackFactor;

  const sD =
    defBasePower *
    defSupply *
    (attAdvancing ? DEFENDER_BONUS * (1 + 0.12 * dTraits.defensive) : 1) *
    (attAdvancing ? (1 + defDoc.defenseBonus) * defStance.defenseMult : (1 + defDoc.attackBonus) * defStance.attackMult) *
    (1 + dSynergy + Math.max(0, -counterBonus) + Math.max(0, -airAdvantage) * 0.16) *
    seaDefenseFactor;

  if (sA + sD <= 0) return state;

  const r = sA / (sA + sD);
  const [winnerFront, loser] = r >= 0.5 ? [sA, def] : [sD, att];
  const reach = clamp(winnerFront / Math.max(strength(loser, custom), 1), 0, 1) ** 2;
  const speedMult =
    r >= 0.5
      ? attDoc.advanceSpeed * attStance.speedMult * (1 + 0.1 * aTraits.mobile)
      : defDoc.advanceSpeed * defStance.speedMult * (1 + 0.1 * dTraits.mobile);
  // İlerleme güç oranının logaritmasıyla: 1,25:1 yavaş, 2:1 belirgin, 4:1 ve üstü en hızlı.
  const logRatio = sA > 0 && sD > 0 ? clamp(Math.log2(sA / sD), -MAX_LOG_RATIO, MAX_LOG_RATIO) : sA > 0 ? MAX_LOG_RATIO : -MAX_LOG_RATIO;
  const dailyDelta = CONTROL_RATE * logRatio * reach * speedMult;

  // Kayıplar çatışma genişliğine (küçük tarafın cephesi) ve karşı tarafın güç payına bağlıdır:
  // büyük ordu, sırf kalabalık olduğu için daha çok kayıp vermez (Lanchester'a yakın).
  const attAttrition = 1 + (1 - attSupply) * 0.85;
  const defAttrition = 1 + (1 - defSupply) * 0.85;
  const engaged = Math.min(aFront, dFront + dReserve);
  const lossA = Math.min(aFront, 2 * CASUALTY_RATE * engaged * (1 - r) * attDoc.casualtyFactor * attStance.casualtyMult * attAttrition);
  const lossD = Math.min(dFront + dReserve, 2 * CASUALTY_RATE * engaged * r * defDoc.casualtyFactor * defStance.casualtyMult * defAttrition);

  const fromFront = Math.min(dFront, lossD);
  const deployments = { ...state.deployments };
  const setFront = (fKey: string, value: number) => (value > 0 ? (deployments[fKey] = value) : delete deployments[fKey]);
  if (aFront > 0) setFront(frontKey(war.attacker, war.defender), aFront - lossA);
  if (dFront > 0) setFront(frontKey(war.defender, war.attacker), dFront - fromFront);

  const nextAttForces = applyBranchCasualties(att, attFrontForces, lossA, isNaval || coastalShared, custom);
  const nextDefForces = applyBranchCasualties(def, defFrontForces, lossD, isNaval || coastalShared, custom);

  const lastBreakdown: CombatBreakdown = {
    attackerPower: sA,
    defenderPower: sD,
    airAdvantage,
    counterBonus,
    synergyBonus,
    navalSupport,
    attackerSupply: attSupply,
    defenderSupply: defSupply,
    dailyDelta,
    attackerLoss: lossA,
    defenderLoss: lossD,
    attackerBranches: attFrontForces,
    defenderBranches: defFrontForces,
  };

  let next: GameState = {
    ...state,
    deployments,
    countries: {
      ...state.countries,
      [war.attacker]: { ...att, forces: nextAttForces.forces, troops: nextAttForces.troops, inventory: nextAttForces.inventory },
      [war.defender]: { ...def, forces: nextDefForces.forces, troops: nextDefForces.troops, inventory: nextDefForces.inventory },
    },
    wars: {
      ...state.wars,
      [key]: {
        ...war,
        control: clamp(war.control + dailyDelta, -100, 100),
        attackerCasualties: (war.attackerCasualties ?? 0) + lossA,
        defenderCasualties: (war.defenderCasualties ?? 0) + lossD,
        lastBreakdown,
      },
    },
  };

  next = applyCasualtiesToGroups(next, war.attacker, war.defender, nextAttForces.losses);
  next = applyCasualtiesToGroups(next, war.defender, war.attacker, nextDefForces.losses);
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
  const gainedCoastal = winner.coastal || loser.coastal;
  const mergedTechs = [...new Set([...winner.techs, ...loser.techs.filter((t) => !winner.techs.includes(t)).slice(0, 1)])];
  countries[conqueror] = {
    ...winner,
    population: winner.population + loser.population,
    gdp: winner.gdp + ANNEX_GDP_SHARE * loser.gdp,
    treasury: winner.treasury + loser.treasury,
    debt: winner.debt + loser.debt,
    coastal: gainedCoastal,
    techs: mergedTechs,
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

  let next: GameState = {
    ...state,
    countries,
    treaties: without(state.treaties),
    sanctions: without(state.sanctions),
    deployments: without(state.deployments),
    relations: without(state.relations),
    history: without(state.history),
    cooldowns: { ...without(state.cooldowns), [conquestKey(conqueror)]: state.day + CONQUEST_REST_DAYS },
    activeEvents: state.activeEvents.filter((e) => e.countryId !== victim),
    recentEvents: state.recentEvents.filter((e) => e.countryId !== victim),
    pendingDecision: state.pendingDecision && (state.pendingDecision.countryId === victim || state.pendingDecision.otherId === victim) ? null : state.pendingDecision,
    wars: Object.fromEntries(Object.entries(state.wars).filter(([, w]) => w.attacker !== victim && w.defender !== victim)),
    recruitment: state.recruitment.filter((r) => r.countryId !== victim),
    armyGroups: (state.armyGroups ?? []).filter((g) => g.ownerId !== victim),
    neighbors,
    annexed,
  };
  next = endAllyWars(next, conqueror, victim);
  next = recallInvalidGroups(next);
  const text =
    victim === state.playerId
      ? `Ülken ${winner.name} tarafından ilhak edildi`
      : conqueror === state.playerId
        ? `${loser.name} ülkesini ilhak ettin`
        : `${winner.name}, ${loser.name} ülkesini ilhak etti`;
  return appendLog(next, [{ day: state.day, countryId: conqueror, text }]);
}
