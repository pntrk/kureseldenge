import type { GameState, NuclearArsenal, NuclearProgram, NuclearState } from '../types';

/** Bugünkü nükleer envanterler, emekliye ayrılanlar dahil (SIPRI Yearbook 2025). */
export const ARSENALS: Readonly<Record<string, number>> = {
  RUS: 5459,
  USA: 5177,
  CHN: 600,
  FRA: 290,
  GBR: 225,
  IND: 180,
  PAK: 170,
  ISR: 90,
  PRK: 50,
};
/** Oyunun başında süren, herkesçe bilinen programlar. */
const KNOWN_PROGRAMS: Readonly<Record<string, number>> = { IRN: 0.35 };

export const FIRST_WARHEADS = 8; // programı biten ülkenin ilk envanteri
export const YEARLY_WARHEADS = 6;
export const MAX_NEW_WARHEADS = 200;

export function createNuclear(state: GameState): NuclearState {
  const arms: Record<string, NuclearArsenal> = {};
  const programs: Record<string, NuclearProgram> = {};
  for (const id in ARSENALS) if (state.countries[id]) arms[id] = { base: ARSENALS[id], since: 0 };
  for (const id in KNOWN_PROGRAMS) if (state.countries[id]) programs[id] = { since: state.day, progress: KNOWN_PROGRAMS[id], known: true };
  return { arms, programs, strikes: {} };
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const entries = (x: unknown) => Object.entries(isRecord(x) ? x : {});

/** Kayıttaki nükleer durum; eski kayıtta bugünkü tablo kurulur, bozuk satırlar atılır. */
export function restoreNuclear(raw: unknown, state: GameState): NuclearState {
  if (!isRecord(raw)) return createNuclear(state);
  const arms: Record<string, NuclearArsenal> = {};
  for (const [id, a] of entries(raw.arms)) if (state.countries[id] && isRecord(a) && isNumber(a.base) && a.base > 0 && isNumber(a.since)) arms[id] = { base: a.base, since: a.since };
  const programs: Record<string, NuclearProgram> = {};
  for (const [id, p] of entries(raw.programs)) {
    if (!state.countries[id] || arms[id] || !isRecord(p) || !isNumber(p.since) || !isNumber(p.progress) || p.progress < 0 || p.progress >= 1) continue;
    programs[id] = { since: p.since, progress: p.progress, ...(p.known ? { known: true } : {}) };
  }
  const strikes = Object.fromEntries(entries(raw.strikes).filter((e): e is [string, number] => isNumber(e[1]) && state.countries[e[0]] !== undefined));
  const so = raw.standoff;
  const standoff = isRecord(so) && typeof so.enemy === 'string' && state.countries[so.enemy] && isNumber(so.day) && isNumber(so.since) && [0, 1, 2].includes(so.line as number);
  return { arms, programs, strikes, ...(standoff ? { standoff: { enemy: so.enemy as string, line: so.line as number, day: so.day as number, since: so.since as number } } : {}), ...(isNumber(raw.fallout) ? { fallout: raw.fallout } : {}) };
}
