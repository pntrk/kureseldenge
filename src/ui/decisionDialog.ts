import { EVENTS } from '../sim/events/catalog';
import type { GameState } from '../sim/types';
import { h } from './dom';
import { formatDate } from './format';

/** Oyuncuya karar soran olay penceresi (oyun duraklatılmışken gösterilir). */
export function createDecisionDialog(state: GameState, onChoose: (option: number) => void): HTMLElement {
  const pending = state.pendingDecision;
  if (!pending) return h('div');
  const def = EVENTS[pending.kind];
  const name = (id: string) => state.countries[id]?.name ?? id;
  const buttons = def.options.map((o, i) => {
    const b = h('button', { text: o.label });
    b.addEventListener('click', () => onChoose(i));
    return b;
  });
  return h('div', { className: 'overlay decision' }, [
    h('div', { className: 'dialog' }, [
      h('p', { className: 'hint', text: formatDate(pending.day) }),
      h('h2', { text: `${def.label}: ${name(pending.countryId)}` }),
      h('p', { text: def.description }),
      ...(pending.otherId ? [h('p', { text: `İlgili ülke: ${name(pending.otherId)}` })] : []),
      h('div', { className: 'decision-options' }, buttons),
    ]),
  ]);
}
