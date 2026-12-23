import type { AdviceAction } from '../game/advisor';
import { priorityHow, priorityViews, type PriorityView } from '../game/priorities';
import type { GameState, PriorityKind } from '../sim/types';
import { h, keepFocus } from './dom';
import { createCountryFlag } from './emblems';
import { createChip } from './gauges';
import { createIcon } from './icons';
import { createPressGuard } from './pressGuard';

export interface PriorityActions {
  onHow(action: AdviceAction): void;
  onSwap(kind: PriorityKind): void;
  now?(): number;
}

function card(state: GameState, v: PriorityView, on: { onHow(): void; onSwap(): void } | null): HTMLElement {
  const country = v.flag ? (state.countries[v.flag]?.name ?? v.flag) : null;
  const about = [country, v.good].filter((x): x is string => x !== null);
  const percent = Math.round(v.progress * 100);
  const bar = h('div', { className: 'priority-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': percent, 'aria-label': [v.name, ...about].join(': ') });
  bar.style.setProperty('--fill', String(v.progress));
  const actions: HTMLElement[] = [];
  if (on) {
    const how = h('button', { type: 'button', className: 'btn-subtle priority-how', text: 'Nasıl?', 'data-key': `how-${v.kind}`, 'aria-label': `Nasıl? ${v.name}` });
    how.addEventListener('click', () => on.onHow());
    const swap = h('button', { type: 'button', className: 'priority-swap', text: v.swap ?? 'Değiştir', 'data-key': `swap-${v.kind}`, 'aria-disabled': String(v.swap !== null), 'aria-label': `${v.swap ?? 'Değiştir'}: ${v.name}` });
    swap.addEventListener('click', () => {
      if (v.swap === null) on.onSwap();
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
  let latest: GameState;
  const now = on?.now ?? (() => performance.now());
  const guard = createPressGuard(now);
  let places: { kind: PriorityKind; since: number }[] = []; // hangi kart ne zamandır orada: yeri yeni değişen kart basış almaz
  return {
    el,
    update(state) {
      latest = state;
      const views = priorityViews(state);
      const key = JSON.stringify(views.map((v) => ({ ...v, progress: Math.round(v.progress * 100) })));
      if (key === shown) return;
      shown = key;
      places = views.map((v, i) => (places[i]?.kind === v.kind ? places[i] : { kind: v.kind, since: places.length ? now() : -Infinity }));
      const press = (at: number, run: () => void) => () => {
        if (guard.accept(places[at].since)) run();
      };
      const old = (document.activeElement as HTMLElement | null)?.dataset?.key;
      const at = old && el.contains(document.activeElement) ? [...el.children].findIndex((c) => c.contains(document.activeElement)) : -1;
      keepFocus(el, () => el.replaceChildren(...views.map((v, i) => card(state, v, on && { onHow: press(i, () => on.onHow(priorityHow(latest, v.kind))), onSwap: press(i, () => on.onSwap(v.kind)) }))));
      // Odaktaki kart gittiyse odak yerine gelen karta geçer.
      if (at >= 0 && !el.contains(document.activeElement)) el.children[Math.min(at, el.children.length - 1)]?.querySelector<HTMLElement>(`[data-key^="${old!.split('-')[0]}"]`)?.focus();
    },
  };
}
