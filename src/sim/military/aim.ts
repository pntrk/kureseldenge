// Cephe hedefi: her iki taraf da ötekinin toprağında bir yere yürür. Cephe o derinliğe varınca hedef ele geçer ve geri itilene kadar elde kalır.
import { tx } from '../../i18n';
import { isHuman } from '../seats';
import type { AimGoal, AimSide, GameState, War } from '../types';
import { armsMoney, payForArms } from './fund';
import { PINCER_MULT, pincers } from './pincer';
import { UNITS } from './units';

export const AIM_GOALS: readonly AimGoal[] = ['supply', 'airbase', 'facility'];
export const AIM_NAMES: Record<AimGoal, string> = { supply: tx('İkmal merkezi'), airbase: tx('Hava üssü'), facility: tx('Sanayi bölgesi') };
const DEPTH: Record<AimGoal, number> = { supply: 15, airbase: 15, facility: 25 };
const SECOND = 20; // ikinci hedef bu kadar daha derindedir
export const FORT = 10;
const PLANT_GUARD = 4; // savunanın bu sezon kurduğu depo ya da ağır sanayi başına
const DEPOT_REACH = 2; // yürüyenin bu sezon kurduğu depo başına
const SLIP = 5; // cephe eşiğin bu kadar gerisine düşerse hedef geri gider
export const MAX_HELD = 2, MAX_FORTS = 2, FORT_COST = 15 * 9e7, AIM_WAIT = 24;
/** Elde tutulan hedefin sahibine verdiği hasar, füze hasarıyla aynı ölçekte (0–1); üst üste binmez, büyük olan sayılır. */
export const HELD_DAMAGE: Record<'supply' | 'airbase', number> = { supply: 0.6, airbase: 0.7 };
export const LOOT = 0.0018; // sanayi bölgesi elde kaldıkça günde rakip GSYİH'sinin bu kadarı
export const LOOT_REPARATION = 1.5;

export type Side = 'a' | 'd';
export const sideOf = (w: War, id: string): Side => (w.attacker === id ? 'a' : 'd');
const idOf = (w: War, side: Side) => (side === 'a' ? w.attacker : w.defender);
const other = (side: Side): Side => (side === 'a' ? 'd' : 'a');
const plants = (state: GameState, id: string, kind: 'supplyDepot' | 'heavyIndustry') => Math.min(2, state.countries[id]?.plants?.[kind] ?? 0);
export const advance = (w: War, side: Side): number => (side === 'a' ? w.control : -w.control);

/** Hedefin ele geçeceği ilerleme (%): derinliği, sırası, tahkimat ve iki tarafın kurduğu tesisler. */
export function aimDepth(state: GameState, w: War, side: Side, goal: AimGoal): number {
  const held = w.aim?.[side]?.held ?? [], i = held.indexOf(goal), foe = idOf(w, other(side));
  const guard = goal === 'supply' ? plants(state, foe, 'supplyDepot') : goal === 'facility' ? plants(state, foe, 'heavyIndustry') : 0;
  return DEPTH[goal] + SECOND * (i >= 0 ? i : held.length) + (w.aim?.[other(side)]?.forts.includes(goal) ? FORT : 0) + PLANT_GUARD * guard - DEPOT_REACH * plants(state, idOf(w, side), 'supplyDepot');
}

/** Kurmayın seçtiği hedef: rakip havaya dayanıyorsa üs, belirgin üstünse sanayi, yoksa ikmal; tahkim edileni uzaksa bırakır. */
export function planAim(state: GameState, w: War, side: Side): AimGoal {
  const held = w.aim?.[side]?.held ?? [], foe = state.countries[idOf(w, other(side))], b = w.lastBreakdown;
  const p = (u: 'infantry' | 'armor' | 'air' | 'drones') => (foe?.forces[u] ?? 0) * UNITS[u].powerPerUnit, sum = Math.max(1, p('infantry') + p('armor') + p('air') + p('drones'));
  const ratio = b ? (side === 'a' ? b.attackerPower / Math.max(1, b.defenderPower) : b.defenderPower / Math.max(1, b.attackerPower)) : 1;
  const wish: AimGoal[] = [...(p('air') / sum > 0.33 ? ['airbase' as const] : []), ...(ratio >= 1.3 ? ['facility' as const] : []), 'supply', 'airbase', 'facility'];
  const open = [...new Set(wish)].filter((g) => !held.includes(g)), forts = w.aim?.[other(side)]?.forts ?? [];
  return open.find((g) => !forts.includes(g) || aimDepth(state, w, side, g) - advance(w, side) <= 8) ?? open[0] ?? 'supply';
}

export const aimOf = (state: GameState, w: War, side: Side): AimSide => w.aim?.[side] ?? { goal: planAim(state, w, side), since: w.since, held: [], forts: [] };
const put = (state: GameState, key: string, side: Side, patch: Partial<AimSide>): GameState => {
  const w = state.wars[key];
  return { ...state, wars: { ...state.wars, [key]: { ...w, aim: { ...w.aim, [side]: { ...aimOf(state, w, side), ...patch } } } } };
};

export function aimBlock(state: GameState, key: string, id: string, goal: AimGoal): string | null {
  const w = state.wars[key]; if (!w) return tx('Savaş yok');
  const x = aimOf(state, w, sideOf(w, id));
  if (x.held.includes(goal)) return tx('Zaten elinde');
  if (x.held.length >= MAX_HELD) return tx('Savaş başına en çok iki hedef');
  return null;
}
export const chooseAim = (state: GameState, key: string, id: string, goal: AimGoal): GameState => (aimBlock(state, key, id, goal) || aimOf(state, state.wars[key], sideOf(state.wars[key], id)).goal === goal ? state : put(state, key, sideOf(state.wars[key], id), { goal, since: state.day }));

export function fortBlock(state: GameState, key: string, id: string, goal: AimGoal): string | null {
  const w = state.wars[key], c = state.countries[id]; if (!w || !c) return tx('Savaş yok');
  const side = sideOf(w, id), x = aimOf(state, w, side);
  if (x.forts.includes(goal)) return tx('Tahkim edildi');
  if (x.forts.length >= MAX_FORTS) return tx('Savaş başına en çok iki tahkimat');
  if ((w.aim?.[other(side)]?.held ?? []).includes(goal)) return tx('Rakibin elinde');
  return armsMoney(c) < FORT_COST || c.treasury < FORT_COST ? tx`${Math.round(FORT_COST / 9e7)} hazine gerek` : null;
}
export function fortify(state: GameState, key: string, id: string, goal: AimGoal): GameState {
  if (fortBlock(state, key, id, goal)) return state;
  const side = sideOf(state.wars[key], id), next = put(state, key, side, { forts: [...aimOf(state, state.wars[key], side).forts, goal] });
  return { ...next, countries: { ...next.countries, [id]: payForArms(next.countries[id], FORT_COST) } };
}
/** Sanayi bölgesini elinde tutanın günlük geliri. */
export const lootOf = (state: GameState, foe: string): number => (state.countries[foe]?.gdp ?? 0) * LOOT;

/** Günlük adım: hedefler ele geçer ya da geri gider, kurmaylar hedef seçer ve tahkim eder, elde tutulan sanayi gelir getirir. */
export function stepAims(state: GameState): GameState {
  let next = state;
  for (const key of Object.keys(state.wars).sort()) for (const side of ['a', 'd'] as const) {
    const w = next.wars[key], me = idOf(w, side), foe = idOf(w, other(side));
    if (!next.countries[me] || !next.countries[foe]) continue;
    const x = aimOf(next, w, side), adv = advance(w, side), held = x.held.filter((g) => adv >= aimDepth(next, w, side, g) - SLIP);
    if (!w.aim?.[side] || held.length !== x.held.length) next = put(next, key, side, { ...x, held });
    let y = aimOf(next, next.wars[key], side);
    if (!y.held.includes(y.goal) && y.held.length < MAX_HELD && next.day - y.since >= AIM_WAIT && adv >= aimDepth(next, next.wars[key], side, y.goal)) {
      next = put(next, key, side, { held: [...y.held, y.goal] });
      next = put(next, key, side, { goal: planAim(next, next.wars[key], side), since: next.day });
    } else if (!isHuman(next, me) && (next.day - w.since) % 24 === 0) {
      const goal = planAim(next, next.wars[key], side); if (goal !== y.goal) next = put(next, key, side, { goal, since: next.day });
    }
    y = aimOf(next, next.wars[key], side);
    if (y.held.includes('facility')) {
      const n = Math.max(0, Math.min(next.countries[foe].treasury, lootOf(next, foe) / 24)), a = next.countries[me], b = next.countries[foe];
      if (n) next = { ...next, countries: { ...next.countries, [me]: { ...a, treasury: a.treasury + n }, [foe]: { ...b, treasury: b.treasury - n } } };
    }
    // Toprağına girilen yapay zekâ, rakibin yürüdüğü hedefi tahkim eder
    if (!isHuman(next, foe) && adv >= 8 && (next.day - w.since) % 24 === 12 && next.countries[foe].treasury > 2 * FORT_COST && !fortBlock(next, key, foe, y.goal)) next = fortify(next, key, foe, y.goal);
  }
  return next;
}

/** Cephelerin ortak durumu: kıskaçtakiler ve düşman elindeki hedefler. Bir adımdaki bütün çarpışmalar aynı hâle bakar. */
export interface FrontContext { pinned: ReadonlySet<string>; held: ReadonlyMap<string, ReadonlySet<AimGoal>> }
export function frontContext(state: GameState): FrontContext {
  const held = new Map<string, Set<AimGoal>>();
  for (const k in state.wars) { const w = state.wars[k]; for (const side of ['a', 'd'] as const) for (const g of w.aim?.[side]?.held ?? []) { const foe = idOf(w, other(side)); if (!held.has(foe)) held.set(foe, new Set()); held.get(foe)!.add(g); } }
  return { pinned: new Set(pincers(state).keys()), held };
}
export { PINCER_MULT };
