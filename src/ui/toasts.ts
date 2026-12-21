import { h } from './dom';

export interface ToastInput {
  tone: 'alert' | 'good' | 'info';
  title: string;
  text: string;
  onClick?(): void;
}

/** Sağ altta kısa süreli bildirim kartları: en fazla `max` kart, `durationMs` sonra kendiliğinden kapanır. */
export function createToastHost(opts: { max?: number; durationMs?: number } = {}): { el: HTMLElement; push(t: ToastInput): void; clear(): void } {
  const max = opts.max ?? 4;
  const duration = opts.durationMs ?? 6000;
  const el = h('div', { className: 'toast-host', role: 'status', 'aria-live': 'polite' });
  const timers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

  const dismiss = (card: HTMLElement) => {
    const t = timers.get(card);
    if (t !== undefined) clearTimeout(t);
    timers.delete(card);
    card.remove();
  };

  const push = (input: ToastInput) => {
    const card = h('div', { className: `toast tone-${input.tone}${input.onClick ? ' is-clickable' : ''}` }, [
      h('strong', { className: 'toast-title', text: input.title }),
      h('span', { className: 'toast-text', text: input.text }),
    ]);
    card.addEventListener('click', () => {
      input.onClick?.();
      dismiss(card);
    });
    el.append(card);
    timers.set(
      card,
      setTimeout(() => dismiss(card), duration),
    );
    const cards = el.querySelectorAll<HTMLElement>('.toast');
    for (let i = 0; i < cards.length - max; i++) dismiss(cards[i]);
  };

  const clear = () => {
    for (const card of [...timers.keys()]) dismiss(card);
  };

  return { el, push, clear };
}
