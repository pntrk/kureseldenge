import { getRelation } from '../sim/diplomacy/relations';
import { bookOf } from '../sim/finance/books';
import type { GameState, PlayerMove } from '../sim/types';
import { formatMoney, formatScore } from '../ui/format';
import type { Chip, IconId } from './indicators';
import { changesBetween } from './outcome';

/** Hamlenin sonucunun bildirildiği süre. */
export const REVIEW_DAYS = 90;
const KEPT_MOVES = 24;
const SAME_MOVE_DAYS = 3;
const MAX_CHIPS = 5;
const MAX_DAY = 1_000_000;
const NOTABLE = 1; // puan
const NOTABLE_GDP = 0.001;

const signed = (x: number): string => `${x < 0 ? '−' : '+'}${formatScore(Math.abs(x))}`;
const signedPct = (x: number): string => `${x < 0 ? '−' : '+'}%${formatScore(Math.abs(x) * 100)}`;

export interface MoveInfo {
  key: string;
  icon: IconId;
  label: string;
  target?: string;
  /** Sürgüler: eski ve yeni değer; ilk yerine dönen ayar defterden kalkar. */
  from?: number;
  to?: number;
}

function marks(state: GameState, target?: string): PlayerMove['before'] {
  const me = state.countries[state.playerId!];
  const book = bookOf(state, me.id);
  const other = target ? state.countries[target] : undefined;
  return {
    gdp: me.gdp,
    stability: me.stability,
    support: me.support,
    credibility: me.credibility ?? 75,
    threat: me.threat ?? 0,
    ...(book ? { inflation: book.inflation } : {}),
    ...(other ? { relation: getRelation(state, me.id, other.id), theirs: other.gdp } : {}),
  };
}

/** Hamleyi deftere yazar. `before`: hamleden önceki durum. Sürgü gibi üst üste gelen aynı iş ilk değerleriyle tek satır kalır. */
export function recordMove(before: GameState, after: GameState, info: MoveInfo): GameState {
  if (after === before || !before.playerId || !before.countries[before.playerId]) return after;
  const { to, ...row } = info;
  if (to !== undefined && to === row.from) return after;
  const moves = after.moves ?? [];
  const same = moves.find((m) => m.key === info.key && m.target === info.target && after.day - m.day <= SAME_MOVE_DAYS);
  if (same) {
    const back = to !== undefined && to === same.from;
    return { ...after, moves: back ? moves.filter((m) => m !== same) : moves.map((m) => (m === same ? { ...m, label: info.label, icon: info.icon } : m)) };
  }
  const name = info.target ? before.countries[info.target]?.name : undefined;
  const next: PlayerMove[] = [{ ...row, ...(name ? { name } : {}), day: after.day, before: marks(before, info.target) }, ...moves];
  while (next.length > KEPT_MOVES) {
    const told = next.map((m) => m.told).lastIndexOf(true); // sonucu beklenen hamle en son düşer
    next.splice(told >= 0 ? told : next.length - 1, 1);
  }
  return { ...after, moves: next };
}

/** Hamlenin o anda değiştirdikleri: sermaye, para, göstergeler, ilişki, borç ve enflasyon. */
export function instantChips(before: GameState, after: GameState, target: string | null = null): Chip[] {
  const me = after.playerId;
  if (before === after || !me || !before.countries[me] || !after.countries[me]) return [];
  const { gains, losses } = changesBetween(before, after, me, target);
  const chips = [...gains, ...losses];
  const [was, is] = [bookOf(before, me), bookOf(after, me)];
  const heat = was && is ? is.inflation - was.inflation : 0;
  if (Math.abs(heat) >= 0.1) chips.push({ icon: 'inflation', text: signed(heat), tone: heat < 0 ? 'good' : 'bad' });
  const debt = after.countries[me].debt - before.countries[me].debt;
  if (Math.abs(debt) >= 1e6) chips.push({ icon: 'credit', text: `Borç ${debt < 0 ? '−' : '+'}${formatMoney(Math.abs(debt))}`, tone: debt < 0 ? 'good' : 'bad' });
  return chips.slice(0, MAX_CHIPS);
}

/** O günden bugüne değişenler. Tek neden hamle değildir; ekranda "o günden beri" diye sunulur. */
export function sinceChips(state: GameState, move: PlayerMove): Chip[] {
  const me = state.playerId ? state.countries[state.playerId] : undefined;
  if (!me) return [];
  const target = move.target && state.countries[move.target] ? move.target : undefined;
  const now = marks(state, target);
  const was = move.before;
  const chips: (Chip & { size: number })[] = [];
  const add = (icon: IconId, text: string, good: boolean, size: number) => chips.push({ icon, text, tone: good ? 'good' : 'bad', size });
  const points = (icon: IconId, key: 'relation' | 'stability' | 'support' | 'credibility' | 'threat' | 'inflation', upIsBad = false) => {
    const [a, b] = [was[key], now[key]];
    if (a === undefined || b === undefined || Math.abs(b - a) < NOTABLE) return;
    add(icon, signed(b - a), b > a !== upIsBad, Math.abs(b - a));
  };
  points('relation', 'relation');
  points('stability', 'stability');
  points('people', 'support');
  points('credibility', 'credibility');
  points('threat', 'threat', true);
  points('inflation', 'inflation', true);
  const growth = was.gdp > 0 ? now.gdp / was.gdp - 1 : 0;
  if (Math.abs(growth) >= NOTABLE_GDP) add('growth', signedPct(growth), growth > 0, Math.abs(growth) * 300);
  if (was.theirs && now.theirs) {
    const theirs = now.theirs / was.theirs - 1;
    // Karşı tarafın zararı yaptırımda istenen, yardımda istenmeyen sonuçtur: renksiz
    if (Math.abs(theirs) >= NOTABLE_GDP) chips.push({ icon: 'growth', text: `Onlar ${signedPct(theirs)}`, tone: 'plain', size: Math.abs(theirs) * 300 });
  }
  // En çok değişenler kalır, sıraları bozulmaz
  const kept = new Set([...chips].sort((a, b) => b.size - a.size).slice(0, MAX_CHIPS));
  return chips.filter((c) => kept.has(c)).map(({ size: _, ...chip }) => chip);
}

/** Süresi dolan en eski hamle; sonucu söylenince `markTold` ile işaretlenir. */
export const dueMove = (state: GameState): PlayerMove | null => [...(state.moves ?? [])].reverse().find((m) => !m.told && state.day - m.day >= REVIEW_DAYS) ?? null;

export const markTold = (state: GameState, move: PlayerMove): GameState => ({ ...state, moves: state.moves?.map((m) => (m === move ? { ...m, told: true as const } : m)) });

export const moveTitle = (state: GameState, move: PlayerMove): string => (move.target ? `${move.label} · ${state.countries[move.target]?.name ?? move.name ?? move.target}` : move.label);

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Kayıttan gelen defter: bozuk satırlar atılır; hiç yoksa alan açılmaz. */
export function restoreMoves(raw: unknown): PlayerMove[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .filter((m): m is PlayerMove => {
      if (!m || typeof m !== 'object' || !Number.isInteger(m.day) || m.day < 0 || m.day > MAX_DAY || typeof m.key !== 'string' || typeof m.icon !== 'string' || typeof m.label !== 'string') return false;
      const b = m.before;
      if ([m.target, m.name].some((x) => x !== undefined && typeof x !== 'string') || (m.from !== undefined && !finite(m.from))) return false;
      if (!b || typeof b !== 'object') return false;
      return [b.gdp, b.stability, b.support, b.credibility, b.threat].every(finite) && [b.inflation, b.relation, b.theirs].every((x) => x === undefined || finite(x));
    })
    .slice(0, KEPT_MOVES);
}
