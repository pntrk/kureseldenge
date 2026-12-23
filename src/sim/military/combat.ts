import { mergedBooks } from './armyBudget';
import { buildDiplomacyIndex, diplomaticIntelBonus, diplomaticSupplyBonus } from '../diplomacy/effects';
import { appendLog } from '../log';
import { isArmed } from '../nuclear/shield';
import { checkRedLine, resolveStandoff } from '../nuclear/standoff';
import { aggregateTechEffects, mergeTechs } from '../tech/engine';
import {
  clamp,
  UNIT_TYPES,
  type CombatBreakdown,
  type Country,
  type Forces,
  type FrontStance,
  type GameState,
  type ModelId,
  type PeaceOptionId,
  type TraitId,
  type UnitType,
  type War,
} from '../types';
import { withoutBlocMember } from '../diplomacy/actions';
import { canDeployTo, deployedTotal, frontKey, isNeighbor, navalPower, quality, reserve, strength } from './forces';
import { handOverParts, mergedParts } from './parts';
import { branchMult, branchProfile, combatTraitShares, distributeBranchLoss, modelDef, syncInventory, type CustomModels } from './models';
import { applyCasualtiesToGroups, forcesPower, frontBranchForces, recallInvalidGroups, zeroForces } from './groups';
import {
  addThreat,
  applyPeaceSettlement,
  createOccupation,
  estimateWarThreat,
  fuelSupplyFactor,
  TERRAIN_DEFS,
  warExhaustionCombatMult,
} from './strategy';
import { DOCTRINES, manpowerTotal, STANCE_DEFS, UNITS } from './units';
import { CONQUEST_REST_DAYS, conquestKey, endAllyWars, warKey, warsOf } from './war';
import { mergeTrade } from '../trade/network';
import { copyTable } from '../table';

const DEFENDER_BONUS = 1.1; // çatışma hangi tarafın topraklarındaysa o tarafa
const RESERVE_SHARE = 0.25;
const CONTROL_RATE = 0.28; // arazi ve derinlik faktörleriyle gerçekçi cephe temposu
const MAX_LOG_RATIO = 2; // 4:1 üstü fark hızı artırmaz
const CASUALTY_RATE = 0.0022;
const ANNEX_INITIAL_GDP_SHARE = 0.25; // ilhakta hemen %25 GSYİH; kalan %55 entegrasyon/uyumla açılır

/** Konuşlandırmalar toplamı personel eşdeğerini aşarsa orantılı küçültür. */
function fitDeployments(state: GameState, id: string): GameState {
  const troops = state.countries[id]?.troops ?? 0;
  const total = deployedTotal(state, id);
  if (total <= troops) return state;
  const factor = total > 0 ? troops / total : 0;
  const deployments = copyTable(state.deployments);
  for (const key of Object.keys(deployments)) {
    if (!key.startsWith(`${id}>`)) continue;
    const value = Math.min(troops, deployments[key] * factor);
    if (value > 0) deployments[key] = value;
    else delete deployments[key];
  }
  return { ...state, deployments };
}

function activeWarCount(state: GameState, id: string): number {
  let n = 0;
  for (const k in state.wars) {
    const w = state.wars[k];
    if ((w.attacker === id || w.defender === id) && canDeployTo(state, w.attacker, w.defender)) n++;
  }
  return n;
}

/**
 * Cephe lojistik ve tedarik yeterliliği (0.35..1.0):
 * Altyapı + savunma bütçesi + Sanayi teknolojisi + doktrin + yakıt/enerji ikmali + (denizaşırıysa deniz üstünlüğü).
 */
function supplyEfficiency(
  c: Country,
  stance: FrontStance,
  isNaval: boolean,
  navalRatio: number,
  fuelFactor: number,
  terrainSupplyDrag = 0,
  diplomaticSupply = 0,
): number {
  const tech = aggregateTechEffects(c.techs);
  const doc = DOCTRINES[c.doctrine];
  const st = STANCE_DEFS[stance];
  const budgetBase = 0.68 + c.spending.infrastructure * 3.5 + c.spending.military * 2.4 + tech.supplyBonus + diplomaticSupply - terrainSupplyDrag;
  const base = budgetBase * doc.supplyFactor * st.supplyMult * (0.45 + 0.55 * fuelFactor);
  if (!isNaval) return clamp(base, 0.38, 1.0);
  const seaBridge = 0.35 + 0.65 * navalRatio;
  return clamp(base * seaBridge, 0.35, 1.0);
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
  return count * UNITS[unit].powerPerUnit * techMult * docMult * branchMult(c, unit, custom);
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

/** Günün savaşlarının ortak kullandığı kopyalar: her savaşta 211 ülkelik tabloyu yeniden kopyalamamak için. */
interface DayTables {
  countries: GameState['countries'] | null;
  deployments: GameState['deployments'] | null;
}

function fight(state: GameState, key: string, war: War, day: DayTables): GameState {
  const att = state.countries[war.attacker];
  const def = state.countries[war.defender];
  if (!att || !def || !canDeployTo(state, war.attacker, war.defender)) return state;

  const held = state.nuclear ? checkRedLine(state, war, (s, winner, enemy) => settlePeace(s, winner, enemy, 'whitePeace').state) : null;
  if (held) return held;

  // Oyuncunun %100 zafer kazandığı cephede Barış Masası kararını bekle (otomatik zorunlu ilhak yok)
  if ((war.control >= 100 && war.attacker === state.playerId) || (war.control <= -100 && war.defender === state.playerId)) {
    return state;
  }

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

  // Cephe çizgisi hangi ülkenin topraklarındaysa arazi savunması ve ikmal hattı baskısı ona göre işler
  const attAdvancing = war.control >= 0;
  const soilCountry = attAdvancing ? def : att;
  const soilTerrain = TERRAIN_DEFS[soilCountry.terrain ?? 'plains'];
  const depthFactor = Math.abs(war.control) / 100; // düşman içine ilerledikçe ikmal hattı uzar

  const dipIndex = buildDiplomacyIndex(state);
  const attDipSupply = diplomaticSupplyBonus(state, war.attacker, dipIndex);
  const defDipSupply = diplomaticSupplyBonus(state, war.defender, dipIndex);
  const attDipIntel = diplomaticIntelBonus(state, war.attacker, dipIndex);
  const defDipIntel = diplomaticIntelBonus(state, war.defender, dipIndex);

  const attFuel = fuelSupplyFactor(state, war.attacker, attFrontForces);
  const defFuel = fuelSupplyFactor(state, war.defender, defFrontForces);
  const attSupply = supplyEfficiency(
    att,
    war.attackerStance ?? 'balanced',
    isNaval,
    navalRatio,
    attFuel,
    attAdvancing ? soilTerrain.supplyDrag * (0.5 + 0.5 * depthFactor) : 0,
    attDipSupply,
  );
  const defSupply = supplyEfficiency(
    def,
    war.defenderStance ?? 'defense',
    false,
    1 - navalRatio,
    defFuel,
    !attAdvancing ? soilTerrain.supplyDrag * (0.5 + 0.5 * depthFactor) : 0,
    defDipSupply,
  );

  const attWeMult = warExhaustionCombatMult(att);
  const defWeMult = warExhaustionCombatMult(def);

  const attBasePower = forcesPower(att, attFrontForces, custom);
  const defBasePower = forcesPower(def, defFrontForces, custom);

  const hasCarrier = isNaval && Object.entries(att.inventory ?? {}).some(([id, n]) => n >= 1 && modelDef(id, custom)?.traits.includes('carrier'));
  const seaAttackFactor =
    (isNaval ? (att.forces.navy >= 1 ? 0.4 + 0.85 * navalRatio : 0.15) : 1 + Math.max(0, navalSupport) * 0.12) + (hasCarrier ? 0.1 : 0);
  const seaDefenseFactor = isNaval ? 1.15 + Math.max(0, -navalSupport) * 0.25 : 1 + Math.max(0, -navalSupport) * 0.12;

  // Vatan savunması + arazi çarpanı (açık ova baz 1.1x; dağlık/ada/şehir güçlü savunma)
  const homeDefenseMult = DEFENDER_BONUS * (1 + soilTerrain.defenseBonus);

  const sA =
    attBasePower *
    attSupply *
    attWeMult *
    (1 + attDipIntel) *
    (attAdvancing ? 1 : homeDefenseMult * (1 + 0.12 * aTraits.defensive)) *
    (attAdvancing ? (1 + attDoc.attackBonus) * attStance.attackMult : (1 + attDoc.defenseBonus) * attStance.defenseMult) *
    (1 + aSynergy + Math.max(0, counterBonus) + Math.max(0, airAdvantage) * 0.16) *
    seaAttackFactor;

  const sD =
    defBasePower *
    defSupply *
    defWeMult *
    (1 + defDipIntel) *
    (attAdvancing ? homeDefenseMult * (1 + 0.12 * dTraits.defensive) : 1) *
    (attAdvancing ? (1 + defDoc.defenseBonus) * defStance.defenseMult : (1 + defDoc.attackBonus) * defStance.attackMult) *
    (1 + dSynergy + Math.max(0, -counterBonus) + Math.max(0, -airAdvantage) * 0.16) *
    seaDefenseFactor;

  if (sA + sD <= 0) return state;

  const r = sA / (sA + sD);
  const [winnerFront, loser] = r >= 0.5 ? [sA, def] : [sD, att];
  const reach = clamp(winnerFront / Math.max(strength(loser, custom), 1), 0, 1) ** 2;
  const speedMult =
    (r >= 0.5
      ? attDoc.advanceSpeed * attStance.speedMult * (1 + 0.1 * aTraits.mobile)
      : defDoc.advanceSpeed * defStance.speedMult * (1 + 0.1 * dTraits.mobile)) *
    soilTerrain.advanceResistance;
  // İlerleme güç oranının logaritmasıyla: 1,25:1 yavaş, 2:1 belirgin, 4:1 ve üstü en hızlı.
  const logRatio = sA > 0 && sD > 0 ? clamp(Math.log2(sA / sD), -MAX_LOG_RATIO, MAX_LOG_RATIO) : sA > 0 ? MAX_LOG_RATIO : -MAX_LOG_RATIO;
  const dailyDelta = CONTROL_RATE * logRatio * reach * speedMult * (war.trenches ?? 1);

  // Kayıplar çatışma genişliğine (küçük tarafın cephesi) ve karşı tarafın güç payına bağlıdır.
  const attAttrition = 1 + (1 - attSupply) * 0.85;
  const defAttrition = 1 + (1 - defSupply) * 0.85;
  const engaged = Math.min(aFront, dFront + dReserve);
  const lossA = Math.min(aFront, 2 * CASUALTY_RATE * engaged * (1 - r) * attDoc.casualtyFactor * attStance.casualtyMult * attAttrition);
  const lossD = Math.min(dFront + dReserve, 2 * CASUALTY_RATE * engaged * r * defDoc.casualtyFactor * defStance.casualtyMult * defAttrition);

  const fromFront = Math.min(dFront, lossD);
  // Tablo bugün bu adımda kopyalandıysa üstüne yazılır; değilse (ilk savaş ya da ilhak sonrası) kopyalanır
  const deployments = state.deployments === day.deployments ? day.deployments : (day.deployments = copyTable(state.deployments));
  const countries = state.countries === day.countries ? day.countries : (day.countries = copyTable(state.countries));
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
    attackerFuel: attFuel,
    defenderFuel: defFuel,
    terrainBonus: soilTerrain.defenseBonus,
    attackerExhaustion: att.warExhaustion ?? 0,
    defenderExhaustion: def.warExhaustion ?? 0,
    dailyDelta,
    attackerLoss: lossA,
    defenderLoss: lossD,
    attackerBranches: attFrontForces,
    defenderBranches: defFrontForces,
  };

  countries[war.attacker] = { ...att, forces: nextAttForces.forces, troops: nextAttForces.troops, inventory: nextAttForces.inventory };
  countries[war.defender] = { ...def, forces: nextDefForces.forces, troops: nextDefForces.troops, inventory: nextDefForces.inventory };
  let next: GameState = {
    ...state,
    deployments,
    countries,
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

  if (next.armyGroups && next.armyGroups.length > 0) {
    if (war.attacker === next.playerId) next = applyCasualtiesToGroups(next, war.attacker, war.defender, nextAttForces.losses);
    if (war.defender === next.playerId) next = applyCasualtiesToGroups(next, war.defender, war.attacker, nextDefForces.losses);
  }
  next = fitDeployments(fitDeployments(next, war.attacker), war.defender);
  const control = next.wars[key].control;
  if (control >= 100) {
    // Oyuncu kazandıysa kendiliğinden sonuç yerine Barış Masası kararını açmasına izin ver
    if (war.attacker === next.playerId) return next;
    return concludeVictory(next, war.attacker, war.defender);
  }
  if (control <= -100) {
    if (war.defender === next.playerId) return next;
    return concludeVictory(next, war.defender, war.attacker);
  }
  return next;
}

const SWALLOW_SHARE = 0.4; // galibin GSYİH'sine oranı bundan büyük ülke ilhak edilemez, uydu olur
const MENACE = 40; // tehdidi buna varan yenilen silahsızlandırılır

/** Yapay zekânın tam zaferden sonra isteyeceği barış: yalnız boyun eğdirmek isteyen ilhak eder ya da uydu yapar. */
export function victoryAim(state: GameState, winner: string, loser: string): PeaceOptionId {
  if (!state.ambitions) return 'annex';
  const a = state.ambitions.active[winner];
  const { gdp, threat } = state.countries[loser];
  if (a?.kind === 'dominate' && a.target === loser) return loser === state.playerId || gdp <= SWALLOW_SHARE * state.countries[winner].gdp ? 'annex' : 'vassal';
  const aggressor = state.wars[warKey(winner, loser)]?.attacker === loser;
  return aggressor || (threat ?? 0) >= MENACE ? 'demilitarize' : 'reparations';
}

function concludeVictory(state: GameState, winner: string, loser: string): GameState {
  const settled = settlePeace(state, winner, loser, victoryAim(state, winner, loser));
  if (settled.ok) return settled.state;
  return isArmed(state, loser) ? settlePeace(state, winner, loser, 'whitePeace').state : annex(state, winner, loser); // silahlı ülke haritadan silinmez
}

/** Tüm savaşlar için bir günlük çatışma; cephe ±100'e ulaşırsa yapay zekâ barışı kendi hedefine göre dikte eder. */
export function resolveCombat(state: GameState): GameState {
  let next = state;
  const day: DayTables = { countries: null, deployments: null };
  for (const key of Object.keys(state.wars).sort()) {
    const war = next.wars[key];
    if (war) next = fight(next, key, war, day);
  }
  return next;
}

const involves = (key: string, id: string) => key.includes(id) && key.split(/[:|>]/).includes(id);
const unique = (ids: string[]) => [...new Set(ids)].sort();

export function annex(state: GameState, conqueror: string, victim: string): GameState {
  const winner = state.countries[conqueror];
  const loser = state.countries[victim];
  if (!winner || !loser || conqueror === victim) return state;

  const est = estimateWarThreat(state, conqueror, victim);
  const countries = copyTable(state.countries);
  delete countries[victim];
  // Kurbanın uydu devletleri özgürleşir
  for (const [cid, c] of Object.entries(countries)) {
    if (c.overlordId === victim) countries[cid] = { ...c, overlordId: null };
  }

  const gainedCoastal = winner.coastal || loser.coastal;
  const mergedTechs = mergeTechs(winner.techs, loser.techs);
  // İlhakta GSYİH'nin hemen yalnızca %25'i gelir; kalan %55 işgal uyumuyla kademeli açılır
  countries[conqueror] = {
    ...winner,
    overlordId: winner.overlordId === victim ? null : winner.overlordId,
    population: winner.population + loser.population,
    gdp: winner.gdp + ANNEX_INITIAL_GDP_SHARE * loser.gdp,
    treasury: winner.treasury + loser.treasury * 0.5,
    debt: winner.debt + loser.debt * 0.6,
    coastal: gainedCoastal,
    techs: mergedTechs,
    partBase: mergedParts(winner, loser),
    army: mergedBooks(winner, winner.population + loser.population, winner.gdp + ANNEX_INITIAL_GDP_SHARE * loser.gdp),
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

  // İşgal kayıtları: yeni ilhak edilen bölge + kurbanın elindeki eski işgaller kazananın kontrolüne geçer
  const occupations = { ...(state.occupations ?? {}) };
  for (const [regId, occ] of Object.entries(occupations)) {
    if (occ.ownerId === victim) {
      occupations[regId] = { ...occ, ownerId: conqueror, resistance: clamp(occ.resistance + 15, 0, 100) };
    }
  }
  occupations[victim] = createOccupation(victim, loser.name, conqueror, state.day, loser.gdp, loser.population);

  const coalitions = { ...(state.coalitions ?? {}) };
  delete coalitions[victim];
  for (const [tid, col] of Object.entries(coalitions)) {
    coalitions[tid] = { ...col, members: col.members.filter((m) => m !== victim) };
  }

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
    recruitment: handOverParts(state.recruitment.filter((r) => r.countryId !== victim), victim, conqueror),
    armyGroups: (state.armyGroups ?? []).filter((g) => g.ownerId !== victim),
    reparations: (state.reparations ?? []).filter((r) => r.payer !== victim && r.receiver !== victim),
    truces: without(state.truces ?? {}),
    guarantees: without(state.guarantees ?? {}),
    secondarySanctions: without(state.secondarySanctions ?? {}),
    blocs: withoutBlocMember(state.blocs, victim),
    occupations,
    coalitions,
    neighbors,
    annexed,
    ...(state.trade ? { trade: mergeTrade(state, state.trade, conqueror, victim) } : {}),
    ...(state.ambitions ? { ambitions: { active: without(state.ambitions.active), rest: without(state.ambitions.rest) } } : {}),
    ...(state.nuclear ? { nuclear: { ...state.nuclear, arms: without(state.nuclear.arms), programs: without(state.nuclear.programs), strikes: without(state.nuclear.strikes) } } : {}),
  };
  next = addThreat(next, conqueror, est.annexThreat, true);
  // Kurbana saldıran herkesin, kurbanın müttefikleriyle süren yan savaşları da biter
  const attackers = new Set(Object.values(next.wars).filter((w) => w.allyOf === victim).map((w) => w.attacker));
  for (const attacker of attackers) next = endAllyWars(next, attacker, victim);
  next = recallInvalidGroups(next);
  const text =
    victim === state.playerId
      ? `Ülken ${winner.name} tarafından ilhak edildi`
      : conqueror === state.playerId
        ? `${loser.name} ülkesini ilhak ettin (tehdit +${est.annexThreat}, işgal direnişi ve garnizon yükü başladı)`
        : `${winner.name}, ${loser.name} ülkesini ilhak etti`;
  return appendLog(next, [{ day: state.day, countryId: conqueror, text }]);
}

/** Barış Masasından seçilen barış seçeneğini uygular (Tam İlhak dahil). */
export function settlePeace(
  state: GameState,
  winnerId: string,
  enemyId: string,
  option: PeaceOptionId,
): { state: GameState; ok: boolean; message: string } {
  const settled = applyPeaceSettlement(state, winnerId, enemyId, option, annex, endAllyWars, recallInvalidGroups);
  // silahsızlandırılanın ordu grupları yeni mevcuda sığar
  return settled.ok && option === 'demilitarize' ? { ...settled, state: applyCasualtiesToGroups(settled.state, enemyId, '', zeroForces()) } : settled;
}

/** Oyuncunun kırmızı çizgi kararı: durursa tazminatla barış, direnirse savaş sürer ya da felaket olur. */
export function respondToStandoff(state: GameState, press: boolean): GameState {
  return resolveStandoff(state, press, (s, enemy, option) => settlePeace(s, s.playerId!, enemy, option).state);
}
