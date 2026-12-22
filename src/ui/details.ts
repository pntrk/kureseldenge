import { h } from './dom';
import { createIcon } from './icons';

/** "Ayrıntı" düğmesi ve gövdesi. Kapalıyken gövde boştur: `draw` yalnız açıkken çağrılır. */
export function createDetails(draw: (body: HTMLElement) => void): {
  button: HTMLButtonElement;
  body: HTMLElement;
  readonly open: boolean;
  set(open: boolean): void;
  /** Açıksa içeriği yeniler. */
  update(): void;
} {
  const body = h('div', { className: 'details-body' });
  const button = h('button', { className: 'btn-secondary details-toggle', type: 'button', 'aria-expanded': 'false' }, ['Ayrıntı', createIcon('chevron')]);
  let open = false;
  const set = (next: boolean) => {
    open = next;
    body.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) draw(body);
    else body.replaceChildren();
  };
  button.addEventListener('click', () => set(!open));
  body.hidden = true;
  return {
    button,
    body,
    get open() {
      return open;
    },
    set(next) {
      if (next !== open) set(next);
      if (next) button.scrollIntoView?.({ block: 'start' });
    },
    update() {
      if (open) draw(body);
    },
  };
}
