import { WILL_TIRED, willOf, willSide } from './will';
import { zaman } from '../clock';
import { economicStrain } from '../output';
import { ceasefireCall, CEASEFIRE_DAYS, isPermanent, MONITORED_TRUCE_DAYS, unOf } from '../un/council';
import { withoutBlocMember } from '../diplomacy/actions';
import { adjustBlocLoyalty, adjustCredibility, difficultyOf } from '../diplomacy/geopolitics';
import { adjustRelation, getRelation, guaranteeKey, hasTreaty, isGuaranteeing, pairKey, RELATION_LIMITS, treatyKey } from '../diplomacy/relations';
import { ALL_TREATY_TYPES, type ProposalResult } from '../diplomacy/treaties';
import { logForPlayer } from '../log';
import { clamp, type DoctrineId, type GameState, type Pact, type PendingWarCall, type War, type WarReactionLevel } from '../types';
import { isNeighbor, MIN_NAVY_FOR_OVERSEAS, strength, warDays } from './forces';
import { recallInvalidGroups } from './groups';
import { landingRoute, landRoute, marchRoute } from './route';
import { applyMeasure, applyReactions, joinersOf, recordReaction, stepReactions, warReactions, type ReactionTie, MAX_JOINERS, worldAid } from '../diplomacy/reactions';
import { addThreat, attackerHold, estimateWarThreat, truceUntil } from './strategy';
import { DOCTRINE_COOLDOWN_DAYS, DOCTRINES } from './units';
import { siteDamage } from '../sru/facilities';
import { copyTable } from '../table';
import { asSeat, isHuman, needsConsent } from '../seats';
import { tx } from '../../i18n';

const RELATION_ON_WAR = -50;
const PACT_BREAK_STABILITY = -10;
const PACT_BREAK_RELATION = -10;
const RELATION_ON_PEACE = 10;
const PEACE_THRESHOLD = 0;
const REPELLED = 60; // vatanını kurtaran savunan, tükenmiş saldırganın barışını kabul eder
/** Teklifle biten savaşın ateşkesi: Barış Masasındaki beyaz barıştan (3 yıl) kısa, dünya donup kalmasın. */
export const NEGOTIATED_TRUCE_DAYS = 365;
const WAR_WEARINESS_START = 365; // bu günden sonra her ay barışa +1
/** Oyunun ilk yılında yapay zekâ ülkeler oyuncuya savaş ilan edemez. */
export const PLAYER_GRACE_DAYS = 60;

/** İlhaktan sonra yapay zekânın yeni toprakları sindirdiği, yeni savaş açmadığı süre (oyuncuyu bağlamaz). */
export const CONQUEST_REST_DAYS = 240;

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
  if (attacker === defender) return tx('Kendine savaş ilan edilemez');
  const att = state.countries[attacker];
  const def = state.countries[defender];
  if (!att || !def) return tx('Bilinmeyen ülke');
  if (isAtWar(state, attacker, defender)) return tx('Zaten savaştasınız');
  if (needsConsent(state, attacker, defender) && state.day < SEAT_GRACE_DAYS) return tx`Sezon başı koruması (${zaman(SEAT_GRACE_DAYS - state.day)} kaldı)`;
  if (def.overlordId === attacker) return tx('Kendi uydu devletine savaş ilan edemezsin');
  if (att.overlordId === defender) return tx('Bağlı olduğun güce doğrudan savaş açılamaz');
  if (att.overlordId && att.overlordId === def.overlordId) return tx('Aynı güce bağlı iki ülke birbirine savaş açamaz');
  if ((att.demilitarizedUntil ?? 0) > state.day) {
    return tx`Silahsızlandırma antlaşması yürürlükte (${zaman(att.demilitarizedUntil - state.day)} kaldı)`;
  }
  if (att.recovery?.on) return tx`Toparlanma planı sürerken savaş açamazsın (${zaman(att.recovery.until - state.day)} kaldı)`;
  const truceEnd = truceUntil(state, attacker, defender);
  if (truceEnd > state.day) {
    return tx`Barış ateşkesi devam ediyor (${zaman(truceEnd - state.day)} kaldı)`;
  }
  if (landRoute(state, attacker, defender)) return null;
  if ((!att.coastal || !def.coastal) && !landingRoute(state, attacker, defender)) return tx('Ortak kara sınırı yok ve denizaşırı erişim mümkün değil');
  if ((att.forces.navy ?? 0) < MIN_NAVY_FOR_OVERSEAS) {
    return tx`Denizaşırı harekât için en az ${MIN_NAVY_FOR_OVERSEAS} savaş gemisi gerekir`;
  }
  return null;
}

export function warKindBetween(state: GameState, a: string, b: string): 'land' | 'naval' {
  return marchRoute(state, a, b) ? 'land' : 'naval';
}

const nameOf = (state: GameState, id: string) => state.countries[id]?.name ?? id;

/** Saldırılan ülkeye verilmiş sözün adı (yoksa null). Söz bozulunca saldırgan bedel öder. */
function brokenPledge(state: GameState, attacker: string, defender: string): string | null {
  // Kapattığı geçidi zorla açana savaş açmak söz bozmak sayılmaz
  if (Object.values(state.trade?.forced ?? {}).some((f) => f.against === attacker && f.by === defender && f.until > state.day)) return null;
  if (hasTreaty(state, attacker, defender, 'alliance')) return tx('İttifakı');
  if (hasTreaty(state, attacker, defender, 'nonAggression')) return tx('Saldırmazlık paktını');
  if (isGuaranteeing(state, attacker, defender)) return tx('Bağımsızlık garantini');
  const sharesDefenseBloc = Object.values(state.blocs ?? {}).some((b) => b.kind === 'defense' && b.members.includes(attacker) && b.members.includes(defender));
  return sharesDefenseBloc ? tx('Savunma paktını') : null;
}

function breakPledge(state: GameState, attacker: string, defender: string, pledge: string): GameState {
  const c = state.countries[attacker];
  const relations = copyTable(state.relations);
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
  const credLoss = Math.round(20 * difficultyOf(state).credibilityPenaltyMult);
  return logForPlayer(next, [attacker], tx`${pledge} bozdun: istikrar −10, itibar −${credLoss}, tüm ülkelerle ilişki −10`);
}

export const SEAT_GRACE_DAYS = 72; // sezonun ilk 3 günü oyuncular birbirine saldıramaz
export const NOTICE_DAYS = 24; // oyuncuya savaş 24 saat önceden duyurulur

/** Oyuncudan oyuncuya savaş hemen başlamaz: duyurulur, günü gelince başlar. */
function giveNotice(state: GameState, attacker: string, defender: string): GameState {
  if (state.warNotices?.some((n) => n.attacker === attacker && n.defender === defender)) return state;
  const next = { ...state, warNotices: [...(state.warNotices ?? []), { attacker, defender, day: state.day + NOTICE_DAYS }] };
  return logForPlayer(next, [attacker, defender], (me) => (me === attacker ? tx`${nameOf(state, defender)} ülkesine savaş duyurusu yaptın: ${zaman(NOTICE_DAYS)} sonra başlar` : tx`SAVAŞ DUYURUSU: ${nameOf(state, attacker)} ${zaman(NOTICE_DAYS)} sonra sana saldıracak`));
}

/** Duyuruyu geri çeker. */
export function withdrawNotice(state: GameState, attacker: string, defender: string): GameState {
  const left = (state.warNotices ?? []).filter((n) => n.attacker !== attacker || n.defender !== defender);
  if (left.length === (state.warNotices?.length ?? 0)) return state;
  return logForPlayer({ ...state, warNotices: left }, [attacker, defender], tx`${nameOf(state, attacker)}, ${nameOf(state, defender)} ülkesine savaş duyurusunu geri çekti`);
}

/** Günü gelen duyurular savaşa döner; bu arada engel çıktıysa düşer. */
export function stepWarNotices(state: GameState): GameState {
  const due = (state.warNotices ?? []).filter((n) => n.day <= state.day);
  if (due.length === 0) return state;
  const open: GameState = { ...state, warNotices: state.warNotices!.filter((n) => n.day > state.day) };
  return due.reduce((s, n) => {
    const next = declareWar(s, n.attacker, n.defender, false, true);
    return isAtWar(next, n.attacker, n.defender) ? (n.calls ?? []).reduce((x, c) => bringAlly(x, n.attacker, c.id, n.defender, c.pay), next) : next;
  }, open);
}

/** Müttefiki açılan savaşa sokar; o bir oyuncuysa kendisine sorulur. Giremiyorsa savaş onsuz sürer. */
export function bringAlly(state: GameState, lead: string, ally: string, foe: string, pay: Pact['pay']): GameState {
  if (!state.countries[ally] || isAtWar(state, ally, foe)) return state;
  if (canDeclareWar(state, ally, foe)) return logForPlayer(state, [lead], tx`${nameOf(state, ally)} savaşa katılamadı`);
  if (!isHuman(state, ally)) return joinAttack(state, lead, ally, foe, pay);
  const call: PendingWarCall = { id: `join:${lead}>${foe}:${state.day}`, allyId: lead, attackerId: foe, reason: 'alliance', day: state.day, offensive: true, pay };
  const next = asSeat(state, ally, (s) => (s.pendingWarCall ? { ...s, warCallQueue: [...(s.warCallQueue ?? []), call] } : { ...s, pendingWarCall: call }));
  return logForPlayer(next, [ally], tx`MÜTTEFİK ÇAĞRISI: ${nameOf(state, lead)}, ${nameOf(state, foe)} ile savaşında seni yanına çağırıyor. Yanıtın bekleniyor.`);
}

/** Müttefik saldıranın yanında kendi cephesini açar. Anlaşma onun savaşında durur; toprak sözü kuranınkine de yazılır. Birlikte kazanılan savaşın zafer puanı iki tarafta da ortak güce göredir: kuranınki gelen güç kadar, geleninki kuranın gücü kadar azalır. */
export function joinAttack(state: GameState, lead: string, ally: string, foe: string, pay: Pact['pay']): GameState {
  let next = isAtWar(state, ally, foe) ? state : declareWar(state, ally, foe, true, true);
  const a = warKey(lead, foe), b = warKey(ally, foe), w = next.wars[a], y = next.wars[b];
  if (!w || !y) return next;
  const pact: Pact = { lead, ally, pay, since: state.day }, extra = strength(next.countries[ally], next.customModels), side = w.attacker === lead ? 'a' : 'd';
  next = { ...next, wars: { ...next.wars, [a]: { ...w, ...(pay === 'land' || !w.pact ? { pact } : {}), ...(w.stake ? { stake: { ...w.stake, [side]: w.stake[side] + extra } } : {}) }, [b]: { ...y, pact, ...(y.stake ? { stake: { ...y.stake, [y.attacker === ally ? 'a' : 'd']: y.stake[y.attacker === ally ? 'a' : 'd'] + strength(next.countries[lead], next.customModels) } } : {}) } } };
  return next;
}

/** Savaş puanında savunanın sayılan gücü: yanında girenlerin yarısı da eklenir, en çok kendi gücü kadar (küçük ülkeyi ezip büyük puan alınmasın). */
export function defenceStake(state: GameState, d: string, helpers: readonly string[]): number {
  const own = strength(state.countries[d], state.customModels);
  return own + Math.min(own, helpers.reduce((n, h) => n + strength(state.countries[h], state.customModels), 0) / 2);
}
const stakeOf = (state: GameState, a: string, d: string, helpers: readonly string[] = []) => ({
  a: strength(state.countries[a], state.customModels),
  d: defenceStake(state, d, helpers),
});

export function declareWar(state: GameState, attacker: string, defender: string, isCoalitionIntervention = false, noticed = false): GameState {
  if (canDeclareWar(state, attacker, defender)) return state;
  if (!noticed && needsConsent(state, attacker, defender)) return giveNotice(state, attacker, defender);
  const pledge = brokenPledge(state, attacker, defender);
  // Dünyanın tepkisi ilandan önceki dünyaya bakar: oyuncunun savaştan önce gördüğü listeyle aynıdır
  const { joins, held, ties } = joinersOf(state, attacker, defender, isCoalitionIntervention);
  const reactions = warReactions(state, attacker, defender, isCoalitionIntervention);
  const threatEst = estimateWarThreat(state, attacker, defender);
  const kind = warKindBetween(state, attacker, defender);
  const treaties = copyTable(state.treaties);
  for (const type of ALL_TREATY_TYPES) delete treaties[treatyKey(type, attacker, defender)];

  const guarantees = { ...(state.guarantees ?? {}) };
  delete guarantees[guaranteeKey(attacker, defender)];
  // Kendi savunma paktının üyesine saldıran paktın dışında kalır; kalan üyeler savunanı korur.
  const blocs = withoutBlocMember(state.blocs, attacker, (b) => b.kind === 'defense' && b.members.includes(defender));

  let next: GameState = { ...state, treaties, guarantees, blocs };
  next = adjustRelation(next, attacker, defender, RELATION_ON_WAR);
  if (pledge) next = breakPledge(next, attacker, defender, pledge);
  if (!isCoalitionIntervention) {
    // Uluslararası tehdit artışı (ilk düşük eşikte nötr ülkelerle ilişkiyi bozmaz, tırmandıkça tepki doğurur)
    const prevThreat = next.countries[attacker]?.threat ?? 0;
    const applyBacklash = prevThreat >= 15 || prevThreat + threatEst.declareThreat >= 30;
    next = addThreat(next, attacker, threatEst.declareThreat, applyBacklash);
  }

  const wars: Record<string, War> = {
    ...next.wars,
    [warKey(attacker, defender)]: {
      stake: stakeOf(state, attacker, defender, joins),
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
  const label = kind === 'naval' ? tx('denizaşırı savaş') : tx('savaş');
  const declared = (me: string | null) =>
    attacker === me
      ? tx`${nameOf(state, defender)} ülkesine ${label} ilan ettin`
      : tx`${nameOf(state, attacker)} sana ${label} ilan etti`;
  next = logForPlayer(next, [attacker, defender], declared);

  // Sözü olan insan ülkelere sorulur: ne yapacağına kendileri karar verir
  for (const [ally, tie] of ties) if (isHuman(state, ally) && (joins.includes(ally) || held.has(ally))) next = callHuman(next, attacker, defender, ally, tie);
  for (const ally of joins) if (!isHuman(state, ally)) next = joinWar(next, attacker, defender, ally, ties.get(ally)!);
  return isCoalitionIntervention ? next : applyReactions(next, reactions, attacker, defender);
}

const CALL_REASON: Record<ReactionTie, PendingWarCall['reason']> = { alliance: 'alliance', guarantee: 'guarantee', bloc: 'bloc', vassal: 'vassal', coalition: 'alliance', friend: 'alliance' };

/** Oyuncu asla sorulmadan savaşa girmez: çağrı karar penceresine düşer, açık bir çağrı varsa sıraya girer. */
function callHuman(state: GameState, attacker: string, defender: string, ally: string, tie: ReactionTie): GameState {
  const reason = CALL_REASON[tie];
  const blocName = reason === 'bloc' ? Object.values(state.blocs ?? {}).find((b) => b.kind === 'defense' && b.members.includes(ally) && b.members.includes(defender))?.name : undefined;
  const call: PendingWarCall = { id: `call:${attacker}>${defender}:${state.day}`, allyId: defender, attackerId: attacker, reason, ...(blocName ? { blocName } : {}), day: state.day };
  const next = asSeat(state, ally, (s) => (s.pendingWarCall ? { ...s, warCallQueue: [...(s.warCallQueue ?? []), call] } : { ...s, pendingWarCall: call }));
  return logForPlayer(next, [ally], tx`ACİL SAVAŞ ÇAĞRISI: ${nameOf(state, attacker)}, ${nameOf(state, defender)} ülkesine saldırdı! Yanıtın bekleniyor.`);
}

/** `ally`, savunanın yanında saldırgana karşı savaşa girer. */
function openAllyWar(state: GameState, attacker: string, defender: string, ally: string): GameState {
  const treaties = copyTable(state.treaties);
  for (const type of ALL_TREATY_TYPES) delete treaties[treatyKey(type, attacker, ally)];
  const war: War = {
    stake: stakeOf(state, attacker, ally),
    attacker,
    defender: ally,
    since: state.day,
    control: 0,
    kind: warKindBetween(state, attacker, ally),
    allyOf: defender,
    attackerStance: 'balanced',
    defenderStance: 'defense',
    attackerCasualties: 0,
    defenderCasualties: 0,
  };
  return adjustRelation({ ...state, treaties, wars: { ...state.wars, [warKey(attacker, ally)]: war } }, attacker, ally, RELATION_ON_WAR);
}

function joinWar(state: GameState, attacker: string, defender: string, ally: string, tie: ReactionTie): GameState {
  if (warKey(attacker, ally) in state.wars) return state;
  const text =
    tie === 'coalition'
      ? tx`${nameOf(state, ally)}, Savunma Koalisyonu kapsamında ${nameOf(state, defender)} safında savaşa girdi!`
      : tie === 'guarantee'
        ? tx`${nameOf(state, ally)}, bağımsızlık garantisi gereği ${nameOf(state, defender)} savunmasına katıldı!`
        : tie === 'bloc'
          ? tx`${nameOf(state, ally)}, savunma bloğu kapsamında ${nameOf(state, defender)} safında savaşa girdi!`
          : tx`${nameOf(state, ally)}, ${nameOf(state, defender)} müttefiki olarak savaşa girdi`;
  return logForPlayer(openAllyWar(state, attacker, defender, ally), [attacker, defender, ally], text);
}

/** Süren savaşlara dünyanın tepkisi: çekimserler savaşa girer, biten savaşın önlemleri kalkar. */
export const stepWarReactions = (state: GameState): GameState => stepRescue(state.warReactions ? stepReactions(state, joinWar) : state);

export const RESCUE_FRONT = 50; // oyuncunun ülkesi bu kadar işgal edilince müttefikleri her gün yeniden bakar
export const WORLD_FRONT = 75; // burada dünya devreye girer
/** İşgal edilen oyuncu yalnız kalmaz: yarıda müttefikler yeniden tartar, dörtte üçte BM ateşkes ister; saldıran veto sahibiyse büyük güçler silah gönderir. */
function stepRescue(state: GameState): GameState {
  if (state.day % 24 !== 0) return state;
  let next = state;
  for (const key of Object.keys(state.wars).sort()) {
    const w = next.wars[key];
    if (!w || w.allyOf || !isHuman(next, w.defender) || w.control < RESCUE_FRONT) continue;
    const { attacker, defender } = w, asked = w.rescue ?? [], { joins, ties } = joinersOf(next, attacker, defender, false, true);
    const room = Math.max(0, MAX_JOINERS - Object.values(next.wars).filter((x) => x.attacker === attacker && x.allyOf === defender).length), come = joins.filter((id) => !asked.includes(id)).slice(0, room);
    for (const id of come) next = isHuman(next, id) ? callHuman(next, attacker, defender, id, ties.get(id)!) : joinWar(next, attacker, defender, id, ties.get(id)!);
    const due = w.control >= WORLD_FRONT && !w.world, aid = due && isPermanent(attacker) ? worldAid(next, attacker, defender) : [], world = due && (!isPermanent(attacker) || aid.length > 0);
    if (come.length || world) next = { ...next, wars: { ...next.wars, [key]: { ...next.wars[key], ...(come.length ? { rescue: [...asked, ...come] } : {}), ...(world ? { world: true as const } : {}) } } };
    if (!world) continue;
    if (!isPermanent(attacker)) {
      const un = unOf(next);
      next = { ...next, un: { ...un, calls: { ...un.calls, [warKey(attacker, defender)]: next.day + CEASEFIRE_DAYS } } };
      next = logForPlayer(next, [attacker, defender], tx`BM, ${nameOf(state, defender)} işgali için acil ateşkes istedi`);
      continue;
    }
    for (const id of aid) { const { state: after, done } = applyMeasure(next, { id, level: 'arms' }, attacker, defender); next = recordReaction(after, attacker, defender, id, done); }
    next = logForPlayer(next, [attacker, defender], tx`${nameOf(state, attacker)} BM'de ateşkesi veto etti; ${aid.map((id) => nameOf(state, id)).join(', ')} ${nameOf(state, defender)} ülkesine silah gönderdi`);
  }
  return next;
}

/**
 * Yanıtlanacak bir şeyi kalmayan çağrıları (savaş bitmiş, taraf haritadan silinmiş ya da oyuncu o saldırganla
 * zaten savaşta) düşürür; sıradaki geçerli çağrıyı öne alır.
 */
export function dropStaleWarCalls(state: GameState): GameState {
  if (!state.pendingWarCall && !state.warCallQueue?.length) return state;
  const player = state.playerId;
  const calls = [...(state.pendingWarCall ? [state.pendingWarCall] : []), ...(state.warCallQueue ?? [])];
  const live = calls.filter(
    (c) =>
      player !== null &&
      Boolean(state.countries[player]) &&
      (c.offensive ? isAtWar(state, c.attackerId, c.allyId) : state.wars[warKey(c.attackerId, c.allyId)]?.attacker === c.attackerId) &&
      !isAtWar(state, c.attackerId, player),
  );
  if (live.length === calls.length && state.pendingWarCall) return state;
  return { ...state, pendingWarCall: live[0] ?? null, warCallQueue: live.slice(1) };
}

export const CALL_DECLINED = -8; // müttefikinin saldırısına katılmayanın ilişki kaybı
/** Çağrıya savaşa girmeden verilebilecek yanıtlar ve bedelleri. Söz tutulmuş sayılmaz ama bağ kopmaz. */
export type CallAnswer = Exclude<WarReactionLevel, 'join'>;
export const CALL_COST: Record<CallAnswer, { relation: number; credibility: number }> = {
  arms: { relation: 4, credibility: 0 },
  strait: { relation: 0, credibility: -4 },
  sanction: { relation: -6, credibility: -6 },
  trade: { relation: -10, credibility: -9 },
  condemn: { relation: -18, credibility: -14 },
};

/** Oyuncunun acil müttefik savaş çağrısına verdiği kararı (savaşa katıl / önlem al / reddet) uygular ve sıradaki çağrıyı öne alır. */
export function respondToWarCall(state: GameState, answer: boolean | (Pick<Parameters<typeof applyMeasure>[1], 'strait'> & { level: CallAnswer })): GameState {
  return dropStaleWarCalls(typeof answer === 'boolean' ? answerWarCall(state, answer) : supportCall(state, answer.level, answer.strait));
}

function supportCall(state: GameState, level: CallAnswer, strait?: Parameters<typeof applyMeasure>[1]['strait']): GameState {
  const call = state.pendingWarCall, player = state.playerId;
  if (!call || !player || !state.countries[player] || !state.countries[call.attackerId] || !state.countries[call.allyId]) return { ...state, pendingWarCall: null };
  const cost = CALL_COST[level];
  const { state: acted, done } = applyMeasure({ ...state, pendingWarCall: null }, { id: player, level, strait }, call.attackerId, call.allyId);
  const next = adjustCredibility(adjustRelation(acted, player, call.allyId, cost.relation), player, cost.credibility);
  return recordReaction(next, call.attackerId, call.allyId, player, done);
}

function answerWarCall(state: GameState, honor: boolean): GameState {
  const call = state.pendingWarCall;
  const player = state.playerId;
  if (!call || !player || !state.countries[player]) return { ...state, pendingWarCall: null };

  if (call.offensive) {
    // Saldırı çağrısı savunma sözü değildir: uzak durmak ittifakı bitirmez, yalnız aranızı biraz soğutur
    const open: GameState = { ...state, pendingWarCall: null };
    if (!honor || canDeclareWar(open, player, call.attackerId)) return logForPlayer(adjustRelation(open, player, call.allyId, CALL_DECLINED), [player, call.allyId], (me) => (me === player ? tx`${nameOf(state, call.allyId)} ülkesinin savaşından uzak durdun` : tx`${nameOf(state, player)} savaşına katılmadı`));
    return logForPlayer(adjustRelation(joinAttack(open, call.allyId, player, call.attackerId, call.pay ?? 'none'), player, call.allyId, 14), [player, call.allyId], (me) => (me === player ? tx`${nameOf(state, call.allyId)} yanında savaşa girdin` : tx`${nameOf(state, player)} yanında savaşa girdi`));
  }

  const diff = difficultyOf(state);
  let next: GameState = { ...state, pendingWarCall: null };
  const attacker = call.attackerId;
  const defender = call.allyId;

  if (honor) {
    if (next.countries[attacker] && !(warKey(attacker, player) in next.wars)) {
      next = openAllyWar(next, attacker, defender, player);
    }
    if (next.countries[defender]) next = adjustRelation(next, player, defender, 14);
    next = adjustCredibility(next, player, 8);
    if (call.reason === 'bloc') next = adjustBlocLoyalty(next, player, 12);
    return logForPlayer(
      next,
      [player],
      tx`Savaş çağrısına uydun: ${nameOf(state, defender)} savunması için ${nameOf(state, attacker)} ile savaşa girdin (itibar +8)`,
    );
  }

  // Reddetme: ittifak/garanti/blok kırılır, itibar ve müttefik ilişkileri sert çöker
  const treaties = copyTable(next.treaties);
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

  const blocs = call.reason === 'bloc' ? withoutBlocMember(next.blocs, player, (b) => b.kind === 'defense' && b.members.includes(defender)) : next.blocs;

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
    tx`Savaş çağrısını reddettin! ${nameOf(state, defender)} ile savunma bağı koptu (itibar −${credHit}, istikrar −${stabHit}, müttefik ilişkileri −15)`,
  );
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
  return logForPlayer(next, [countryId], tx`Savaş doktrini güncellendi: ${DOCTRINES[doctrine].label}`);
}

export const PACT_TERM = 120; // ortağın karşılığını aldığı savaşta kalma süresi (5 gün)
export const PACT_LONG = 480; // cephesi ilerleyen ortak kuranı bu kadar bekler (20 gün)
/** Ortak harekâta giren yapay zekâ ülkesi tek başına barış yapmaz: ilk beş gün cephesi çökmedikçe, sonra cephesi ilerdeyken. Yoksa payını alıp çıkar, ülke savaşı açana kalır. */
export function pactBound(state: GameState, war: War): boolean {
  const p = war.pact;
  if (!p || (war.attacker !== p.ally && war.defender !== p.ally) || isHuman(state, p.ally) || state.day - war.since >= PACT_LONG) return false;
  const foe = war.attacker === p.ally ? war.defender : war.attacker;
  return isAtWar(state, p.lead, foe) && (war.attacker === p.ally ? war.control : -war.control) > (state.day - war.since < PACT_TERM ? -35 : 0);
}

/** Barış kararı `to`'nundur. */
export function evaluatePeace(state: GameState, from: string, to: string): ProposalResult {
  const war = state.wars[warKey(from, to)];
  if (!war || from === to) return { accepted: false, score: 0, threshold: PEACE_THRESHOLD, reasons: [{ label: tx('Savaşta değilsiniz'), amount: 0 }] };
  const advantageForTo = to === war.attacker ? war.control : -war.control;
  const call = ceasefireCall(state, from, to);
  const reasons = [
    { label: tx('Cephe durumu'), amount: advantageForTo > 0 ? -0.5 * advantageForTo : -0.15 * advantageForTo },
    { label: tx('Savaş iradesi'), amount: 0.8 * (WILL_TIRED - willOf(war, willSide(war, to))) },
    ...(to === war.defender && advantageForTo > 0 && willOf(war, 'a') <= WILL_TIRED ? [{ label: tx('Saldırı püskürtüldü, amacına ulaştı'), amount: REPELLED }] : []),
    { label: tx('Savaş süresi'), amount: Math.min(40, warDays(state, war) / 10) },
    { label: tx('Savaş yorgunluğu'), amount: Math.max(0, (warDays(state, war) - WAR_WEARINESS_START) / 30) },
    { label: tx('İlişki'), amount: getRelation(state, from, to) / 4 },
    ...(siteDamage(state, to, 'facility') > 0 ? [{ label: tx('Sanayi vuruşlarına öfke'), amount: -18 * siteDamage(state, to, 'facility') }] : []),
    ...(state.countries[to] && economicStrain(state.countries[to]) > 0 ? [{ label: tx('Ekonomisi savaşı kaldırmıyor'), amount: 1.5 * economicStrain(state.countries[to]) }] : []),
    ...(call > 0 ? [{ label: tx('BM ateşkes çağrısı'), amount: call }] : []),
  ];
  const score = reasons.reduce((s, r) => s + r.amount, 0), hold = pactBound(state, war) ? tx('Ortağına verdiği söz sürüyor') : attackerHold(state, war, from, to);
  if (hold) return { accepted: false, score, threshold: PEACE_THRESHOLD, reasons: [{ label: hold, amount: 0 }] };
  return { accepted: score >= PEACE_THRESHOLD, score, threshold: PEACE_THRESHOLD, reasons };
}

export function proposePeace(state: GameState, from: string, to: string): { state: GameState; result: ProposalResult } {
  const result = evaluatePeace(state, from, to);
  if (!result.accepted || needsConsent(state, from, to)) return { state, result }; // öteki oyuncu kendi koltuğundan yanıtlar
  return { state: signPeace(state, from, to), result };
}

/** Kabul edilen barışı yürürlüğe koyar. */
export function signPeace(state: GameState, from: string, to: string): GameState {
  const wars = { ...state.wars };
  delete wars[warKey(from, to)];
  // Denizaşırı cephe konuşlandırmalarını temizle
  const deployments = copyTable(state.deployments);
  if (!isNeighbor(state, from, to)) {
    delete deployments[`${from}>${to}`];
    delete deployments[`${to}>${from}`];
  }
  // Barış ertesi gün bozulamaz
  const truceDays = ceasefireCall(state, from, to) > 0 ? MONITORED_TRUCE_DAYS : NEGOTIATED_TRUCE_DAYS;
  const truces = { ...(state.truces ?? {}), [warKey(from, to)]: state.day + truceDays };
  let next = adjustRelation({ ...state, wars, deployments, truces }, from, to, RELATION_ON_PEACE);
  const ended = state.wars[warKey(from, to)];
  next = endAllyWars(next, ended.attacker, ended.defender);
  next = recallInvalidGroups(next);
  next = logForPlayer(next, [from, to], (me) => tx`${nameOf(state, from === me ? to : from)} ile barış imzalandı (${zaman(truceDays)} ateşkes)`);
  return next;
}

/**
 * Asıl savaş (barış ya da ilhakla) bitince, `attacker`'ın `mainDefender` uğruna savaşa giren
 * müttefiklerle sürdürdüğü yan savaşlar da sona erer: müttefikler uzaktaki bir savaş yüzünden ilhak edilmez.
 */
export function endAllyWars(state: GameState, attacker: string, mainDefender: string): GameState {
  const ending = Object.entries(state.wars).filter(([, w]) => w.allyOf === mainDefender && w.attacker === attacker);
  if (ending.length === 0) return state;
  const wars = { ...state.wars };
  const deployments = copyTable(state.deployments);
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
    next = logForPlayer(next, [w.attacker, w.defender], (me) => tx`${nameOf(state, mainDefender)} savaşı bittiği için ${nameOf(state, w.attacker === me ? w.defender : w.attacker)} ile müttefik savaşı sona erdi`);
  }
  return next;
}
