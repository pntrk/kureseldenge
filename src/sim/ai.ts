import { setSpending, setTaxRate } from './actions';
import { alliesIndex, buildDiplomacyIndex } from './diplomacy/effects';
import { getRelation, hasTreaty, isSanctioning, sanctionKey } from './diplomacy/relations';
import { cancelTreaty, evaluateProposal, imposeSanction, liftSanction, proposeTreaty } from './diplomacy/treaties';
import { setDeployment, strength } from './military/forces';
import { orderTroops, recruitCost } from './military/recruit';
import { declareWar, isAtWar, PLAYER_GRACE_DAYS, proposePeace, warsOf } from './military/war';
import type { GameState, TreatyType, War } from './types';

export const AI_PERIOD_DAYS = 30;
const TOP_GDP_CANDIDATES = 20;
const HATE_THRESHOLD = -50;
const SOUR_TREATY_THRESHOLD = -30; // bu ilişkinin altındaki ortakla ticaret/pakt iptal edilir (yer açılır, dünya hareketlenir)
const AI_TRADE_ROOM = 7; // yapay zekâ 7 ortağı geçmez ve 7 ortaklı ülkeye teklif etmez: başkalarına (oyuncuya) yer kalır
const SANCTION_MAX_DAYS = 730; // yaptırım iki yıl sonra kaldırılır
const SANCTION_COOLDOWN_DAYS = 365; // kaldırıldıktan sonra bir yıl yeniden uygulanmaz
const MAX_AI_TAX = 0.45;
const MIN_AI_TAX_CUT = 0.2;
const MAX_AI_HEALTH = 0.12;
const UNREST = 40;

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
  return state;
}

/** Komşular ∪ komşuların komşuları ∪ en büyük ekonomiler; ilişkiye göre azalan, eşitlikte kimliğe göre sıralı. */
function candidates(state: GameState, id: string, topByGdp: string[]): string[] {
  const near = state.neighbors[id] ?? [];
  const twoHop = near.flatMap((n) => state.neighbors[n] ?? []); // komşuların komşuları: bölgesel ortaklar
  const set = new Set([...near, ...twoHop, ...topByGdp]);
  set.delete(id);
  return [...set]
    .filter((c) => state.countries[c])
    .sort((x, y) => getRelation(state, id, y) - getRelation(state, id, x) || (x < y ? -1 : 1));
}

function wantsTreaty(state: GameState, id: string, other: string, type: TreatyType): boolean {
  if (other === state.playerId || hasTreaty(state, id, other, type)) return false; // oyuncu adına imza atılmaz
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

  // Kendi yaptırımlarının tümü taranır (hedef aday listesinden çıkmış olsa da).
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
const RECRUIT_SHARE = 0.005;
const RECRUIT_TRIGGER = 0.8;
const WAR_STRENGTH_RATIO = 2;
const WAR_MIN_STABILITY = 50;

/** Askerlerin belli bir payını hedef cephelere ağırlıklarına göre dağıtır; diğer cepheleri boşaltır. */
function redeploy(state: GameState, id: string, targets: string[], share: number, weight: (target: string) => number): GameState {
  // Önce tüm cepheler boşaltılır; aksi hâlde büyümesi gereken cephe, küçülecek cephenin eski değeriyle kırpılır.
  let next = state;
  for (const key of Object.keys(state.deployments)) {
    const [from, to] = key.split('>');
    if (from === id) next = setDeployment(next, id, to, 0);
  }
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
    .reduce((s, ally) => s + strength(state.countries[ally]), 0);
}

/** Askeri karar: konuşlandırma ayarı ve en fazla bir eylem (barış, asker toplama ya da savaş ilanı). */
/** Savaştaysa askerlerin %80'i savaş cephelerine (düşman gücüyle orantılı), değilse %30'u hasım komşulara. */
function adjustDeployments(state: GameState, id: string): GameState {
  const neighbors = (state.neighbors[id] ?? []).filter((n) => state.countries[n]);
  const wars = warsOf(state, id);
  if (wars.length > 0) {
    const fronts = wars.map((w) => (w.attacker === id ? w.defender : w.attacker)).filter((e) => neighbors.includes(e));
    return redeploy(state, id, fronts, AT_WAR_DEPLOY_SHARE, (e) => strength(state.countries[e]));
  }
  const rivals = neighbors.filter((n) => getRelation(state, id, n) < RIVAL_THRESHOLD);
  return redeploy(state, id, rivals, PEACE_DEPLOY_SHARE, () => 1);
}

export function militaryAction(state: GameState, id: string): GameState {
  if (!state.countries[id] || id === state.playerId) return state;
  const neighbors = (state.neighbors[id] ?? []).filter((n) => state.countries[n]);
  const enemyOf = (w: War) => (w.attacker === id ? w.defender : w.attacker);
  const wars = warsOf(state, id);
  let next = adjustDeployments(state, id);

  for (const w of wars) {
    const enemy = enemyOf(w);
    if (enemy === state.playerId) continue; // oyuncuya barış teklif edilmez
    const advantage = w.attacker === id ? w.control : -w.control;
    if (advantage <= LOSING_ADVANTAGE || state.day - w.since > LONG_WAR_DAYS) {
      const after = proposePeace(next, id, enemy).state;
      // Barış kabul edildiyse askerler eski cepheden hemen yeni duruma göre dağıtılır.
      return isAtWar(after, id, enemy) ? after : adjustDeployments(after, id);
    }
  }

  const me = next.countries[id];
  const threats = neighbors.filter((n) => isAtWar(next, id, n) || getRelation(next, id, n) < RIVAL_THRESHOLD);
  const maxThreat = Math.max(0, ...threats.map((n) => strength(next.countries[n])));
  if (threats.length > 0 && strength(me) < RECRUIT_TRIGGER * maxThreat) {
    const count = me.population * RECRUIT_SHARE;
    if (me.treasury > 2 * recruitCost(me, count)) return orderTroops(next, id, count);
  }

  if (wars.length === 0 && me.stability > WAR_MIN_STABILITY) {
    const targets = neighbors
      .filter((n) => getRelation(next, id, n) < WAR_HATE_THRESHOLD && !hasTreaty(next, id, n, 'nonAggression'))
      .filter((n) => !(n === state.playerId && state.day < PLAYER_GRACE_DAYS)) // oyuncuya ilk yıl koruma
      .sort((x, y) => getRelation(next, id, x) - getRelation(next, id, y) || (x < y ? -1 : 1));
    for (const n of targets) {
      const defence = strength(next.countries[n]) + nearbyAlliesStrength(next, id, n);
      if (strength(me) >= WAR_STRENGTH_RATIO * defence) return declareWar(next, id, n);
    }
  }
  return next;
}

/** Bir yapay zekâ ülkesinin tek karar turu: en fazla bir ekonomi, bir diplomasi ve bir askeri eylem. */
export function runAi(state: GameState, countryId: string, topByGdp?: string[]): GameState {
  if (!state.countries[countryId] || countryId === state.playerId) return state;
  const afterEconomy = economyAction(state, countryId);
  const afterDiplomacy = diplomacyAction(afterEconomy, countryId, topByGdp ?? topCountriesByGdp(afterEconomy));
  return militaryAction(afterDiplomacy, countryId);
}
