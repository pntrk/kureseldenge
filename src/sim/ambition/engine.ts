import { areBlocPartners } from '../diplomacy/actions';
import { adjustRelation, getRelation, hasTreaty } from '../diplomacy/relations';
import { areAxesOpposing, axisOf } from '../diplomacy/geopolitics';
import { appendLog } from '../log';
import { strength } from '../military/forces';
import { attackOdds } from '../military/odds';
import { truceUntil } from '../military/strategy';
import { overextensionOf } from '../military/strategy';
import { isDigesting } from '../military/war';
import { isArmed, shieldOf } from '../nuclear/shield';
import { hash01, personalityOf } from '../personality';
import { copyTable } from '../table';
import { GOOD_IDS, GOODS } from '../trade/goods';
import { exposures } from '../trade/selfReliance';
import { clamp, type Ambition, type AmbitionKind, type AmbitionState, type GameState } from '../types';
import { AMBITION_BIAS, AMBITION_DAYS, AMBITION_KINDS, CIRCLE_GAIN, CONTAIN_GAIN, GRATITUDE, GRUDGE, REST_DAYS, REWARD } from './catalog';
import { containers, measure, protection, regionOf, regionPartners } from './measure';
import { humans, isHuman } from '../seats';
import { lower, tx } from '../../i18n';

const DISLIKED = -25;
const STABLE = 45;
const MIN_ODDS = 1.3; // boyun eğdirmeyi düşünmek için gereken üstünlük
const STRONGER = 1.25; // korunmayı gerektiren güç farkı
const UNPROTECTED = 0.8;
const GREAT_POWERS = 8;
const RIVAL_POWERS = 12;
const RIVAL_RELATION = -10; // karşı eksende; aynı eksende ya da eksensizde DISLIKED
const RACE = { from: 0.75, to: 0.96 }; // geçilmek istenen ülkenin GSYİH'sine oran: ne başa baş ne de yetişilmez
const RACING_POWERS = 40; // dünya sıralamasında yarışan ülkeler; ötekiler bölgelerinde yarışır
const EXPOSED_NEED = 0.25;
const LOOK_AGAIN = 60; // uygun hedef bulamayanın yeniden bakacağı süre
const NEWS_POWERS = 20; // hedefi haber olan en büyük ekonomiler

type Candidate = Omit<Ambition, 'since'> & { score: number };

const unit = (x: number) => clamp(x, 0, 1);

/** Hedef güden ülke: yapay zekâ, bağımsız, tutumlar açık. */
const hasWill = (state: GameState, id: string): boolean => Boolean(state.personalities) && !isHuman(state, id) && state.countries[id] !== undefined && !state.countries[id].overlordId;

/** GSYİH sırası (0 = en büyük). */
function rankOf(state: GameState, id: string): number {
  const mine = state.countries[id].gdp;
  let rank = 0;
  for (const other in state.countries) if (state.countries[other].gdp > mine) rank++;
  return rank;
}

/** Geçmek isteyebileceği en yakın ülke. */
function racingTarget(state: GameState, id: string, among: readonly string[]): string | null {
  const mine = state.countries[id].gdp;
  let best: string | null = null;
  for (const other of among) {
    const ratio = mine / state.countries[other].gdp;
    if (other !== id && ratio >= RACE.from && ratio <= RACE.to && (best === null || state.countries[other].gdp < state.countries[best].gdp)) best = other;
  }
  return best;
}

function* candidates(state: GameState, id: string): Generator<Candidate> {
  const me = state.countries[id];
  const power = strength(me, state.customModels);
  const near = (state.neighbors[id] ?? []).filter((n) => state.countries[n]);
  const calm = me.stability > STABLE && !isDigesting(state, id) && overextensionOf(state, id) < STABLE;
  for (const n of near) {
    const relation = getRelation(state, id, n);
    if (relation > DISLIKED || state.countries[n].overlordId || hasTreaty(state, id, n, 'alliance')) continue;
    const hate = unit((DISLIKED - relation) / 50);
    if (calm && !isArmed(state, n) && !areBlocPartners(state, id, n) && truceUntil(state, id, n) <= state.day) {
      const odds = attackOdds(state, id, n);
      if (odds >= MIN_ODDS) yield { kind: 'dominate', target: n, base: 0, score: 0.45 + 0.35 * hate + 0.3 * unit((odds - MIN_ODDS) / 2) };
    }
    if (strength(state.countries[n], state.customModels) >= STRONGER * power && !shieldOf(state, id, n)) {
      const safe = protection(state, id, n);
      if (safe < UNPROTECTED) yield { kind: 'shelter', target: n, base: 0, score: 0.7 + 0.3 * (1 - safe) };
    }
  }
  const rank = rankOf(state, id);
  if (rank < GREAT_POWERS) {
    const rivals = Object.values(state.countries).sort((a, b) => b.gdp - a.gdp || (a.id < b.id ? -1 : 1)).slice(0, RIVAL_POWERS);
    for (const { id: rival } of rivals) {
      if (rival === id || state.countries[rival].overlordId || hasTreaty(state, id, rival, 'alliance') || areBlocPartners(state, id, rival)) continue;
      const relation = getRelation(state, id, rival);
      if (relation > (areAxesOpposing(axisOf(state, id), axisOf(state, rival)) ? RIVAL_RELATION : DISLIKED)) continue;
      const won = containers(state, id, rival).length;
      const open = (state.neighbors[rival] ?? []).filter((n) => n !== id && state.countries[n] && !hasTreaty(state, rival, n, 'alliance') && state.countries[n].overlordId !== rival).length - won;
      if (open >= CONTAIN_GAIN) yield { kind: 'contain', target: rival, base: won, score: 0.8 + 0.3 * unit((RIVAL_RELATION - relation) / 60) };
    }
  }
  const region = regionOf(state, id);
  const above = racingTarget(state, id, rank < RACING_POWERS ? Object.keys(state.countries) : region);
  if (above) {
    const ratio = me.gdp / state.countries[above].gdp;
    yield { kind: 'surpass', target: above, base: ratio, score: 0.45 + 0.2 * ((ratio - RACE.from) / (RACE.to - RACE.from)) };
  }
  const [worst] = exposures(state, id);
  if (worst && worst.need > EXPOSED_NEED) yield { kind: 'selfRely', target: worst.seller, good: worst.good, base: worst.need, score: 0.6 + 0.5 * worst.need };
  const partners = regionPartners(state, id);
  if (region.length - partners >= CIRCLE_GAIN) yield { kind: 'circle', target: null, base: partners, score: 0.5 };
}

/** Ülkenin bugün seçeceği hedef. Rastgelelik akışını kullanmaz: çeşitlilik gün ve kimlikten gelir. */
export function chooseAmbition(state: GameState, id: string): Ambition | null {
  if (!hasWill(state, id)) return null;
  const bias = AMBITION_BIAS[personalityOf(state, id)];
  let best: Candidate | null = null;
  for (const c of candidates(state, id)) {
    const score = c.score * (bias[c.kind] ?? 1) * (0.75 + 0.5 * hash01(state.day + (state.fortune?.seed ?? 0), id + c.kind));
    if (score > 0 && (!best || score > best.score)) best = { ...c, score };
  }
  if (!best) return null;
  const { score: _score, ...rest } = best;
  return { ...rest, since: state.day };
}

function withState(state: GameState, id: string, a: Ambition | null, rest?: number): GameState {
  const active = copyTable(state.ambitions?.active ?? {});
  const resting = copyTable(state.ambitions?.rest ?? {});
  delete active[id]; // yeni kayıt hep sona eklenir
  delete resting[id];
  if (a) active[id] = a;
  if (rest !== undefined) resting[id] = rest;
  return { ...state, ambitions: { active, rest: resting } };
}

const nameOf = (state: GameState, id: string) => state.countries[id]?.name ?? state.occupations?.[id]?.originalName ?? id;

function newsOf(state: GameState, id: string, a: Ambition): string {
  const me = nameOf(state, id);
  const target = a.target ? nameOf(state, a.target) : '';
  switch (a.kind) {
    case 'dominate':
      return tx`${me} hedefine ulaştı: ${target} boyun eğdi`;
    case 'contain':
      return tx`${me} hedefine ulaştı: ${target} çevrelendi`;
    case 'shelter':
      return tx`${me} kendine güçlü bir koruyucu buldu`;
    case 'surpass':
      return tx`${me} ekonomide ${target} ülkesini geçti`;
    case 'selfRely':
      return tx`${me} artık ${lower(GOODS[a.good!].label)} için ${target} ülkesine muhtaç değil`;
    case 'circle':
      return tx`${me} çevresinde bir dost çemberi kurdu`;
  }
}

/** Oyuncuyu ilgilendirecek kadar büyük, yakın ya da ona bağlı ülkenin başarısı haber olur. */
function isNews(state: GameState, id: string, a: Ambition): boolean {
  return a.backed === true || humans(state).some((player) => a.target === player || (state.neighbors[player] ?? []).includes(id)) || rankOf(state, id) < NEWS_POWERS;
}

function fulfil(state: GameState, id: string, a: Ambition): GameState {
  const c = state.countries[id];
  let next = withState(state, id, null, state.day + REST_DAYS);
  next = { ...next, countries: { ...next.countries, [id]: { ...c, stability: clamp(c.stability + REWARD, 0, 100), support: clamp(c.support + REWARD, 0, 100) } } };
  const backer = a.backed ? (a.backedBy ?? state.playerId) : null;
  if (backer && state.countries[backer]) next = adjustRelation(next, id, backer, GRATITUDE);
  if (a.target && (a.kind === 'surpass' || a.kind === 'contain')) next = adjustRelation(next, id, a.target, GRUDGE);
  return isNews(state, id, a) ? appendLog(next, [{ day: state.day, countryId: id, text: newsOf(state, id, a) }]) : next;
}

/** Ülkenin karar turunda hedefini yürütür: ulaşılanı ödüllendirir, anlamını yitireni bırakır, boştaysa yenisini seçer. */
export function stepAmbition(state: GameState, id: string): GameState {
  if (!state.personalities) return state;
  const a = state.ambitions?.active[id];
  if (!hasWill(state, id)) return a ? withState(state, id, null) : state;
  if (a) {
    const m = measure(state, id, a);
    if (m.done) return fulfil(state, id, a);
    return m.void || state.day - a.since > AMBITION_DAYS ? withState(state, id, null, state.day + REST_DAYS) : state;
  }
  if ((state.ambitions?.rest[id] ?? 0) > state.day) return state;
  const chosen = chooseAmbition(state, id);
  return chosen ? withState(state, id, chosen) : withState(state, id, null, state.day + LOOK_AGAIN);
}

/** Ülkenin süren hedefi; hedefteki ülke haritadan silinmişse yok sayılır. */
export function ambitionOf(state: GameState, id: string): Ambition | null {
  const a = state.countries[id] && state.ambitions?.active[id];
  return a && (a.target === null || state.countries[a.target]) ? a : null;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Kayıttaki hedefler; bozuk ya da hedefi haritada olmayan atılır, kayıt hiç yoksa ülkeler ilk ay yeniden seçer. */
export function restoreAmbitions(raw: unknown, state: GameState): AmbitionState | undefined {
  if (!isRecord(raw)) return undefined;
  const active: Record<string, Ambition> = {};
  const exists = (id: unknown): boolean => typeof id === 'string' && Object.hasOwn(state.countries, id);
  for (const [id, a] of Object.entries(isRecord(raw.active) ? raw.active : {})) {
    if (!isRecord(a) || !exists(id) || id === state.playerId || !AMBITION_KINDS.includes(a.kind as AmbitionKind)) continue;
    const { kind, target, since, base, good, known, exposed, backed } = a as unknown as Ambition;
    if (!isNumber(since) || since > state.day || !isNumber(base) || (kind === 'circle' ? target !== null : !exists(target))) continue;
    if (kind === 'selfRely' && !GOOD_IDS.includes(good!)) continue;
    active[id] = { kind, target, since, base, ...(kind === 'selfRely' ? { good } : {}), ...(known ? { known: true } : {}), ...(isNumber(exposed) ? { exposed } : {}), ...(backed ? { backed: true } : {}) };
  }
  const rest = Object.fromEntries(Object.entries(isRecord(raw.rest) ? raw.rest : {}).filter((e): e is [string, number] => isNumber(e[1]) && exists(e[0])));
  return { active, rest };
}
