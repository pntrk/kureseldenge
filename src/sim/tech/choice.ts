import { warsOf } from '../military/war';
import type { GameState, TechId } from '../types';
import { TECH_IDS, TECHS } from './catalog';
import { canStartResearch } from './engine';

/** Bugün başlatılabilecek teknolojiler, ülkenin ihtiyacına göre sıralı. Yapay zekâ ve oyuncuya öneri aynı sırayı kullanır. */
export function rankResearch(state: GameState, id: string): TechId[] {
  const c = state.countries[id];
  if (!c) return [];
  const available = TECH_IDS.filter((tid) => !canStartResearch(c, tid));
  if (available.length < 2) return available;

  const atWar = warsOf(state, id).length > 0;
  const debtRatio = c.debt / Math.max(c.gdp, 1);

  const scoreTech = (tid: TechId): number => {
    const def = TECHS[tid];
    let score = (5 - def.tier) * 10;
    if (atWar && def.branch === 'military') score += 30;
    if (atWar && def.branch === 'cyber') score += 18;
    if (!atWar && def.branch === 'economy') score += 20;
    if (debtRatio > 0.8 && def.branch === 'economy') score += 25;
    if (def.id === 'ind_automation' || def.id === 'ind_modular') score += 22;
    if (c.coastal && def.id === 'ind_ports') score += 14;
    return score;
  };

  return available.sort((a, b) => scoreTech(b) - scoreTech(a) || a.localeCompare(b));
}
