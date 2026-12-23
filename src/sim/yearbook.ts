import { pairKey } from './diplomacy/relations';
import { POWERS } from './elections/engine';
import { DEMILITARIZED_DAYS, REPARATION_DAYS } from './military/strategy';
import { clamp, START_DATE, type Country, type GameState, type War, type YearBase, type Yearbook, type YearEvent, type YearGrade, type YearReport, type YearWar } from './types';

const START_MS = Date.parse(`${START_DATE}T00:00:00Z`);
const DAY_MS = 86_400_000;
const MAX_REPORTS = 10;
const MAX_EVENTS = 6;
const RISE_WITHIN = 80; // bu sıranın altındaki küçük ekonomilerin yer değiştirmesi haber değildir
const MIN_RISE = 2;
const MAX_WARS = 3;
const VICTORY_SCORE = 85;

const dateOf = (day: number): Date => new Date(START_MS + day * DAY_MS);
const round = (v: number, digits: number): number => {
  const k = 10 ** digits;
  return Number.isFinite(v) ? Math.round(v * k) / k || 0 : 0;
};

/** Gerçek takvimde 1 Ocak mı? */
export function isNewYear(day: number): boolean {
  const d = dateOf(day);
  return d.getUTCMonth() === 0 && d.getUTCDate() === 1;
}

export const gradeOf = (score: number): YearGrade => (score >= 75 ? 'A' : score >= 60 ? 'B' : score >= 45 ? 'C' : score >= 30 ? 'D' : 'E');

const debtRatio = (c: Country): number => (c.gdp > 0 ? c.debt / c.gdp : 0);
const treatiesOf = (state: GameState, id: string): number => Object.values(state.treaties).filter((t) => t.a === id || t.b === id).length;
function rankIn(gdp: Record<string, number>, id: string): number {
  const own = gdp[id];
  let rank = 1;
  for (const other in gdp) if (gdp[other] > own) rank++;
  return rank;
}

function snapshot(state: GameState): YearBase {
  const me = state.countries[state.playerId!];
  return {
    day: state.day,
    gdp: Object.fromEntries(Object.values(state.countries).map((c) => [c.id, Math.round(c.gdp / 1e6) * 1e6])),
    armed: Object.keys(state.nuclear?.arms ?? {}),
    me: me
      ? { stability: round(me.stability, 4), support: round(me.support, 4), debt: round(debtRatio(me), 6), treaties: treatiesOf(state, me.id), priorities: state.priorities?.total ?? 0, overlord: me.overlordId }
      : null,
  };
}

const NEARBY = 2; // barış oyuncunun eliyle iki adım arasında yapılabilir

/** Bu savaş yeni bitti: yenilen, barışın bıraktığı izden anlaşılır. İz yoksa kazanan da yoktur. */
function beaten(state: GameState, loser: string, winner: string): boolean {
  const c = state.countries[loser];
  if (!c) return state.annexed[loser] === winner;
  return (
    c.overlordId === winner ||
    (c.demilitarizedUntil ?? 0) >= state.day + DEMILITARIZED_DAYS - NEARBY ||
    (state.reparations ?? []).some((r) => r.payer === loser && r.receiver === winner && r.untilDay >= state.day + REPARATION_DAYS - NEARBY)
  );
}

const entryOf = (w: War, before: boolean): YearWar => ({ id: w.attacker, other: w.defender, before, ended: false, ...(w.allyOf ? { side: true as const } : {}) });

/** Yılın savaş defteri: yeni başlayanı yazar, biteni işaretler. Değişen yoksa aynı defter döner. */
function noteWars(state: GameState, wars: YearWar[]): YearWar[] {
  const me = state.playerId!;
  const open = new Set(wars.filter((w) => !w.ended).map((w) => pairKey(w.id, w.other)));
  const fresh = Object.keys(state.wars).filter((key) => !open.has(key));
  const over = (w: YearWar) => !w.ended && !(pairKey(w.id, w.other) in state.wars);
  if (fresh.length === 0 && !wars.some(over)) return wars;
  return [
    ...wars.map((w): YearWar => {
      if (!over(w)) return w;
      const enemy = w.id === me ? w.other : w.id;
      const result = w.id !== me && w.other !== me ? null : beaten(state, me, enemy) ? 'lost' : beaten(state, enemy, me) ? 'won' : null;
      return { ...w, ended: true, ...(result ? { result } : {}) };
    }),
    ...fresh.map((key) => entryOf(state.wars[key], false)),
  ];
}

const openWars = (state: GameState): YearWar[] => Object.values(state.wars).map((w) => entryOf(w, true));

/** Yılın öne çıkanları: savaşlar (önce oyuncununki), silinen ülkeler, yeni nükleer güçler; kalan yere ekonomide yükselenler. */
function worldEvents(state: GameState, base: YearBase, now: YearBase, wars: YearWar[]): YearEvent[] {
  const size = (id: string) => now.gdp[id] ?? base.gdp[id] ?? 0;
  const top = <T>(list: T[], weight: (x: T) => number, max: number): T[] => [...list].sort((a, b) => weight(b) - weight(a)).slice(0, max);
  const mine = (w: { id: string; other: string }) => w.id === state.playerId || w.other === state.playerId;
  const stories = wars.filter((w) => !w.side && !(w.before && !w.ended) && !(w.ended && !(w.id in now.gdp && w.other in now.gdp)));
  const out: YearEvent[] = [
    ...top(stories, (w) => (mine(w) ? 1e18 : 0) + size(w.id) + size(w.other), MAX_WARS).map((w) => ({ kind: w.ended ? (w.before ? ('warEnded' as const) : ('warFought' as const)) : ('warBegan' as const), id: w.id, other: w.other })),
    ...top(
      Object.keys(base.gdp).filter((id) => !(id in now.gdp) && state.annexed[id]),
      (id) => base.gdp[id],
      2,
    ).map((other) => ({ kind: 'annexed' as const, id: state.annexed[other], other, ...(state.occupations?.[other] ? { name: state.occupations[other].originalName } : {}) })),
    ...top(
      now.armed.filter((id) => !base.armed.includes(id) && id in now.gdp),
      size,
      1,
    ).map((id) => ({ kind: 'nuclear' as const, id })),
    ...top(
      Object.values(state.countries).filter((c) => c.id !== state.playerId && c.govSince > base.day && rankIn(now.gdp, c.id) <= POWERS),
      (c) => size(c.id),
      2,
    ).map(({ id }) => ({ kind: 'government' as const, id })),
  ];
  const rises = Object.keys(now.gdp)
    .filter((id) => id in base.gdp)
    .map((id) => ({ kind: 'rise' as const, id, to: rankIn(now.gdp, id), by: rankIn(base.gdp, id) - rankIn(now.gdp, id) }))
    .filter((r) => r.to <= RISE_WITHIN && r.by >= MIN_RISE)
    .sort((a, b) => b.by - a.by || a.to - b.to)
    .slice(0, 3)
    .map(({ to: _, ...r }) => r);
  return [...out, ...rises].slice(0, MAX_EVENTS);
}

function scoreOf(me: YearReport['me']): number {
  const change = ([from, to]: [number, number]) => to - from;
  const parts = [
    clamp((me.growth - me.worldGrowth) * 250, -15, 15),
    clamp(-3 * change(me.rank), -12, 12),
    clamp(change(me.stability), -12, 12),
    clamp(-50 * change(me.debt), -8, 8),
    clamp(3 * change(me.treaties), 0, 9),
    Math.min(16, 8 * me.priorities),
    me.atWar ? -8 : 0,
    me.lost ? -20 : 0,
    me.won > 0 ? Math.min(30, 12 + 6 * me.won) : 0,
  ];
  const score = Math.round(clamp(50 + parts.reduce((sum, p) => sum + p, 0), 0, 100));
  return me.victory ? Math.max(VICTORY_SCORE, score) : score; // oyunu kazandıran yıl zor bir yıl sayılmaz
}

function reportOf(state: GameState, base: YearBase, now: YearBase, wars: YearWar[]): YearReport | null {
  const id = state.playerId!;
  if (!base.me || !now.me || !(id in base.gdp)) return null;
  // Dünya büyümesi yalnız iki fotoğrafta da olan ülkelerden; o yıl ilhak eden de katılmaz: aldığı ekonomi büyüme değildir.
  const grown = new Set(Object.keys(base.gdp).flatMap((other) => (other in now.gdp ? [] : [state.annexed[other]])));
  let [before, after] = [0, 0];
  for (const other in base.gdp) {
    if (!(other in now.gdp) || grown.has(other)) continue;
    before += base.gdp[other];
    after += now.gdp[other];
  }
  const me: YearReport['me'] = {
    growth: base.gdp[id] > 0 ? round(now.gdp[id] / base.gdp[id] - 1, 4) : 0,
    worldGrowth: before > 0 ? round(after / before - 1, 4) : 0,
    rank: [rankIn(base.gdp, id), rankIn(now.gdp, id)],
    stability: [base.me.stability, now.me.stability],
    support: [base.me.support, now.me.support],
    debt: [base.me.debt, now.me.debt],
    treaties: [base.me.treaties, now.me.treaties],
    priorities: Math.max(0, now.me.priorities - base.me.priorities),
    atWar: Object.values(state.wars).some((w) => w.attacker === id || w.defender === id),
    lost: wars.some((w) => w.result === 'lost') || (now.me.overlord !== null && now.me.overlord !== base.me.overlord),
    won: wars.filter((w) => w.result === 'won').length,
    victory: (state.victory?.achieved?.day ?? -1) > base.day,
  };
  const score = scoreOf(me);
  return { year: dateOf(state.day - 1).getUTCFullYear(), partial: !isNewYear(base.day), grade: gradeOf(score), score, me, world: worldEvents(state, base, now, wars) };
}

/** Yılbaşında geçen yılın raporunu yazar ve yeni fotoğrafı çeker. Rastgelelik kullanmaz. */
export function stepYearbook(state: GameState): GameState {
  if (!state.playerId || !state.personalities) return state;
  const book = state.yearbook;
  if (!book) return { ...state, yearbook: { base: snapshot(state), wars: openWars(state), reports: [] } };
  if (state.day <= book.base.day) return state;
  const wars = noteWars(state, book.wars);
  if (!isNewYear(state.day)) return wars === book.wars ? state : { ...state, yearbook: { ...book, wars } };
  const base = snapshot(state);
  const report = reportOf(state, book.base, base, wars);
  return { ...state, yearbook: { ...book, base, wars: openWars(state), reports: report ? [report, ...book.reports].slice(0, MAX_REPORTS) : book.reports } };
}

/** Okunmamış son rapor. */
export function unreadReport(state: GameState): YearReport | null {
  const [last] = state.yearbook?.reports ?? [];
  return last && last.year > (state.yearbook!.read ?? 0) ? last : null;
}

export const readReport = (state: GameState): GameState => (unreadReport(state) ? { ...state, yearbook: { ...state.yearbook!, read: state.yearbook!.reports[0].year } } : state);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(isNumber);

function isReport(v: unknown): v is YearReport {
  if (!isRecord(v) || !isRecord(v.me)) return false;
  const { me } = v;
  return isNumber(v.year) && isNumber(v.score) && ['A', 'B', 'C', 'D', 'E'].includes(v.grade as string) && Array.isArray(v.world) && v.world.every((e) => isRecord(e) && typeof e.id === 'string') && isNumber(me.growth) && isNumber(me.worldGrowth) && [me.rank, me.stability, me.support, me.debt, me.treaties].every(isPair);
}

/** Kayıttan karne; fotoğrafı bozuksa ilk günde yeniden başlar, bozuk raporlar atılır. */
export function restoreYearbook(raw: unknown, state: GameState): Yearbook | undefined {
  if (!isRecord(raw) || !isRecord(raw.base)) return undefined;
  const { base } = raw;
  if (!isNumber(base.day) || base.day > state.day || !isRecord(base.gdp) || !Object.values(base.gdp).every(isNumber) || !Array.isArray(base.armed) || !Array.isArray(raw.wars)) return undefined;
  if (base.me !== null && !(isRecord(base.me) && [base.me.stability, base.me.support, base.me.debt, base.me.treaties, base.me.priorities].every(isNumber))) return undefined;
  const wars = raw.wars.filter((w): w is YearWar => isRecord(w) && typeof w.id === 'string' && typeof w.other === 'string' && typeof w.before === 'boolean' && typeof w.ended === 'boolean');
  return { base: base as unknown as YearBase, wars, ...(isNumber(raw.read) ? { read: raw.read } : {}), reports: (Array.isArray(raw.reports) ? raw.reports : []).filter(isReport).slice(0, MAX_REPORTS) };
}
