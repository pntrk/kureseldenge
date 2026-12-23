import type { AdviceAction } from '../game/advisor';
import { priorityViews, type PriorityView } from '../game/priorities';
import type { GameState } from '../sim/types';
import { h, keepFocus } from './dom';
import { createCountryFlag } from './emblems';
import { createChip } from './gauges';
import { createIcon } from './icons';

export interface PriorityActions {
  onHow(action: AdviceAction): void;
  onSwap(index: number): void;
}

function card(state: GameState, v: PriorityView, index: number, on: PriorityActions | null): HTMLElement {
  const country = v.flag ? (state.countries[v.flag]?.name ?? v.flag) : null;
  const about = [country, v.good].filter((x): x is string => x !== null);
  const percent = Math.round(v.progress * 100);
  const bar = h('div', { className: 'priority-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': percent, 'aria-label': [v.name, ...about].join(': ') });
  bar.style.setProperty('--fill', String(v.progress));
  const actions: HTMLElement[] = [];
  if (on) {
    const how = h('button', { type: 'button', className: 'btn-subtle priority-how', text: 'Nasıl?', 'data-key': `how-${index}`, 'aria-label': `${v.name}: ilgili ekranı aç` });
    how.addEventListener('click', () => on.onHow(v.how));
    const swap = h('button', { type: 'button', className: 'priority-swap', text: v.swap ?? 'Değiştir', 'data-key': `swap-${index}`, 'aria-disabled': String(v.swap !== null), 'aria-label': `${v.name}: başka öncelikle değiştir${v.swap ? ` (${v.swap})` : ''}` });
    swap.addEventListener('click', () => {
      if (v.swap === null) on.onSwap(index);
    });
    actions.push(h('div', { className: 'priority-actions' }, [how, swap]));
  }
  return h('article', { className: 'priority' }, [
    h('div', { className: 'priority-head' }, [
      h('span', { className: 'priority-icon' }, [createIcon(v.icon)]),
      h('div', { className: 'priority-title' }, [
        h('strong', { text: v.name }),
        ...(about.length ? [h('span', { className: 'priority-about' }, [...(v.flag ? [createCountryFlag(v.flag, { size: 'sm', name: country! })] : []), about.join(' · ')])] : []),
      ]),
    ]),
    h('div', { className: 'priority-values' }, [h('span', { text: v.now }), ...(v.goal ? [createIcon('chevron'), h('strong', { text: v.goal })] : [])]),
    bar,
    h('div', { className: 'priority-reward' }, [h('span', { className: 'priority-label', text: 'Ödül' }), ...v.reward.map(createChip)]),
    ...actions,
  ]);
}

/** Üç öncelik kartı; `on` verilmezse yalnız tanıtır. */
export function createPriorityCards(on: PriorityActions | null): { el: HTMLElement; update(state: GameState): void } {
  const el = h('div', { className: 'priority-list' });
  let shown = '';
  return {
    el,
    update(state) {
      const views = priorityViews(state);
      const key = JSON.stringify(views.map((v) => ({ ...v, progress: Math.round(v.progress * 100) })));
      if (key === shown) return;
      shown = key;
      keepFocus(el, () => el.replaceChildren(...views.map((v, i) => card(state, v, i, on))));
    },
  };
}
