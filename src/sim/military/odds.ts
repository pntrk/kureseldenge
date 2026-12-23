import { BLOC_DEFENDERS, defenseBlocAlliesOf } from '../diplomacy/actions';
import { alliesIndex } from '../diplomacy/effects';
import { hasTreaty } from '../diplomacy/relations';
import type { GameState } from '../types';
import { strength } from './forces';

export const FAR_HELPER = 0.5; // uzaktaki garantör ya da blok üyesinin cepheye yetiştirebileceği güç payı

/** Hedefin yanında savaşacakların gücü: saldırana komşu müttefikleri, garantörleri ve savunma bloğu (uzaktaki garantör ve blok üyesi yarım sayılır). */
function helpersStrength(state: GameState, attacker: string, target: string, allies: Record<string, string[]>, farAlly: number): number {
  const near = state.neighbors[attacker] ?? [];
  const stands = (id: string) => id !== attacker && state.countries[id] !== undefined && !hasTreaty(state, attacker, id, 'alliance');
  let total = 0;
  const counted = new Set<string>();
  const join = (id: string, share: number) => {
    if (share === 0 || counted.has(id) || !stands(id)) return; // sayılmayan müttefik, garantör ya da blok üyesi olarak yine sayılabilir
    counted.add(id);
    total += strength(state.countries[id], state.customModels) * share;
  };
  const reach = (id: string) => (near.includes(id) ? 1 : FAR_HELPER);
  for (const ally of allies[target] ?? []) join(ally, near.includes(ally) ? 1 : farAlly);
  for (const key in state.guarantees) if (state.guarantees[key].target === target) join(state.guarantees[key].guarantor, reach(state.guarantees[key].guarantor));
  for (const member of defenseBlocAlliesOf(state, target, attacker).slice(0, BLOC_DEFENDERS)) join(member, reach(member));
  return total;
}

/**
 * Saldıranın gücünün, hedefle yardımcılarının gücüne oranı; yapay zekâ savaşa buna bakarak girer. Kara savaşında uzaktaki
 * müttefik sayılmaz (`farAlly` 0); denizaşırı harekâtta o da yarım gücüyle sayılır.
 */
export function attackOdds(state: GameState, attacker: string, target: string, allies = alliesIndex(state), farAlly = 0): number {
  const defence = strength(state.countries[target], state.customModels) + helpersStrength(state, attacker, target, allies, farAlly);
  return strength(state.countries[attacker], state.customModels) / Math.max(defence, 1);
}
