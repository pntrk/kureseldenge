import { adjustRelation, getRelation, hasTreaty, pairKey, RELATION_LIMITS, treatyKey } from '../diplomacy/relations';
import type { ProposalResult } from '../diplomacy/treaties';
import { logForPlayer } from '../log';
import { clamp, type DoctrineId, type FrontStance, type GameState, type War } from '../types';
import { isNeighbor, MIN_NAVY_FOR_OVERSEAS } from './forces';
import { recallInvalidGroups } from './groups';
import { DOCTRINE_COOLDOWN_DAYS, DOCTRINES } from './units';

const RELATION_ON_WAR = -50;
const PACT_BREAK_STABILITY = -10;
const PACT_BREAK_RELATION = -10;
const RELATION_ON_PEACE = 10;
const PEACE_THRESHOLD = 0;
const WAR_WEARINESS_START = 365; // bu günden sonra her ay barışa +1
/** Oyunun ilk yılında yapay zekâ ülkeler oyuncuya savaş ilan edemez. */
export const PLAYER_GRACE_DAYS = 365;

/** İlhaktan sonra yapay zekânın yeni toprakları sindirdiği, yeni savaş açmadığı süre (oyuncuyu bağlamaz). */
export const CONQUEST_REST_DAYS = 730;

export function conquestKey(id: string): string {
  return `conquest:${id}`;
}

export function isDigesting(state: GameState, id: string): boolean {
  return (state.cooldowns[conquestKey(id)] ?? -1) > state.day;
}

export function warKey(a: string, b: string): string {
  return pairKey(a, b);
}

export function isAtWar(state: GameState, a: string, b: string): boolean {
  return warKey(a, b) in state.wars;
}

export function warsOf(state: GameState, id: string): War[] {
  return Object.values(state.wars).filter((w) => w.attacker === id || w.defender === id);
}

/** Kara veya denizaşırı savaş ilanının mümkün olup olmadığını kontrol eder. */
export function canDeclareWar(state: GameState, attacker: string, defender: string): string | null {
  if (attacker === defender) return 'Kendine savaş ilan edilemez';
  const att = state.countries[attacker];
  const def = state.countries[defender];
  if (!att || !def) return 'Bilinmeyen ülke';
  if (isAtWar(state, attacker, defender)) return 'Zaten savaştasınız';
  if (isNeighbor(state, attacker, defender)) return null;
  if (!att.coastal || !def.coastal) return 'Ortak kara sınırı yok ve denizaşırı erişim mümkün değil';
  if ((att.forces.navy ?? 0) < MIN_NAVY_FOR_OVERSEAS) {
    return `Denizaşırı harekât için en az ${MIN_NAVY_FOR_OVERSEAS} savaş gemisi gerekir`;
  }
  return null;
}

export function warKindBetween(state: GameState, a: string, b: string): 'land' | 'naval' {
  return isNeighbor(state, a, b) ? 'land' : 'naval';
}

const nameOf = (state: GameState, id: string) => state.countries[id]?.name ?? id;

function breakPact(state: GameState, attacker: string, defender: string): GameState {
  const c = state.countries[attacker];
  const relations = { ...state.relations };
  for (const other of Object.keys(state.countries)) {
    if (other === attacker || other === defender) continue;
    relations[pairKey(attacker, other)] = clamp(getRelation(state, attacker, other) + PACT_BREAK_RELATION, ...RELATION_LIMITS);
  }
  const next: GameState = {
    ...state,
    relations,
    countries: { ...state.countries, [attacker]: { ...c, stability: Math.max(0, c.stability + PACT_BREAK_STABILITY) } },
  };
  return logForPlayer(next, [attacker], 'Saldırmazlık paktını bozdun: istikrar −10, tüm ülkelerle ilişki −10');
}

export function declareWar(state: GameState, attacker: string, defender: string): GameState {
  if (canDeclareWar(state, attacker, defender)) return state;
  const hadPact = hasTreaty(state, attacker, defender, 'nonAggression');
  const kind = warKindBetween(state, attacker, defender);
  const treaties = { ...state.treaties };
  for (const type of ['trade', 'nonAggression', 'alliance'] as const) delete treaties[treatyKey(type, attacker, defender)];

  let next: GameState = { ...state, treaties };
  next = adjustRelation(next, attacker, defender, RELATION_ON_WAR);
  if (hadPact) next = breakPact(next, attacker, defender);
  const wars: Record<string, War> = {
    ...next.wars,
    [warKey(attacker, defender)]: {
      attacker,
      defender,
      since: state.day,
      control: 0,
      kind,
      attackerStance: 'balanced',
      defenderStance: 'defense',
      attackerCasualties: 0,
      defenderCasualties: 0,
    },
  };
  next = { ...next, wars };
  const label = kind === 'naval' ? 'denizaşırı savaş' : 'savaş';
  const declared =
    attacker === state.playerId
      ? `${nameOf(state, defender)} ülkesine ${label} ilan ettin`
      : `${nameOf(state, attacker)} sana ${label} ilan etti`;
  next = logForPlayer(next, [attacker, defender], declared);

  // Savunanın müttefikleri (saldıranla müttefik olmayanlar) savaşa girer.
  const allies = Object.values(state.treaties)
    .filter((t) => t.type === 'alliance' && (t.a === defender || t.b === defender))
    .map((t) => (t.a === defender ? t.b : t.a))
    .filter((ally) => ally !== attacker && state.countries[ally] && !hasTreaty(state, attacker, ally, 'alliance') && !(warKey(attacker, ally) in next.wars))
    .sort();
  for (const ally of allies) {
    const remaining = { ...next.treaties };
    for (const type of ['trade', 'nonAggression', 'alliance'] as const) delete remaining[treatyKey(type, attacker, ally)];
    const allyKind = warKindBetween(next, attacker, ally);
    next = {
      ...next,
      treaties: remaining,
      wars: {
        ...next.wars,
        [warKey(attacker, ally)]: {
          attacker,
          defender: ally,
          since: state.day,
          control: 0,
          kind: allyKind,
          allyOf: defender,
          attackerStance: 'balanced',
          defenderStance: 'defense',
          attackerCasualties: 0,
          defenderCasualties: 0,
        },
      },
    };
    next = adjustRelation(next, attacker, ally, RELATION_ON_WAR);
    const text =
      ally === state.playerId
        ? `Müttefikin ${nameOf(state, defender)} için ${nameOf(state, attacker)} ile savaşa girdin`
        : `${nameOf(state, ally)}, ${nameOf(state, defender)} müttefiki olarak savaşa girdi`;
    next = logForPlayer(next, [attacker, defender, ally], text);
  }
  return next;
}

export function setWarStance(state: GameState, actor: string, enemy: string, stance: FrontStance): GameState {
  const key = warKey(actor, enemy);
  const war = state.wars[key];
  if (!war) return state;
  const updated: War =
    war.attacker === actor ? { ...war, attackerStance: stance } : war.defender === actor ? { ...war, defenderStance: stance } : war;
  return { ...state, wars: { ...state.wars, [key]: updated } };
}

export function canChangeDoctrine(state: GameState, countryId: string): number {
  const c = state.countries[countryId];
  if (!c) return 999;
  return Math.max(0, c.doctrineChangedDay + DOCTRINE_COOLDOWN_DAYS - state.day);
}

export function setDoctrine(state: GameState, countryId: string, doctrine: DoctrineId): GameState {
  const c = state.countries[countryId];
  if (!c || c.doctrine === doctrine) return state;
  if (canChangeDoctrine(state, countryId) > 0) return state;
  const next: GameState = {
    ...state,
    countries: {
      ...state.countries,
      [countryId]: { ...c, doctrine, doctrineChangedDay: state.day },
    },
  };
  return logForPlayer(next, [countryId], `Savaş doktrini güncellendi: ${DOCTRINES[doctrine].label}`);
}

/** Barış kararı `to`'nundur. */
export function evaluatePeace(state: GameState, from: string, to: string): ProposalResult {
  const war = state.wars[warKey(from, to)];
  if (!war || from === to) return { accepted: false, score: 0, threshold: PEACE_THRESHOLD, reasons: [{ label: 'Savaşta değilsiniz', amount: 0 }] };
  const advantageForTo = to === war.attacker ? war.control : -war.control;
  const reasons = [
    { label: 'Cephe durumu', amount: -0.5 * advantageForTo },
    { label: 'Savaş süresi', amount: Math.min(40, (state.day - war.since) / 20) },
    { label: 'Savaş yorgunluğu', amount: Math.max(0, (state.day - war.since - WAR_WEARINESS_START) / 30) },
    { label: 'İlişki', amount: getRelation(state, from, to) / 4 },
  ];
  const score = reasons.reduce((s, r) => s + r.amount, 0);
  return { accepted: score >= PEACE_THRESHOLD, score, threshold: PEACE_THRESHOLD, reasons };
}

export function proposePeace(state: GameState, from: string, to: string): { state: GameState; result: ProposalResult } {
  const result = evaluatePeace(state, from, to);
  if (!result.accepted) return { state, result };
  const wars = { ...state.wars };
  delete wars[warKey(from, to)];
  // Denizaşırı cephe konuşlandırmalarını temizle
  const deployments = { ...state.deployments };
  if (!isNeighbor(state, from, to)) {
    delete deployments[`${from}>${to}`];
    delete deployments[`${to}>${from}`];
  }
  let next = adjustRelation({ ...state, wars, deployments }, from, to, RELATION_ON_PEACE);
  const ended = state.wars[warKey(from, to)];
  next = endAllyWars(next, ended.attacker, ended.defender);
  next = recallInvalidGroups(next);
  const other = from === state.playerId ? to : from;
  next = logForPlayer(next, [from, to], `${nameOf(state, other)} ile barış imzalandı`);
  return { state: next, result };
}

/**
 * Asıl savaş (barış ya da ilhakla) bitince, `attacker`'ın `mainDefender` uğruna savaşa giren
 * müttefiklerle sürdürdüğü yan savaşlar da sona erer: müttefikler uzaktaki bir savaş yüzünden ilhak edilmez.
 */
export function endAllyWars(state: GameState, attacker: string, mainDefender: string): GameState {
  const ending = Object.entries(state.wars).filter(([, w]) => w.allyOf === mainDefender && w.attacker === attacker);
  if (ending.length === 0) return state;
  const wars = { ...state.wars };
  const deployments = { ...state.deployments };
  let next: GameState = state;
  for (const [key, w] of ending) {
    delete wars[key];
    if (!isNeighbor(state, w.attacker, w.defender)) {
      delete deployments[`${w.attacker}>${w.defender}`];
      delete deployments[`${w.defender}>${w.attacker}`];
    }
  }
  next = recallInvalidGroups({ ...next, wars, deployments });
  for (const [, w] of ending) {
    const other = w.attacker === state.playerId ? w.defender : w.attacker;
    next = logForPlayer(next, [w.attacker, w.defender], `${nameOf(state, mainDefender)} savaşı bittiği için ${nameOf(state, other)} ile müttefik savaşı sona erdi`);
  }
  return next;
}
