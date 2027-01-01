import { resistance, WILL_GATE, willOf, willSide } from './will';
import { frontContext, type FrontContext, PINCER_MULT } from './aim';
import { CUT_AIR } from '../squeeze';
import type { ClassId } from '../types';
import { bestFocus, classesOf, classPowers, classShare, hitRates, matchEdge, underFlak, volley } from './arsenal';
import { payCombatMult } from '../output';
import { mergedBooks } from './armyBudget';
import { courseOf, PLANT_SUPPLY, plantsOf } from '../course';
import { skillOf } from './levels';
import { buildDiplomacyIndex, diplomaticIntelBonus, diplomaticSupplyBonus } from '../diplomacy/effects';
import { appendLog, publicText } from '../log';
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
  type Spoils,
  type SpoilsMode,
  type TraitId,
  type UnitType,
  type War,
} from '../types';
import { withoutBlocMember } from '../diplomacy/actions';
import { marchRoute } from './route';
import { setJoint } from './joint';
import { apportion, baseOf, contributions, managerOf, zonePool } from './spoils';
import { canDeployTo, deployedTotal, frontKey, navalPower, quality, reserve, strength } from './forces';
import { handOverParts, mergedParts } from './parts';
import { branchMult, branchProfile, combatTraitShares, distributeBranchLoss, modelDef, syncInventory, type CustomModels } from './models';
import { sustain, WEAR } from './wear';
import { applyCasualtiesToGroups, forcesPower, frontBranchForces, frontWear, recallInvalidGroups, zeroForces } from './groups';
import {
  addThreat,
  applyPeaceSettlement,
  createOccupation,
  estimateWarThreat,
  fuelSupplyFactor,
  TERRAIN_DEFS,
  warExhaustionCombatMult,
} from './strategy';
import { recoil, ROUND_DAYS, orderAdvance, lockOrders, ORDERS, raidStock } from './orders';
import { DOCTRINES, manpowerTotal, STANCE_DEFS, UNITS } from './units';
import { CONQUEST_REST_DAYS, conquestKey, endAllyWars, pactBound, signPeace, warKey, warsOf } from './war';
import { mergeTrade } from '../trade/network';
import { copyTable } from '../table';
import { isHuman } from '../seats';
import { depotSupplyMitigation, siteDamage } from '../sru/facilities';
import { strikeCombatMult } from '../sru/strikes';
import { ammoCombatFactor, fuelReserveFactor } from '../sru/logistics';
import { tx } from '../../i18n';

const DEFENDER_BONUS = 1.1; // çatışma hangi tarafın topraklarındaysa o tarafa
const RESERVE_SHARE = 0.25;
const CONTROL_RATE = 0.9; // arazi ve derinlik faktörleriyle gerçekçi cephe temposu
const MAX_LOG_RATIO = 2; // 4:1 üstü fark hızı artırmaz
const CASUALTY_RATE = 0.0045;
const PARTISAN = 0.02 / 24; // bütünü işgal edilen kararlı bir ülkede direniş, işgalci cephenin günde yüzde ikisini eritir
const ANNEX_INITIAL_GDP_SHARE = 0.25; // ilhakta hemen %25 GSYİH; kalan %55 entegrasyon/uyumla açılır

/** Konuşlandırmalar toplamı personel eşdeğerini aşarsa orantılı küçültür. */
export function fitDeployments(state: GameState, id: string): GameState {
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
  const budgetBase = 0.68 + c.spending.infrastructure * 3.5 + c.spending.military * 2.4 + tech.supplyBonus + diplomaticSupply + PLANT_SUPPLY * plantsOf(c, 'supplyDepot') - terrainSupplyDrag;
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

const scale = (p: Record<UnitType, number>, n: number): Record<UnitType, number> => ({ infantry: p.infantry * n, armor: p.armor * n, air: p.air * n, navy: p.navy * n, drones: p.drones * n });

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
  rates: Record<ClassId, number>,
  custom?: CustomModels,
): { forces: Forces; troops: number; losses: Forces; inventory: Record<ModelId, number>; kit: Country['kit']; hits: Partial<Record<ClassId, number>> } {
  const losses = zeroForces();
  if (lostManpower <= 0 || c.troops <= 0) return { forces: c.forces, troops: c.troops, losses, inventory: c.inventory, kit: c.kit, hits: {} };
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
  const hits: Partial<Record<ClassId, number>> = {};
  let kit = c.kit;
  for (const u of UNIT_TYPES) {
    // Ağır zırhlı modeller kolun kayıp ağırlığını düşürür (kolun kendi özellik payı)
    const armoredShare = branchProfile(c, u, custom).traitShare.armored;
    // Her sınıf üstüne düşen ateş kadar kaybeder; kolun kaybı sınıflarının toplamıdır
    const L = classesOf(u), base = (fightingForces[u] ?? 0) * lossRatio * weights[u] * (1 - 0.25 * armoredShare), have = forces[u] ?? 0;
    const want = L.map((k) => Math.min(have * classShare(c, k), Math.max(0, base * classShare(c, k) * rates[k])));
    const actualLoss = Math.min(have, want.reduce((a, b) => a + b, 0));
    L.forEach((k, n) => { hits[k] = want[n]; });
    if (L.length > 1 && actualLoss > 0 && have > actualLoss) { kit = { ...kit }; L.forEach((k, n) => { kit![k] = Math.max(0, have * classShare(c, k) - want[n]) / (have - actualLoss); }); }
    losses[u] = actualLoss;
    forces[u] = Math.max(0, (forces[u] ?? 0) - actualLoss);
    if (u !== 'infantry' && actualLoss > 0) {
      for (const [id, n] of Object.entries(distributeBranchLoss(c, u, actualLoss, custom))) inventory[id] = Math.max(0, (inventory[id] ?? 0) - n);
    }
  }
  const synced = syncInventory({ ...c, forces, inventory }, custom);
  return { forces, troops: manpowerTotal(forces), losses, inventory: synced.inventory, kit, hits };
}

/** Günün savaşlarının ortak kullandığı kopyalar: her savaşta 211 ülkelik tabloyu yeniden kopyalamamak için. */
interface DayTables {
  countries: GameState['countries'] | null;
  deployments: GameState['deployments'] | null;
}

function fight(state: GameState, key: string, war: War, day: DayTables, { pinned, held: taken }: FrontContext): GameState {
  // Oyuncunun önündeki ordu çöktüyse çatışma da emir karşılaşması da biter: sıra barış masasındadır
  if ((war.control >= 100 && isHuman(state, war.attacker)) || (war.control <= -100 && isHuman(state, war.defender))) return state;
  const locked = lockOrders(state, key, war);
  if (locked !== war) {
    war = locked;
    state = raidStock({ ...state, wars: { ...state.wars, [key]: war } }, war);
  }
  const round = war.round!;
  const att = state.countries[war.attacker];
  const def = state.countries[war.defender];
  if (!att || !def || !canDeployTo(state, war.attacker, war.defender)) return state;

  const held = state.nuclear ? checkRedLine(state, war, (s, winner, enemy) => settlePeace(s, winner, enemy, 'whitePeace').state) : null;
  if (held) return held;

  // Oyuncunun %100 zafer kazandığı cephede Barış Masası kararını bekle (otomatik zorunlu ilhak yok)
  if ((war.control >= 100 && isHuman(state, war.attacker)) || (war.control <= -100 && isHuman(state, war.defender))) {
    return state;
  }

  const isNaval = !marchRoute(state, war.attacker, war.defender); // geçiş izni alınınca ya da bitince cephenin türü de değişir
  if (isNaval !== (war.kind === 'naval')) { war = { ...war, kind: isNaval ? 'naval' : 'land' }; state = { ...state, wars: { ...state.wars, [key]: war } }; }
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
  const attOrder = ORDERS[round.a];
  const defOrder = ORDERS[round.d];

  // Elektronik harp, düşmanın Hava + SİHA etkinliğini kırar
  const attEwSuppress = clamp(attTech.electronicWarfare * (1 - defTech.cyberDefense), 0, 0.25);
  const defEwSuppress = clamp(defTech.electronicWarfare * (1 - attTech.cyberDefense), 0, 0.25);

  const custom = state.customModels;
  const aTraits = combatTraitShares(att, attFrontForces, custom);
  const dTraits = combatTraitShares(def, defFrontForces, custom);

  const aShares = branchSharesFromForces(att, attFrontForces, isNaval || coastalShared, custom);
  const dShares = branchSharesFromForces(def, defFrontForces, isNaval || coastalShared, custom);
  const aTotal = forcesPower(att, attFrontForces, custom), dTotal = forcesPower(def, defFrontForces, custom);
  const aClass = classPowers(att, scale(aShares, aTotal)), dClass = classPowers(def, scale(dShares, dTotal));

  const aAirEff =
    (unitPowerFromForces(att, attFrontForces, 'air', custom) + unitPowerFromForces(att, attFrontForces, 'drones', custom) * 0.5) *
    quality(att) *
    (1 + 0.15 * aTraits.stealth) *
    (1 - defEwSuppress) *
    (att.squeeze?.kinds.includes('cyber') ? 1 - CUT_AIR : 1) *
    (1 - 0.6 * siteDamage(state, war.attacker, 'airbase'));
  const dAirEff =
    (unitPowerFromForces(def, defFrontForces, 'air', custom) + unitPowerFromForces(def, defFrontForces, 'drones', custom) * 0.5) *
    quality(def) *
    (1 + 0.15 * dTraits.stealth) *
    (1 - attEwSuppress) *
    (def.squeeze?.kinds.includes('cyber') ? 1 - CUT_AIR : 1) *
    (1 - 0.6 * siteDamage(state, war.defender, 'airbase'));
  // Uçaksavar karşı tarafın hava gücünü kırar
  const aAir = aAirEff * underFlak(aClass.fighter + aClass.helicopter + aClass.drone, dClass.airDefense * (1 + 0.5 * dTraits.antiAir)), dAir = dAirEff * underFlak(dClass.fighter + dClass.helicopter + dClass.drone, aClass.airDefense * (1 + 0.5 * aTraits.antiAir));
  const airRatio = aAir + dAir > 0 ? aAir / (aAir + dAir) : 0.5;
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

  // Envanter karşılaşması: kim kimi ne kadar vuruyor
  const aFire = volley(aClass, dClass, war.focus?.a ?? bestFocus(aClass, dClass), aTraits, dTraits), dFire = volley(dClass, aClass, war.focus?.d ?? bestFocus(dClass, aClass), dTraits, aTraits);
  const counterBonus = matchEdge(aFire, dFire);
  const aSynergy = combinedArmsSynergy(aShares);
  const dSynergy = combinedArmsSynergy(dShares);
  const synergyBonus = aSynergy - dSynergy;

  // Cephe çizgisi hangi ülkenin topraklarındaysa arazi savunması, ikmal uzaması ve mevzi tahkimatı ona göre işler
  const attAdvancing = war.control >= 0;
  const soilCountry = attAdvancing ? def : att;
  const soilTerrain = TERRAIN_DEFS[soilCountry.terrain ?? 'plains'];
  const depthFactor = Math.abs(war.control) / 100; // düşman içine ilerledikçe ikmal hattı uzar

  // Derin ilerleyişte ikmal hattı uzar; altyapı bütçesi, ikmal depoları ve lojistik teknolojileri bunu hafifletir
  const advCountry = attAdvancing ? att : def;
  const advTech = attAdvancing ? attTech : defTech;
  const advDepotMit = depotSupplyMitigation(state, advCountry.id);
  const logisticsMitigation = clamp(advCountry.spending.infrastructure * 3.5 + advTech.supplyBonus * 1.4 + advDepotMit, 0, 0.72);
  const supplyStretch = depthFactor > 0.35 ? clamp((depthFactor - 0.35) * 0.28 * (1 - logisticsMitigation), 0, 0.18) : 0;

  const dipIndex = buildDiplomacyIndex(state);
  const attDipSupply = diplomaticSupplyBonus(state, war.attacker, dipIndex);
  const defDipSupply = diplomaticSupplyBonus(state, war.defender, dipIndex);
  const attDipIntel = diplomaticIntelBonus(state, war.attacker, dipIndex);
  const defDipIntel = diplomaticIntelBonus(state, war.defender, dipIndex);

  const attFuel = clamp(fuelSupplyFactor(state, war.attacker, attFrontForces) * 0.55 + fuelReserveFactor(state, war.attacker) * 0.45, 0.42, 1);
  const defFuel = clamp(fuelSupplyFactor(state, war.defender, defFrontForces) * 0.55 + fuelReserveFactor(state, war.defender) * 0.45, 0.42, 1);
  const attAmmo = ammoCombatFactor(state, war.attacker);
  const defAmmo = ammoCombatFactor(state, war.defender);
  const attSupply = clamp(
    supplyEfficiency(
      att,
      war.attackerStance ?? 'balanced',
      isNaval,
      navalRatio,
      attFuel,
      attAdvancing ? soilTerrain.supplyDrag * (0.5 + 0.5 * depthFactor) + supplyStretch : 0,
      attDipSupply,
    ) * (0.35 + 0.65 * attAmmo),
    0.32,
    1.0,
  );
  const defSupply = clamp(
    supplyEfficiency(
      def,
      war.defenderStance ?? 'defense',
      false,
      1 - navalRatio,
      defFuel,
      !attAdvancing ? soilTerrain.supplyDrag * (0.5 + 0.5 * depthFactor) + supplyStretch : 0,
      defDipSupply,
    ) * (0.35 + 0.65 * defAmmo),
    0.32,
    1.0,
  );

  const attWeMult = warExhaustionCombatMult(att) * (1 - frontWear(state, war.attacker, war.defender));
  const defWeMult = warExhaustionCombatMult(def) * (1 - frontWear(state, war.defender, war.attacker));

  const attBasePower = forcesPower(att, attFrontForces, custom);
  const defBasePower = forcesPower(def, defFrontForces, custom);

  const hasCarrier = isNaval && Object.entries(att.inventory ?? {}).some(([id, n]) => n >= 1 && modelDef(id, custom)?.traits.includes('carrier'));
  const seaAttackFactor =
    (isNaval ? (att.forces.navy >= 1 ? 0.4 + 0.85 * navalRatio : 0.15) : 1 + Math.max(0, navalSupport) * 0.12) + (hasCarrier ? 0.1 : 0);
  // Füzeyle vurulan depo, mevzi ve hava üssü cephedeki gücü düşürür
  const airPart = (c: Country, f: Forces, base: number) => (base > 0 ? clamp((unitPowerFromForces(c, f, 'air', custom) + unitPowerFromForces(c, f, 'drones', custom)) / base, 0, 1) : 0);
  const attPin = pinned.has(war.attacker), defPin = pinned.has(war.defender);
  const attStruck = (attPin ? PINCER_MULT : 1) * payCombatMult(att) * strikeCombatMult(state, war.attacker, airPart(att, attFrontForces, attBasePower), taken.get(war.attacker));
  const defStruck = (defPin ? PINCER_MULT : 1) * payCombatMult(def) * strikeCombatMult(state, war.defender, airPart(def, defFrontForces, defBasePower), taken.get(war.defender));

  const seaDefenseFactor = isNaval ? 1.15 + Math.max(0, -navalSupport) * 0.25 : 1 + Math.max(0, -navalSupport) * 0.12;

  // Vatan savunması + arazi çarpanı + cephede zamanla kazılan mevzi tahkimatı
  const maxEntrench = soilTerrain.id === 'plains' ? 0.16 : 0.22;
  const entrenchmentBonus = clamp(war.entrenchment ?? 0, 0, maxEntrench);
  const homeDefenseMult = DEFENDER_BONUS * (1 + soilTerrain.defenseBonus) * (1 + entrenchmentBonus);

  const sA =
    attBasePower *
    attStruck *
    attSupply *
    attWeMult *
    (1 + attDipIntel) *
    (attAdvancing ? 1 : homeDefenseMult * (1 + 0.08 * skillOf(att, 'infantry', custom)) * (1 + 0.12 * aTraits.defensive)) *
    (1 + (attAdvancing ? attDoc.attackBonus : attDoc.defenseBonus) + (isNaval ? (attDoc.navalBonus ?? 0) : 0)) *
    (attAdvancing ? courseOf(att).attack : courseOf(att).defense) *
    (1 + aSynergy + Math.max(0, counterBonus) + Math.max(0, airAdvantage) * (skillOf(att, 'air', custom) === 2 ? 0.24 : 0.16)) *
    seaAttackFactor;

  const sD =
    defBasePower *
    defStruck *
    defSupply *
    defWeMult *
    (1 + defDipIntel) *
    (attAdvancing ? homeDefenseMult * (1 + 0.08 * skillOf(def, 'infantry', custom)) * (1 + 0.12 * dTraits.defensive) : 1) *
    (1 + (attAdvancing ? defDoc.defenseBonus : defDoc.attackBonus) + (isNaval ? (defDoc.navalBonus ?? 0) : 0)) *
    (attAdvancing ? courseOf(def).defense : courseOf(def).attack) *
    (1 + dSynergy + Math.max(0, -counterBonus) + Math.max(0, -airAdvantage) * (skillOf(def, 'air', custom) === 2 ? 0.24 : 0.16)) *
    seaDefenseFactor;

  if (sA + sD <= 0) return state;

  const r = sA / (sA + sD);
  const [winnerFront, loser] = sA > 0 && (sD <= 0 || Math.log2(sA / sD) + round.edge >= 0) ? [sA, def] : [sD, att];
  // Günün emirleri güç oranının logaritmasına eklenir; yenen emir yaklaşık 1,7 kat güce denktir
  const rawLog = sA > 0 && sD > 0 ? clamp(Math.log2(sA / sD), -MAX_LOG_RATIO, MAX_LOG_RATIO) : sA > 0 ? MAX_LOG_RATIO : -MAX_LOG_RATIO;
  const logRatio = clamp(rawLog + round.edge, -MAX_LOG_RATIO, MAX_LOG_RATIO);
  const attPushes = logRatio >= 0;
  const reach = clamp(winnerFront / Math.max(strength(loser, custom), 1), 0, 1) ** 2;
  const speedMult =
    (attPushes
      ? attDoc.advanceSpeed * attOrder.speed * (1 + 0.15 * skillOf(att, 'armor', custom)) * (1 + 0.1 * aTraits.mobile)
      : defDoc.advanceSpeed * defOrder.speed * (1 + 0.15 * skillOf(def, 'armor', custom)) * (1 + 0.1 * dTraits.mobile)) *
    soilTerrain.advanceResistance;
  // İlerleme güç oranının logaritmasıyla: 1,25:1 yavaş, 2:1 belirgin, 4:1 ve üstü en hızlı.
  // Karşı hücum: gerideki tarafın emri tuttuysa cephe ona döner
  const geri = round.win * war.control < 0 ? recoil(Math.abs(war.control), round.run ?? 1, round.win * rawLog, plantsOf(attAdvancing ? att : def, 'supplyDepot')) : 0;
  const dailyDelta = CONTROL_RATE * logRatio * reach * speedMult * (war.trenches ?? 1) * (logRatio * war.control > 0 ? resistance(war) : 1) * orderAdvance(round.win, logRatio, rawLog) + (round.win * Math.min(geri, Math.abs(war.control))) / ROUND_DAYS;

  // Mevzi tahkimatı güncellenir: savunan taraf hattı tutarsa kazınır; hava üstünlüğü ve hızlı taarruz mevziyi kırar
  const nextControl = clamp(war.control + dailyDelta, -100, 100);
  const defenderStanceNow = attAdvancing ? (war.defenderStance ?? 'defense') : (war.attackerStance ?? 'defense');
  const attackerAirEdge = attAdvancing ? airAdvantage : -airAdvantage;
  let nextEntrench = entrenchmentBonus;
  if ((war.control > 0 && nextControl < 0) || (war.control < 0 && nextControl > 0)) {
    nextEntrench = 0;
  } else if (Math.abs(dailyDelta) >= 0.85) {
    nextEntrench = Math.max(0, nextEntrench - (0.018 + Math.max(0, attackerAirEdge) * 0.015));
  } else {
    const digRate = defenderStanceNow === 'defense' ? 0.008 : defenderStanceNow === 'balanced' ? 0.003 : -0.006;
    const airErosion = attackerAirEdge > 0.25 ? (attackerAirEdge - 0.25) * 0.012 : 0;
    nextEntrench = clamp(nextEntrench + digRate - airErosion, 0, maxEntrench);
  }

  // Kayıplar çatışma genişliğine (küçük tarafın cephesi) ve karşı tarafın güç payına bağlıdır.
  const attAttrition = 1 + (1 - attSupply) * 0.85;
  const defAttrition = 1 + (1 - defSupply) * 0.85;
  const engaged = Math.min(aFront, dFront + dReserve);
  const partisan = (PARTISAN * Math.abs(war.control)) / 100, partA = war.control > 0 ? aFront * partisan * (willOf(war, 'd') / 100) : 0, partD = war.control < 0 ? dFront * partisan * (willOf(war, 'a') / 100) : 0;
  // Hava üstünlüğü her saat bombardıman kaybı verdirir; savaş bütçesiyle yaralıların bir bölümü birliğine döner
  const bombA = WEAR.air * Math.max(0, -airAdvantage) * aFront, bombD = WEAR.air * Math.max(0, airAdvantage) * (dFront + dReserve), healA = 1 - WEAR.heal * sustain(att), healD = 1 - WEAR.heal * sustain(def);
  const lossA = Math.min(aFront, healA * (bombA + partA + 2 * CASUALTY_RATE * engaged * (1 - r) * attDoc.casualtyFactor * attOrder.casualty * (skillOf(att, 'drones', custom) === 2 ? 0.85 : 1) * (1 - 0.2 * round.win) * attAttrition));
  const lossD = Math.min(dFront + dReserve, healD * (bombD + partD + 2 * CASUALTY_RATE * engaged * r * defDoc.casualtyFactor * defOrder.casualty * (skillOf(def, 'drones', custom) === 2 ? 0.85 : 1) * (1 + 0.2 * round.win) * defAttrition));
  const airA = Math.min(lossA, healA * bombA), airD = Math.min(lossD, healD * bombD), toll = war.toll ?? { a: { fight: 0, air: 0, missile: 0 }, d: { fight: 0, air: 0, missile: 0 } };

  const fromFront = Math.min(dFront, lossD);
  // Tablo bugün bu adımda kopyalandıysa üstüne yazılır; değilse (ilk savaş ya da ilhak sonrası) kopyalanır
  const deployments = state.deployments === day.deployments ? day.deployments : (day.deployments = copyTable(state.deployments));
  const countries = state.countries === day.countries ? day.countries : (day.countries = copyTable(state.countries));
  const setFront = (fKey: string, value: number) => (value > 0 ? (deployments[fKey] = value) : delete deployments[fKey]);
  if (aFront > 0) setFront(frontKey(war.attacker, war.defender), aFront - lossA);
  if (dFront > 0) setFront(frontKey(war.defender, war.attacker), dFront - fromFront);

  const nextAttForces = applyBranchCasualties(att, attFrontForces, lossA, isNaval || coastalShared, hitRates(att, attFrontForces, aClass, dFire), custom);
  const nextDefForces = applyBranchCasualties(def, defFrontForces, lossD, isNaval || coastalShared, hitRates(def, defFrontForces, dClass, aFire), custom);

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
    attackerAmmo: attAmmo,
    defenderAmmo: defAmmo,
    terrainBonus: soilTerrain.defenseBonus,
    supplyStretch,
    entrenchmentBonus: nextEntrench,
    attackerExhaustion: att.warExhaustion ?? 0,
    defenderExhaustion: def.warExhaustion ?? 0,
    ...(attPin ? { attackerPincer: true } : {}),
    ...(defPin ? { defenderPincer: true } : {}),
    dailyDelta,
    attackerLoss: lossA,
    defenderLoss: lossD,
    attackerBranches: attFrontForces,
    defenderBranches: defFrontForces,
    attackerHits: nextAttForces.hits,
    defenderHits: nextDefForces.hits,
  };

  countries[war.attacker] = { ...att, forces: nextAttForces.forces, troops: nextAttForces.troops, inventory: nextAttForces.inventory, kit: nextAttForces.kit };
  countries[war.defender] = { ...def, forces: nextDefForces.forces, troops: nextDefForces.troops, inventory: nextDefForces.inventory, kit: nextDefForces.kit };
  let next: GameState = {
    ...state,
    deployments,
    countries,
    wars: {
      ...state.wars,
      [key]: {
        ...war,
        control: nextControl,
        entrenchment: nextEntrench,
        attackerCasualties: (war.attackerCasualties ?? 0) + lossA,
        defenderCasualties: (war.defenderCasualties ?? 0) + lossD,
        toll: { a: { ...toll.a, fight: toll.a.fight + lossA - airA, air: toll.a.air + airA }, d: { ...toll.d, fight: toll.d.fight + lossD - airD, air: toll.d.air + airD } },
        lastBreakdown,
      },
    },
  };

  if (next.armyGroups && next.armyGroups.length > 0) {
    if (isHuman(next, war.attacker)) next = applyCasualtiesToGroups(next, war.attacker, war.defender, nextAttForces.losses);
    if (isHuman(next, war.defender)) next = applyCasualtiesToGroups(next, war.defender, war.attacker, nextDefForces.losses);
  }
  next = fitDeployments(fitDeployments(next, war.attacker), war.defender);
  if (next.deployments !== state.deployments) day.deployments = next.deployments; // birlik kayıplarının yeni tablosu: sıradaki savaş yeniden kopyalamaz
  const control = next.wars[key].control;
  if (control >= 100) {
    // Oyuncu kazandıysa kendiliğinden sonuç yerine Barış Masası kararını açmasına izin ver
    if (isHuman(next, war.attacker) || waits(next, key, war.attacker)) return next;
    return concludeVictory(next, war.attacker, war.defender);
  }
  if (control <= -100) {
    if (isHuman(next, war.defender) || waits(next, key, war.defender)) return next;
    return concludeVictory(next, war.defender, war.attacker);
  }
  return next;
}

const MENACE = 40; // tehdidi buna varan yenilen silahsızlandırılır

/** Yapay zekânın tam zaferden sonra isteyeceği barış: yalnız boyun eğdirmek isteyen, iradesi kırılmış rakibi uydu yapar; ilhak yoktur. */
export function victoryAim(state: GameState, winner: string, loser: string): PeaceOptionId {
  const broken = willOf(state.wars[warKey(winner, loser)], willSide(state.wars[warKey(winner, loser)], loser)) <= WILL_GATE.vassal;
  if (!state.ambitions) return broken ? 'vassal' : 'reparations';
  const a = state.ambitions.active[winner];
  const { threat } = state.countries[loser];
  if (a?.kind === 'dominate' && a.target === loser && broken) return 'vassal';
  const aggressor = state.wars[warKey(winner, loser)]?.attacker === loser;
  return aggressor || (threat ?? 0) >= MENACE ? 'demilitarize' : 'reparations';
}

/** Kazanan, savaşı açanı bekleyen bir ortak mı: ülke birlikte paylaşılacaktır. */
const waits = (state: GameState, key: string, id: string): boolean => state.wars[key]?.pact?.ally === id && pactBound(state, state.wars[key]);

export function concludeVictory(state: GameState, winner: string, loser: string): GameState {
  const settled = settlePeace(state, winner, loser, victoryAim(state, winner, loser));
  if (settled.ok) return settled.state;
  for (const o of ['demilitarize', 'reparations'] as const) { const r = settlePeace(state, winner, loser, o); if (r.ok) return r.state; }
  return state; // iradesi kırılmayan ülke teslim olmaz: başkenti düşse de direniş sürer
}

/** Tüm savaşlar için bir günlük çatışma; cephe ±100'e ulaşırsa yapay zekâ barışı kendi hedefine göre dikte eder. */
/** `front`: kıskaç ve ele geçmiş hedefler; verilmezse dünyanın bugünkü cephelerinden bulunur. */
export function resolveCombat(state: GameState, front: FrontContext = frontContext(state)): GameState {
  let next = state;
  const day: DayTables = { countries: null, deployments: null };
  for (const key of Object.keys(state.wars).sort()) {
    const war = next.wars[key];
    if (war) next = fight(next, key, war, day, front);
  }
  return next;
}

const involves = (key: string, id: string) => key.includes(id) && key.split(/[:|>]/).includes(id);
const unique = (ids: string[]) => [...new Set(ids)].sort();

export function annex(state: GameState, conqueror: string, victim: string): GameState {
  const winner = state.countries[conqueror];
  const loser = state.countries[victim];
  if (!winner || !loser || conqueror === victim || state.seats?.[victim]) return state; // oyuncunun ülkesi haritadan silinmez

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
  const text = publicText(state, (me) =>
    victim === me
      ? tx`Ülken ${winner.name} tarafından ilhak edildi`
      : conqueror === me
        ? tx`${loser.name} ülkesini ilhak ettin (tehdit +${est.annexThreat}, işgal direnişi ve garnizon yükü başladı)`
        : tx`${winner.name}, ${loser.name} ülkesini ilhak etti`);
  return appendLog(next, [{ day: state.day, countryId: conqueror, text }]);
}

/** Birlikte yenilen ülke: barış bütün ortakların cephesini kapatır ve ülke katkıya göre paylaşılır. Tek başına kazanan için boş döner. */
function shareOut(state: GameState, winner: string, enemy: string, mode: SpoilsMode, offered: boolean): { state: GameState; ok: boolean; message: string } | null {
  const L = contributions(state, winner, enemy), pay = L.filter((x) => x.share > 0);
  if (pay.length < 2) return null;
  const base = baseOf(state, winner, enemy), pool = mode === 'zones' ? zonePool(state, enemy) : 0, kind: SpoilsMode = mode === 'zones' && !pool ? 'joint' : mode;
  const land = pool ? apportion(pay.map((x) => x.share), pool) : [], manager = kind === 'single' ? winner : managerOf(pay, base);
  const split: Spoils = { day: state.day, mode: kind, base, by: winner, shares: Object.fromEntries(pay.map((x) => [x.id, x.share])), land: Object.fromEntries(land.map((n, i) => [pay[i].id, n])) };
  const done = applyPeaceSettlement(state, winner, enemy, 'vassal', annex, endAllyWars, recallInvalidGroups, offered, { ...split, manager });
  if (!done.ok) return done;
  let next = done.state;
  for (const { id } of [...L].sort((a, b) => (a.id < b.id ? -1 : 1))) if (warKey(id, enemy) in next.wars) next = signPeace(next, id, enemy);
  next = { ...next, spoils: { ...next.spoils, [enemy]: split } };
  if (kind !== 'zones') next = setJoint(next, enemy, { lead: manager, shares: split.shares, since: state.day });
  return { ...done, state: next };
}

/** Barış Masasından seçilen barış seçeneğini uygular (Tam İlhak dahil). */
export function settlePeace(
  state: GameState,
  winnerId: string,
  enemyId: string,
  option: PeaceOptionId,
  offered = false,
  mode: SpoilsMode = 'joint',
): { state: GameState; ok: boolean; message: string } {
  if (option === 'vassal') { const shared = shareOut(state, winnerId, enemyId, mode, offered); if (shared) return shared; }
  const settled = applyPeaceSettlement(state, winnerId, enemyId, option, annex, endAllyWars, recallInvalidGroups, offered);
  // silahsızlandırılanın ordu grupları yeni mevcuda sığar
  return settled.ok && option === 'demilitarize' ? { ...settled, state: applyCasualtiesToGroups(settled.state, enemyId, '', zeroForces()) } : settled;
}

/** Oyuncunun kırmızı çizgi kararı: durursa tazminatla barış, direnirse savaş sürer ya da felaket olur. */
export function respondToStandoff(state: GameState, press: boolean): GameState {
  return resolveStandoff(state, press, (s, enemy, option) => settlePeace(s, s.playerId!, enemy, option).state);
}
