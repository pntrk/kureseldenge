import { strength } from '../sim/military/forces';
import type { Country, GameState } from '../sim/types';

export interface HistorySample {
  day: number;
  gdp: number;
  treasury: number;
  debt: number;
  stability: number;
  strength: number;
  worldShare?: number; // dünya GSYİH payı (eski kayıtlarda yok)
  support?: number;
  capital?: number;
  credibility?: number;
}

export const HISTORY_INTERVAL_DAYS = 7;
/** Son yıl (52 hafta) her zaman tam tutulur; daha eskiler seyreltilir. */
export const RECENT_HISTORY_SAMPLES = 52;
/** Kayıtta tutulan en fazla örnek. Aşılınca eski kısımda her ikinci örnek atılır. */
export const MAX_HISTORY_SAMPLES = 200;

export function samplePlayer(state: GameState): HistorySample | null {
  if (!state.playerId) return null;
  const c = state.countries[state.playerId];
  if (!c) return null;
  let world = 0;
  for (const id in state.countries) world += state.countries[id].gdp;
  return {
    day: state.day,
    gdp: c.gdp,
    treasury: c.treasury,
    debt: c.debt,
    stability: c.stability,
    strength: strength(c, state.customModels),
    worldShare: world > 0 ? c.gdp / world : 0,
    support: c.support,
    capital: c.diplomaticCapital ?? 100,
    credibility: c.credibility ?? 75,
  };
}

/** Son yılı tam bırakıp eski kısımda her ikinci örneği atar (ilk örnek, yani oyun başı, korunur). */
function thin(history: HistorySample[]): HistorySample[] {
  const cut = Math.max(0, history.length - RECENT_HISTORY_SAMPLES);
  const older = history.slice(0, cut).filter((_, i) => i % 2 === 0);
  return [...older, ...history.slice(cut)];
}

export function recordHistory(history: HistorySample[], state: GameState): HistorySample[] {
  const sample = samplePlayer(state);
  if (!sample) return history;
  const last = history[history.length - 1];
  if (last && state.day - last.day < HISTORY_INTERVAL_DAYS) return history;
  if (last && last.day === state.day) return history;
  let next = [...history, sample];
  while (next.length > MAX_HISTORY_SAMPLES) {
    const thinned = thin(next);
    if (thinned.length === next.length) break;
    next = thinned;
  }
  return next.length > MAX_HISTORY_SAMPLES ? next.slice(next.length - MAX_HISTORY_SAMPLES) : next;
}

export interface RankedCountry {
  id: string;
  country: Country;
  militaryStrength: number;
  compositeScore: number;
  gdpRank: number;
  militaryRank: number;
  populationRank: number;
  stabilityRank: number;
  powerRank: number;
}

export type RankingMetric = 'power' | 'gdp' | 'military' | 'population' | 'stability';

let latest: { countries: GameState['countries']; models: GameState['customModels']; items: RankedCountry[] } | null = null;

/** Tüm yaşayan ülkelerin küresel sıralamaları ve bileşik güç endeksi. Aynı günün sonucu yeniden hesaplanmaz; dönen diziyi değiştirme. */
export function computeRankings(state: GameState): RankedCountry[] {
  if (latest?.countries !== state.countries || latest.models !== state.customModels) {
    latest = { countries: state.countries, models: state.customModels, items: rankAll(state) };
  }
  return latest.items;
}

function rankAll(state: GameState): RankedCountry[] {
  const list = Object.values(state.countries);
  if (list.length === 0) return [];

  const maxGdp = Math.max(...list.map((c) => c.gdp), 1);
  const strengths = new Map<string, number>();
  let maxStr = 1;
  for (const c of list) {
    const s = strength(c, state.customModels);
    strengths.set(c.id, s);
    if (s > maxStr) maxStr = s;
  }
  const maxPop = Math.max(...list.map((c) => c.population), 1);

  const items: RankedCountry[] = list.map((country) => {
    const militaryStrength = strengths.get(country.id) ?? 0;
    // Logaritmik normalize bileşik güç: ekonomi %45, ordu %35, nüfus %10, istikrar %10
    const gdpNorm = Math.log10(Math.max(country.gdp, 1e6)) / Math.log10(Math.max(maxGdp, 1e6));
    const milNorm = Math.log10(Math.max(militaryStrength, 100)) / Math.log10(Math.max(maxStr, 100));
    const popNorm = Math.log10(Math.max(country.population, 1e4)) / Math.log10(Math.max(maxPop, 1e4));
    const stabNorm = country.stability / 100;
    const compositeScore = (gdpNorm * 45 + milNorm * 35 + popNorm * 10 + stabNorm * 10);
    return {
      id: country.id,
      country,
      militaryStrength,
      compositeScore,
      gdpRank: 0,
      militaryRank: 0,
      populationRank: 0,
      stabilityRank: 0,
      powerRank: 0,
    };
  });

  const assignRank = (cmp: (a: RankedCountry, b: RankedCountry) => number, set: (r: RankedCountry, rank: number) => void) => {
    [...items].sort(cmp).forEach((item, i) => set(item, i + 1));
  };

  assignRank((a, b) => b.country.gdp - a.country.gdp || a.id.localeCompare(b.id), (r, n) => (r.gdpRank = n));
  assignRank((a, b) => b.militaryStrength - a.militaryStrength || a.id.localeCompare(b.id), (r, n) => (r.militaryRank = n));
  assignRank((a, b) => b.country.population - a.country.population || a.id.localeCompare(b.id), (r, n) => (r.populationRank = n));
  assignRank((a, b) => b.country.stability - a.country.stability || a.id.localeCompare(b.id), (r, n) => (r.stabilityRank = n));
  assignRank((a, b) => b.compositeScore - a.compositeScore || a.id.localeCompare(b.id), (r, n) => (r.powerRank = n));

  return items;
}

export function sortRankings(items: RankedCountry[], metric: RankingMetric): RankedCountry[] {
  const copy = [...items];
  switch (metric) {
    case 'gdp':
      return copy.sort((a, b) => a.gdpRank - b.gdpRank);
    case 'military':
      return copy.sort((a, b) => a.militaryRank - b.militaryRank);
    case 'population':
      return copy.sort((a, b) => a.populationRank - b.populationRank);
    case 'stability':
      return copy.sort((a, b) => a.stabilityRank - b.stabilityRank);
    case 'power':
    default:
      return copy.sort((a, b) => a.powerRank - b.powerRank);
  }
}
