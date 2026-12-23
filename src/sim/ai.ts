import { financeAction } from './finance/step';
import { STRAITS } from '../data/trade';
import { setSpending, setTaxRate } from './actions';
import { SELF_RELY_NEED } from './ambition/catalog';
import { pursueAmbition } from './ambition/conduct';
import { ambitionOf, stepAmbition } from './ambition/engine';
import { regionOf, warTemper } from './ambition/measure';
import { areBlocPartners, enqueueIncomingProposal, guaranteeIndependence, pickIncomingOfferForPlayer } from './diplomacy/actions';
import { armyTooDear, improveFleet, reviewsFleet, tendArmy } from './military/fleetAi';
import { armsDeliveryModel, armsPackagePrice, buyArms, evaluateArmsBuy, TRADABLE_UNITS, type TradableUnit } from './diplomacy/arms';
import { alliesIndex, buildDiplomacyIndex, type DiplomacyIndex } from './diplomacy/effects';
import { difficultyOf } from './diplomacy/geopolitics';
import { pairKey, getRelation, hasTreaty, isGuaranteeing, isSanctioning, sanctionKey } from './diplomacy/relations';
import { hash01 } from './personality';
import { cancelTreaty, evaluateProposal, imposeSanction, liftSanction, proposeTreaty, TREATY_SPECS } from './diplomacy/treaties';
import { isEnergyExporter } from './identity';
import { settlePeace, victoryAim } from './military/combat';
import { ceasefireCall } from './un/council';
import { attackOdds, FAR_HELPER } from './military/odds';
import { nuclearAction } from './nuclear/program';
import { dares, isArmed } from './nuclear/shield';
import { branchPower, canDeployTo, MIN_NAVY_FOR_OVERSEAS, navalPower, strength, warDays } from './military/forces';
import { setDefenseStock, wantsStock } from './military/materials';
import { bestProducible, productionCost } from './military/parts';
import { coalitionAgainst, overextensionOf, warScoreFor } from './military/strategy';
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
import { setStockTarget } from './trade/flow';
import { AI_RESTRICTION_DAYS, AI_STOCK_DAYS, GOOD_IDS, GOODS } from './trade/goods';
import { importValue, targetShares } from './trade/network';
import { bestRestriction, relianceOn, restrictExport } from './trade/restrictions';
import { domesticBlock, domesticCost, exposures, startDomestic } from './trade/selfReliance';
import { blockadeBlock, blockadeRatio, canControl, closeStrait, DEPENDENT_NEED, forceBlock, forceOpen, setBlockade, straitNeed } from './trade/straits';
import { rankResearch } from './tech/choice';
import { startResearch, techScore } from './tech/engine';
import { UNIT_TYPES, type Country, type DoctrineId, type GameState, type ModelBranch, type ProgramGeneration, type StraitId, type TechId, type TraitId, type TreatyType, type UnitType, type War } from './types';
import { copyTable } from './table';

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
  if (other === state.playerId || hasTreaty(state, id, other, type)) return false;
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

export const treatyCooldownKey = (id: string): string => `aitreaty:${id}`;
export const restrictKey = (by: string, target: string): string => `restrict:${by}>${target}`;

/** Kendisine bağımlı bir rakibin tedarikini 180 gün kısıtlar (en kötü ilişkiden başlayarak, turda en çok bir kez). */
function restrictRival(state: GameState, id: string, list: readonly string[]): GameState {
  if (!state.trade) return state;
  for (let i = list.length - 1; i >= 0; i--) {
    const rival = list[i];
    if (getRelation(state, id, rival) >= RESTRICT_THRESHOLD) break;
    if (rival === state.playerId && state.day < PLAYER_GRACE_DAYS) continue;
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

function diplomacyAction(state: GameState, id: string, topByGdp: string[]): GameState {
  const aggro = difficultyOf(state).aiBalanceAggro;
  const hateCutoff = aggro > 1 ? HATE_THRESHOLD + Math.round((aggro - 1) * 20) : HATE_THRESHOLD;
  const list = candidates(state, id, topByGdp);
  const coolingDown = (c: string) => (state.cooldowns[sanctionKey(id, c)] ?? -1) > state.day;
  const hated = list.find((c) => {
    const relation = getRelation(state, id, c);
    return relation < hateCutoff && relation < hateCutoff - caution(state, id, c) && !isSanctioning(state, id, c) && !coolingDown(c);
  });
  if (hated) return imposeSanction(state, id, hated);
  const restricted = restrictRival(state, id, list);
  if (restricted !== state) return restricted;

  // Büyük güçler saldırganlaşan oyuncunun komşularına karşı dengeleyici bağımsızlık garantisi verebilir
  if (state.playerId && state.day >= 90 && aggro >= 1) {
    const player = state.countries[state.playerId];
    const me = state.countries[id];
    const threatTrigger = aggro > 1.2 ? 18 : 28;
    if (
      player &&
      me &&
      me.gdp >= 4.5e11 &&
      (player.threat ?? 0) >= threatTrigger &&
      getRelation(state, id, state.playerId) < 10 &&
      !hasTreaty(state, id, state.playerId, 'alliance')
    ) {
      const playerNeighbors = state.neighbors[state.playerId] ?? [];
      for (let i = 0; i < playerNeighbors.length; i++) {
        const nb = playerNeighbors[i];
        const nbc = state.countries[nb];
        if (!nbc || nb === id || nbc.overlordId || isGuaranteeing(state, id, nb) || isAtWar(state, id, nb)) continue;
        if (nbc.gdp < player.gdp * 0.65 && getRelation(state, id, nb) >= 5 && getRelation(state, state.playerId, nb) < 15) {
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
  if (state.playerId && state.day >= 20 && list.includes(state.playerId)) {
    const offer = pickIncomingOfferForPlayer(state, id);
    if (offer) return enqueueIncomingProposal(state, offer);
  }

  const forgiven = sanctionsBy(state, id).find((s) => state.day - s.since >= FORGIVE_AFTER_DAYS && getRelation(state, id, s.target) >= HATE_THRESHOLD)?.target;
  return forgiven ? liftSanction(state, id, forgiven) : state;
}

const AT_WAR_DEPLOY_SHARE = 0.8;
const PEACE_DEPLOY_SHARE = 0.3;
const RIVAL_THRESHOLD = -30;
const LOSING_ADVANTAGE = -20;
const LONG_WAR_DAYS = 365;
const RECRUIT_TRIGGER = 0.85;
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
    const perUnit = unitType === 'infantry' ? unitCost(me, unitType) : productionCost(state, id, bestProducible(state, id, unitType));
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
  if (!state.countries[id] || id === state.playerId) return state;
  const neighbors = (state.neighbors[id] ?? []).filter((n) => state.countries[n]);
  const enemyOf = (w: War) => (w.attacker === id ? w.defender : w.attacker);
  const wars = warsOf(state, id);

  let next = maybeAdoptDoctrine(setDefenseStock(state, id, wantsStock(state, id)), id);
  next = adjustDeployments(next, id);

  // Aktif savaşlarda cephe duruşunu dinamik ayarla
  for (const w of wars) {
    const enemy = enemyOf(w);
    const enemyCountry = next.countries[enemy];
    const meNow = next.countries[id];
    if (!enemyCountry || !meNow) continue;
    const ratio = strength(meNow, next.customModels) / Math.max(strength(enemyCountry, next.customModels), 1);
    const desiredStance = ratio >= 1.45 && (meNow.warExhaustion ?? 0) < 60 ? 'assault' : ratio <= 0.85 || (meNow.warExhaustion ?? 0) >= 65 ? 'defense' : 'balanced';
    next = setWarStance(next, id, enemy, desiredStance);
  }

  for (const w of wars) {
    const enemy = enemyOf(w);
    if (enemy === state.playerId) continue;
    const advantage = w.attacker === id ? w.control : -w.control;
    const score = warScoreFor(next, w, id);
    const meNow = next.countries[id];
    // YZ yüksek tehditte veya aşırı yayılmada tam ilhak yerine uydu/tazminatla yetinir
    if (score >= 70 && ((meNow?.threat ?? 0) >= 35 || overextensionOf(next, id) >= 40)) {
      const aim = victoryAim(next, id, enemy);
      const settled = settlePeace(next, id, enemy, aim === 'annex' ? 'vassal' : aim);
      if (settled.ok) return adjustDeployments(settled.state, id);
    }
    if (advantage <= LOSING_ADVANTAGE || warDays(state, w) > LONG_WAR_DAYS || ceasefireCall(next, id, enemy) > 0) {
      const after = proposePeace(next, id, enemy).state;
      return isAtWar(after, id, enemy) ? after : adjustDeployments(after, id);
    }
  }

  next = tendArmy(next, id);
  const me = next.countries[id];
  const threats = neighbors.filter((n) => isAtWar(next, id, n) || getRelation(next, id, n) < RIVAL_THRESHOLD);
  const maxThreat = Math.max(0, ...threats.map((n) => strength(next.countries[n], next.customModels)));
  const underThreat = wars.length > 0 || (threats.length > 0 && strength(me, next.customModels) < RECRUIT_TRIGGER * maxThreat);

  if ((underThreat || isArming(next, id)) && (wars.length > 0 || !armyTooDear(next, id))) {
    // Önce uygun silah ithalatı, yoksa yerli üretim
    const afterArms = maybeBuyArms(next, id, topByGdp);
    if (afterArms !== next) return afterArms;
    const order = chooseAiUnitOrder(next, id);
    if (order) return orderUnits(next, id, order.unitType, order.count);
  }

  // Kritik tehdit oluşturan saldırgana karşı koalisyon müdahalesi (zorluk derecesine göre eşik daralır)
  const aggro = difficultyOf(state).aiBalanceAggro;
  const coalitionThreatCut = aggro > 1 ? Math.round(78 - (aggro - 1) * 18) : 78;
  if (wars.length === 0 && me.stability > 40 && (me.demilitarizedUntil ?? 0) <= next.day) {
    for (const [targetId, col] of Object.entries(next.coalitions ?? {})) {
      if (!col.members.includes(id) || !next.countries[targetId]) continue;
      const target = next.countries[targetId];
      if ((target.threat ?? 0) < coalitionThreatCut || isArmed(next, targetId)) continue; // silahlıya karşı yalnız yaptırım ve yardım
      if (targetId === next.playerId && next.day < PLAYER_GRACE_DAYS) continue;
      if (next.day - col.lastInterventionDay < 365) continue;
      // Kolektif güvenlik süren saldırıya karşılık verir: barıştaki ya da yalnızca savunan hedefe yaptırım ve silah
      // yardımı sürer ama savaş açılmaz. (Aksi hâlde eşiği aşmış bir büyük güç her yıl işgal edilir ve geniş
      // ittifak ağı yüzünden zincirleme dünya savaşları doğar.)
      if (!Object.values(next.wars).some((w) => w.attacker === targetId)) continue;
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

  if (wars.length === 0 && me.stability > WAR_MIN_STABILITY && !isDigesting(next, id) && (me.warExhaustion ?? 0) < 35 && overextensionOf(next, id) < 45) {
    // Kara hedefleri: öfke eşiği ve gereken güç üstünlüğü tutumdan gelir (dengeli: −70 ve 3 kat), hedefindeki komşuya karşı değişir
    const targets = neighbors
      .filter((n) => getRelation(next, id, n) < warTemper(next, id, n).hate - caution(next, id, n) && !hasTreaty(next, id, n, 'nonAggression') && !areBlocPartners(next, id, n))
      .filter((n) => !(n === state.playerId && state.day < PLAYER_GRACE_DAYS))
      .filter((n) => !canDeclareWar(next, id, n))
      .sort((x, y) => getRelation(next, id, x) - getRelation(next, id, y) || (x < y ? -1 : 1));
    if (targets.length > 0) {
      const alliesMap = alliesIndex(next);
      for (const n of targets) {
        if (attackOdds(next, id, n, alliesMap) >= warTemper(next, id, n).ratio) return declareWar(next, id, n);
      }
    }

    // Denizaşırı deniz gücü hedefleri (güçlü donanmaya sahip kıyı ülkeleri için)
    if (me.coastal && me.forces.navy >= MIN_NAVY_FOR_OVERSEAS * 3) {
      const seaTargets = topByGdp
        .filter((n) => n !== id && !neighbors.includes(n) && next.countries[n]?.coastal)
        .filter((n) => getRelation(next, id, n) < OVERSEAS_HATE - caution(next, id, n) && !hasTreaty(next, id, n, 'nonAggression') && !areBlocPartners(next, id, n))
        .filter((n) => !(n === state.playerId && state.day < PLAYER_GRACE_DAYS))
        .filter((n) => !canDeclareWar(next, id, n));
      const seaAllies = seaTargets.length > 0 ? alliesIndex(next) : {};
      for (const n of seaTargets) {
        const enemy = next.countries[n];
        if (
          attackOdds(next, id, n, seaAllies, FAR_HELPER) >= 2.3 * dares(next, id, n) &&
          navalPower(me, next.customModels) >= 1.8 * Math.max(navalPower(enemy, next.customModels), 1)
        ) {
          return declareWar(next, id, n);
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

/** Bir yapay zekâ ülkesinin tek karar turu: hedef, ekonomi, Ar-Ge, tedarik, diplomasi, geçitler ve askeri/silah eylemleri. */
export function runAi(state: GameState, countryId: string, topByGdp?: string[]): GameState {
  if (!state.countries[countryId] || countryId === state.playerId) return state;
  const top = topByGdp ?? topCountriesByGdp(state);
  const afterEconomy = financeAction(economyAction(nuclearAction(pursueAmbition(stepAmbition(state, countryId), countryId), countryId), countryId), countryId, top);
  const afterResearch = researchAction(afterEconomy, countryId);
  const afterDiplomacy = diplomacyAction(supplyAction(afterResearch, countryId), countryId, top);
  return militaryAction(straitAction(afterDiplomacy, countryId), countryId, top);
}
