import { ELECTED_2025, groupOf, NON_MEMBERS, PERMANENT } from '../../data/un2025';
import { pairKey } from '../diplomacy/relations';
import { hash01 } from '../personality';
import type { GameState, UnitedNations } from '../types';

export const YEAR = 365;
const TERM = 2 * YEAR;
const FIT_STABILITY = 30; // bundan istikrarsız ülke Konsey'e seçilmez
const CANDIDATE_BONUS = 0.7;
export const MONITORED_TRUCE_DAYS = 3 * YEAR; // BM gözetimindeki barış bu süre bozulamaz
export const CEASEFIRE_PEACE = 25; // çağrı sürerken barış teklifinin puanına eklenen

export const createUn = (): UnitedNations => ({ elected: { ...ELECTED_2025 }, draft: null, past: [], nextDay: 15, raised: {}, calls: {} });

export const unOf = (state: GameState): UnitedNations => state.un ?? createUn();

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
