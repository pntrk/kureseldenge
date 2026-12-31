import { ELECTIONS_2025 } from '../../data/elections2025';
import { adjustRelation, getRelation } from '../diplomacy/relations';
import { electionPeriod } from '../identity';
import { hash01, personalityOf } from '../personality';
import { clamp } from '../types';
import type { ElectionResult, ElectionsState, GameState, PersonalityId, RegimeId } from '../types';
import { allied } from '../un/vote';
import { eachSeat, humans, isHuman } from '../seats';

export const ELECTION_WIN = { democracy: 45, hybrid: 40 } as const;
export const SWING = 5; // anketle sandık arasındaki en büyük fark
export const POSTPONE_DAYS = 90;
export const POWERS = 10; // seçimi herkesi ilgilendiren en büyük ekonomiler
export const YEAR = 365;
export const GRATITUDE = 15; // oyuncunun tuttuğu taraf başa baş seçimi kazanınca
export const SMALL_THANKS = 5; // zaten farklı kazanacaksa
export const CLOSE_RACE = 10; // eşikle oy arasındaki fark bundan çoksa seçim farklı bitmiştir
export const GRUDGE = -10; // kaybedince
const NEW_PAGE = 0.15; // iktidar değişince oyuncuyla ilişkinin sıfıra yaklaşan payı
const PAST_LIMIT = 12;

/** Yeni hükümetin tutumunun ağırlıkları: demokraside yayılmacı seyrek çıkar. */
const TEMPERS: Record<'democracy' | 'hybrid', [PersonalityId, number][]> = {
  democracy: [['balanced', 45], ['pacifist', 25], ['mercantile', 25], ['expansionist', 5]],
  hybrid: [['balanced', 40], ['pacifist', 20], ['mercantile', 20], ['expansionist', 20]],
};

export const neededShare = (regime: RegimeId): number => (regime === 'democracy' ? ELECTION_WIN.democracy : ELECTION_WIN.hybrid);

/** İki seçim arası (gün): bilinen görev süresi, yoksa rejimin süresi. Tutumsuz dünyada yalnız rejim. */
export function termOf(state: GameState, id: string): number {
  const period = electionPeriod(state.countries[id].regime) ?? 0;
  return state.personalities ? (ELECTIONS_2025[id]?.every ?? period) : period;
}

/** Kendi toprağında savunma savaşı veren ülke sandık kuramaz. */
export function holdsElections(state: GameState, id: string): boolean {
  if (!state.personalities) return true;
  for (const key in state.wars) {
    const w = state.wars[key];
    if (w.defender === id && w.kind === 'land' && !w.allyOf) return false;
  }
  return true;
}

/** İktidarın bugün alacağı oy: halk desteği ve bir sapma. Sapma günden ve desteğin kendisinden gelir: aynı durumda aynı, her oyunda başka. */
export function electionShare(state: GameState, id: string, support = state.countries[id].support): number {
  return state.personalities ? clamp(support + SWING * (2 * hash01(state.day, `${id}${support.toFixed(3)}`) - 1), 0, 100) : support;
}

/** Yeni hükümetin tutumu: bugünkünden başka. */
export function newTemper(state: GameState, id: string): PersonalityId {
  const now = personalityOf(state, id);
  const pool = TEMPERS[state.countries[id].regime === 'democracy' ? 'democracy' : 'hybrid'].filter(([t]) => t !== now);
  let x = hash01(state.day, `hükümet${id}`) * pool.reduce((sum, [, w]) => sum + w, 0);
  for (const [temper, w] of pool) if ((x -= w) < 0) return temper;
  return pool[0][0];
}

export const electionsOf = (state: GameState): ElectionsState => state.elections ?? { backed: {}, past: [] };

/** Seçimi oyuncuyu ilgilendiren ülke: komşu, müttefik, savaştığı ya da en büyük on ekonomiden. */
export function concerns(state: GameState, id: string): boolean {
  const me = state.playerId;
  if (!me || !state.countries[me] || !state.countries[id]) return false;
  if (id === me || (state.neighbors[me] ?? []).includes(id) || allied(state, me, id)) return true;
  const { gdp } = state.countries[id];
  let above = 0;
  for (const other in state.countries) if (state.countries[other].gdp > gdp) above++;
  return above < POWERS;
}

/** Kazanan tarafın minneti: desteğin işe yaradığı yarışta çok. */
export const gratitude = ({ share, needed }: Pick<ElectionResult, 'share' | 'needed'>): number => (Math.abs(share - needed) > CLOSE_RACE ? SMALL_THANKS : GRATITUDE);

/** Yapay zekâ ülkesinde iktidar değişti: yeni tutum, bırakılan hedef, oyuncuyla yeni sayfa. */
function turnover(state: GameState, id: string): GameState {
  const { [id]: _, ...active } = state.ambitions?.active ?? {};
  const next: GameState = {
    ...state,
    personalities: { ...state.personalities, [id]: newTemper(state, id) },
    ...(state.ambitions ? { ambitions: { ...state.ambitions, active } } : {}),
  };
  return humans(state).reduce((s, me) => adjustRelation(s, id, me, -NEW_PAGE * getRelation(state, id, me)), next);
}

/** Bugün yapılan seçimlerin dünyaya etkisi. Tutumsuz dünyada hiçbir şey değişmez. */
export function settleElections(state: GameState, results: ElectionResult[]): GameState {
  if (!state.personalities) return state;
  let next = state;
  for (const r of results) {
    if (!r.won && !isHuman(state, r.id)) next = turnover(next, r.id);
    next = eachSeat(next, (s) => noteElection(s, r));
  }
  return next;
}

/** Oyuncunun o seçimdeki payı: taraf tuttuysa sonucu, ilgilendiriyorsa kaydı, kendi seçimiyse sözü. */
function noteElection(state: GameState, r: ElectionResult): GameState {
  let next = state;
  const mine = r.id === state.playerId;
  {
    const { [r.id]: mark, ...backed } = electionsOf(next).backed;
    if (mark) next = adjustRelation(next, r.id, next.playerId!, (mark.side === 1) === r.won ? gratitude(r) : GRUDGE);
    if (!mark && !concerns(next, r.id)) return next;
    const { promise, ...list } = electionsOf(next);
    const result: ElectionResult = { ...r, ...(r.won || mine ? {} : { temper: personalityOf(next, r.id) }), ...(mark ? { backed: mark.side } : {}) };
    // Kazanılan seçimin sözü bir yıl sonra sorulur; kaybedeninki düşer.
    const kept = promise && mine ? (r.won ? { ...promise, due: r.day + YEAR } : undefined) : promise;
    next = { ...next, elections: { ...list, ...(kept ? { promise: kept } : {}), ...(mine ? { last: r.day } : {}), backed, past: [result, ...list.past].slice(0, PAST_LIMIT) } };
  }
  return next;
}
