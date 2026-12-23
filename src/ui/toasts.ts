import type { Chip } from '../game/indicators';
import { h } from './dom';
import { createChip } from './gauges';

export interface ToastInput {
  tone: 'alert' | 'good' | 'info';
  title: string;
  text: string;
  chips?: Chip[]; // hamlenin etkisi: yazı yerine rozetler
  durationMs?: number; // yoksa sahibinin süresi
  onClick?(): void;
}

/** Sağ altta kısa süreli bildirim kartları: en fazla `max` kart, `durationMs` sonra kendiliğinden kapanır. */
export function createToastHost(opts: { max?: number; durationMs?: number } = {}): { el: HTMLElement; push(t: ToastInput): void; wait(on: boolean): void; clear(): void } {
  const max = opts.max ?? 4;
  const duration = opts.durationMs ?? 6000;
  const el = h('div', { className: 'toast-host', role: 'status', 'aria-live': 'polite' });
  const timers = new Map<HTMLElement, ReturnType<typeof setTimeout> | undefined>();
  const spans = new WeakMap<HTMLElement, number>();
  let waiting = false;
  const run = (card: HTMLElement) => timers.set(card, waiting ? undefined : setTimeout(() => dismiss(card), spans.get(card)));

  const dismiss = (card: HTMLElement) => {
    const t = timers.get(card);
    if (t !== undefined) clearTimeout(t);
    timers.delete(card);
    card.remove();
  };

  const push = (input: ToastInput) => {
    const card = h('div', { className: `toast tone-${input.tone}${input.onClick ? ' is-clickable' : ''}` }, [
      h('strong', { className: 'toast-title', text: input.title }),
      ...(input.text ? [h('span', { className: 'toast-text', text: input.text })] : []),
      ...(input.chips?.length ? [h('span', { className: 'toast-chips' }, input.chips.map(createChip))] : []),
    ]);
    card.addEventListener('click', () => {
      input.onClick?.();
      dismiss(card);
    });
    el.append(card);
    spans.set(card, input.durationMs ?? duration);
    run(card);
    const cards = el.querySelectorAll<HTMLElement>('.toast');
    for (let i = 0; i < cards.length - max; i++) dismiss(cards[i]);
  };

  /** Karar penceresi açıkken bildirimler görülmeden kaybolmasın: süre bekler, pencere kapanınca başlar. */
  const wait = (on: boolean) => {
    if (on === waiting) return;
    waiting = on;
    for (const [card, t] of [...timers]) {
      if (t !== undefined) clearTimeout(t);
      run(card);
    }
  };

  const clear = () => {
    for (const card of [...timers.keys()]) dismiss(card);
  };

  return { el, push, wait, clear };
}
