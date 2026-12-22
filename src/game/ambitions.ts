import { AMBITIONS } from '../sim/ambition/catalog';
import { ambitionOf } from '../sim/ambition/engine';
import { measure } from '../sim/ambition/measure';
import { ambitionKnown } from '../sim/ambition/player';
import type { AmbitionKind, GameState } from '../sim/types';
import type { IconId } from './indicators';

export const AMBITION_ICONS: Record<AmbitionKind, IconId> = {
  dominate: 'vassal',
  contain: 'blockade',
  shelter: 'guarantee',
  surpass: 'ranking',
  selfRely: 'home',
  circle: 'pact',
};

/** Ülkenin niyetinin tek satırlık hâli. Gizliyken ne türü, ne hedefi, ne de ölçüsü yazılır. */
export interface AmbitionLine {
  known: boolean;
  kind: AmbitionKind | null;
  icon: IconId;
  label: string;
  target: string | null;
  progress: number; // 0–1
  detail: string;
  summary: string;
}

const SECRET: AmbitionLine = {
  known: false,
  kind: null,
  icon: 'look',
  label: 'Niyeti gizli',
  target: null,
  progress: 0,
  detail: '',
  summary: 'Bir ülkeye karşı gizli bir planı var. Öğrenmek için istihbarat harca; ittifak, istihbarat paylaşımı ya da orada bir elçi de açar.',
};

export function ambitionLine(state: GameState, id: string): AmbitionLine | null {
  const a = ambitionOf(state, id);
  if (!a || id === state.playerId) return null;
  if (!ambitionKnown(state, id)) return SECRET;
  const { name, summary } = AMBITIONS[a.kind];
  const { progress, detail } = measure(state, id, a);
  return { known: true, kind: a.kind, icon: AMBITION_ICONS[a.kind], label: name, target: a.target, progress, detail, summary };
}

/** Dünyanın bilinen niyetleri: önce seni hedefleyen, sonra komşuların, sonra boyun eğdirme ve çevreleme, sonra büyük ekonomiler. `hidden` niyeti gizli ülke sayısıdır. */
export function worldWants(state: GameState, max: number): { rows: { id: string; line: AmbitionLine }[]; hidden: number } {
  const rows: { id: string; line: AmbitionLine }[] = [];
  let hidden = 0;
  for (const id in state.ambitions?.active) {
    const line = state.countries[id] ? ambitionLine(state, id) : null;
    if (!line) continue;
    if (line.known) rows.push({ id, line });
    else hidden++;
  }
  const near = new Set(state.playerId ? state.neighbors[state.playerId] : []);
  const rank = ({ id, line }: { id: string; line: AmbitionLine }) => (state.playerId && line.target === state.playerId ? 4 : 0) + (near.has(id) ? 2 : 0) + (line.kind === 'dominate' || line.kind === 'contain' ? 1 : 0);
  rows.sort((a, b) => rank(b) - rank(a) || state.countries[b.id].gdp - state.countries[a.id].gdp);
  return { rows: rows.slice(0, max), hidden };
}
