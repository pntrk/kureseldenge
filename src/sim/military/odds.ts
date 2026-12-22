import { alliesIndex } from '../diplomacy/effects';
import { hasTreaty } from '../diplomacy/relations';
import type { GameState } from '../types';
import { strength } from './forces';

/** Saldırana komşu olan, hedefin müttefiklerinin toplam gücü. */
function nearbyAlliesStrength(state: GameState, attacker: string, target: string, allies: Record<string, string[]>): number {
  const near = state.neighbors[attacker] ?? [];
  return (allies[target] ?? [])
    .filter((ally) => ally !== attacker && near.includes(ally) && state.countries[ally] && !hasTreaty(state, attacker, ally, 'alliance'))
    .reduce((s, ally) => s + strength(state.countries[ally], state.customModels), 0);
}

/** Saldıranın gücünün, hedefle yakın müttefiklerinin gücüne oranı; yapay zekâ kara savaşına buna bakarak girer. */
export function attackOdds(state: GameState, attacker: string, target: string, allies = alliesIndex(state)): number {
  const defence = strength(state.countries[target], state.customModels) + nearbyAlliesStrength(state, attacker, target, allies);
  return strength(state.countries[attacker], state.customModels) / Math.max(defence, 1);
}
