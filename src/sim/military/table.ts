import { adjustRelation } from '../diplomacy/relations';
import { humans, isHuman } from '../seats';
import { copyTable } from '../table';
import type { GameState, PeaceTable } from '../types';
import { settlePeace } from './combat';
import { isNeighbor } from './forces';
import { baseOf, contributions, zonePool } from './spoils';
import { evaluatePeaceOption } from './strategy';

/**
 * Ortağın masa önerisi: birlikte yenilen ülke teslim olacak duruma gelince ortak, nasıl paylaşılmasını istediğini savaşı açana bildirir.
 * Yapay zekâ ortağın önerisi süresi dolunca düşer; gerçek oyuncununki yanıtsız kalırsa kabul sayılır, kimse savaşı sonsuza dek açık tutamaz.
 */
export const TABLE = { wait: 24, rest: 72, yes: 8, no: -5 } as const;

/** Yanıt bekleyen öneri. */
export const tableOf = (state: GameState, foe: string): PeaceTable | null => { const t = state.tables?.[foe]; return t && !t.closed ? t : null; };
const put = (state: GameState, foe: string, t: PeaceTable | null): GameState => {
  const tables = copyTable(state.tables ?? {});
  if (t) tables[foe] = t; else delete tables[foe];
  return { ...state, tables };
};
/** `foe` bugün birlikte paylaşılabilir mi; pay sahipleri, büyükten küçüğe. */
function sharers(state: GameState, lead: string, foe: string): string[] {
  if (!evaluatePeaceOption(state, lead, foe, 'vassal').available) return [];
  const L = contributions(state, lead, foe).filter((x) => x.share > 0).map((x) => x.id);
  return L.length > 1 ? L : [];
}
/** Ortağın isteği: sınırı varsa kendi bölgesini, yoksa ortak yönetimi ister. */
export const wishOf = (state: GameState, id: string, foe: string): PeaceTable['mode'] => (isNeighbor(state, id, foe) && zonePool(state, foe) > 0 ? 'bolge' : 'ortak');

export function callTable(state: GameState, from: string, foe: string, mode: PeaceTable['mode']): GameState {
  const to = baseOf(state, from, foe);
  if (to === from || tableOf(state, foe)?.human || !sharers(state, to, foe).includes(from) || (mode === 'bolge' && !zonePool(state, foe))) return state;
  return put(state, foe, { from, to, mode, until: state.day + TABLE.wait, ...(isHuman(state, from) ? { human: true as const } : {}) });
}
/** Yanıt yazılır; kabulde barışı çağıran imzalar. */
export function answerTable(state: GameState, foe: string, yes: boolean): GameState {
  const t = tableOf(state, foe);
  if (!t) return state;
  const next = yes ? put(state, foe, null) : put(state, foe, { ...t, closed: true, until: state.day + TABLE.rest });
  return isHuman(state, t.from) ? next : adjustRelation(next, t.from, t.to, yes ? TABLE.yes : TABLE.no);
}
export const signTable = (state: GameState, foe: string, t: PeaceTable): GameState => settlePeace(state, t.to, foe, 'vassal', false, t.mode === 'bolge' ? 'zones' : 'joint').state;

/** Masanın bir saati: süresi dolanlar kapanır, sırası gelen ortak önerisini getirir. */
export function stepTables(state: GameState): GameState {
  let next = state;
  for (const foe of Object.keys(state.tables ?? {}).sort()) {
    const t = next.tables![foe];
    if (t.closed) { if (next.day >= t.until) next = put(next, foe, null); continue; }
    if (!sharers(next, t.to, foe).includes(t.from)) { next = put(next, foe, null); continue; }
    if (next.day < t.until) continue;
    next = t.human ? signTable(put(next, foe, null), foe, t) : put(next, foe, { ...t, closed: true, until: next.day + TABLE.rest });
  }
  for (const me of humans(next)) for (const k of Object.keys(next.wars).sort()) {
    const w = next.wars[k];
    if (!w || (w.attacker !== me && w.defender !== me)) continue;
    const foe = w.attacker === me ? w.defender : w.attacker;
    if (next.tables?.[foe] || baseOf(next, me, foe) !== me) continue;
    const from = sharers(next, me, foe).find((id) => id !== me && !isHuman(next, id));
    if (from) next = callTable(next, from, foe, wishOf(next, from, foe));
  }
  return next;
}
