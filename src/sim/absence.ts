import { runAdvisor, topCountriesByGdp } from './ai';
import { aiOption, resolveDecision } from './events/engine';
import { concludeVictory, respondToStandoff } from './military/combat';
import { NOTICE_DAYS, respondToWarCall, stepWarNotices } from './military/war';
import { standoffOf } from './nuclear/standoff';
import { asSeat, eachSeat, humans, isHuman } from './seats';
import { assignPersonalities } from './personality';
import type { GameState } from './types';

/** Dünya oyuncuyu beklemez: yanıtsız kalan işleri danışman bitirir. Bir adım bir gerçek saattir. */
export const DECISION_DAYS = 24; // 24 saat
const ADVISOR_STEP = 6;

/** Süresi dolan karar, savaş çağrısı ve nükleer kriz. Danışman verilmiş sözü tutar, krizi tırmandırmaz. */
function answerOverdue(state: GameState): GameState {
  let next = state;
  const decision = next.pendingDecision;
  if (decision && next.day - decision.day >= DECISION_DAYS) next = resolveDecision(next, aiOption(next, decision.kind, decision.countryId, decision.otherId));
  const call = next.pendingWarCall;
  if (call && next.day - call.day >= NOTICE_DAYS) next = respondToWarCall(next, !call.offensive);
  const crisis = standoffOf(next);
  return crisis && next.day - crisis.day >= NOTICE_DAYS ? respondToStandoff(next, false) : next;
}

/** Tam zafer kazanan oyuncu barış masasına gelmezse savaş sonsuza dek açık kalmaz. */
function settleWon(state: GameState): GameState {
  const since: Record<string, number> = {};
  let next = state;
  for (const key of Object.keys(state.wars).sort()) {
    const w = next.wars[key];
    if (!w || Math.abs(w.control) < 100) continue;
    const [winner, loser] = w.control > 0 ? [w.attacker, w.defender] : [w.defender, w.attacker];
    if (!isHuman(next, winner)) continue;
    const id = `${key}@${w.since}`;
    const from = state.wonSince?.[id] ?? state.day;
    if (state.day - from >= NOTICE_DAYS) next = concludeVictory(next, winner, loser);
    else since[id] = from;
  }
  if (Object.keys(since).length === 0 && !state.wonSince) return next;
  return { ...next, wonSince: since };
}

/** Çok oyunculu dünyada günün sonu. */
export function stepAbsence(state: GameState): GameState {
  let next = settleWon(eachSeat(stepWarNotices(state), answerOverdue));
  if (next.day % ADVISOR_STEP !== 0) return next;
  const top = topCountriesByGdp(next);
  for (const id of humans(next)) if (next.seats![id].away) next = asSeat(next, id, (s) => runAdvisor(s, id, top));
  return next;
}

export function setAway(state: GameState, id: string, away: boolean): GameState {
  const seat = state.seats?.[id];
  if (!seat || Boolean(seat.away) === away) return state;
  const { away: _, ...rest } = seat;
  return { ...state, seats: { ...state.seats, [id]: away ? { ...rest, away: true } : rest } };
}

/** Oyuncu ülkeyi bırakır: koltuk kalkar, yönetim yapay zekâya geçer. */
export function releaseSeat(state: GameState, id: string): GameState {
  if (!state.seats?.[id]) return state;
  const { [id]: _, ...seats } = state.seats;
  return {
    ...state,
    seats,
    armyGroups: state.armyGroups.filter((g) => g.ownerId !== id),
    warNotices: (state.warNotices ?? []).filter((n) => n.attacker !== id && n.defender !== id),
    ...(state.personalities ? { personalities: { ...state.personalities, ...assignPersonalities([id], state.rng) } } : {}),
  };
}
