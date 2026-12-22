import { canAffordCapital, spendCapital, type DiplomaticActionKind } from '../diplomacy/geopolitics';
import { envoysOf } from '../diplomacy/actions';
import { adjustRelation, getRelation, hasTreaty } from '../diplomacy/relations';
import { logForPlayer } from '../log';
import { addThreat } from '../military/strategy';
import { isAtWar } from '../military/war';
import { raiseSelf, withGood } from '../trade/selfReliance';
import type { Ambition, GameState } from '../types';
import { AMBITIONS } from './catalog';
import { ambitionOf } from './engine';
import { isExposed } from './measure';

/** Oyuncunun başka ülkelerin hedefleri üstündeki üç kolu: öğrenmek, ifşa etmek, desteklemek. */

const EXPOSE = { threat: 8, player: -12, target: -10, neighbors: -5, thanks: 10 };
const BACK = { player: 12, target: -12 };
const INVESTMENT = 0.01; // öne geçmek isteyeni destekleyince GSYİH'sine katılan pay
const KNOW_HOW = 0.03; // kendine yetmek isteyeni destekleyince düşen bağımlılık

/** Ülkenin niyetini oyuncu biliyor mu: açık türler, öğrenilenler, müttefikler, istihbarat ortakları ve elçinin olduğu ülke. */
export function ambitionKnown(state: GameState, id: string): boolean {
  const a = ambitionOf(state, id);
  const me = state.playerId;
  if (!a) return false;
  if (!AMBITIONS[a.kind].secret || a.known || a.exposed !== undefined) return true;
  return Boolean(me) && (hasTreaty(state, me!, id, 'alliance') || hasTreaty(state, me!, id, 'intelSharing') || envoysOf(state, me!).some((e) => e.to === id));
}

/** Engeller sermayeyi saymaz: onu arayüz ayrıca yazar, komutlar da ayrıca denetler. */
export function learnBlock(state: GameState, id: string): string | null {
  if (!ambitionOf(state, id)) return 'Belirli bir hedefi yok';
  return ambitionKnown(state, id) ? 'Niyeti zaten biliniyor' : null;
}

export function exposeBlock(state: GameState, id: string): string | null {
  const a = ambitionOf(state, id);
  if (!a) return 'Belirli bir hedefi yok';
  if (!ambitionKnown(state, id)) return 'Önce öğren';
  if (!AMBITIONS[a.kind].secret) return 'Gizli bir niyeti yok';
  if (a.backed) return 'Destekliyorsun';
  if (a.target && isAtWar(state, id, a.target)) return 'Hedefiyle zaten savaşıyor';
  return isExposed(state, a) ? 'Zaten ifşa edildi' : null;
}

export function backBlock(state: GameState, id: string): string | null {
  const a = ambitionOf(state, id);
  const me = state.playerId;
  if (!a || !me) return 'Belirli bir hedefi yok';
  if (!ambitionKnown(state, id)) return 'Önce öğren';
  if (a.target === me) return 'Hedefi sensin';
  if (a.backed) return 'Zaten destekliyorsun';
  if (isExposed(state, a)) return 'Niyetini ifşa ettin';
  if (isAtWar(state, me, id)) return 'Savaştasınız';
  if (a.target && hasTreaty(state, me, a.target, 'alliance')) return 'Hedefi müttefikin';
  return getRelation(state, me, id) < 0 ? 'Aranız soğuk' : null;
}

const withAim = (state: GameState, id: string, patch: Partial<Ambition>): GameState => ({
  ...state,
  ambitions: { ...state.ambitions!, active: { ...state.ambitions!.active, [id]: { ...state.ambitions!.active[id], ...patch } } },
});

/** Bedeli alır; engel varsa ya da sermaye yetmezse null. */
function pay(state: GameState, block: string | null, action: DiplomaticActionKind): GameState | null {
  const me = state.playerId;
  return block || !me || !canAffordCapital(state, me, action).ok ? null : spendCapital(state, me, action);
}

const nameOf = (state: GameState, id: string) => state.countries[id].name;

export function learnAmbition(state: GameState, id: string): GameState {
  const paid = pay(state, learnBlock(state, id), 'probe');
  return paid ? withAim(paid, id, { known: true }) : state;
}

/** Gizli niyeti dünyaya duyurur: ülke yalnızlaşır, bir yıl boyunca o hedefe savaş açması zorlaşır. */
export function exposeAmbition(state: GameState, id: string): GameState {
  const paid = pay(state, exposeBlock(state, id), 'expose');
  if (!paid) return state;
  const me = state.playerId!;
  const { target } = state.ambitions!.active[id];
  let next = addThreat(withAim(paid, id, { known: true, exposed: state.day }), id, EXPOSE.threat, false);
  next = adjustRelation(next, id, me, EXPOSE.player);
  for (const n of state.neighbors[id] ?? []) if (n !== me && n !== target && state.countries[n]) next = adjustRelation(next, id, n, EXPOSE.neighbors);
  if (target && target !== me) next = adjustRelation(adjustRelation(next, id, target, EXPOSE.target), target, me, EXPOSE.thanks);
  return logForPlayer(next, [me], `${nameOf(state, id)} ülkesinin gizli niyetini dünyaya duyurdun`);
}

/** Desteğin hemen görülen yararı; öteki türlerde yardım ölçünün içindedir. */
function helpNow(state: GameState, id: string, a: Ambition): GameState {
  if (a.kind === 'surpass') return { ...state, countries: { ...state.countries, [id]: { ...state.countries[id], gdp: state.countries[id].gdp * (1 + INVESTMENT) } } };
  const supply = a.good && state.trade?.supply[id]?.[a.good];
  return a.kind === 'selfRely' && supply ? withGood(state, id, a.good!, raiseSelf(supply, KNOW_HOW)) : state;
}

export function backAmbition(state: GameState, id: string): GameState {
  const paid = pay(state, backBlock(state, id), 'back');
  if (!paid) return state;
  const me = state.playerId!;
  const a = state.ambitions!.active[id];
  let next = helpNow(withAim(paid, id, { backed: true, known: true }), id, a);
  next = adjustRelation(next, id, me, BACK.player);
  if (a.target) next = adjustRelation(next, a.target, me, BACK.target);
  return logForPlayer(next, [me], `${nameOf(state, id)} ülkesinin hedefine destek verdin`);
}
