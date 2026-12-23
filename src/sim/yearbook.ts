import { clamp, START_DATE, type Country, type GameState, type YearBase, type Yearbook, type YearEvent, type YearGrade, type YearReport } from './types';

const START_MS = Date.parse(`${START_DATE}T00:00:00Z`);
const DAY_MS = 86_400_000;
const MAX_REPORTS = 10;
const MAX_EVENTS = 6;
const RISE_WITHIN = 80; // bu sıranın altındaki küçük ekonomilerin yer değiştirmesi haber değildir
const MIN_RISE = 2;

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
const POWERS = 10; // iktidar değişimi haber olan en büyük ekonomiler

const rankIn = (gdp: Record<string, number>, id: string): number => 1 + Object.keys(gdp).filter((other) => gdp[other] > gdp[id]).length;
const isLoser = (state: GameState, c: Country): boolean => c.overlordId !== null || (state.reparations ?? []).some((r) => r.payer === c.id && r.untilDay > state.day);

function snapshot(state: GameState): YearBase {
  const me = state.countries[state.playerId!];
  return {
    day: state.day,
    gdp: Object.fromEntries(Object.values(state.countries).map((c) => [c.id, Math.round(c.gdp / 1e6) * 1e6])),
    wars: Object.keys(state.wars),
    armed: Object.keys(state.nuclear?.arms ?? {}),
    me: me
      ? { stability: round(me.stability, 1), support: round(me.support, 1), debt: round(debtRatio(me), 3), treaties: treatiesOf(state, me.id), priorities: state.priorities?.total ?? 0, lost: isLoser(state, me) }
      : null,
  };
}

/** Yılın öne çıkanları: savaşlar, silinen ülkeler, yeni nükleer güçler; kalan yere ekonomide yükselenler. */
function worldEvents(state: GameState, base: YearBase, now: YearBase): YearEvent[] {
  const weight = (id: string) => now.gdp[id] ?? base.gdp[id] ?? 0;
  const biggest = <T extends { id: string }>(list: T[], max: number): T[] => list.sort((a, b) => weight(b.id) - weight(a.id) || (a.id < b.id ? -1 : 1)).slice(0, max);
  const warOf = (kind: 'warBegan' | 'warEnded', keys: string[]): YearEvent[] =>
    biggest(
      keys.map((key) => {
        const [a, b] = key.split('|');
        const war = state.wars[key];
        return war ? { kind, id: war.attacker, other: war.defender } : { kind, id: a, other: b };
      }),
      2,
    );
  const gone = Object.keys(base.gdp).filter((id) => !(id in now.gdp) && state.annexed[id]);
  const out: YearEvent[] = [
    ...warOf('warBegan', now.wars.filter((key) => !base.wars.includes(key))),
    ...warOf('warEnded', base.wars.filter((key) => !now.wars.includes(key) && key.split('|').every((id) => id in now.gdp))),
    ...biggest(gone.map((other) => ({ kind: 'annexed' as const, id: state.annexed[other], other, ...(state.occupations?.[other] ? { name: state.occupations[other].originalName } : {}) })), 2),
    ...biggest(now.armed.filter((id) => !base.armed.includes(id) && id in now.gdp).map((id) => ({ kind: 'nuclear' as const, id })), 1),
    ...biggest(Object.values(state.countries).filter((c) => c.id !== state.playerId && c.govSince > base.day && rankIn(now.gdp, c.id) <= POWERS).map(({ id }) => ({ kind: 'government' as const, id })), 2),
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
  ];
  return Math.round(clamp(50 + parts.reduce((sum, p) => sum + p, 0), 0, 100));
}

function reportOf(state: GameState, base: YearBase, now: YearBase): YearReport | null {
  const id = state.playerId!;
  if (!base.me || !now.me || !(id in base.gdp)) return null;
  // Dünya büyümesi yalnız iki fotoğrafta da olan ülkelerden: ilhak edilen ekonomi büyüme sayılmaz.
  let [before, after] = [0, 0];
  for (const other in base.gdp) {
    if (!(other in now.gdp)) continue;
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
    atWar: now.wars.some((key) => key.split('|').includes(id)),
    lost: now.me.lost && !base.me.lost,
  };
  const score = scoreOf(me);
  return { year: dateOf(state.day - 1).getUTCFullYear(), partial: !isNewYear(base.day), grade: gradeOf(score), score, me, world: worldEvents(state, base, now) };
}

/** Yılbaşında geçen yılın raporunu yazar ve yeni fotoğrafı çeker. Rastgelelik kullanmaz. */
export function stepYearbook(state: GameState): GameState {
  if (!state.playerId || !state.personalities) return state;
  if (!state.yearbook) return { ...state, yearbook: { base: snapshot(state), reports: [] } };
  if (state.day <= state.yearbook.base.day || !isNewYear(state.day)) return state;
  const base = snapshot(state);
  const report = reportOf(state, state.yearbook.base, base);
  return { ...state, yearbook: { base, reports: report ? [report, ...state.yearbook.reports].slice(0, MAX_REPORTS) : state.yearbook.reports } };
}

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
  if (!isNumber(base.day) || base.day > state.day || !isRecord(base.gdp) || !Object.values(base.gdp).every(isNumber) || !Array.isArray(base.wars) || !Array.isArray(base.armed)) return undefined;
  if (base.me !== null && !(isRecord(base.me) && [base.me.stability, base.me.support, base.me.debt, base.me.treaties, base.me.priorities].every(isNumber))) return undefined;
  return { base: base as unknown as YearBase, reports: (Array.isArray(raw.reports) ? raw.reports : []).filter(isReport).slice(0, MAX_REPORTS) };
}
