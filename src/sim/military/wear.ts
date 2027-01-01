import { copyTable } from '../table';
import { clamp, type ArmyGroup, type Country, type GameState, type War } from '../types';
import { frontKey } from './forces';
import { groupManpower, groupPower } from './groups';
import { WEAR_CAP } from './wearCap';
import { ORDERS } from './orders';

/**
 * Yıpranma: cephede savaşan ordu saat saat yorulur, geri çekilince toparlar. Ordusu olan ülkede her ordunun yorgunluğu ayrı
 * tutulur; ordusu tek parça sayılan ülkede cephedeki ve yedekteki paya göre tek sayıdır. Kural herkese aynıdır, şans yoktur.
 */
export const WEAR = {
  cap: WEAR_CAP, // en yorgun ordunun kaybettiği güç payı
  rate: 0.0055, // denk güçlü savaşta saatlik yorulma
  rest: 0.005, // cephe dışında saatlik toparlanma: en yorgun ordu dört günden kısa sürede dinlenir
  duel: 0.8, // günün emrini kazanan bu kadar az, kaybeden bu kadar çok yorulur
  ease: 0.35, // savaş bütçesi yorulmayı en çok bu kadar yavaşlatır
  heal: 0.25, // savaş bütçesiyle kaybın bu kadarı yaralı olarak birliğine döner
  air: 0.002, // hava üstünlüğü tam olan tarafın bombardımanı, cephedeki askerin saatlik payı
  missile: 0.012, // cepheye düşen her füzenin götürdüğü pay
} as const;

/** Savaş bütçesinin orduyu ayakta tutma payı: olağan bütçede 0, savaş bütçesinde 1. */
export const sustain = (c: Country): number => clamp((c.spending.military - 0.025) / 0.02, 0, 1);

const live = (w: War): boolean => Math.abs(w.control) < 100;
/** Bir tarafın saatlik yorulması: karşısındaki güç ağır bastıkça ve emir zorladıkça artar. */
function strain(c: Country, w: War, attacker: boolean): number {
  const b = w.lastBreakdown;
  if (!b || !live(w)) return 0;
  const own = attacker ? b.attackerPower : b.defenderPower, foe = attacker ? b.defenderPower : b.attackerPower;
  const load = own + foe > 0 ? clamp((2 * foe) / (own + foe), 0.7, 1.5) : 0;
  const order = w.round ? ORDERS[attacker ? w.round.a : w.round.d].casualty : 1;
  const won = (w.round?.win ?? 0) * (attacker ? 1 : -1);
  return WEAR.rate * load * order * (1 - WEAR.duel * won) * (1 - WEAR.ease * sustain(c));
}
const tire = (now: number, rate: number, hours: number): number => WEAR.cap - (WEAR.cap - now) * Math.exp((-rate * hours) / WEAR.cap);
const recover = (now: number, hours: number): number => Math.max(0, now - WEAR.rest * hours);
export const restHours = (wear: number): number => Math.ceil(wear / WEAR.rest);

/** Saatlik adım; `only` verilirse yalnız o ülkeler işlenir (savaş hesabı ileriyi aynı kuralla kestirir). */
export function stepWear(state: GameState, hours = 1, only?: readonly string[]): GameState {
  const wars = new Map<string, { foe: string; rate: number; w: War }[]>();
  for (const key in state.wars) {
    const w = state.wars[key];
    for (const [id, foe, side] of [[w.attacker, w.defender, true], [w.defender, w.attacker, false]] as const) {
      const c = state.countries[id];
      if (!c) continue;
      const list = wars.get(id) ?? [];
      list.push({ foe, rate: strain(c, w, side), w });
      wars.set(id, list);
    }
  }
  const owned = new Map<string, ArmyGroup[]>();
  for (const g of state.armyGroups ?? []) { const L = owned.get(g.ownerId); if (L) L.push(g); else owned.set(g.ownerId, [g]); }
  let countries: GameState['countries'] | null = null;
  const changed = new Map<string, ArmyGroup>();
  for (const id of only ?? Object.keys(state.countries)) {
    const c = state.countries[id];
    if (!c) continue;
    const mine = wars.get(id), groups = owned.get(id);
    if (!mine && !c.wear && !c.idle && !c.fighting && !groups?.some((g) => g.from !== undefined)) continue;
    let wear = 0, idle = 0;
    if (groups) {
      let used = 0, sum = 0;
      for (const g of groups) {
        const front = mine?.find((x) => x.foe === g.assignedTo), now = g.wear ?? 0, mp = groupManpower(g);
        const next = front ? (front.rate > 0 ? tire(now, front.rate, hours) : now) : recover(now, hours);
        used += mp;
        sum += mp * next;
        if (next === now && !front && g.from === undefined) continue;
        const n: ArmyGroup = { ...g, wear: next };
        if (!front) { delete n.from; delete n.dawn; if (!next) delete n.wear; }
        else if (!only) {
          if (g.from === undefined) n.from = n.dawn = groupPower(c, g, state.customModels);
          else if (state.day % 24 === 0) n.dawn = groupPower(c, n, state.customModels);
        }
        changed.set(g.id, n);
      }
      idle = recover(c.idle ?? 0, hours);
      wear = (sum + Math.max(0, c.troops - used) * idle) / Math.max(1, c.troops, used);
    } else {
      // Cephedeki pay yorulur, yedekteki pay dinlenir
      let out = 0, rise = 0;
      const now = c.wear ?? 0;
      for (const x of mine ?? []) { const share = Math.min(1, (state.deployments[frontKey(id, x.foe)] ?? 0) / Math.max(1, c.troops)); out += share; rise += share * x.rate; }
      const rest = Math.max(0, 1 - out);
      wear = clamp(tire(now, rise, hours) - WEAR.rest * hours * rest, 0, WEAR.cap);
      if (wear < 0.002 && !mine) wear = 0;
    }
    countries ??= copyTable(state.countries);
    countries[id] = { ...c, wear, idle, fighting: !!mine };
  }
  if (!countries && !changed.size) return state;
  return { ...state, countries: countries ?? state.countries, armyGroups: changed.size ? state.armyGroups.map((g) => changed.get(g.id) ?? g) : state.armyGroups };
}
