import { TECH_BRANCHES, TECH_IDS, TECHS } from '../sim/tech/catalog';
import { rankResearch } from '../sim/tech/choice';
import { dailyResearchPoints, maxResearchSlots, techScore } from '../sim/tech/engine';
import { chipSpeed } from '../sim/trade/effects';
import type { GameState, TechBranch, TechId } from '../sim/types';
import { researchDays, techChips } from './actionCards';
import type { IconId } from './indicators';
import { ready, type Tile } from './tiles';

export type ResearchCommand = { kind: 'research'; tech: TechId };

export const BRANCH_ICONS: Record<TechBranch, IconId> = { military: 'army', defense: 'forge', economy: 'growth', industry: 'industry', cyber: 'cyber', energy: 'energy', society: 'people' };

const SUGGESTIONS = 3;

/** Bugün başlatılabilecek bütün teknolojiler; sıra eylem kartı ve yapay zekâyla aynıdır. */
export function researchTiles(state: GameState): Tile<ResearchCommand>[] {
  const me = state.countries[state.playerId ?? ''];
  if (!me) return [];
  return rankResearch(state, me.id).map((tech) => {
    const def = TECHS[tech];
    return ready<ResearchCommand>({
      id: tech,
      icon: BRANCH_ICONS[def.branch],
      label: def.short,
      effects: techChips(def.effects),
      note: `~${researchDays(state, me, tech)} gün`,
      hint: `${def.name}: ${def.summary}`,
      command: { kind: 'research', tech },
    });
  });
}

export interface Lab {
  slots: ({ tech: TechId; progress: number; daysLeft: number } | null)[]; // `progress` 0–1; başlatılacak iş kalmadıysa boş yuva yazılmaz
  suggestions: Tile<ResearchCommand>[];
  branches: { id: TechBranch; done: number; total: number }[];
  rate: number; // puan/gün, bütün yuvalar için
  score: number;
  allDone: boolean;
}

/** Laboratuvarın bugünkü hâli. */
export function labOf(state: GameState): Lab | null {
  const me = state.countries[state.playerId ?? ''];
  if (!me) return null;
  const rate = dailyResearchPoints(me) * chipSpeed(state, me.id);
  const each = Math.max(rate / Math.max(me.research.length, 1), 0.05);
  const suggestions = researchTiles(state).slice(0, SUGGESTIONS);
  const busy = me.research.map((r) => ({ tech: r.techId, progress: Math.min(1, r.progress / Math.max(r.cost, 1)), daysLeft: Math.max(1, Math.ceil((r.cost - r.progress) / each)) }));
  const free = suggestions.length > 0 ? Math.max(0, maxResearchSlots(me) - busy.length) : 0;
  return {
    slots: [...busy, ...Array.from({ length: free }, () => null)],
    suggestions,
    branches: TECH_BRANCHES.map(({ id }) => {
      const all = TECH_IDS.filter((t) => TECHS[t].branch === id);
      return { id, done: all.filter((t) => me.techs.includes(t)).length, total: all.length - all.filter((t) => TECHS[t].rival).length / 2 };
    }),
    rate,
    score: techScore(me),
    allDone: TECH_IDS.every((t) => me.techs.includes(t) || (TECHS[t].rival && me.techs.includes(TECHS[t].rival!))),
  };
}
