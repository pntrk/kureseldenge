import { defenseBlocAlliesOf } from '../diplomacy/actions';
import { adjustBlocLoyalty, adjustCredibility, difficultyOf } from '../diplomacy/geopolitics';
import { adjustRelation, getRelation, guaranteeKey, hasTreaty, pairKey, RELATION_LIMITS, treatyKey } from '../diplomacy/relations';
import { ALL_TREATY_TYPES, type ProposalResult } from '../diplomacy/treaties';
import { logForPlayer } from '../log';
import { clamp, type DoctrineId, type FrontStance, type GameState, type PendingWarCall, type War } from '../types';
import { isNeighbor, MIN_NAVY_FOR_OVERSEAS } from './forces';
import { recallInvalidGroups } from './groups';
import { addThreat, coalitionAgainst, estimateWarThreat, truceUntil } from './strategy';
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
  if (def.overlordId === attacker) return 'Kendi uydu devletine savaş ilan edemezsin';
  if (att.overlordId === defender) return 'Bağlı olduğun güce doğrudan savaş açılamaz';
  if ((att.demilitarizedUntil ?? 0) > state.day) {
    return `Silahsızlandırma antlaşması yürürlükte (${att.demilitarizedUntil - state.day} gün kaldı)`;
  }
  const truceEnd = truceUntil(state, attacker, defender);
  if (truceEnd > state.day) {
    return `Barış ateşkesi devam ediyor (${truceEnd - state.day} gün kaldı)`;
  }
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
  let next: GameState = {
    ...state,
    relations,
    countries: { ...state.countries, [attacker]: { ...c, stability: Math.max(0, c.stability + PACT_BREAK_STABILITY) } },
  };
  next = adjustCredibility(next, attacker, Math.round(-20 * difficultyOf(state).credibilityPenaltyMult));
  return logForPlayer(next, [attacker], 'Saldırmazlık paktını bozdun: istikrar −10, itibar −20, tüm ülkelerle ilişki −10');
}

export function declareWar(state: GameState, attacker: string, defender: string, isCoalitionIntervention = false): GameState {
  if (canDeclareWar(state, attacker, defender)) return state;
  const hadPact = hasTreaty(state, attacker, defender, 'nonAggression');
  const threatEst = estimateWarThreat(state, attacker, defender);
  const kind = warKindBetween(state, attacker, defender);
  const treaties = { ...state.treaties };
  for (const type of ALL_TREATY_TYPES) delete treaties[treatyKey(type, attacker, defender)];

  let next: GameState = { ...state, treaties };
  next = adjustRelation(next, attacker, defender, RELATION_ON_WAR);
  if (hadPact) next = breakPact(next, attacker, defender);
  if (!isCoalitionIntervention) {
    // Uluslararası tehdit artışı (ilk düşük eşikte nötr ülkelerle ilişkiyi bozmaz, tırmandıkça tepki doğurur)
    const prevThreat = next.countries[attacker]?.threat ?? 0;
    const applyBacklash = prevThreat >= 15 || prevThreat + threatEst.declareThreat >= 30;
    next = addThreat(next, attacker, threatEst.declareThreat, applyBacklash);
  }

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

  // Savunanın müttefikleri + bağımsızlık garantörleri + savunma bloğu + bağlı olduğu güç + saldırgana karşı koalisyon savaşa girer.
  const allies = new Set(
    Object.values(state.treaties)
      .filter((t) => t.type === 'alliance' && (t.a === defender || t.b === defender))
      .map((t) => (t.a === defender ? t.b : t.a))
      .filter((ally) => ally !== attacker && state.countries[ally] && !hasTreaty(state, attacker, ally, 'alliance')),
  );
  const guarantorSet = new Set<string>();
  for (const g of Object.values(state.guarantees ?? {})) {
    if (g.target === defender && g.guarantor !== attacker && state.countries[g.guarantor] && !hasTreaty(state, attacker, g.guarantor, 'alliance')) {
      allies.add(g.guarantor);
      guarantorSet.add(g.guarantor);
    }
  }
  const blocSet = new Set<string>();
  if (!isCoalitionIntervention) {
    for (const m of defenseBlocAlliesOf(next, defender, attacker).slice(0, 4)) {
      if (!hasTreaty(state, attacker, m, 'alliance')) {
        allies.add(m);
        blocSet.add(m);
      }
    }
  }
  const defOverlord = state.countries[defender]?.overlordId;
  if (defOverlord && defOverlord !== attacker && state.countries[defOverlord]) {
    allies.add(defOverlord);
  }
  const coal = isCoalitionIntervention ? null : coalitionAgainst(next, attacker);
  const coalSet = new Set<string>();
  if (coal) {
    for (const m of coal.members.slice(0, 4)) {
      if (m !== attacker && m !== defender && state.countries[m] && !hasTreaty(state, attacker, m, 'alliance')) {
        allies.add(m);
        coalSet.add(m);
      }
    }
  }

  for (const ally of [...allies].sort()) {
    if (warKey(attacker, ally) in next.wars) continue;
    // Oyuncu müttefik / garanti / savunma bloğu kapsamında çağrılırsa anında zorunlu karar (Savaş Çağrısı İkilemi) sunulur
    if (ally === state.playerId && !isCoalitionIntervention && !next.pendingWarCall && !coalSet.has(ally)) {
      const reason: PendingWarCall['reason'] =
        defOverlord === ally ? 'vassal' : guarantorSet.has(ally) ? 'guarantee' : blocSet.has(ally) ? 'bloc' : 'alliance';
      const blocName =
        reason === 'bloc'
          ? Object.values(next.blocs ?? {}).find((b) => b.kind === 'defense' && b.members.includes(ally) && b.members.includes(defender))?.name
          : undefined;
      next = {
        ...next,
        pendingWarCall: {
          id: `call:${attacker}>${defender}:${state.day}`,
          allyId: defender,
          attackerId: attacker,
          reason,
          ...(blocName ? { blocName } : {}),
          day: state.day,
        },
      };
      next = logForPlayer(
        next,
        [ally],
        `ACİL SAVAŞ ÇAĞRISI: ${nameOf(state, attacker)}, ${nameOf(state, defender)} ülkesine saldırdı! Yanıtın bekleniyor.`,
      );
      continue;
    }

    const remaining = { ...next.treaties };
    for (const type of ALL_TREATY_TYPES) delete remaining[treatyKey(type, attacker, ally)];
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
        ? guarantorSet.has(ally)
          ? `Bağımsızlık garantin gereği ${nameOf(state, defender)} için ${nameOf(state, attacker)} ile savaşa girdin`
          : `Müttefikin ${nameOf(state, defender)} için ${nameOf(state, attacker)} ile savaşa girdin`
        : coalSet.has(ally)
          ? `${nameOf(state, ally)}, Savunma Koalisyonu kapsamında ${nameOf(state, defender)} safında savaşa girdi!`
          : guarantorSet.has(ally)
            ? `${nameOf(state, ally)}, bağımsızlık garantisi gereği ${nameOf(state, defender)} savunmasına katıldı!`
            : blocSet.has(ally)
              ? `${nameOf(state, ally)}, savunma bloğu kapsamında ${nameOf(state, defender)} safında savaşa girdi!`
              : `${nameOf(state, ally)}, ${nameOf(state, defender)} müttefiki olarak savaşa girdi`;
    next = logForPlayer(next, [attacker, defender, ally], text);
  }
  return next;
}

/** Oyuncunun acil müttefik savaş çağrısına verdiği kararı (savaşa katıl / reddet) uygular. */
export function respondToWarCall(state: GameState, honor: boolean): GameState {
  const call = state.pendingWarCall;
  const player = state.playerId;
  if (!call || !player || !state.countries[player]) return { ...state, pendingWarCall: null };

  const diff = difficultyOf(state);
  let next: GameState = { ...state, pendingWarCall: null };
  const attacker = call.attackerId;
  const defender = call.allyId;

  if (honor) {
    if (next.countries[attacker] && !(warKey(attacker, player) in next.wars)) {
      const remaining = { ...next.treaties };
      for (const type of ALL_TREATY_TYPES) delete remaining[treatyKey(type, attacker, player)];
      const allyKind = warKindBetween(next, attacker, player);
      next = {
        ...next,
        treaties: remaining,
        wars: {
          ...next.wars,
          [warKey(attacker, player)]: {
            attacker,
            defender: player,
            since: next.day,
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
      next = adjustRelation(next, attacker, player, RELATION_ON_WAR);
    }
    if (next.countries[defender]) next = adjustRelation(next, player, defender, 14);
    next = adjustCredibility(next, player, 8);
    if (call.reason === 'bloc') next = adjustBlocLoyalty(next, player, 12);
    return logForPlayer(
      next,
      [player],
      `Savaş çağrısına uydun: ${nameOf(state, defender)} savunması için ${nameOf(state, attacker)} ile savaşa girdin (itibar +8)`,
    );
  }

  // Reddetme: ittifak/garanti/blok kırılır, itibar ve müttefik ilişkileri sert çöker
  const treaties = { ...next.treaties };
  delete treaties[treatyKey('alliance', player, defender)];
  const guarantees = { ...(next.guarantees ?? {}) };
  delete guarantees[guaranteeKey(player, defender)];

  const me = next.countries[player];
  const stabHit = Math.round(6 * diff.backlashMult);
  const suppHit = Math.round(8 * diff.backlashMult);
  const credHit = Math.round(35 * diff.credibilityPenaltyMult);

  const countries = {
    ...next.countries,
    [player]: {
      ...me,
      stability: clamp(me.stability - stabHit, 0, 100),
      support: clamp(me.support - suppHit, 0, 100),
      credibility: clamp((me.credibility ?? 75) - credHit, 0, 100),
    },
  };
  if (call.reason === 'vassal' && countries[defender]?.overlordId === player) {
    countries[defender] = { ...countries[defender], overlordId: null };
  }

  let blocs = next.blocs;
  if (call.reason === 'bloc' && blocs) {
    const updatedBlocs = { ...blocs };
    for (const [bid, b] of Object.entries(updatedBlocs)) {
      if (b.kind === 'defense' && b.members.includes(player) && b.members.includes(defender)) {
        const rem = b.members.filter((m) => m !== player);
        if (rem.length < 2) delete updatedBlocs[bid];
        else updatedBlocs[bid] = { ...b, leaderId: b.leaderId === player ? rem[0] : b.leaderId, members: rem };
      }
    }
    blocs = updatedBlocs;
  }

  next = { ...next, treaties, guarantees, countries, blocs };
  next = adjustRelation(next, player, defender, -35);
  // Tüm diğer mevcut müttefiklerle güven sarsılır
  for (const t of Object.values(next.treaties)) {
    if (t.type !== 'alliance') continue;
    if (t.a === player || t.b === player) {
      const other = t.a === player ? t.b : t.a;
      next = adjustRelation(next, player, other, -15);
    }
  }
  return logForPlayer(
    next,
    [player],
    `Savaş çağrısını reddettin! ${nameOf(state, defender)} ile savunma bağı koptu (itibar −${credHit}, istikrar −${stabHit}, müttefik ilişkileri −15)`,
  );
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
