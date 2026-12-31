import type { ClassId } from './types';
import { economicStrain } from './output';
import { patienceDays, prepDays } from './fortune/step';
import { financeAction } from './finance/step';
import { STRAITS } from '../data/trade';
import { setSpending, setTaxRate } from './actions';
import { SELF_RELY_NEED } from './ambition/catalog';
import { pursueAmbition } from './ambition/conduct';
import { ambitionOf, stepAmbition } from './ambition/engine';
import { regionOf, warTemper } from './ambition/measure';
import { areBlocPartners, enqueueIncomingProposal, guaranteeIndependence, pickIncomingOfferForPlayer, PROPOSAL_TTL_DAYS } from './diplomacy/actions';
import { armyTooDear, improveFleet, reviewsFleet, tendArmy } from './military/fleetAi';
import { armsDeliveryModel, armsPackagePrice, buyArms, buyTech, evaluateArmsBuy, techBuyBlock, techPrice, techsForSale, TRADABLE_UNITS, type TradableUnit } from './diplomacy/arms';
import { buildDiplomacyIndex, type DiplomacyIndex } from './diplomacy/effects';
import { difficultyOf } from './diplomacy/geopolitics';
import { adjustRelation, pairKey, getRelation, hasTreaty, isGuaranteeing, isSanctioning, sanctionKey } from './diplomacy/relations';
import { hash01 } from './personality';
import { cancelTreaty, evaluateProposal, imposeSanction, liftSanction, proposeTreaty, TREATY_SPECS } from './diplomacy/treaties';
import { isEnergyExporter } from './identity';
import { moveBlock, movesBy, movesOn, PRESSURE_IDS, provokes, startMove, stopMove, unlockOf, upkeepOf, weightOf } from './siege';
import { logForPlayer } from './log';
import { settlePeace, victoryAim } from './military/combat';
import { bestClass, classPowers } from './military/arsenal';
import { WILL_TIRED, willOf, willSide } from './military/will';
import { ceasefireCall } from './un/council';
import { attackOdds, worthAttacking } from './military/odds';
import { nuclearAction } from './nuclear/program';
import { dares, isArmed } from './nuclear/shield';
import { branchPower, canDeployTo, MIN_NAVY_FOR_OVERSEAS, navalPower, strength, warDays } from './military/forces';
import { setDefenseStock, wantsStock } from './military/materials';
import { bestProducible, productionCost } from './military/parts';
import { coalitionAgainst, fuelSupplyFactor, overextensionOf, TERRAIN_DEFS, warScoreFor } from './military/strategy';
import {
  BRANCH_TRAITS,
  canStartProgram,
  canStartUpgradeProgram,
  hasOwnModelAtGen,
  MAX_ACTIVE_PROGRAMS,
  programCostAndDays,
  startProgram,
  startUpgradeProgram,
  upgradeableModels,
} from './military/programs';
import { orderUnits, recruitableCount, unitCost } from './military/recruit';
import { ELITE_IDS, trainBlock, trainCost, trainElite } from './military/elite';
import { DOCTRINES, UNITS } from './military/units';
import { canChangeDoctrine, canDeclareWar, declareWar, isAtWar, isDigesting, PLAYER_GRACE_DAYS, pactBound, proposePeace, setDoctrine, warsOf } from './military/war';
import { setStockTarget } from './trade/flow';
import { AI_RESTRICTION_DAYS, AI_STOCK_DAYS, GOOD_IDS, GOODS } from './trade/goods';
import { importValue, targetShares } from './trade/network';
import { bestRestriction, relianceOn, restrictExport } from './trade/restrictions';
import { domesticBlock, domesticCost, exposures, startDomestic } from './trade/selfReliance';
import { blockadeBlock, blockadeRatio, canControl, closeStrait, DEPENDENT_NEED, forceBlock, forceOpen, setBlockade, straitNeed } from './trade/straits';
import { rankResearch } from './tech/choice';
import { startResearch, techScore } from './tech/engine';
import { UNIT_TYPES, type CourseId, type FacilityId, type Country, type DoctrineId, type FrontStance, type GameState, type ModelBranch, type ProgramGeneration, type StraitId, type TechId, type TraitId, type TreatyType, type UnitType, type War } from './types';
import { copyTable } from './table';
import { facilityCost, startFacilityBuild } from './sru/facilities';
import { asSeat, humans, inSeat, isHuman } from './seats';
import { tx } from '../i18n';

export const AI_PERIOD_DAYS = 30;
const TOP_GDP_CANDIDATES = 20;
const HATE_THRESHOLD = -50;
const SUPPLIER_RELIANCE = 0.3; // bir maldaki ihtiyacının bu payından fazlasını sağlayana karşı temkinli olunur
const SUPPLIER_CAUTION = 15; // ... yaptırım ve savaş eşikleri bu kadar sertleşir
const RESTRICT_THRESHOLD = -40;
const RESTRICT_COOLDOWN_DAYS = 365;
const OVERSEAS_HATE = -75;
const SAFE_SHARE = 0.3; // en büyük satıcının payı bunun altına inince...
const SAFE_RELATION = 20; // ... ya da ilişki buna çıkınca fazla stok bırakılır
const DOMESTIC_RESERVE = 3; // yerli üretime, hazinesi bedelin bu katıysa başlar
const OTHER_SELLERS = 5;
const STRAIT_IDS = Object.keys(STRAITS) as StraitId[];
const LOSING_CONTROL = -50; // kendi açısından denetim bunun altındaysa geçidi herkese kapatmayı göze alır
const CLOSURE_COOLDOWN_DAYS = 1095;
const FORCE_PATIENCE_DAYS = 60;
const FORCE_NEED = 0.1;
const BLOCKADE_MARGIN = 3; // kurala göre iki kat yeter; donanmasını ancak bu üstünlükle bağlar
const SOUR_TREATY_THRESHOLD = -30;
const AI_TRADE_ROOM = 7;
const CIRCLE_ROOM = 2; // dost çemberi arayanın fazladan ticaret ortağı
const SANCTION_MAX_DAYS = 730;
const OLD_ENMITY = -30; // bundan soğuk köklü ilişkide yaptırım daha uzun sürer
const FORGIVE_AFTER_DAYS = 180; // ilişki düzelse de yaptırım bundan önce kalkmaz
const SANCTION_COOLDOWN_DAYS = 365;
const MAX_AI_TAX = 0.45;
const MIN_AI_TAX_CUT = 0.2;
const MAX_AI_HEALTH = 0.12;
const UNREST = 40;
const LOW_SUPPORT = 40;
const ELECTION_CAMPAIGN_DAYS = 365;
const WAR_PREP_PREFIX = 'warprep:';
const WAR_PREP_DAYS = 30;
const WAR_PREP_WINDOW = 60;
const WAR_PREP_DEPLOY_SHARE = 0.62;
const AI_PEACE_OFFER_COOLDOWN = 45;

export const warPrepKey = (by: string, target: string): string => `${WAR_PREP_PREFIX}${by}>${target}`;

/** Ülkenin katıldığı, günü belli saldırı. */
const plannedAttackBy = (state: GameState, id: string) => state.plannedAttacks?.find((p) => p.by.includes(id) && state.countries[p.target] && !isAtWar(state, id, p.target));

/** Ülkenin süren savaş hazırlığı (sınır yığınağı) hedefini döndürür. */
export function activeWarPrep(state: GameState, id: string): { target: string; readyDay: number } | null {
  const planned = plannedAttackBy(state, id);
  if (planned) return { target: planned.target, readyDay: planned.day };
  const prefix = `${WAR_PREP_PREFIX}${id}>`;
  for (const key in state.cooldowns) {
    if (!key.startsWith(prefix)) continue;
    const target = key.slice(prefix.length);
    const readyDay = state.cooldowns[key];
    if (readyDay > state.day - WAR_PREP_WINDOW && state.countries[target] && !isAtWar(state, id, target)) {
      return { target, readyDay };
    }
  }
  return null;
}

/** Belirli bir ülkeye saldırmaya hazırlananlar: sınıra yığınak yapan yapay zekâ ve savaş duyuran oyuncular (`ilan`). */
export function warPrepsAgainst(state: GameState, targetId: string): { by: string; readyDay: number; daysLeft: number; ilan?: true }[] {
  const suffix = `>${targetId}`;
  const out: { by: string; readyDay: number; daysLeft: number; ilan?: true }[] = [];
  for (const n of state.warNotices ?? []) if (n.defender === targetId && state.countries[n.attacker]) out.push({ by: n.attacker, readyDay: n.day, daysLeft: Math.max(0, n.day - state.day), ilan: true });
  for (const p of state.plannedAttacks ?? []) if (p.target === targetId) for (const by of p.by) if (state.countries[by] && plannedAttackBy(state, by) === p && !out.some((x) => x.by === by)) out.push({ by, readyDay: p.day, daysLeft: Math.max(0, p.day - state.day) });
  for (const key in state.cooldowns) {
    if (!key.startsWith(WAR_PREP_PREFIX) || !key.endsWith(suffix)) continue;
    const by = key.slice(WAR_PREP_PREFIX.length, key.length - suffix.length);
    const readyDay = state.cooldowns[key];
    if (!state.countries[by] || isAtWar(state, by, targetId) || out.some((x) => x.by === by)) continue;
    if (readyDay <= state.day - WAR_PREP_WINDOW) continue;
    out.push({ by, readyDay, daysLeft: Math.max(0, readyDay - state.day) });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft || (a.by < b.by ? -1 : 1));
}

/** Ülkeler 30 güne yayılarak, sıralarına göre kaydırılmış günlerde karar verir. */
export function aiActsToday(day: number, countryIndex: number): boolean {
  return (day + countryIndex) % AI_PERIOD_DAYS === 0;
}

export function topCountriesByGdp(state: GameState, n = TOP_GDP_CANDIDATES): string[] {
  const top: Country[] = []; // büyükten küçüğe; eşitlikte kimlik sırası
  for (const id in state.countries) {
    const c = state.countries[id];
    let at = top.length;
    while (at > 0 && (c.gdp > top[at - 1].gdp || (c.gdp === top[at - 1].gdp && c.id < top[at - 1].id))) at--;
    if (at >= n) continue;
    top.splice(at, 0, c);
    if (top.length > n) top.pop();
  }
  return top.map((c) => c.id);
}

function economyAction(state: GameState, id: string): GameState {
  const c = state.countries[id];
  if (c.treasury === 0 && !state.finance) return c.taxRate < MAX_AI_TAX ? setTaxRate(state, id, Math.min(MAX_AI_TAX, c.taxRate + 0.02)) : state;
  if (c.stability < UNREST && c.taxRate > MIN_AI_TAX_CUT) return setTaxRate(state, id, c.taxRate - 0.02);
  if (c.stability < UNREST && c.spending.health < MAX_AI_HEALTH) return setSpending(state, id, 'health', Math.min(MAX_AI_HEALTH, c.spending.health + 0.01));
  // Seçim yaklaşırken destek düşükse halkı kazanmaya çalışır.
  const electionSoon = c.nextElection !== null && c.nextElection - state.day <= ELECTION_CAMPAIGN_DAYS;
  if (electionSoon && c.support < LOW_SUPPORT) {
    if (c.taxRate > MIN_AI_TAX_CUT) return setTaxRate(state, id, c.taxRate - 0.02);
    if (c.spending.health < MAX_AI_HEALTH) return setSpending(state, id, 'health', Math.min(MAX_AI_HEALTH, c.spending.health + 0.01));
  }
  return state;
}

const PLANT_RESERVE = 2.5; // tesis kuran ülkenin hazinesi bedelin en az bu katı olmalı
const PLANTS_BY_COURSE: Record<CourseId, readonly FacilityId[]> = {
  steady: ['heavyIndustry', 'chipFab', 'armsFactory', 'energyPlant', 'agriComplex'],
  growth: ['heavyIndustry', 'energyPlant', 'chipFab', 'armsFactory'],
  war: ['armsFactory', 'supplyDepot', 'missileSilo'],
  trade: ['energyPlant', 'heavyIndustry', 'chipFab', 'armsFactory'],
  fortress: ['supplyDepot', 'armsFactory', 'agriComplex', 'missileSilo'],
};
/** Silah yarışı: parası olan ülke, dünyanın en güçlüsünün çok gerisinde kalmamak için de birlik alır. */
const RACE_GAP = 0.7;
const RACE_CASH = 1.8; // hazinesi askerî tesis bedelinin en az bu katıyken
export function behindInRace(state: GameState, id: string): boolean {
  let top = 0;
  for (const k in state.countries) top = Math.max(top, strength(state.countries[k], state.customModels));
  return strength(state.countries[id], state.customModels) < RACE_GAP * top;
}
const racing = (state: GameState, id: string): boolean => state.countries[id].treasury >= RACE_CASH * facilityCost(state, id, 'armsFactory') && behindInRace(state, id);

/** Parası bol ülke, yönüne uygun tesislerden en az kurduğunu kurar. */
function plantAction(state: GameState, id: string): GameState {
  const c = state.countries[id], built = state.facilities?.byCountry[id];
  if (!built || built.building.length > 0 || warsOf(state, id).length > 0) return state;
  const hurt = c.squeeze?.kinds, shield: FacilityId | null = hurt?.includes('blockade') ? 'agriComplex' : hurt?.includes('energy') ? 'energyPlant' : hurt?.includes('hoard') ? 'heavyIndustry' : null; // sıkıştırılan ülke dayanağını kurar
  const type = shield ?? [...PLANTS_BY_COURSE[c.course ?? 'steady']].sort((a, b) => (built.counts[a] - (built.start?.[a] ?? 0)) - (built.counts[b] - (built.start?.[b] ?? 0)))[0];
  return c.treasury >= PLANT_RESERVE * facilityCost(state, id, type) ? startFacilityBuild(state, id, type) : state;
}

/** Yapay zekâ, boş Ar-Ge yuvalarında mevcut stratejik ihtiyacına göre teknoloji araştırır. */
function researchAction(state: GameState, id: string): GameState {
  const [best] = rankResearch(state, id);
  return best ? startResearch(state, id, best) : state;
}

/** Komşular ∪ komşuların komşuları ∪ en büyük ekonomiler; ilişkiye göre azalan, eşitlikte kimliğe göre sıralı. */
function candidates(state: GameState, id: string, topByGdp: string[]): string[] {
  const set = new Set<string>();
  const near = state.neighbors[id];
  if (near) {
    for (let i = 0; i < near.length; i++) {
      const n = near[i];
      set.add(n);
      const two = state.neighbors[n];
      if (two) for (let j = 0; j < two.length; j++) set.add(two[j]);
    }
  }
  for (let i = 0; i < topByGdp.length; i++) set.add(topByGdp[i]);
  set.delete(id);
  const scored: { id: string; rel: number }[] = [];
  for (const c of set) {
    if (state.countries[c]) scored.push({ id: c, rel: getRelation(state, id, c) });
  }
  scored.sort((x, y) => y.rel - x.rel || (x.id < y.id ? -1 : 1));
  return scored.map((s) => s.id);
}

const AI_SPECIALIZED_CAP = 2;

function aiTradeRoomFor(state: GameState, id: string): number {
  const gdp = state.countries[id]?.gdp ?? 0;
  const extra = state.ambitions?.active[id]?.kind === 'circle' ? CIRCLE_ROOM : 0;
  return (gdp >= 3e11 ? AI_TRADE_ROOM : gdp >= 8e10 ? 5 : 4) + extra;
}

function wantsTreaty(state: GameState, id: string, other: string, type: TreatyType, idx: DiplomacyIndex): boolean {
  if (isHuman(state, other) || hasTreaty(state, id, other, type)) return false;
  if (type === 'trade') {
    if ((idx.tradeCount[id] ?? 0) >= aiTradeRoomFor(state, id) || (idx.tradeCount[other] ?? 0) >= aiTradeRoomFor(state, other)) return false;
  } else {
    const rawCap = TREATY_SPECS[type].maxPartners;
    const cap =
      type === 'alliance' || type === 'nonAggression'
        ? rawCap
        : rawCap > 0
          ? Math.min(rawCap, AI_SPECIALIZED_CAP)
          : AI_SPECIALIZED_CAP;
    if (cap > 0) {
      const counts = idx.countsByType[type];
      if ((counts?.[id] ?? 0) >= cap || (counts?.[other] ?? 0) >= cap) return false;
    }
  }
  const relation = getRelation(state, id, other);
  if (type === 'alliance' && relation < 40) return false;
  if (type === 'nonAggression' && (relation < 10 || !(state.neighbors[id] ?? []).includes(other))) return false;
  if (type === 'customsUnion' && (relation < 25 || !hasTreaty(state, id, other, 'trade'))) return false;
  if (type === 'energyPact' && (relation < 12 || (!isEnergyExporter(state.countries[id]) && !isEnergyExporter(state.countries[other])))) return false;
  if (type === 'researchPact' && relation < 22) return false;
  if (type === 'investment' && relation < 22) return false;
  if (type === 'intelSharing' && relation < 25) return false;
  return evaluateProposal(state, id, other, type, idx.tradeCount).accepted;
}

/** Soğuk ilişkili tek satıcıya bağlı malda stok hedefini yükseltir ve yerli üretime başlar; risk geçince hedefi başlangıca döndürür. */
export function supplyAction(state: GameState, id: string): GameState {
  const goods = state.trade?.supply[id];
  if (!goods) return state;
  const risks = exposures(state, id);
  let next = state;
  for (const good of GOOD_IDS) {
    const g = goods[good];
    const { startStock } = GOODS[good];
    if (risks.some((r) => r.good === good)) {
      const fill = (importValue(state, id, good) / 365) * (AI_STOCK_DAYS - Math.max(g.stock, startStock));
      if (g.target < AI_STOCK_DAYS && state.countries[id].treasury >= fill) next = setStockTarget(next, id, good, AI_STOCK_DAYS);
    } else if (g.target > startStock && g.cut === 0) {
      const safe = Object.entries(g.shares).every(([seller, share]) => share < SAFE_SHARE || getRelation(state, id, seller) >= SAFE_RELATION);
      if (safe) next = setStockTarget(next, id, good, startStock);
    }
  }
  const aim = ambitionOf(state, id);
  const freed = aim?.kind === 'selfRely' ? risks.find((r) => r.good === aim.good && r.seller === aim.target) : undefined; // hedefi bu bağımlılığı kırmak
  const worst = freed ?? risks[0];
  if (worst && worst.need > (freed ? SELF_RELY_NEED : SUPPLIER_RELIANCE) && next.countries[id].treasury > DOMESTIC_RESERVE * domesticCost(next, id) && !domesticBlock(next, id, worst.good)) next = startDomestic(next, id, worst.good);
  return next;
}

/** Fazla bağlı olduğu malların, bugün alım yapabileceği öteki satıcıları. */
function otherSellers(state: GameState, id: string): string[] {
  return exposures(state, id).flatMap(({ good, seller }) => {
    const shares = targetShares(state, id, good, [seller]);
    return Object.keys(shares)
      .sort((a, b) => shares[b] - shares[a] || (a < b ? -1 : 1))
      .slice(0, OTHER_SELLERS);
  });
}

/** Asıl tedarikçisine karşı düşmanlık eşiği daha sert olur. */
const caution = (state: GameState, id: string, other: string) => (relianceOn(state, id, other) > SUPPLIER_RELIANCE ? SUPPLIER_CAUTION : 0);

const BROKE = 18; // ekonomik baskı bunu geçince savaşan ülke barış arar
const TIRED = 10; // bunu geçince yeni savaş aramaz
export const treatyCooldownKey = (id: string): string => `aitreaty:${id}`;
export const restrictKey = (by: string, target: string): string => `restrict:${by}>${target}`;

/** Kendisine bağımlı bir rakibin tedarikini 180 gün kısıtlar (en kötü ilişkiden başlayarak, turda en çok bir kez). */
function restrictRival(state: GameState, id: string, list: readonly string[]): GameState {
  if (!state.trade) return state;
  for (let i = list.length - 1; i >= 0; i--) {
    const rival = list[i];
    if (getRelation(state, id, rival) >= RESTRICT_THRESHOLD) break;
    if (isHuman(state, rival) && state.day < PLAYER_GRACE_DAYS) continue;
    const cooldown = restrictKey(id, rival);
    if ((state.cooldowns[cooldown] ?? -1) > state.day) continue;
    const good = bestRestriction(state, id, rival);
    if (!good) continue;
    const next = restrictExport(state, id, rival, good, state.day + AI_RESTRICTION_DAYS);
    return { ...next, cooldowns: { ...next.cooldowns, [cooldown]: state.day + RESTRICT_COOLDOWN_DAYS } };
  }
  return state;
}

function sanctionsBy(state: GameState, id: string): GameState['sanctions'][string][] {
  if (!buildDiplomacyIndex(state).sanctionsImposed[id]) return [];
  return Object.values(state.sanctions).filter((s) => s.by === id && state.countries[s.target]).sort((x, y) => (x.target < y.target ? -1 : 1));
}

/** Yaptırımın ömrü iki yıldır; köklü düşmanlıkta ülkeden ülkeye altı yıla uzar. */
const sanctionTerm = (state: GameState, by: string, target: string): number =>
  (state.history[pairKey(by, target)] ?? 0) <= OLD_ENMITY ? Math.round(SANCTION_MAX_DAYS * (1 + 2 * hash01(0, sanctionKey(by, target)))) : SANCTION_MAX_DAYS;

/** Süresi dolan yaptırımı kaldırır. Hedef başka bir ülkeye saldırırken yaptırımlar sürer. */
export function dropOldSanction(state: GameState, id: string): GameState {
  const attacking = (target: string) => Object.values(state.wars).some((w) => w.attacker === target && !w.allyOf);
  const expired = sanctionsBy(state, id).find((s) => state.day - s.since >= sanctionTerm(state, id, s.target) && !isAtWar(state, id, s.target) && !attacking(s.target))?.target;
  if (!expired) return state;
  const lifted = liftSanction(state, id, expired);
  return { ...lifted, cooldowns: { ...lifted.cooldowns, [sanctionKey(id, expired)]: state.day + SANCTION_COOLDOWN_DAYS } };
}

/** Kendisine yaptırım, ihracat kısıtlaması veya boğaz kapatma uygulayanlara orantılı misilleme yapar; saldırıya uğrayan müttefikle dayanışma gösterir. */
function retaliationAction(state: GameState, id: string): GameState {
  const aggressors = new Set<string>();
  for (const s of Object.values(state.sanctions)) {
    if (s.target === id && state.countries[s.by]) aggressors.add(s.by);
  }
  for (const r of Object.values(state.trade?.restrictions ?? {})) {
    if (r.target === id && state.countries[r.by]) aggressors.add(r.by);
  }
  for (const cl of Object.values(state.trade?.closures ?? {})) {
    if (cl.by !== id && state.countries[cl.by] && (cl.targets === null || id in cl.targets) && straitNeed(state, id, cl.strait).need > 0.12) {
      aggressors.add(cl.by);
    }
  }

  for (const agg of [...aggressors].sort()) {
    if (isHuman(state, agg) && state.day < PLAYER_GRACE_DAYS) continue;
    const scCd = (state.cooldowns[sanctionKey(id, agg)] ?? -1) > state.day;
    if (!isSanctioning(state, id, agg) && !scCd) {
      return imposeSanction(state, id, agg);
    }
    const rCd = restrictKey(id, agg);
    if (state.trade && (state.cooldowns[rCd] ?? -1) <= state.day) {
      const good = bestRestriction(state, id, agg);
      if (good) {
        const next = restrictExport(state, id, agg, good, state.day + AI_RESTRICTION_DAYS);
        return { ...next, cooldowns: { ...next.cooldowns, [rCd]: state.day + RESTRICT_COOLDOWN_DAYS } };
      }
    }
    if (hasTreaty(state, id, agg, 'trade') && getRelation(state, id, agg) < 0) {
      return cancelTreaty(state, id, agg, 'trade');
    }
  }

  // Saldırıya uğrayan yakın müttefikle ekonomik dayanışma (yaptırım)
  for (const w of Object.values(state.wars)) {
    if (w.allyOf) continue;
    const victim = w.defender;
    const agg = w.attacker;
    if (agg === id || victim === id || !state.countries[agg] || !state.countries[victim]) continue;
    if (!hasTreaty(state, id, victim, 'alliance')) continue;
    if (isHuman(state, agg) && state.day < PLAYER_GRACE_DAYS) continue;
    if (getRelation(state, id, agg) < 15 && !isSanctioning(state, id, agg) && (state.cooldowns[sanctionKey(id, agg)] ?? -1) <= state.day) {
      return imposeSanction(state, id, agg);
    }
  }
  return state;
}

function diplomacyAction(state: GameState, id: string, topByGdp: string[]): GameState {
  const aggro = difficultyOf(state).aiBalanceAggro;
  const hateCutoff = aggro > 1 ? HATE_THRESHOLD + Math.round((aggro - 1) * 20) : HATE_THRESHOLD;

  const retaliated = retaliationAction(state, id);
  if (retaliated !== state) return retaliated;

  const list = candidates(state, id, topByGdp);
  const coolingDown = (c: string) => (state.cooldowns[sanctionKey(id, c)] ?? -1) > state.day;
  const hated = list.find((c) => {
    const relation = getRelation(state, id, c);
    return relation < hateCutoff && relation < hateCutoff - caution(state, id, c) && !isSanctioning(state, id, c) && !coolingDown(c);
  });
  if (hated) return imposeSanction(state, id, hated);
  const restricted = restrictRival(state, id, list);
  if (restricted !== state) return restricted;

  // Saldırganlaşan büyük ülkelere (oyuncu veya YZ) karşı bölgesel dengeleyici ittifak ve bağımsızlık garantisi
  if (state.day >= 75 && aggro >= 0.8) {
    const me = state.countries[id];
    const threatTrigger = aggro > 1.2 ? 16 : 22;
    const highThreats = Object.values(state.countries)
      .filter((c) => c.id !== id && (c.threat ?? 0) >= threatTrigger && getRelation(state, id, c.id) < 15 && !hasTreaty(state, id, c.id, 'alliance'))
      .sort((a, b) => (b.threat ?? 0) - (a.threat ?? 0));
    const idxNow = highThreats.length > 0 ? buildDiplomacyIndex(state) : null;
    const allianceCap = TREATY_SPECS.alliance.maxPartners;
    const canAllyMore = !idxNow || !(allianceCap > 0 && (idxNow.countsByType.alliance?.[id] ?? 0) >= allianceCap);
    for (const agg of highThreats.slice(0, 3)) {
      const aggNeighbors = state.neighbors[agg.id] ?? [];
      const iAmNeighbor = aggNeighbors.includes(id);
      if (!iAmNeighbor && me.gdp < 2.2e11) continue;
      for (let i = 0; i < aggNeighbors.length; i++) {
        const nb = aggNeighbors[i];
        const nbc = state.countries[nb];
        if (!nbc || nb === id || nbc.overlordId || isAtWar(state, id, nb)) continue;
        // Ortak tehdit karşısında komşular daha kolay savunma ittifakı kurar
        if (
          canAllyMore &&
          !isHuman(state, nb) &&
          !hasTreaty(state, id, nb, 'alliance') &&
          getRelation(state, id, nb) >= 22 &&
          getRelation(state, agg.id, nb) < 20 &&
          !(allianceCap > 0 && (idxNow?.countsByType.alliance?.[nb] ?? 0) >= allianceCap)
        ) {
          const r = proposeTreaty(state, id, nb, 'alliance');
          if (r.result.accepted) return r.state;
        }
        // Güçlü bölgesel güçler tehdit altındaki küçük komşulara bağımsızlık garantisi verir
        if (
          me.gdp >= 2.2e11 &&
          !isGuaranteeing(state, id, nb) &&
          nbc.gdp < agg.gdp * 0.72 &&
          getRelation(state, id, nb) >= 5 &&
          getRelation(state, agg.id, nb) < 18
        ) {
          return guaranteeIndependence(state, id, nb);
        }
      }
    }
  }

  const dropped = dropOldSanction(state, id);
  if (dropped !== state) return dropped;

  const idx = buildDiplomacyIndex(state);
  let bestSour: { type: 'trade' | 'nonAggression'; other: string; key: string } | null = null;
  for (const type of ['trade', 'nonAggression'] as const) {
    const partners = idx.partnersByType[type]?.[id];
    if (!partners) continue;
    for (let i = 0; i < partners.length; i++) {
      const other = partners[i];
      if (!state.countries[other] || getRelation(state, id, other) >= SOUR_TREATY_THRESHOLD) continue;
      const sortKey = other + type;
      if (!bestSour || sortKey < bestSour.key) bestSour = { type, other, key: sortKey };
    }
  }
  if (bestSour) return cancelTreaty(state, id, bestSour.other, bestSour.type);

  const topFriends = list.slice(0, 6);
  const treatyCdKey = treatyCooldownKey(id);
  const canSignNewTreaty = (state.cooldowns[treatyCdKey] ?? -1) <= state.day;
  const finishSign = (resState: GameState, accepted: boolean) =>
    accepted ? { ...resState, cooldowns: { ...resState.cooldowns, [treatyCdKey]: state.day + 90 } } : resState;

  if (canSignNewTreaty) {
    // İttifak: list ilişkiye göre azalan sıralı olduğundan <40'ta durulabilir
    const allianceCap = TREATY_SPECS.alliance.maxPartners;
    if (!(allianceCap > 0 && (idx.countsByType.alliance?.[id] ?? 0) >= allianceCap)) {
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (getRelation(state, id, c) < 40) break;
        if (wantsTreaty(state, id, c, 'alliance', idx)) {
          const r = proposeTreaty(state, id, c, 'alliance');
          return finishSign(r.state, r.result.accepted);
        }
      }
    }
    // Saldırmazlık: yalnızca sınır komşularıyla yapılır
    const napCap = TREATY_SPECS.nonAggression.maxPartners;
    if (!(napCap > 0 && (idx.countsByType.nonAggression?.[id] ?? 0) >= napCap)) {
      const near = state.neighbors[id] ?? [];
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (getRelation(state, id, c) < 10) break;
        if (near.includes(c) && wantsTreaty(state, id, c, 'nonAggression', idx)) {
          const r = proposeTreaty(state, id, c, 'nonAggression');
          return finishSign(r.state, r.result.accepted);
        }
      }
    }
    // Ticaret: önce fazla bağlı olduğu malın öteki satıcıları, sonra en yüksek ilişkili ilk 24 aday
    if ((idx.tradeCount[id] ?? 0) < aiTradeRoomFor(state, id)) {
      for (const c of otherSellers(state, id)) {
        if (!wantsTreaty(state, id, c, 'trade', idx)) continue;
        const r = proposeTreaty(state, id, c, 'trade');
        return finishSign(r.state, r.result.accepted);
      }
      const tradeLimit = Math.min(list.length, 24);
      const region = ambitionOf(state, id)?.kind === 'circle' ? new Set(regionOf(state, id)) : null; // dost çemberi arayan önce bölgesine bakar
      const order = region ? [...list.filter((c) => region.has(c)), ...list.filter((c) => !region.has(c))] : list;
      for (let i = 0; i < tradeLimit; i++) {
        const c = order[i];
        if (wantsTreaty(state, id, c, 'trade', idx)) {
          const r = proposeTreaty(state, id, c, 'trade');
          return finishSign(r.state, r.result.accepted);
        }
      }
    }
    if (state.day >= 270) {
      const meGdp = state.countries[id]?.gdp ?? 0;
      const aiSpecCap = meGdp >= 1.5e11 ? AI_SPECIALIZED_CAP : 1;
      for (const type of ['customsUnion', 'energyPact', 'researchPact', 'investment', 'intelSharing'] as const) {
        const rawCap = TREATY_SPECS[type].maxPartners;
        const cap = rawCap > 0 ? Math.min(rawCap, aiSpecCap) : aiSpecCap;
        if ((idx.countsByType[type]?.[id] ?? 0) >= cap) continue;
        const partner = topFriends.find((c) => wantsTreaty(state, id, c, type, idx));
        if (partner) {
          const r = proposeTreaty(state, id, partner, type);
          return finishSign(r.state, r.result.accepted);
        }
      }
    }
  }

  // Uygun YZ ülkeleri oyuncuya canlı diplomatik teklif / blok daveti gönderebilir
  if (state.day >= 20) for (const playerId of humans(state)) {
    if (!list.includes(playerId)) continue;
    const offer = inSeat(state, playerId, (s) => pickIncomingOfferForPlayer(s, id));
    if (offer) return asSeat(state, playerId, (s) => enqueueIncomingProposal(s, offer));
  }

  const forgiven = sanctionsBy(state, id).find((s) => state.day - s.since >= FORGIVE_AFTER_DAYS && getRelation(state, id, s.target) >= HATE_THRESHOLD)?.target;
  return forgiven ? liftSanction(state, id, forgiven) : state;
}

const AT_WAR_DEPLOY_SHARE = 0.8;
const PEACE_DEPLOY_SHARE = 0.3;
const RIVAL_THRESHOLD = -30;
/** Koalisyonun birlikte savaş açmasına yeten tehdit algısı; zorluğa göre değişir. */
export const coalitionThreat = (state: GameState): number => { const aggro = difficultyOf(state).aiBalanceAggro; return aggro > 1 ? Math.round(78 - (aggro - 1) * 18) : 78; };
const COALITION_REST = 365; // iki ortak saldırı arasındaki en kısa süre
/** Hedefe karşı kurulan koalisyon şu an saldırabilir mi: tehdit algısı yeter, hedef bir ülkeye saldırmaktadır ve son ortak saldırının üstünden süre geçmiştir. */
export function coalitionMayStrike(state: GameState, target: string): boolean {
  const col = coalitionAgainst(state, target), c = state.countries[target];
  if (!col || !c || (c.threat ?? 0) < coalitionThreat(state) || isArmed(state, target)) return false;
  if (isHuman(state, target) && state.day < PLAYER_GRACE_DAYS) return false;
  return state.day - col.lastInterventionDay >= COALITION_REST && Object.values(state.wars).some((w) => w.attacker === target);
}
const LONG_WAR_DAYS = 240; // on sezon günü
const RECRUIT_TRIGGER = 0.85;
const TECH_FUND = 20 * 9e7; // kasası bundan az olan ülke teknoloji aramaz
const WAR_MIN_STABILITY = 50;

/** Askerlerin belli bir payını hedef cephelere ağırlıklarına göre dağıtır; diğer cepheleri boşaltır (tek kopyada). */
function redeploy(state: GameState, id: string, targets: string[], share: number, weight: (target: string) => number): GameState {
  const c = state.countries[id];
  if (!c) return state;
  const prefix = `${id}>`;
  let ownCount = 0;
  for (const key in state.deployments) {
    if (key.startsWith(prefix)) ownCount++;
  }
  if (ownCount === 0 && targets.length === 0) return state;

  const validTargets: string[] = [];
  const weights: number[] = [];
  let sum = 0;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (!state.countries[t] || !canDeployTo(state, id, t)) continue;
    const w = Math.max(0, weight(t));
    validTargets.push(t);
    weights.push(w);
    sum += w;
  }

  const total = c.troops * share;
  const desired: [string, number][] = [];
  let remaining = c.troops;
  for (let i = 0; i < validTargets.length; i++) {
    const raw = total * (sum > 0 ? weights[i] / sum : 1 / validTargets.length);
    const val = Math.min(remaining, Math.max(0, raw));
    if (val > 0) {
      desired.push([`${prefix}${validTargets[i]}`, val]);
      remaining -= val;
    }
  }

  // Mevcut konuşlandırma hedeflerle zaten örtüşüyorsa deployments nesnesini kopyalama
  if (ownCount === desired.length) {
    let unchanged = true;
    for (let i = 0; i < desired.length; i++) {
      const [k, v] = desired[i];
      const cur = state.deployments[k];
      if (cur === undefined || Math.abs(cur - v) > Math.max(1, v * 0.005)) {
        unchanged = false;
        break;
      }
    }
    if (unchanged) return state;
  }

  const deployments = copyTable(state.deployments);
  if (ownCount > 0) {
    for (const key in deployments) {
      if (key.startsWith(prefix)) delete deployments[key];
    }
  }
  for (let i = 0; i < desired.length; i++) deployments[desired[i][0]] = desired[i][1];
  return { ...state, deployments };
}

/** Savaştaysa askerlerin %80'i savaş cephelerine, savaş hazırlığındaysa %62'si hedef sınıra, barışta %30'u hasım komşulara. */
function adjustDeployments(state: GameState, id: string): GameState {
  const neighbors = (state.neighbors[id] ?? []).filter((n) => state.countries[n]);
  const wars = warsOf(state, id);
  if (wars.length > 0) {
    const fronts = wars.map((w) => (w.attacker === id ? w.defender : w.attacker)).filter((e) => canDeployTo(state, id, e));
    return redeploy(state, id, fronts, AT_WAR_DEPLOY_SHARE, (e) => strength(state.countries[e], state.customModels));
  }
  const prep = activeWarPrep(state, id);
  const rivals = neighbors.filter((n) => getRelation(state, id, n) < RIVAL_THRESHOLD);
  if (prep && canDeployTo(state, id, prep.target)) {
    const targets = rivals.includes(prep.target) ? rivals : [prep.target, ...rivals];
    return redeploy(state, id, targets, WAR_PREP_DEPLOY_SHARE, (t) => (t === prep.target ? 4 : 1));
  }
  return redeploy(state, id, rivals, PEACE_DEPLOY_SHARE, () => 1);
}

/** AI, coğrafyasına ve savaş durumuna göre doktrinini uyarlar. */
function maybeAdoptDoctrine(state: GameState, id: string): GameState {
  if (canChangeDoctrine(state, id) > 0) return state;
  const me = state.countries[id];
  const neighbors = (state.neighbors[id] ?? []).filter((n) => state.countries[n]);
  const desired: DoctrineId =
    me.coastal && neighbors.length === 0
      ? 'maritime'
      : me.techs.includes('cyb_satellites') || me.forces.drones >= 250
        ? 'asymmetric'
        : me.forces.armor >= 300 && me.forces.air >= 60
          ? 'maneuver'
          : 'defense';
  return desired !== me.doctrine && desired in DOCTRINES ? setDoctrine(state, id, desired) : state;
}

/** AI, 5 birlik kolunda eksik olan ve baş rakibin ordu yapısına karşı denge kuracak birimi seçerek üretim yapar. */
function chooseAiUnitOrder(state: GameState, id: string): { unitType: UnitType; count: number; cls?: ClassId } | null {
  const me = state.countries[id];
  if (!me) return null;
  const custom = state.customModels;
  const totalPower = Math.max(1, UNIT_TYPES.reduce((sum, u) => sum + branchPower(me, u, custom), 0));
  const desiredShares: Record<UnitType, number> = me.coastal
    ? { infantry: 0.3, armor: 0.22, air: 0.2, navy: 0.14, drones: 0.14 }
    : { infantry: 0.36, armor: 0.26, air: 0.22, navy: 0, drones: 0.16 };

  // Aktif düşman, savaş hazırlığı hedefi veya en güçlü hasım komşuya göre karşı-birlik payı uyarlama
  const wars = warsOf(state, id);
  const prep = activeWarPrep(state, id);
  const rivalIds =
    wars.length > 0
      ? wars.map((w) => (w.attacker === id ? w.defender : w.attacker))
      : prep
        ? [prep.target]
        : (state.neighbors[id] ?? []).filter((n) => state.countries[n] && getRelation(state, id, n) < -15);
  const rivalId = rivalIds
    .filter((r) => state.countries[r])
    .sort((a, b) => strength(state.countries[b], custom) - strength(state.countries[a], custom))[0];
  const rival = rivalId ? state.countries[rivalId] : null;
  if (rival) {
    const rTot = Math.max(1, UNIT_TYPES.reduce((sum, u) => sum + branchPower(rival, u, custom), 0));
    const rArmor = branchPower(rival, 'armor', custom) / rTot;
    const rAir = branchPower(rival, 'air', custom) / rTot;
    const rNavy = branchPower(rival, 'navy', custom) / rTot;
    if (rArmor > 0.26) {
      desiredShares.drones += 0.07;
      desiredShares.air += 0.04;
    }
    if (rAir > 0.24) {
      desiredShares.air += 0.07;
      desiredShares.drones += 0.04;
    }
    if (me.coastal && rNavy > 0.16) {
      desiredShares.navy += 0.08;
      desiredShares.air += 0.03;
    }
    if (rival.terrain === 'mountain' || rival.terrain === 'urban') {
      desiredShares.air += 0.04;
      desiredShares.drones += 0.05;
    }
  }

  const candidates: { unitType: UnitType; deficit: number }[] = (['infantry', 'armor', 'air', 'navy', 'drones'] as const)
    .filter((u) => !(u === 'navy' && !me.coastal))
    .map((u) => {
      const share = branchPower(me, u, custom) / totalPower;
      return { unitType: u, deficit: desiredShares[u] - share };
    })
    .sort((a, b) => b.deficit - a.deficit);

  for (const { unitType } of candidates) {
    const desiredCount = UNITS[unitType].orderSizes[0];
    const actual = recruitableCount(state, id, desiredCount, unitType);
    // Yedek akçe, gerçekten sipariş edilecek modelin birim maliyetiyle ölçülür (piyade modelsiz)
    const perUnit = unitType === 'infantry' ? unitCost(me, unitType) : productionCost(state, id, bestProducible(state, id, unitType));
    if (actual >= 1 && me.treasury > 2.2 * actual * perUnit) {
      // Kolun içinde rakibin envanterine en iyi karşılık veren sınıf; rakip yoksa en eksik sınıf
      const mine = Object.fromEntries(UNIT_TYPES.map((u) => [u, branchPower(me, u, custom)])) as Record<UnitType, number>, foe = rival ?? me;
      const cls = bestClass(mine, me, classPowers(foe, Object.fromEntries(UNIT_TYPES.map((u) => [u, branchPower(foe, u, custom)])) as Record<UnitType, number>), unitType);
      return { unitType, count: actual, cls };
    }
  }
  return null;
}

const AI_DOCTRINE_TRAITS: Record<DoctrineId, Record<ModelBranch, TraitId>> = {
  maneuver: { armor: 'mobile', air: 'mobile', navy: 'antiShip', drones: 'antiArmor' },
  defense: { armor: 'defensive', air: 'stealth', navy: 'antiAir', drones: 'antiAir' },
  asymmetric: { armor: 'cheap', air: 'stealth', navy: 'stealth', drones: 'antiArmor' },
  maritime: { armor: 'armored', air: 'antiShip', navy: 'carrier', drones: 'antiAir' },
};

function pickAiProgramTrait(doctrine: DoctrineId, branch: ModelBranch): TraitId {
  const preferred = AI_DOCTRINE_TRAITS[doctrine]?.[branch];
  return preferred && BRANCH_TRAITS[branch].includes(preferred) ? preferred : BRANCH_TRAITS[branch][0];
}

/**
 * Yapay zekâ, şartları sağlıyor ve hazinesi toplam maliyetin 1,5 katından fazlaysa
 * önce mevcut ×0,9 yerli modelini geliştirir, yoksa en zayıf kolunda yeni yerli program başlatır.
 */
function maybeStartDefenseProgram(state: GameState, id: string): GameState {
  const me = state.countries[id];
  if (!me || (me.programs?.length ?? 0) >= MAX_ACTIVE_PROGRAMS) return state;
  const custom = state.customModels;

  // 1) Mevcut ×0,9 yerli modeli ×1,0'a yükseltme fırsatı
  for (const m of upgradeableModels(me, custom)) {
    if (canStartUpgradeProgram(me, m.id, custom)) continue;
    const { totalCost } = programCostAndDays(me, m.generation as ProgramGeneration, 'upgrade');
    if (me.treasury > 1.5 * totalCost) {
      return startUpgradeProgram(state, id, m.id);
    }
  }

  // 2) En zayıf kolda yeni yerli model programı: en düşük program eşiği 100B $ GSYİH
  if (me.gdp < 1e11) return state;
  const branches: ModelBranch[] = me.coastal ? ['armor', 'air', 'navy', 'drones'] : ['armor', 'air', 'drones'];
  const totalPower = Math.max(1, UNIT_TYPES.reduce((sum, u) => sum + branchPower(me, u, custom), 0));
  const desiredShares: Record<ModelBranch, number> = me.coastal
    ? { armor: 0.22, air: 0.2, navy: 0.14, drones: 0.14 }
    : { armor: 0.26, air: 0.22, navy: 0, drones: 0.16 };

  const orderedBranches = [...branches].sort((a, b) => {
    const defA = desiredShares[a] - branchPower(me, a, custom) / totalPower;
    const defB = desiredShares[b] - branchPower(me, b, custom) / totalPower;
    return defB - defA;
  });

  for (const branch of orderedBranches) {
    const trait = pickAiProgramTrait(me.doctrine, branch);
    for (const gen of [4, 3, 2] as const) {
      if (hasOwnModelAtGen(me, branch, gen, custom)) break;
      if (canStartProgram(me, branch, gen, trait, custom)) continue;
      const { totalCost } = programCostAndDays(me, gen, 'new');
      if (me.treasury > 1.5 * totalCost) {
        return startProgram(state, id, { branch, generation: gen, trait });
      }
    }
  }
  return state;
}

/** AI tehdit altındayken dost teknoloji liderlerinden silah paketi satın alabilir. */
/** Parası olan ama geride kalan ülke dostundan askerî teknoloji alır. */
function maybeBuyTech(state: GameState, id: string, topByGdp: string[]): GameState {
  const me = state.countries[id];
  if (me.treasury < TECH_FUND) return state;
  for (const s of topByGdp) {
    if (s === id || !state.countries[s] || getRelation(state, id, s) < 25 || techScore(state.countries[s]) <= techScore(me)) continue;
    const tech = techsForSale(state, id, s)[0];
    if (tech && me.treasury > 3 * techPrice(me, tech) && !techBuyBlock(state, id, s, tech)) return buyTech(state, id, s, tech);
  }
  return state;
}

function maybeBuyArms(state: GameState, id: string, topByGdp: string[]): GameState {
  const me = state.countries[id];
  if (!me || me.treasury <= 0) return state;
  const suppliers = topByGdp
    .filter((s) => s !== id && !isHuman(state, s) && state.countries[s] && techScore(state.countries[s]) >= techScore(me) + 6)
    .filter((s) => getRelation(state, id, s) >= 10)
    .sort((a, b) => getRelation(state, id, b) - getRelation(state, id, a));

  if (suppliers.length === 0) return state;
  const sellerId = suppliers[0];
  const seller = state.countries[sellerId];

  // En ihtiyaç duyulan ileri birlik paketini seç
  const unitPref: TradableUnit[] = me.coastal && me.forces.navy < 8 ? ['navy', 'drones', 'air', 'armor'] : ['drones', 'armor', 'air'];
  for (const unitType of unitPref) {
    if (!TRADABLE_UNITS.includes(unitType)) continue;
    const price = armsPackagePrice(seller, unitType, state.customModels, armsDeliveryModel(seller, unitType, state.customModels, hasTreaty(state, id, sellerId, 'alliance')));
    if (me.treasury < price * 2.5) continue;
    if (evaluateArmsBuy(state, id, sellerId, unitType).accepted) {
      return buyArms(state, id, sellerId, unitType).state;
    }
  }
  return state;
}

/** Boyun eğdirmek istediği komşuya gücü henüz yetmeyen ülke silahlanır. */
function isArming(state: GameState, id: string): boolean {
  const a = ambitionOf(state, id);
  return a?.kind === 'dominate' && state.countries[a.target!] !== undefined && attackOdds(state, id, a.target!) < warTemper(state, id, a.target!).ratio;
}

export function militaryAction(state: GameState, id: string, topByGdp: string[]): GameState {
  if (!state.countries[id] || isHuman(state, id)) return state;
  const neighbors = (state.neighbors[id] ?? []).filter((n) => state.countries[n]);
  const enemyOf = (w: War) => (w.attacker === id ? w.defender : w.attacker);
  const wars = warsOf(state, id);

  let next = maybeAdoptDoctrine(setDefenseStock(state, id, wantsStock(state, id)), id);
  next = adjustDeployments(next, id);

  for (const w of wars) {
    const enemy = enemyOf(w);
    const advantage = w.attacker === id ? w.control : -w.control;
    const meNow = next.countries[id];
    const multiFrontStrain = wars.length >= 2 && advantage < 10;
    const broke = meNow !== undefined && economicStrain(meNow) >= BROKE;
    const tired = willOf(w, willSide(w, id)) <= WILL_TIRED;
    const exhausted = broke || (meNow?.warExhaustion ?? 0) >= 60;

    if (isHuman(state, enemy)) {
      const peaceCdKey = `aipeace:${id}>${enemy}`;
      const wantsOut = tired || exhausted || multiFrontStrain || warDays(state, w) > LONG_WAR_DAYS || ceasefireCall(next, id, enemy) > 0;
      if (wantsOut && !pactBound(next, w) && (next.cooldowns[peaceCdKey] ?? -1) <= next.day) {
        const reason =
          multiFrontStrain
            ? tx('Çok cepheli baskı nedeniyle ateşkes ve barış teklifi')
            : broke
              ? tx('Ekonomisi savaşı kaldıramadığı için barış teklifi')
              : exhausted
              ? tx('Yüksek savaş yorgunluğu nedeniyle barış teklifi')
              : advantage < 0
                ? tx('Cephe kayıpları sonrası barış teklifi')
                : tx('Uzayan çatışmayı sonlandırmak için barış teklifi');
        const offered = asSeat(next, enemy, (s) =>
          enqueueIncomingProposal(s, {
            id: `prop:${id}:peace:${s.day}`,
            from: id,
            kind: 'peace',
            createdDay: s.day,
            expiresDay: s.day + PROPOSAL_TTL_DAYS,
            summary: reason,
          }),
        );
        next = { ...offered, cooldowns: { ...offered.cooldowns, [peaceCdKey]: next.day + AI_PEACE_OFFER_COOLDOWN } };
      }
      continue;
    }

    const score = warScoreFor(next, w, id);
    // YZ yüksek tehditte veya aşırı yayılmada tam ilhak yerine uydu/tazminatla yetinir
    if (score >= 70 && ((meNow?.threat ?? 0) >= 35 || overextensionOf(next, id) >= 40)) {
      const aim = victoryAim(next, id, enemy);
      const settled = settlePeace(next, id, enemy, aim);
      if (settled.ok) return adjustDeployments(settled.state, id);
    }
    if (tired || exhausted || multiFrontStrain || warDays(state, w) > LONG_WAR_DAYS || ceasefireCall(next, id, enemy) > 0) {
      const after = proposePeace(next, id, enemy).state;
      return isAtWar(after, id, enemy) ? after : adjustDeployments(after, id);
    }
  }

  next = tendArmy(next, id);
  const me = next.countries[id];
  const threats = neighbors.filter((n) => isAtWar(next, id, n) || getRelation(next, id, n) < RIVAL_THRESHOLD);
  const maxThreat = Math.max(0, ...threats.map((n) => strength(next.countries[n], next.customModels)));
  const underThreat = wars.length > 0 || (threats.length > 0 && strength(me, next.customModels) < RECRUIT_TRIGGER * maxThreat);

  if ((underThreat || isArming(next, id) || racing(next, id)) && (wars.length > 0 || !armyTooDear(next, id))) {
    const afterTech = maybeBuyTech(next, id, topByGdp);
    if (afterTech !== next) return afterTech;
    // Önce uygun silah ithalatı, yoksa yerli üretim
    const afterArms = maybeBuyArms(next, id, topByGdp);
    if (afterArms !== next) return afterArms;
    // Önce nitelik: kasası yeten ülke erlerini komando ve özel kuvvet olarak yetiştirir
    const elite = ELITE_IDS.find((e) => !trainBlock(next, id, e) && next.countries[id].treasury > 2.2 * trainCost(next.countries[id], e));
    if (elite) return trainElite(next, id, elite);
    const order = chooseAiUnitOrder(next, id);
    if (order) return orderUnits(next, id, order.unitType, order.count, order.cls);
  }

  // Kritik tehdit oluşturan saldırgana karşı koalisyon müdahalesi (zorluk derecesine göre eşik daralır)
  const aggro = difficultyOf(state).aiBalanceAggro;
  if (wars.length === 0 && me.stability > 40 && (me.demilitarizedUntil ?? 0) <= next.day) {
    for (const [targetId, col] of Object.entries(next.coalitions ?? {})) {
      if (!col.members.includes(id) || !next.countries[targetId]) continue;
      const target = next.countries[targetId];
      // Kolektif güvenlik süren saldırıya karşılık verir: barıştaki ya da yalnızca savunan hedefe yaptırım ve silah
      // yardımı sürer ama savaş açılmaz. (Aksi hâlde eşiği aşmış bir büyük güç her yıl işgal edilir ve geniş
      // ittifak ağı yüzünden zincirleme dünya savaşları doğar.)
      if (!coalitionMayStrike(next, targetId)) continue; // silahlıya karşı yalnız yaptırım ve yardım
      if (canDeclareWar(next, id, targetId)) continue;
      const colStrength = col.members.reduce((s, m) => s + (next.countries[m] ? strength(next.countries[m], next.customModels) : 0), 0);
      if (colStrength >= strength(target, next.customModels) * (aggro > 1.2 ? 0.78 : 0.9) * dares(next, id, targetId)) {
        let intervened = declareWar(next, id, targetId, true);
        const activeCol = coalitionAgainst(intervened, targetId);
        if (activeCol) {
          let joined = 1;
          for (const ally of activeCol.members) {
            if (joined >= 3) break;
            if (ally === id || ally === targetId || isAtWar(intervened, ally, targetId)) continue;
            if (!canDeclareWar(intervened, ally, targetId)) {
              intervened = declareWar(intervened, ally, targetId, true);
              joined++;
            }
          }
          intervened = {
            ...intervened,
            coalitions: {
              ...intervened.coalitions,
              [targetId]: { ...activeCol, lastInterventionDay: intervened.day },
            },
          };
        }
        return intervened;
      }
    }
  }

  if (wars.length === 0) {
    // 1) Devam eden savaş hazırlığı (sınır yığınağı) varsa yeniden değerlendir: caydırıldıysa geri çekil, süresi dolduysa saldır
    const prep = activeWarPrep(next, id);
    if (prep && plannedAttackBy(next, id)) return adjustDeployments(next, id); // günü ve kararı önceden belli
    if (prep) {
      const pk = warPrepKey(id, prep.target);
      const clearPrep = (st: GameState) => {
        const { [pk]: _drop, ...cooldowns } = st.cooldowns;
        return { ...st, cooldowns };
      };
      const stillValid =
        me.stability > WAR_MIN_STABILITY &&
        !isDigesting(next, id) &&
        (me.warExhaustion ?? 0) < 40 &&
        economicStrain(me) < TIRED &&
        !hasTreaty(next, id, prep.target, 'nonAggression') &&
        !areBlocPartners(next, id, prep.target) &&
        !canDeclareWar(next, id, prep.target) &&
        getRelation(next, id, prep.target) < warTemper(next, id, prep.target).hate + 10;
      const oddsOk = stillValid && worthAttacking(next, id, prep.target, warTemper(next, id, prep.target).ratio * 0.92);
      if (!oddsOk) {
        let backedOff = adjustDeployments(clearPrep(next), id);
        if (isHuman(backedOff, prep.target)) {
          backedOff = logForPlayer(backedOff, [prep.target], tx`${me.name} sınırındaki savaş hazırlığını caydırıcılık nedeniyle geri çekti`);
        }
        return backedOff;
      }
      if (next.day >= prep.readyDay) {
        return declareWar(clearPrep(next), id, prep.target);
      }
      // Hazırlık sürüyor: sınır yığınağını koru ve bir sonraki turu bekle
      return adjustDeployments(next, id);
    }

    if (me.stability > WAR_MIN_STABILITY && !isDigesting(next, id) && (me.warExhaustion ?? 0) < 35 && economicStrain(me) < TIRED && overextensionOf(next, id) < 45) {
      // Kara hedefleri: öfke eşiği ve gereken güç üstünlüğü tutumdan gelir; ani savaş yerine 30 günlük sınır yığınağı başlatır
      const targets = neighbors
        .filter((n) => getRelation(next, id, n) < warTemper(next, id, n).hate - caution(next, id, n) && !hasTreaty(next, id, n, 'nonAggression') && !areBlocPartners(next, id, n))
        .filter((n) => !(isHuman(state, n) && state.day < PLAYER_GRACE_DAYS + patienceDays(state, id, n)))
        .filter((n) => !canDeclareWar(next, id, n))
        .sort((x, y) => getRelation(next, id, x) - getRelation(next, id, y) || (x < y ? -1 : 1));
      if (targets.length > 0) {
        for (const n of targets) {
          if (worthAttacking(next, id, n, warTemper(next, id, n).ratio)) {
            const pk = warPrepKey(id, n);
            let prepped: GameState = { ...next, cooldowns: { ...next.cooldowns, [pk]: next.day + prepDays(next, id, n, WAR_PREP_DAYS) } };
            prepped = adjustRelation(prepped, id, n, -6);
            prepped = adjustDeployments(prepped, id);
            if (isHuman(prepped, n)) {
              prepped = logForPlayer(prepped, [n], tx`Sınır uyarısı: ${me.name} sınırına asker yığıyor, savaş hazırlığı tespit edildi!`);
            }
            return prepped;
          }
        }
      }

      // Denizaşırı deniz gücü hedefleri (güçlü donanmaya sahip kıyı ülkeleri için)
      if (me.coastal && me.forces.navy >= MIN_NAVY_FOR_OVERSEAS * 3) {
        const seaTargets = topByGdp
          .filter((n) => n !== id && !neighbors.includes(n) && next.countries[n]?.coastal)
          .filter((n) => getRelation(next, id, n) < OVERSEAS_HATE - caution(next, id, n) && !hasTreaty(next, id, n, 'nonAggression') && !areBlocPartners(next, id, n))
          .filter((n) => !(isHuman(state, n) && state.day < PLAYER_GRACE_DAYS))
          .filter((n) => !canDeclareWar(next, id, n));
        for (const n of seaTargets) {
          const enemy = next.countries[n];
          if (
            worthAttacking(next, id, n, 2.3 * dares(next, id, n)) &&
            navalPower(me, next.customModels) >= 1.8 * Math.max(navalPower(enemy, next.customModels), 1)
          ) {
            return declareWar(next, id, n);
          }
        }
      }
    }
  }
  const improved = reviewsFleet(next, id) ? improveFleet(next, id, topByGdp) : next;
  return improved === next ? maybeStartDefenseProgram(next, id) : improved;
}

/** Geçidin tam kapanmasından zarar görecek ülke sayısı. */
function dependentsOn(state: GameState, strait: StraitId, except: string): number {
  return Object.keys(state.countries).filter((id) => id !== except && straitNeed(state, id, strait).need > DEPENDENT_NEED).length;
}

/** Savaşta düşmana geçit kapatma ve abluka, ağır yenilgide geçidi herkese kapatma, muhtaç olduğu geçidi zorla açma. */
const SIEGE_WAIT = 72; // yapay zekânın iki hamlesi arasında geçen süre
const SIEGE_GRACE = 120; // sezonun ilk beş gününde kimse sıkıştırılmaz
const SIEGE_CASH = 6; // hamleye, kaç günlük bedeli kasada varken başlar
/** Yapay zekâ da savaşmadan sıkıştırır: sevmediği, karşılık vermeye gücü yetmeyen ülkeye elindeki yatırımların açtığı hamleleri yapar. */
export function siegeAction(state: GameState, id: string): GameState {
  let next = state;
  const c = next.countries[id], mine = movesBy(next, id);
  for (const m of mine) if (getRelation(next, id, m.target) > (coalitionAgainst(next, m.target)?.members.includes(id) || next.ambitions?.active[id]?.target === m.target ? 25 : -10) || c.treasury < upkeepOf(c, m.kind) * 2) next = stopMove(next, id, m.target, m.kind);
  if (next.day < SIEGE_GRACE || (next.cooldowns[`siege:${id}`] ?? -1) > next.day || mine.length >= 3) return next;
  const open = PRESSURE_IDS.filter((k) => unlockOf(next, id, k).ok && c.treasury > upkeepOf(c, k) * SIEGE_CASH);
  if (open.length === 0) return next;
  const wars = warsOf(next, id).map((w) => (w.attacker === id ? w.defender : w.attacker));
  const aim = next.ambitions?.active[id], wants = aim?.target && ['surpass', 'dominate', 'contain'].includes(aim.kind) ? aim.target : null;
  const against = Object.keys(next.coalitions).filter((t) => coalitionAgainst(next, t)?.members.includes(id)); // koalisyon üyesi, hedefini savaşmadan da sıkıştırır
  const pool = wars.length > 0 ? wars : mine.length > 0 ? [mine[0].target] : [...new Set([...(next.neighbors[id] ?? []), ...(wants ? [wants] : []), ...against])];
  const target = pool
    .filter((t) => next.countries[t] && next.countries[t].overlordId !== id && getRelation(next, id, t) < (against.includes(t) || t === wants ? 10 : -35) && !provokes(next, id, t) && (!isHuman(next, t) || movesOn(next, t).length < 3))
    .sort((a, b) => getRelation(next, id, a) - getRelation(next, id, b) || (a < b ? -1 : 1))[0];
  if (!target) return next;
  const kind = open.filter((k) => !moveBlock(next, id, target, k)).sort((a, b) => weightOf(next, id, target, b) - weightOf(next, id, target, a))[0];
  if (!kind || weightOf(next, id, target, kind) < 5) return next;
  next = startMove(next, id, target, kind);
  return { ...next, cooldowns: { ...next.cooldowns, [`siege:${id}`]: next.day + SIEGE_WAIT } };
}

export function straitAction(state: GameState, id: string): GameState {
  const wars = warsOf(state, id);
  const shut = Object.values(state.trade?.closures ?? {}).filter((c) => c.targets === null && c.by !== id);
  if (!state.trade || (wars.length === 0 && shut.length === 0)) return state;
  let next = state;

  const enemies = wars.map((w) => (w.attacker === id ? w.defender : w.attacker)).sort();
  const mine = enemies.length > 0 ? STRAIT_IDS.filter((s) => canControl(state, s, id)) : [];
  for (const strait of mine) for (const enemy of enemies) next = closeStrait(next, strait, id, enemy);

  const own = wars.filter((w) => !w.allyOf); // müttefik için girdiği savaşta bu kadar ileri gitmez
  const losing = own.some((w) => (w.attacker === id ? w.control : -w.control) <= LOSING_CONTROL);
  const cooldown = `strait:${id}`;
  if (losing && mine.length > 0 && (next.cooldowns[cooldown] ?? -1) <= next.day) {
    const reach = (strait: StraitId) => (mine.length > 1 ? dependentsOn(state, strait, id) : 0);
    const widest = mine.map((strait) => ({ strait, reach: reach(strait) })).reduce((best, x) => (x.reach > best.reach ? x : best)).strait;
    const closed = closeStrait(next, widest, id, null);
    if (closed !== next) next = { ...closed, cooldowns: { ...closed.cooldowns, [cooldown]: next.day + CLOSURE_COOLDOWN_DAYS } };
  }

  if (own.length > 0 && next.countries[id].forces.navy >= MIN_NAVY_FOR_OVERSEAS * 3) {
    const rivals = own.map((w) => (w.attacker === id ? w.defender : w.attacker)).sort();
    for (const rival of rivals) if (!blockadeBlock(next, id, rival) && blockadeRatio(next, id, rival) >= BLOCKADE_MARGIN) next = setBlockade(next, id, rival, true);
  }

  for (const { strait, since } of shut) {
    if (next.day - since < FORCE_PATIENCE_DAYS || straitNeed(next, id, strait).need <= FORCE_NEED) continue;
    if (!forceBlock(next, strait, id)) next = forceOpen(next, strait, id);
  }
  return next;
}

/** Uzaktaki oyuncunun danışmanı: maliye, Ar-Ge ve tedarik. Savaş açmaz, anlaşma imzalamaz ya da bozmaz. */
export function runAdvisor(state: GameState, id: string, topByGdp: string[]): GameState {
  if (!state.countries[id]) return state;
  return supplyAction(researchAction(financeAction(economyAction(state, id), id, topByGdp), id), id);
}

/** Bir yapay zekâ ülkesinin tek karar turu: hedef, ekonomi, Ar-Ge, tedarik, diplomasi, geçitler ve askeri/silah eylemleri. */
export function runAi(state: GameState, countryId: string, topByGdp?: string[]): GameState {
  if (!state.countries[countryId] || isHuman(state, countryId)) return state;
  const top = topByGdp ?? topCountriesByGdp(state);
  const afterEconomy = financeAction(economyAction(nuclearAction(pursueAmbition(stepAmbition(state, countryId), countryId), countryId), countryId), countryId, top);
  const afterResearch = plantAction(researchAction(afterEconomy, countryId), countryId);
  const afterDiplomacy = diplomacyAction(supplyAction(afterResearch, countryId), countryId, top);
  return militaryAction(siegeAction(straitAction(afterDiplomacy, countryId), countryId), countryId, top);
}
