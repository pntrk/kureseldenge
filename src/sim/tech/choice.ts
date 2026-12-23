import { partTechsFor } from '../military/parts';
import { warsOf } from '../military/war';
import { hash01, personalityOf } from '../personality';
import { dependency } from '../trade/network';
import type { GameState, TechBranch, TechId } from '../types';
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
  const inflation = state.finance?.books[id]?.inflation ?? 0;
  const temper = state.personalities && id !== state.playerId ? personalityOf(state, id) : null;
  const needs = { energy: dependency(state, id, 'energy'), food: dependency(state, id, 'food'), chips: dependency(state, id, 'chips') };
  const branch: Record<TechBranch, number> = {
    defense: (atWar ? 14 : 0) + (temper === 'expansionist' ? 8 : 0),
    military: (atWar ? 30 : 0) + (temper === 'expansionist' ? 18 : 0),
    cyber: atWar ? 18 : 0,
    economy: (atWar ? 0 : 20) + (debtRatio > 0.8 ? 25 : 0) + (temper === 'mercantile' ? 8 : 0),
    industry: temper === 'mercantile' ? 6 : 0,
    energy: 24 * needs.energy,
    society: Math.max(0, 60 - c.stability) * 0.6 + 16 * needs.food + (temper === 'pacifist' ? 10 : 0),
  };
  const parts = partTechsFor(c, state.customModels);
  const waiting = state.recruitment.some((r) => r.countryId === id && r.waiting);
  const scoreTech = (tid: TechId): number => {
    const def = TECHS[tid];
    let score = (5 - def.tier) * 10 + branch[def.branch];
    if (tid === 'ind_automation' || tid === 'ind_modular') score += 22;
    if (c.coastal && tid === 'ind_ports') score += 14;
    if (tid === 'mil_fleet') score += c.coastal ? 6 : -40;
    if (tid === 'ind_chips') score += 14 * needs.chips;
    if (parts.has(tid)) score += waiting ? 30 : 10; // kendi silahının dışa bağımlı parçası
    if (def.effects.inflationCut) score += Math.min(30, 2 * Math.max(0, inflation - 6));
    if (def.effects.jobsBonus) score += 2 * Math.max(0, c.unemployment - 7);
    // Tutumlu dünyada benzer ülkeler aynı sırayı izlemesin
    return state.personalities ? score + 9 * hash01(0, `${id}${tid}`) : score;
  };
  const scores = new Map(available.map((tid) => [tid, scoreTech(tid)]));
  return available.sort((a, b) => scores.get(b)! - scores.get(a)! || a.localeCompare(b));
}
