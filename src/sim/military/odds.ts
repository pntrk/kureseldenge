import { joinersOf, reactionPrice } from '../diplomacy/reactions';
import type { GameState } from '../types';
import { strength } from './forces';

const FAR_HELPER = 0.5; // saldırana komşu olmayan yardımcının cepheye yetiştirebileceği güç payı

/** Hedefin yanında gerçekten savaşa girecek olanların gücü; saldırana komşu olmayan yarım sayılır. */
export function helpersStrength(state: GameState, attacker: string, target: string): number {
  const near = state.neighbors[attacker] ?? [];
  return joinersOf(state, attacker, target).joins.reduce((n, id) => n + strength(state.countries[id], state.customModels) * (near.includes(id) ? 1 : FAR_HELPER), 0);
}

/**
 * Saldıranın gücünün, hedefle yardımcılarının gücüne oranı; yapay zekâ savaşa buna bakarak girer.
 * Yardımcılar, savaş ilan edilince uygulanacak tepki kuralından gelir.
 */
export function attackOdds(state: GameState, attacker: string, target: string): number {
  const defence = strength(state.countries[target], state.customModels) + helpersStrength(state, attacker, target);
  return strength(state.countries[attacker], state.customModels) / Math.max(defence, 1);
}

/** Güç üstünlüğü, savaşın dünyada doğuracağı yaptırım ve kesintilerin bedelini de karşılıyor mu? */
export function worthAttacking(state: GameState, attacker: string, target: string, ratio: number): boolean {
  const odds = attackOdds(state, attacker, target);
  return odds >= ratio && odds >= ratio * reactionPrice(state, attacker, target);
}
