import { zaman } from '../clock';
import { adjustCredibility } from '../diplomacy/geopolitics';
import { appendLog } from '../log';
import { GOOD_IDS } from '../trade/goods';
import { clamp, type Country, type GameState, type PrioritiesState, type Priority, type PriorityKind } from '../types';
import { PRIORITIES, PRIORITY_KINDS, type Candidate } from './catalog';
import { tx } from '../../i18n';

export const MAX_PRIORITIES = 3;
export const SWAP_DAYS = 90;
const PER_AREA = 2;
const LOOK_DAYS = 10; // boş yer varken bakılan aralık
const WON_REST = 730;
const LEFT_REST = 365;
const WON_LIMIT = 8;

/** Bekleme anahtarı; sıralamada geçilen ülke her seferinde değiştiği için tür tek başına bekler. */
const keyOf = (p: Pick<Priority, 'kind' | 'target'>): string => `${p.kind}|${p.kind === 'rank' ? '' : (p.target ?? '')}`;

/** Başlangıçtan hedefe alınan yol, 0–1. */
export function priorityProgress(state: GameState, p: Priority): number {
  const me = state.countries[state.playerId ?? ''];
  if (!me || (p.target && !state.countries[p.target])) return 0;
  return clamp((PRIORITIES[p.kind].measure(state, me, p) - p.from) / (p.goal - p.from), 0, 1);
}

/** Hâlâ anlamlı mı: ilgili ülke haritada ve koşulu sürüyor. */
const alive = (state: GameState, me: Country, p: Priority): boolean => (!p.target || p.target in state.countries) && PRIORITIES[p.kind].valid?.(state, me, p) !== false;

/** Boş yerleri en ağır adaylarla doldurur: her türden bir, aynı alandan en çok iki. */
function fill(state: GameState, me: Country, list: PrioritiesState): PrioritiesState {
  if (list.active.length >= MAX_PRIORITIES) return list;
  const found: (Candidate & Pick<Priority, 'kind'>)[] = [];
  for (const kind of PRIORITY_KINDS) {
    if (list.active.some((p) => p.kind === kind)) continue;
    for (const c of PRIORITIES[kind].find(state, me)) {
      if ((list.closed[keyOf({ kind, target: c.target })] ?? 0) <= state.day && alive(state, me, { ...c, kind, since: state.day })) found.push({ ...c, kind });
    }
  }
  found.sort((a, b) => b.weight - a.weight || (keyOf(a) < keyOf(b) ? -1 : 1));
  const active = [...list.active];
  for (const { weight: _, ...c } of found) {
    if (active.length >= MAX_PRIORITIES) break;
    if (active.some((p) => p.kind === c.kind) || active.filter((p) => PRIORITIES[p.kind].area === PRIORITIES[c.kind].area).length >= PER_AREA) continue;
    active.push({ ...c, since: state.day });
  }
  return active.length === list.active.length ? list : { ...list, active };
}

/** Üstüne savaş açılan ülkede liste doluysa en az ilerlemiş öncelik yerini "Savaşı bitir"e bırakır. */
function makeRoom(state: GameState, me: Country, active: Priority[], closed: PrioritiesState['closed']): Priority[] {
  if (active.length < MAX_PRIORITIES || active.some((p) => p.kind === 'endWar')) return active;
  if (!PRIORITIES.endWar.find(state, me).some((c) => (closed[keyOf({ kind: 'endWar', target: c.target })] ?? 0) <= state.day)) return active;
  const least = active.reduce((a, b) => (priorityProgress(state, b) <= priorityProgress(state, a) ? b : a));
  return active.filter((p) => p !== least);
}

function reward(state: GameState, me: Country, p: Priority): GameState {
  const { capital = 0, support = 0, credibility = 0 } = PRIORITIES[p.kind].reward;
  const paid: Country = { ...me, diplomaticCapital: clamp(me.diplomaticCapital + capital, 0, 100), support: clamp(me.support + support, 0, 100) };
  const next = adjustCredibility({ ...state, countries: { ...state.countries, [me.id]: paid } }, me.id, credibility);
  return appendLog(next, [{ day: state.day, countryId: me.id, text: tx`Öncelik tamamlandı: ${PRIORITIES[p.kind].name}` }]);
}

/** Günlük adım: tamamlananı ödüllendirir, anlamı kalmayanı düşürür, boş yeri doldurur. Rastgelelik kullanmaz. */
export function stepPriorities(state: GameState): GameState {
  const id = state.playerId;
  if (!id || !state.personalities || !state.countries[id]) return state;
  const list = state.priorities ?? { active: [], closed: {}, won: [], total: 0 };
  let next = state;
  let active: Priority[] = [];
  let { closed, won, total } = list;
  for (const p of list.active) {
    if (!alive(state, state.countries[id], p)) continue;
    if (priorityProgress(state, p) < 1) {
      active.push(p);
      continue;
    }
    next = reward(next, next.countries[id], p);
    closed = { ...closed, [keyOf(p)]: state.day + WON_REST };
    won = [{ kind: p.kind, ...(p.target ? { target: p.target } : {}), day: state.day }, ...won].slice(0, WON_LIMIT);
    total += 1;
  }
  active = makeRoom(next, next.countries[id], active, closed);
  const left = active.length < list.active.length;
  if (!left && state.priorities && (active.length >= MAX_PRIORITIES || state.day % LOOK_DAYS !== 0)) return state;
  const kept: PrioritiesState = left ? { ...list, active, closed, won, total } : list;
  const filled = fill(next, next.countries[id], kept);
  return filled === state.priorities ? state : { ...next, priorities: filled };
}

/** Öncelik bırakılınca listenin alacağı hâl: yerine sıradaki aday gelir. */
function without(state: GameState, list: PrioritiesState, index: number): PrioritiesState {
  const rest = list.active.filter((_, i) => i !== index);
  const filled = fill(state, state.countries[state.playerId!], { ...list, active: rest, closed: { ...list.closed, [keyOf(list.active[index])]: state.day + LEFT_REST }, swappedAt: state.day });
  return { ...filled, active: [...rest.slice(0, index), ...filled.active.slice(rest.length), ...rest.slice(index)] };
}

/** Bir önceliğin neden değiştirilemeyeceği; değiştirilebiliyorsa null. */
export function swapBlock(state: GameState, kind: PriorityKind): string | null {
  const list = state.priorities;
  const index = list?.active.findIndex((p) => p.kind === kind) ?? -1;
  if (!list || index < 0 || !state.countries[state.playerId ?? '']) return tx('Öncelik yok');
  const wait = (list.swappedAt ?? -Infinity) + SWAP_DAYS - state.day;
  if (wait > 0) return tx`${zaman(wait)} sonra`;
  return without(state, list, index).active.length < list.active.length ? tx('Başka aday yok') : null;
}

/** Oyuncu önceliği bırakır; yerine sıradaki aday gelir. */
export function swapPriority(state: GameState, kind: PriorityKind): GameState {
  if (swapBlock(state, kind) !== null) return state;
  const list = state.priorities!;
  return { ...state, priorities: without(state, list, list.active.findIndex((p) => p.kind === kind)) };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Kayıttan öncelikler; bozuk satırlar atılır, alan hiç yoksa ilk günde yeniden seçilir. */
export function restorePriorities(raw: unknown, state: GameState): PrioritiesState | undefined {
  if (!isRecord(raw)) return undefined;
  const known = (v: unknown): v is Priority => isRecord(v) && PRIORITY_KINDS.includes(v.kind as Priority['kind']) && (v.target === undefined || (typeof v.target === 'string' && Object.hasOwn(state.countries, v.target)));
  const needsTarget = new Set(['endWar', 'mend', 'befriend', 'diversify', 'rank', 'army', 'shield']);
  const active = (Array.isArray(raw.active) ? raw.active : [])
    .filter((p): p is Priority => known(p) && isNumber(p.from) && isNumber(p.goal) && p.from !== p.goal && isNumber(p.since) && (!needsTarget.has(p.kind) || p.target !== undefined) && ((p.kind !== 'diversify' && p.kind !== 'reserve') || GOOD_IDS.includes(p.good!)))
    .slice(0, MAX_PRIORITIES);
  return {
    active,
    closed: Object.fromEntries(Object.entries(isRecord(raw.closed) ? raw.closed : {}).filter((e): e is [string, number] => isNumber(e[1]))),
    won: (Array.isArray(raw.won) ? raw.won : []).filter((w): w is PrioritiesState['won'][number] => known(w) && isNumber((w as { day?: unknown }).day)).slice(0, WON_LIMIT),
    total: isNumber(raw.total) ? raw.total : 0,
    ...(isNumber(raw.swappedAt) ? { swappedAt: raw.swappedAt } : {}),
  };
}
