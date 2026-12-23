import { adjustCredibility } from '../diplomacy/geopolitics';
import { appendLog } from '../log';
import { GOOD_IDS } from '../trade/goods';
import { clamp, type Country, type GameState, type PrioritiesState, type Priority } from '../types';
import { PRIORITIES, PRIORITY_KINDS, type Candidate } from './catalog';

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

/** Boş yerleri en ağır adaylarla doldurur: her türden bir, aynı alandan en çok iki. */
function fill(state: GameState, me: Country, list: PrioritiesState): PrioritiesState {
  if (list.active.length >= MAX_PRIORITIES) return list;
  const found: (Candidate & Pick<Priority, 'kind'>)[] = [];
  for (const kind of PRIORITY_KINDS) {
    if (list.active.some((p) => p.kind === kind)) continue;
    for (const c of PRIORITIES[kind].find(state, me)) if ((list.closed[keyOf({ kind, target: c.target })] ?? 0) <= state.day) found.push({ ...c, kind });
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

function reward(state: GameState, me: Country, p: Priority): GameState {
  const { capital = 0, support = 0, credibility = 0 } = PRIORITIES[p.kind].reward;
  const paid: Country = { ...me, diplomaticCapital: clamp(me.diplomaticCapital + capital, 0, 100), support: clamp(me.support + support, 0, 100) };
  const next = adjustCredibility({ ...state, countries: { ...state.countries, [me.id]: paid } }, me.id, credibility);
  return appendLog(next, [{ day: state.day, countryId: me.id, text: `Öncelik tamamlandı: ${PRIORITIES[p.kind].name}` }]);
}

/** Günlük adım: tamamlananı ödüllendirir, anlamı kalmayanı düşürür, boş yeri doldurur. Rastgelelik kullanmaz. */
export function stepPriorities(state: GameState): GameState {
  const id = state.playerId;
  if (!id || !state.personalities || !state.countries[id]) return state;
  const list = state.priorities ?? { active: [], closed: {}, won: [], total: 0 };
  let next = state;
  const active: Priority[] = [];
  let { closed, won, total } = list;
  for (const p of list.active) {
    const spec = PRIORITIES[p.kind];
    if ((p.target && !state.countries[p.target]) || spec.valid?.(state, state.countries[id], p) === false) continue;
    if (priorityProgress(state, p) < 1) {
      active.push(p);
      continue;
    }
    next = reward(next, next.countries[id], p);
    closed = { ...closed, [keyOf(p)]: state.day + WON_REST };
    won = [{ kind: p.kind, ...(p.target ? { target: p.target } : {}), day: state.day }, ...won].slice(0, WON_LIMIT);
    total += 1;
  }
  const left = active.length < list.active.length;
  if (!left && state.priorities && (active.length >= MAX_PRIORITIES || state.day % LOOK_DAYS !== 0)) return state;
  const kept: PrioritiesState = left ? { ...list, active, closed, won, total } : list;
  const filled = fill(next, next.countries[id], kept);
  return filled === state.priorities ? state : { ...next, priorities: filled };
}

/** Bir önceliğin neden değiştirilemeyeceği; değiştirilebiliyorsa null. */
export function swapBlock(state: GameState, index: number): string | null {
  const list = state.priorities;
  if (!list?.active[index]) return 'Öncelik yok';
  const wait = (list.swappedAt ?? -Infinity) + SWAP_DAYS - state.day;
  return wait > 0 ? `${wait} gün sonra` : null;
}

/** Oyuncu önceliği bırakır; yerine sıradaki aday gelir. */
export function swapPriority(state: GameState, index: number): GameState {
  if (swapBlock(state, index) !== null) return state;
  const list = state.priorities!;
  const old = list.active[index];
  const rest = list.active.filter((_, i) => i !== index);
  const filled = fill(state, state.countries[state.playerId!], { ...list, active: rest, closed: { ...list.closed, [keyOf(old)]: state.day + LEFT_REST }, swappedAt: state.day });
  const added = filled.active.slice(rest.length);
  return { ...state, priorities: { ...filled, active: [...rest.slice(0, index), ...added, ...rest.slice(index)] } };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Kayıttan öncelikler; bozuk satırlar atılır, alan hiç yoksa ilk günde yeniden seçilir. */
export function restorePriorities(raw: unknown, state: GameState): PrioritiesState | undefined {
  if (!isRecord(raw)) return undefined;
  const known = (v: unknown): v is Priority => isRecord(v) && PRIORITY_KINDS.includes(v.kind as Priority['kind']) && (v.target === undefined || (typeof v.target === 'string' && Object.hasOwn(state.countries, v.target)));
  const needsTarget = new Set(['endWar', 'mend', 'diversify', 'rank', 'army', 'shield']);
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
