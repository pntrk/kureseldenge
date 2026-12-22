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
