import { adjustCredibility, refundCapital } from '../diplomacy/geopolitics';
import { adjustRelation, getRelation } from '../diplomacy/relations';
import { imposeSanction } from '../diplomacy/treaties';
import { appendLog, logForPlayer } from '../log';
import { warDays } from '../military/forces';
import { addThreat, evaluatePeaceOption } from '../military/strategy';
import type { GameState, UnDraft, UnitedNations, UnKind, UnResult, War } from '../types';
import { CEASEFIRE_DAYS, councilOf, holdElection, unOf, YEAR } from './council';
import { allied, assemblyTally, tally } from './vote';
import { asSeat, humans, isHuman } from '../seats';
import { isCandidate } from '../un/council';
import { lower, tx } from '../../i18n';

export const UN_KINDS: Record<UnKind, string> = { condemn: tx('Kınama'), embargo: tx('Ambargo'), ceasefire: tx('Ateşkes çağrısı') };
export const UN_VOTE_DAYS = 21;
export const CONDEMN_THREAT = 8;
export const CONDEMN_CREDIBILITY = 10;
export { CEASEFIRE_DAYS };
export const DEFIANCE_DAYS = 60; // saldıran oyuncunun çağrıya uyması için süre
export const DEFIANCE_CREDIBILITY = 10;
export const ASSEMBLY_THREAT = 4;
export const ASSEMBLY_CREDIBILITY = 5;
const RAISE_RELATION = -6; // tasarı getirmek hedefle arayı açar
const CONDEMN_RELATION = -5;
const EMBARGO_THREAT = 35;
const ALARMING_THREAT = 40; // bu tehditteki ülke savaşta olmasa da kınanabilir
const FRESH_WAR_DAYS = 120; // bundan yeni savaş önce kınanır; bir oylama ve dinlenme süresinden (81 gün) uzundur
const LONG_WAR_DAYS = 60;
const REPEAT_DAYS = 2 * YEAR; // aynı konu bu süre içinde yeniden gündeme gelmez
const REST_DAYS = 60;
const AGENDA_STEP = 5;
const SPONSOR_RELATION = 15; // mağdura en az bu kadar yakın üye onun adına tasarı getirir
const SPONSOR_COLDNESS = 5; // mağduru olmayan konuda hedefe en az bu kadar soğuk üye
const PAST_LIMIT = 12;
export const VETO_RELATION = -10; // oyuncunun vetosu mağdurla ve tasarıyı getirenle arasını açar
export const VETO_CREDIBILITY = 3;

const nameOf = (state: GameState, id: string) => state.countries[id]?.name ?? id;
const keyOf = (w: War) => (w.attacker < w.defender ? `${w.attacker}|${w.defender}` : `${w.defender}|${w.attacker}`);
/** Ülkenin başlattığı asıl savaşlar (müttefik olarak girilenler sayılmaz). */
const attacksOf = (state: GameState, id: string) => Object.values(state.wars).filter((w) => w.attacker === id && !w.allyOf);
const knownProgram = (state: GameState, id: string) => state.nuclear?.programs[id]?.known === true;

/** Ülkenin en son saldırdığı devlet. */
export function victimOf(state: GameState, target: string): string | null {
  return attacksOf(state, target).sort((a, b) => b.since - a.since || (a.defender < b.defender ? -1 : 1))[0]?.defender ?? null;
}

/** Ülke için bu türde bir tasarı getirilemiyorsa nedeni. */
export function causeOf(state: GameState, target: string, kind: UnKind): string | null {
  const attacks = attacksOf(state, target).length > 0;
  if (kind === 'ceasefire') return attacks ? null : tx('Savaşta değil');
  const alarming = (state.countries[target]?.threat ?? 0) >= ALARMING_THREAT;
  if (!attacks && !knownProgram(state, target) && !alarming) return tx('Nedeni yok');
  return kind === 'embargo' && !knownProgram(state, target) && (state.countries[target]?.threat ?? 0) < EMBARGO_THREAT ? tx('Tehdidi düşük') : null;
}

export function openDraft(state: GameState, by: string, kind: UnKind, target: string, victim: string | null): GameState {
  const draft: UnDraft = { kind, target, victim, by, day: state.day, voteDay: state.day + UN_VOTE_DAYS, lobbied: {} };
  const un = unOf(state);
  const raised = Object.fromEntries(Object.entries(un.raised).filter(([, d]) => d > state.day - REPEAT_DAYS));
  for (const t of topics(state)) if (t.kind === kind && t.target === target && t.victim === victim) raised[t.key] = state.day;
  const next = adjustRelation({ ...state, un: { ...un, draft, raised } }, by, target, RAISE_RELATION);
  return logForPlayer(next, [target, victim ?? ''], tx`BM Güvenlik Konseyi: ${nameOf(state, by)} bir ${lower(UN_KINDS[kind])} tasarısı getirdi (hedef: ${nameOf(state, target)})`);
}

const VERDICT: Record<UnResult['outcome'], string> = { passed: tx('kabul edildi'), vetoed: tx('veto edildi'), failed: tx('yeterli oy alamadı') };

function announce(state: GameState, r: UnResult): GameState {
  const veto = r.vetoes.length > 0 ? ` (${r.vetoes.map((id) => nameOf(state, id)).join(', ')})` : '';
  const assembly = r.assembly ? tx` Genel Kurul: ${r.assembly.yes} evet, ${r.assembly.no} hayır.` : '';
  return appendLog(state, [{ day: state.day, countryId: r.target, text: tx`BM ${lower(UN_KINDS[r.kind])} tasarısı, ${nameOf(state, r.target)}: ${VERDICT[r.outcome]}${veto}, ${r.yes} evet.${assembly}` }]);
}

/** Tasarıyı oylar, sonucunu uygular ve kayda geçirir. */
export function resolveDraft(state: GameState): GameState {
  const un = unOf(state);
  const draft = un.draft;
  if (!draft) return state;
  const { kind, target, victim, by } = draft;
  const t = tally(state, draft);
  const outcome = t.passes ? 'passed' : t.vetoes.length > 0 ? 'vetoed' : 'failed';
  const count = outcome === 'vetoed' ? assemblyTally(state, draft) : undefined;
  const repeat = count?.passed && un.past.some((r) => r.target === target && r.assembly?.passed && r.day > state.day - REPEAT_DAYS);
  const assembly = count && (repeat ? { ...count, repeat: true as const } : count);
  const result: UnResult = { kind, target, victim, by, day: state.day, yes: t.yes.length, no: t.no.length, abstain: t.abstain.length, outcome, vetoes: t.vetoes, ...(assembly ? { assembly } : {}) };
  let next: GameState = { ...state, un: { ...un, draft: null, past: [result, ...un.past].slice(0, PAST_LIMIT), nextDay: isHuman(state, by) ? un.nextDay : state.day + REST_DAYS } };
  if (outcome === 'passed') next = applyPassed(next, draft, t.yes);
  else if (assembly?.passed && !repeat) next = adjustCredibility(addThreat(next, target, ASSEMBLY_THREAT, false), target, -ASSEMBLY_CREDIBILITY);
  for (const me of humans(state)) {
    if (!t.vetoes.includes(me) || me === target) continue;
    next = adjustCredibility(next, me, -VETO_CREDIBILITY);
    for (const id of new Set([victim, by])) if (id && next.countries[id]) next = adjustRelation(next, me, id, VETO_RELATION);
  }
  return announce(next, result);
}

function applyPassed(state: GameState, draft: UnDraft, yes: readonly string[]): GameState {
  const { kind, target, victim } = draft;
  if (kind === 'condemn') {
    let next = adjustCredibility(addThreat(state, target, CONDEMN_THREAT, false), target, -CONDEMN_CREDIBILITY);
    for (const id of yes) next = adjustRelation(next, id, target, CONDEMN_RELATION);
    return next;
  }
  if (kind === 'embargo') {
    // Oyuncu evet dese de yaptırımı kendisi başlatır; hedefin müttefiki yaptırıma girmez
    return yes.filter((id) => !isHuman(state, id) && !allied(state, id, target)).reduce((s, id) => imposeSanction(s, id, target), state);
  }
  const calls = { ...unOf(state).calls };
  for (const w of attacksOf(state, target)) if (!victim || w.defender === victim) calls[keyOf(w)] = state.day + CEASEFIRE_DAYS;
  return { ...state, un: { ...unOf(state), calls } };
}

/** Tasarının dayanağı kalmadıysa (hedef ya da getiren silinmiş, ateşkesi istenen savaş bitmiş, ambargonun nedeni kalkmış) masadan kalkar. */
function stands(state: GameState, draft: UnDraft): boolean {
  if (!state.countries[draft.target] || !state.countries[draft.by]) return false;
  if (draft.kind === 'embargo') return causeOf(state, draft.target, 'embargo') === null;
  return draft.kind !== 'ceasefire' || attacksOf(state, draft.target).some((w) => !draft.victim || w.defender === draft.victim);
}

/** Süresi dolan ya da savaşı biten çağrılar kalkar; barış yapabilecekken çağrıya uymayan saldıran oyuncu itibar kaybeder. */
function stepCalls(state: GameState): GameState {
  const { calls } = unOf(state);
  const keys = Object.keys(calls);
  if (keys.length === 0) return state;
  const live = keys.filter((k) => calls[k] > state.day && k in state.wars);
  let next = live.length === keys.length ? state : { ...state, un: { ...unOf(state), calls: Object.fromEntries(live.map((k) => [k, calls[k]])) } };
  for (const k of live) {
    if (!isHuman(state, state.wars[k].attacker) || calls[k] - CEASEFIRE_DAYS + DEFIANCE_DAYS !== state.day) continue;
    if (!evaluatePeaceOption(state, state.wars[k].attacker, state.wars[k].defender, 'whitePeace').available) continue;
    next = adjustCredibility(next, state.wars[k].attacker, -DEFIANCE_CREDIBILITY);
    next = logForPlayer(next, [state.wars[k].attacker], tx`BM ateşkes çağrısına uymadın: itibar −${DEFIANCE_CREDIBILITY}`);
  }
  return next;
}

interface Topic {
  key: string;
  kind: UnKind;
  target: string;
  victim: string | null;
}

/** Dünyanın Konsey'e taşıyabileceği konular: önce kınanmamış yeni savaşlar, sonra en ağırından başlayarak. */
function topics(state: GameState): Topic[] {
  const found: (Topic & { weight: number })[] = [];
  const { raised } = unOf(state);
  const size = (id: string | null) => (id ? Math.log10(Math.max(state.countries[id]?.gdp ?? 1, 1)) : 0);
  const add = (t: Topic, urgent = false) => found.push({ ...t, weight: size(t.target) + size(t.victim) + (urgent ? 100 : 0) });
  for (const key in state.wars) {
    const w = state.wars[key];
    if (w.allyOf || !state.countries[w.attacker] || !state.countries[w.defender]) continue;
    const topic = { target: w.attacker, victim: w.defender };
    const age = warDays(state, w);
    const condemn = `condemn:${key}@${w.since}`;
    if (age <= FRESH_WAR_DAYS && !(condemn in raised)) add({ key: condemn, kind: 'condemn', ...topic }, true);
    else if (age >= LONG_WAR_DAYS) add({ key: `ceasefire:${key}@${w.since}`, kind: 'ceasefire', ...topic });
  }
  for (const id in state.nuclear?.programs ?? {}) if (state.countries[id] && knownProgram(state, id)) add({ key: `embargo:${id}`, kind: 'embargo', target: id, victim: null });
  for (const id in state.countries) if ((state.countries[id].threat ?? 0) >= ALARMING_THREAT && attacksOf(state, id).length === 0) add({ key: `alarm:${id}`, kind: 'condemn', target: id, victim: null });
  return found.sort((a, b) => b.weight - a.weight || (a.key < b.key ? -1 : 1));
}

/** Tasarıyı getirecek ülke: mağdurun Konsey'deki en yakın dostu, yoksa mağdurun kendisi; mağduru olmayan konuda hedefe en soğuk üye. Oyuncu adına getirilmez. */
function sponsorOf(state: GameState, { target, victim }: Topic): string | null {
  const members = councilOf(state).filter((id) => !isHuman(state, id) && id !== target && !allied(state, id, target));
  const warmth = (id: string) => (victim ? getRelation(state, id, victim) : -getRelation(state, id, target));
  const best = members.filter((id) => id !== victim).sort((a, b) => warmth(b) - warmth(a) || (a < b ? -1 : 1))[0];
  if (best && warmth(best) >= (victim ? SPONSOR_RELATION : SPONSOR_COLDNESS)) return best;
  return victim && !isHuman(state, victim) ? victim : null;
}

/** Konsey'in günü: yılbaşı seçimi, çağrılar, oylama ve yeni gündem. Rastgelelik kullanmaz. */
export function stepUn(state: GameState): GameState {
  if (!state.personalities) return state;
  let next = state.un ? state : { ...state, un: unOf(state) };
  if (state.day > 0 && state.day % YEAR === 0) next = seatElected(next);
  next = stepCalls(next);
  const un = unOf(next);
  if (un.draft) {
    if (!stands(next, un.draft)) {
      const { by } = un.draft;
      const mine = isHuman(next, by);
      const dropped: GameState = { ...next, un: { ...un, draft: null, nextDay: mine ? un.nextDay : next.day + REST_DAYS / 2 } };
      return mine ? asSeat(dropped, by, (s) => refundCapital(s, 'unRaise')) : dropped;
    }
    return next.day >= un.draft.voteDay ? resolveDraft(next) : next;
  }
  if (next.day < un.nextDay || next.day % AGENDA_STEP !== 0) return next;
  for (const topic of topics(next)) {
    if ((un.raised[topic.key] ?? -Infinity) > next.day - REPEAT_DAYS) continue;
    const by = sponsorOf(next, topic);
    if (by) return openDraft(next, by, topic.kind, topic.target, topic.victim);
  }
  return next;
}

function seatElected(state: GameState): GameState {
  const before = unOf(state);
  const un = holdElection(state);
  return humans(state).reduce<GameState>((next, me) => noteSeat(next, before, un, me), { ...state, un });
}

function noteSeat(next: GameState, before: UnitedNations, un: UnitedNations, me: string): GameState {
  if (me in before.elected === me in un.elected) return isCandidate(next, before, me) && !(me in un.elected) ? logForPlayer(next, [me], tx('BM Güvenlik Konseyi seçimini kazanamadın')) : next;
  return logForPlayer(next, [me], me in un.elected ? tx('BM Güvenlik Konseyi’ne iki yıllığına seçildin') : tx('BM Güvenlik Konseyi üyeliğin sona erdi'));
}
