import { setSpending, setTaxRate } from './actions';
import { armsPackagePrice, buyArms, evaluateArmsBuy, TRADABLE_UNITS, type TradableUnit } from './diplomacy/arms';
import { alliesIndex, buildDiplomacyIndex } from './diplomacy/effects';
import { getRelation, hasTreaty, isSanctioning, sanctionKey } from './diplomacy/relations';
import { cancelTreaty, evaluateProposal, imposeSanction, liftSanction, proposeTreaty } from './diplomacy/treaties';
import { branchPower, canDeployTo, MIN_NAVY_FOR_OVERSEAS, navalPower, setDeployment, strength } from './military/forces';
import { bestBuildableModel, modelUnitCost } from './military/models';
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
import { DOCTRINES, UNITS } from './military/units';
import { canChangeDoctrine, canDeclareWar, declareWar, isAtWar, isDigesting, PLAYER_GRACE_DAYS, proposePeace, setDoctrine, setWarStance, warsOf } from './military/war';
import { TECH_IDS, TECHS } from './tech/catalog';
import { canStartResearch, maxResearchSlots, startResearch, techScore } from './tech/engine';
import { UNIT_TYPES, type DoctrineId, type GameState, type ModelBranch, type ProgramGeneration, type TechId, type TraitId, type TreatyType, type UnitType, type War } from './types';

export const AI_PERIOD_DAYS = 30;
const TOP_GDP_CANDIDATES = 20;
const HATE_THRESHOLD = -50;
const SOUR_TREATY_THRESHOLD = -30;
const AI_TRADE_ROOM = 7;
const SANCTION_MAX_DAYS = 730;
const SANCTION_COOLDOWN_DAYS = 365;
const MAX_AI_TAX = 0.45;
const MIN_AI_TAX_CUT = 0.2;
const MAX_AI_HEALTH = 0.12;
const UNREST = 40;
const LOW_SUPPORT = 40;
const ELECTION_CAMPAIGN_DAYS = 365;

/** Ülkeler 30 güne yayılarak, sıralarına göre kaydırılmış günlerde karar verir. */
export function aiActsToday(day: number, countryIndex: number): boolean {
  return (day + countryIndex) % AI_PERIOD_DAYS === 0;
}

export function topCountriesByGdp(state: GameState, n = TOP_GDP_CANDIDATES): string[] {
  return Object.values(state.countries)
    .sort((x, y) => y.gdp - x.gdp || (x.id < y.id ? -1 : 1))
    .slice(0, n)
    .map((c) => c.id);
}

function economyAction(state: GameState, id: string): GameState {
  const c = state.countries[id];
  if (c.treasury === 0) return c.taxRate < MAX_AI_TAX ? setTaxRate(state, id, Math.min(MAX_AI_TAX, c.taxRate + 0.02)) : state;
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

/** Yapay zekâ, boş Ar-Ge yuvalarında mevcut stratejik ihtiyacına göre teknoloji araştırır. */
function researchAction(state: GameState, id: string): GameState {
  const c = state.countries[id];
  if (!c) return state;
  const slots = maxResearchSlots(c);
  if (c.research.length >= slots) return state;

  const available = TECH_IDS.filter((tid) => !canStartResearch(c, tid));
  if (available.length === 0) return state;

  const atWar = warsOf(state, id).length > 0;
  const debtRatio = c.debt / Math.max(c.gdp, 1);

  const scoreTech = (tid: TechId): number => {
    const def = TECHS[tid];
    let score = (5 - def.tier) * 10;
    if (atWar && def.branch === 'military') score += 30;
    if (atWar && def.branch === 'cyber') score += 18;
    if (!atWar && def.branch === 'economy') score += 20;
    if (debtRatio > 0.8 && def.branch === 'economy') score += 25;
    if (def.id === 'ind_automation' || def.id === 'ind_modular') score += 22;
    if (c.coastal && def.id === 'ind_ports') score += 14;
    return score;
  };

  available.sort((a, b) => scoreTech(b) - scoreTech(a) || a.localeCompare(b));
  return startResearch(state, id, available[0]);
}

/** Komşular ∪ komşuların komşuları ∪ en büyük ekonomiler; ilişkiye göre azalan, eşitlikte kimliğe göre sıralı. */
function candidates(state: GameState, id: string, topByGdp: string[]): string[] {
  const near = state.neighbors[id] ?? [];
  const twoHop = near.flatMap((n) => state.neighbors[n] ?? []);
  const set = new Set([...near, ...twoHop, ...topByGdp]);
  set.delete(id);
  return [...set]
    .filter((c) => state.countries[c])
    .sort((x, y) => getRelation(state, id, y) - getRelation(state, id, x) || (x < y ? -1 : 1));
}

function wantsTreaty(state: GameState, id: string, other: string, type: TreatyType): boolean {
  if (other === state.playerId || hasTreaty(state, id, other, type)) return false;
  if (type === 'trade') {
    const counts = buildDiplomacyIndex(state).tradeCount;
    if ((counts[id] ?? 0) >= AI_TRADE_ROOM || (counts[other] ?? 0) >= AI_TRADE_ROOM) return false;
  }
  const relation = getRelation(state, id, other);
  if (type === 'alliance' && relation < 40) return false;
  if (type === 'nonAggression' && (relation < 10 || !(state.neighbors[id] ?? []).includes(other))) return false;
  return evaluateProposal(state, id, other, type).accepted;
}

function diplomacyAction(state: GameState, id: string, topByGdp: string[]): GameState {
  const list = candidates(state, id, topByGdp);
  const coolingDown = (c: string) => (state.cooldowns[sanctionKey(id, c)] ?? -1) > state.day;
  const hated = list.find((c) => getRelation(state, id, c) < HATE_THRESHOLD && !isSanctioning(state, id, c) && !coolingDown(c));
  if (hated) return imposeSanction(state, id, hated);

  const own = Object.values(state.sanctions).filter((s) => s.by === id && state.countries[s.target]).sort((x, y) => (x.target < y.target ? -1 : 1));
  const expired = own.find((s) => state.day - s.since >= SANCTION_MAX_DAYS && !isAtWar(state, id, s.target))?.target;
  if (expired) {
    const lifted = liftSanction(state, id, expired);
    return { ...lifted, cooldowns: { ...lifted.cooldowns, [sanctionKey(id, expired)]: state.day + SANCTION_COOLDOWN_DAYS } };
  }

  const sour = Object.values(state.treaties)
    .filter((t) => (t.type === 'trade' || t.type === 'nonAggression') && (t.a === id || t.b === id))
    .map((t) => ({ type: t.type, other: t.a === id ? t.b : t.a }))
    .filter((x) => state.countries[x.other] && getRelation(state, id, x.other) < SOUR_TREATY_THRESHOLD)
    .sort((x, y) => (x.other + x.type < y.other + y.type ? -1 : 1))[0];
  if (sour) return cancelTreaty(state, id, sour.other, sour.type);

  for (const type of ['alliance', 'nonAggression', 'trade'] as const) {
    const partner = list.find((c) => wantsTreaty(state, id, c, type));
    if (partner) return proposeTreaty(state, id, partner, type).state;
  }

  const forgiven = own.find((s) => getRelation(state, id, s.target) >= HATE_THRESHOLD)?.target;
  return forgiven ? liftSanction(state, id, forgiven) : state;
}

const AT_WAR_DEPLOY_SHARE = 0.8;
const PEACE_DEPLOY_SHARE = 0.3;
const RIVAL_THRESHOLD = -30;
const WAR_HATE_THRESHOLD = -70;
const LOSING_ADVANTAGE = -20;
const LONG_WAR_DAYS = 365;
const RECRUIT_TRIGGER = 0.85;
const WAR_STRENGTH_RATIO = 3; // savaş açmak için hedef + yakın müttefiklerinin gücünün en az bu katı
const WAR_MIN_STABILITY = 50;

/** Askerlerin belli bir payını hedef cephelere ağırlıklarına göre dağıtır; diğer cepheleri boşaltır. */
function redeploy(state: GameState, id: string, targets: string[], share: number, weight: (target: string) => number): GameState {
  let next = state;
  for (const key of Object.keys(state.deployments)) {
    const [from, to] = key.split('>');
    if (from === id) next = setDeployment(next, id, to, 0);
  }
  if (targets.length === 0) return next;
  const total = (next.countries[id]?.troops ?? 0) * share;
  const weights = targets.map((t) => Math.max(0, weight(t)));
  const sum = weights.reduce((a, b) => a + b, 0);
  targets.forEach((t, i) => {
    next = setDeployment(next, id, t, total * (sum > 0 ? weights[i] / sum : 1 / targets.length));
  });
  return next;
}

/** Saldırana komşu olan, hedefin müttefiklerinin toplam gücü. */
function nearbyAlliesStrength(state: GameState, attacker: string, target: string): number {
  const near = state.neighbors[attacker] ?? [];
  return (alliesIndex(state)[target] ?? [])
    .filter((ally) => ally !== attacker && near.includes(ally) && state.countries[ally] && !hasTreaty(state, attacker, ally, 'alliance'))
    .reduce((s, ally) => s + strength(state.countries[ally], state.customModels), 0);
}

/** Savaştaysa askerlerin %80'i tüm savaş cephelerine (kara + denizaşırı), değilse %30'u hasım komşulara. */
function adjustDeployments(state: GameState, id: string): GameState {
  const neighbors = (state.neighbors[id] ?? []).filter((n) => state.countries[n]);
  const wars = warsOf(state, id);
  if (wars.length > 0) {
    const fronts = wars.map((w) => (w.attacker === id ? w.defender : w.attacker)).filter((e) => canDeployTo(state, id, e));
    return redeploy(state, id, fronts, AT_WAR_DEPLOY_SHARE, (e) => strength(state.countries[e], state.customModels));
  }
  const rivals = neighbors.filter((n) => getRelation(state, id, n) < RIVAL_THRESHOLD);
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

/** AI, 5 birlik kolunda eksik olan birimi seçerek dengeli üretim yapar. */
function chooseAiUnitOrder(state: GameState, id: string): { unitType: UnitType; count: number } | null {
  const me = state.countries[id];
  if (!me) return null;
  const custom = state.customModels;
  const totalPower = Math.max(1, UNIT_TYPES.reduce((sum, u) => sum + branchPower(me, u, custom), 0));
  const desiredShares: Record<UnitType, number> = me.coastal
    ? { infantry: 0.3, armor: 0.22, air: 0.2, navy: 0.14, drones: 0.14 }
    : { infantry: 0.36, armor: 0.26, air: 0.22, navy: 0, drones: 0.16 };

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
    const perUnit = unitType === 'infantry' ? unitCost(me, unitType) : modelUnitCost(me, bestBuildableModel(me, unitType, custom), custom);
    if (actual >= 1 && me.treasury > 2.2 * actual * perUnit) {
      return { unitType, count: actual };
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
function maybeBuyArms(state: GameState, id: string, topByGdp: string[]): GameState {
  const me = state.countries[id];
  if (!me || me.treasury <= 0) return state;
  const suppliers = topByGdp
    .filter((s) => s !== id && state.countries[s] && techScore(state.countries[s]) >= techScore(me) + 6)
    .filter((s) => getRelation(state, id, s) >= 10)
    .sort((a, b) => getRelation(state, id, b) - getRelation(state, id, a));

  if (suppliers.length === 0) return state;
  const sellerId = suppliers[0];
  const seller = state.countries[sellerId];

  // En ihtiyaç duyulan ileri birlik paketini seç
  const unitPref: TradableUnit[] = me.coastal && me.forces.navy < 8 ? ['navy', 'drones', 'air', 'armor'] : ['drones', 'armor', 'air'];
  for (const unitType of unitPref) {
    if (!TRADABLE_UNITS.includes(unitType)) continue;
    const price = armsPackagePrice(seller, unitType, state.customModels);
    if (me.treasury < price * 2.5) continue;
    if (evaluateArmsBuy(state, id, sellerId, unitType).accepted) {
      return buyArms(state, id, sellerId, unitType).state;
    }
  }
  return state;
}

export function militaryAction(state: GameState, id: string, topByGdp: string[]): GameState {
  if (!state.countries[id] || id === state.playerId) return state;
  const neighbors = (state.neighbors[id] ?? []).filter((n) => state.countries[n]);
  const enemyOf = (w: War) => (w.attacker === id ? w.defender : w.attacker);
  const wars = warsOf(state, id);

  let next = maybeAdoptDoctrine(state, id);
  next = adjustDeployments(next, id);

  // Aktif savaşlarda cephe duruşunu dinamik ayarla
  for (const w of wars) {
    const enemy = enemyOf(w);
    const enemyCountry = next.countries[enemy];
    const meNow = next.countries[id];
    if (!enemyCountry || !meNow) continue;
    const ratio = strength(meNow, next.customModels) / Math.max(strength(enemyCountry, next.customModels), 1);
    const desiredStance = ratio >= 1.45 ? 'assault' : ratio <= 0.8 ? 'defense' : 'balanced';
    next = setWarStance(next, id, enemy, desiredStance);
  }

  for (const w of wars) {
    const enemy = enemyOf(w);
    if (enemy === state.playerId) continue;
    const advantage = w.attacker === id ? w.control : -w.control;
    if (advantage <= LOSING_ADVANTAGE || state.day - w.since > LONG_WAR_DAYS) {
      const after = proposePeace(next, id, enemy).state;
      return isAtWar(after, id, enemy) ? after : adjustDeployments(after, id);
    }
  }

  const me = next.countries[id];
  const threats = neighbors.filter((n) => isAtWar(next, id, n) || getRelation(next, id, n) < RIVAL_THRESHOLD);
  const maxThreat = Math.max(0, ...threats.map((n) => strength(next.countries[n], next.customModels)));
  const underThreat = wars.length > 0 || (threats.length > 0 && strength(me, next.customModels) < RECRUIT_TRIGGER * maxThreat);

  if (underThreat) {
    // Önce uygun silah ithalatı, yoksa yerli üretim
    const afterArms = maybeBuyArms(next, id, topByGdp);
    if (afterArms !== next) return afterArms;
    const order = chooseAiUnitOrder(next, id);
    if (order) return orderUnits(next, id, order.unitType, order.count);
  }

  if (wars.length === 0 && me.stability > WAR_MIN_STABILITY && !isDigesting(next, id)) {
    // Kara hedefleri
    const targets = neighbors
      .filter((n) => getRelation(next, id, n) < WAR_HATE_THRESHOLD && !hasTreaty(next, id, n, 'nonAggression'))
      .filter((n) => !(n === state.playerId && state.day < PLAYER_GRACE_DAYS))
      .sort((x, y) => getRelation(next, id, x) - getRelation(next, id, y) || (x < y ? -1 : 1));
    for (const n of targets) {
      const defence = strength(next.countries[n], next.customModels) + nearbyAlliesStrength(next, id, n);
      if (strength(me, next.customModels) >= WAR_STRENGTH_RATIO * defence) return declareWar(next, id, n);
    }

    // Denizaşırı deniz gücü hedefleri (güçlü donanmaya sahip kıyı ülkeleri için)
    if (me.coastal && me.forces.navy >= MIN_NAVY_FOR_OVERSEAS * 3) {
      const seaTargets = topByGdp
        .filter((n) => n !== id && !neighbors.includes(n) && next.countries[n]?.coastal)
        .filter((n) => getRelation(next, id, n) < -75 && !hasTreaty(next, id, n, 'nonAggression'))
        .filter((n) => !(n === state.playerId && state.day < PLAYER_GRACE_DAYS))
        .filter((n) => !canDeclareWar(next, id, n));
      for (const n of seaTargets) {
        const enemy = next.countries[n];
        if (
          strength(me, next.customModels) >= 2.3 * strength(enemy, next.customModels) &&
          navalPower(me, next.customModels) >= 1.8 * Math.max(navalPower(enemy, next.customModels), 1)
        ) {
          return declareWar(next, id, n);
        }
      }
    }
  }
  return maybeStartDefenseProgram(next, id);
}

/** Bir yapay zekâ ülkesinin tek karar turu: ekonomi, Ar-Ge, diplomasi ve askeri/silah eylemleri. */
export function runAi(state: GameState, countryId: string, topByGdp?: string[]): GameState {
  if (!state.countries[countryId] || countryId === state.playerId) return state;
  const top = topByGdp ?? topCountriesByGdp(state);
  const afterEconomy = economyAction(state, countryId);
  const afterResearch = researchAction(afterEconomy, countryId);
  const afterDiplomacy = diplomacyAction(afterResearch, countryId, top);
  return militaryAction(afterDiplomacy, countryId, top);
}
