import { ELECTED_2025, groupOf, NON_MEMBERS, PERMANENT } from '../../data/un2025';
import { pairKey } from '../diplomacy/relations';
import { hash01 } from '../personality';
import type { GameState, UnDraft, UnitedNations, UnResult } from '../types';

export const YEAR = 365;
const TERM = 2 * YEAR;
const FIT_STABILITY = 30; // bundan istikrarsız ülke Konsey'e seçilmez
const CANDIDATE_BONUS = 0.7;
export const MONITORED_TRUCE_DAYS = 3 * YEAR; // BM gözetimindeki barış bu süre bozulamaz
export const CEASEFIRE_PEACE = 25; // çağrı sürerken barış teklifinin puanına eklenen

/** 2025 üyeleriyle kurulan Konsey. Konsey'siz eski kayıtta görev süreleri `day` gününden sonraya kaydırılır. */
export function createUn(day = 0): UnitedNations {
  const elected = Object.fromEntries(Object.entries(ELECTED_2025).map(([id, until]) => [id, until + TERM * Math.max(0, Math.ceil((day - until + 1) / TERM))]));
  return { elected, draft: null, past: [], nextDay: day + 15, raised: {}, calls: {} };
}

export const unOf = (state: GameState): UnitedNations => state.un ?? createUn(state.day);

export const isPermanent = (id: string): boolean => PERMANENT.includes(id);

/** Oy kullanabilen üyeler: beş daimî, sonra seçilmişler; haritadan silinenin yeri yılbaşına kadar boş kalır. */
export function councilOf(state: GameState): string[] {
  return [...PERMANENT, ...Object.keys(unOf(state).elected)].filter((id) => state.countries[id] !== undefined);
}

/** Seçilme gücü: ekonomi, itibar ve her seçimde değişen şans (`rng` yalnız okunur); aday olan oyuncu öne geçer. */
function appeal(state: GameState, id: string, un: UnitedNations): number {
  const c = state.countries[id];
  return Math.log10(Math.max(c.gdp, 1)) / 12 + (c.credibility ?? 75) / 200 + 0.8 * hash01(state.rng, `${id}:${state.day}`) + (id === state.playerId && un.candidate ? CANDIDATE_BONUS : 0);
}

/** Süresi dolan ya da haritadan silinen üyelerin yerine aynı seçim grubundan yenilerini seçer. */
export function holdElection(state: GameState): UnitedNations {
  const { candidate: _, ...un } = unOf(state);
  const elected = Object.fromEntries(Object.entries(un.elected).filter(([id, until]) => until > state.day && state.countries[id]));
  const leaving = Object.keys(un.elected).filter((id) => !(id in elected));
  for (const seat of leaving) {
    const [best] = Object.keys(state.countries)
      .filter((id) => groupOf(id) === groupOf(seat) && !NON_MEMBERS.has(id) && !PERMANENT.includes(id) && !(id in elected) && !leaving.includes(id))
      .filter((id) => !state.countries[id].overlordId && state.countries[id].stability >= FIT_STABILITY)
      .sort((a, b) => appeal(state, b, unOf(state)) - appeal(state, a, unOf(state)) || (a < b ? -1 : 1));
    if (best) elected[best] = state.day + TERM;
  }
  return { ...un, elected };
}

/** O savaş için yürürlükteki ateşkes çağrısının barış puanına katkısı. */
export const ceasefireCall = (state: GameState, a: string, b: string): number => ((state.un?.calls[pairKey(a, b)] ?? 0) > state.day ? CEASEFIRE_PEACE : 0);

const KINDS: readonly unknown[] = ['condemn', 'embargo', 'ceasefire'];
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const numbers = (x: unknown): Record<string, number> => Object.fromEntries(Object.entries(isRecord(x) ? x : {}).filter((e): e is [string, number] => isNumber(e[1])));

/** Kayıttan Konsey'i geri kurar; bozuk alanları ayıklar, hiç yoksa bugünden başlatır. */
export function restoreUn(raw: unknown, state: GameState): UnitedNations {
  const fresh = createUn(state.day);
  if (!isRecord(raw)) return fresh;
  const known = (id: unknown): id is string => typeof id === 'string' && state.countries[id] !== undefined;
  const elected = Object.fromEntries(Object.entries(numbers(raw.elected)).filter(([id]) => known(id) || state.annexed[id] !== undefined));
  const d = raw.draft;
  const sound = isRecord(d) && KINDS.includes(d.kind) && known(d.target) && known(d.by) && (d.victim === null || typeof d.victim === 'string') && isNumber(d.day) && isNumber(d.voteDay) && isRecord(d.lobbied);
  const past = (Array.isArray(raw.past) ? raw.past : []).filter(
    (r): r is UnResult => isRecord(r) && KINDS.includes(r.kind) && typeof r.target === 'string' && typeof r.by === 'string' && [r.day, r.yes, r.no, r.abstain].every(isNumber) && typeof r.outcome === 'string' && Array.isArray(r.vetoes),
  );
  return {
    elected: Object.keys(elected).length > 0 ? elected : fresh.elected,
    draft: sound ? (d as unknown as UnDraft) : null,
    past,
    nextDay: isNumber(raw.nextDay) ? raw.nextDay : fresh.nextDay,
    raised: numbers(raw.raised),
    calls: numbers(raw.calls),
    ...(raw.candidate === true ? { candidate: true as const } : {}),
  };
}
