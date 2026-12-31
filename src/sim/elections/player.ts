import { zaman } from '../clock';
import { canAffordCapital, spendCapital, type DiplomaticActionKind } from '../diplomacy/geopolitics';
import { adjustRelation, getRelation } from '../diplomacy/relations';
import { appendLog } from '../log';
import { drift, totalDebt } from '../priorities/catalog';
import { clamp, LIMITS, type Country, type ElectionPromise, type ElectionsState, type GameState, type PromiseKind } from '../types';
import { isAtWar } from '../military/war';
import { PERSONALITIES } from '../personality';
import { electionsOf, holdsElections, neededShare, termOf, YEAR } from './engine';
import { tx } from '../../i18n';

export const CAMPAIGN_DAYS = 180; // seçimden önce vaat verilen ve taraf tutulan süre
export const SILENT_DAYS = 30; // sandığa bu kadar kala taraf tutulamaz: sonuç artık bellidir
export const EARLY_DAYS = 60; // erken seçim kararıyla sandık arası
export const PROMISE_SUPPORT = 6;
export const KEPT = { support: 5, stability: 2 } as const;
export const BROKEN = { support: -10, stability: -3 } as const;
export const BACK_SUPPORT = 3;
export const BACK_RELATION = { 1: 6, '-1': -12 } as const; // bugünkü hükümetle ilişki
export const HELD_DAYS = 90; // söz en az bu kadardır tutuluyor olmalı
const FIT_STABILITY = 40;
const LISTENS = -40;
const MAX_CHOICES = 3;

export interface PromiseSpec {
  name: string;
  find(state: GameState, me: Country): { from: number; goal: number; weight: number } | null;
  measure(state: GameState, me: Country): number;
}

const warsOf = (state: GameState, id: string): number => Object.values(state.wars).filter((w) => w.attacker === id || w.defender === id).length;
const spend = (key: 'health' | 'infrastructure', name: string, weight: (me: Country) => number): PromiseSpec => ({
  name,
  find: (_, me) => (me.spending[key] + 0.01 > LIMITS.spending[1] ? null : { from: me.spending[key], goal: me.spending[key] + 0.01, weight: weight(me) }),
  measure: (_, me) => me.spending[key],
});

export const PROMISES: Record<PromiseKind, PromiseSpec> = {
  peace: {
    name: tx('Barış'),
    find: (state, me) => (warsOf(state, me.id) > 0 ? { from: warsOf(state, me.id), goal: 0, weight: 100 } : null),
    measure: (state, me) => warsOf(state, me.id),
  },
  debt: {
    name: tx('Borcu azalt'),
    find: (state, me) => {
      const now = totalDebt(state, me);
      return now < 0.6 ? null : { from: now, goal: Math.min(now, totalDebt(state, drift(me, state))) - 0.02, weight: 40 + 20 * now };
    },
    measure: totalDebt,
  },
  tax: {
    name: tx('Vergiyi indir'),
    find: (_, me) => (me.taxRate < 0.13 ? null : { from: me.taxRate, goal: me.taxRate - 0.03, weight: 45 + 200 * (me.taxRate - 0.25) }),
    measure: (_, me) => me.taxRate,
  },
  works: spend('infrastructure', tx('Yol ve iş'), (me) => 35 + me.unemployment),
  health: spend('health', tx('Daha iyi sağlık'), () => 40),
};

export const PROMISE_KINDS = Object.keys(PROMISES) as PromiseKind[];
export type PromiseChoice = Pick<ElectionPromise, 'kind' | 'from' | 'goal'>;

const broke = (state: GameState, me: string, action: DiplomaticActionKind): string | null => {
  const { ok, cost, have } = canAffordCapital(state, me, action);
  return ok ? null : tx`${cost - have} sermaye eksik`;
};

/** Ülkenin sandığa gidememe nedeni; gidiyorsa kalan gün. */
function daysTo(state: GameState, id: string): number | string {
  const { nextElection } = state.countries[id];
  if (nextElection === null) return tx('Seçim yok');
  return holdsElections(state, id) ? nextElection - state.day : tx('Savaşta seçim yok');
}

function put(state: GameState, change: Partial<ElectionsState>): GameState {
  return { ...state, elections: { ...electionsOf(state), ...change } };
}

const nudge = (c: Country, { support = 0, stability = 0 }: { support?: number; stability?: number }): Country => ({
  ...c,
  support: clamp(c.support + support, ...LIMITS.support),
  stability: clamp(c.stability + stability, ...LIMITS.stability),
});

/** Oyuncu bugün vaat veremiyorsa nedeni. */
export function promiseBlock(state: GameState): string | null {
  const me = state.playerId;
  if (!me || !state.countries[me] || !state.personalities) return tx('Ülke yok');
  const { promise } = electionsOf(state);
  if (promise) return promise.due === null ? tx('Söz verildi') : tx('Eski sözün sürüyor');
  const days = daysTo(state, me);
  if (typeof days === 'string') return days;
  return days > CAMPAIGN_DAYS ? tx`${zaman(days - CAMPAIGN_DAYS)} sonra` : null;
}

/** Ülkenin durumuna en uygun vaatler. */
export function promiseChoices(state: GameState): PromiseChoice[] {
  const me = state.countries[state.playerId ?? ''];
  if (!me) return [];
  return PROMISE_KINDS.flatMap((kind) => {
    const c = PROMISES[kind].find(state, me);
    return c ? [{ kind, ...c }] : [];
  })
    .sort((a, b) => b.weight - a.weight)
    .slice(0, MAX_CHOICES)
    .map(({ weight: _, ...c }) => c);
}

export function makePromise(state: GameState, kind: PromiseKind): GameState {
  const choice = promiseBlock(state) === null ? promiseChoices(state).find((c) => c.kind === kind) : undefined;
  if (!choice) return state;
  const me = state.countries[state.playerId!];
  return put({ ...state, countries: { ...state.countries, [me.id]: nudge(me, { support: PROMISE_SUPPORT }) } }, { promise: { ...choice, day: state.day, due: null } });
}

/** Erken seçim çağrılamıyorsa nedeni. */
export function callBlock(state: GameState): string | null {
  const me = state.playerId;
  if (!me || !state.countries[me] || !state.personalities) return tx('Ülke yok');
  const days = daysTo(state, me);
  if (typeof days === 'string') return days;
  if (days <= CAMPAIGN_DAYS) return tx('Seçim yakın');
  const wait = (electionsOf(state).last ?? state.day + days - termOf(state, me)) + YEAR - state.day;
  if (wait > 0) return tx`${zaman(wait)} sonra`;
  if (state.countries[me].stability < FIT_STABILITY) return tx`İstikrar ${FIT_STABILITY}’ın altında`;
  const needed = neededShare(state.countries[me].regime);
  if (state.countries[me].support < needed) return tx`Destek ${needed}’ın altında`; // bilerek kaybedip sıfırlamak yok
  return broke(state, me, 'callElection');
}

export function callElection(state: GameState): GameState {
  if (callBlock(state) !== null) return state;
  const paid = spendCapital(state, state.playerId!, 'callElection');
  const me = paid.countries[state.playerId!];
  const day = state.day + EARLY_DAYS;
  return appendLog({ ...paid, countries: { ...paid.countries, [me.id]: { ...me, nextElection: day } } }, [{ day: state.day, countryId: me.id, text: tx`Erken seçim kararı: sandık ${zaman(EARLY_DAYS)} sonra` }]);
}

/** Başka ülkenin seçiminde taraf tutulamıyorsa nedeni. */
export function endorseBlock(state: GameState, id: string): string | null {
  const me = state.playerId;
  if (!me || !state.countries[me] || !state.countries[id] || !state.personalities) return tx('Ülke yok');
  if (id === me) return tx('Kendi ülken');
  if (isAtWar(state, me, id)) return tx('Savaştasınız');
  if (electionsOf(state).backed[id]) return tx('Taraf tuttun');
  const days = daysTo(state, id);
  if (typeof days === 'string') return days;
  if (days > CAMPAIGN_DAYS) return tx`${zaman(days - CAMPAIGN_DAYS)} sonra`;
  if (days < SILENT_DAYS) return tx('Kampanya bitti');
  if (getRelation(state, me, id) < LISTENS) return tx('Seni dinlemezler');
  return broke(state, me, 'endorse');
}

/** İktidarı (1) ya da muhalefeti (−1) açıkça destekler. */
export function endorse(state: GameState, id: string, side: 1 | -1): GameState {
  if (endorseBlock(state, id) !== null) return state;
  const paid = spendCapital(state, state.playerId!, 'endorse');
  const next = { ...paid, countries: { ...paid.countries, [id]: nudge(paid.countries[id], { support: side * BACK_SUPPORT }) } };
  return put(adjustRelation(next, id, state.playerId!, BACK_RELATION[side]), { backed: { ...electionsOf(state).backed, [id]: { side, day: state.day } } });
}

/** Söz bugün tutuluyor mu? */
export function promiseMet(state: GameState, p: ElectionPromise): boolean {
  const now = PROMISES[p.kind].measure(state, state.countries[state.playerId!]);
  return p.goal < p.from ? now <= p.goal + 1e-6 : now >= p.goal - 1e-6;
}

/** Günlük adım: sözün ne zamandır tutulduğunu izler, günü gelince hesabını görür, artık olmayan seçimlerin kaydını siler. */
export function stepElections(state: GameState): GameState {
  const list = state.elections;
  const id = state.playerId;
  if (!list || !id || !state.countries[id]) return state;
  let next = state;
  const gone = Object.keys(list.backed).filter((x) => !state.countries[x] || state.countries[x].nextElection === null || isAtWar(state, id, x));
  if (gone.length > 0) next = put(next, { backed: Object.fromEntries(Object.entries(list.backed).filter(([x]) => !gone.includes(x))) });
  const p = list.promise;
  if (!p || p.due === null) return next;
  const met = promiseMet(state, p);
  if (state.day < p.due) {
    if (met === (p.met !== undefined)) return next;
    const { met: _, ...rest } = p;
    return put(next, { promise: met ? { ...rest, met: state.day } : rest });
  }
  const ok = met && p.met !== undefined && state.day - p.met >= HELD_DAYS;
  const { promise: _done, ...rest } = electionsOf(next);
  next = { ...next, countries: { ...next.countries, [id]: nudge(next.countries[id], ok ? KEPT : BROKEN) }, elections: { ...rest, kept: { kind: p.kind, day: state.day, ok } } };
  return appendLog(next, [{ day: state.day, countryId: id, text: ok ? tx`Seçim sözü tutuldu: ${PROMISES[p.kind].name}` : tx`Seçim sözü tutulmadı: ${PROMISES[p.kind].name}` }]);
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Kayıttan seçim hamleleri ve sonuçları; bozuk satırlar atılır. */
export function restoreElections(raw: unknown, state: GameState): ElectionsState | undefined {
  if (!isRecord(raw)) return undefined;
  const p = raw.promise;
  const k = raw.kept;
  const known = (v: unknown): v is PromiseKind => PROMISE_KINDS.includes(v as PromiseKind);
  const isPromise = (v: unknown): v is ElectionPromise => isRecord(v) && known(v.kind) && isNumber(v.from) && isNumber(v.goal) && isNumber(v.day) && (v.due === null || isNumber(v.due)) && (v.met === undefined || isNumber(v.met));
  return {
    ...(isPromise(p) ? { promise: p } : {}),
    ...(isRecord(k) && known(k.kind) && isNumber(k.day) && typeof k.ok === 'boolean' ? { kept: { kind: k.kind, day: k.day, ok: k.ok } } : {}),
    ...(isNumber(raw.last) ? { last: raw.last } : {}),
    backed: Object.fromEntries(
      Object.entries(isRecord(raw.backed) ? raw.backed : {}).filter((e): e is [string, { side: 1 | -1; day: number }] => Object.hasOwn(state.countries, e[0]) && isRecord(e[1]) && (e[1].side === 1 || e[1].side === -1) && isNumber(e[1].day)),
    ),
    past: (Array.isArray(raw.past) ? raw.past : []).filter((r): r is ElectionsState['past'][number] => isRecord(r) && typeof r.id === 'string' && isNumber(r.day) && isNumber(r.share) && isNumber(r.needed) && typeof r.won === 'boolean')
      .map(({ temper, ...r }) => (temper && Object.hasOwn(PERSONALITIES, temper) ? { ...r, temper } : r)),
  };
}
