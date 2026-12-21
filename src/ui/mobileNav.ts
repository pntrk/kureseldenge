import { h } from './dom';

/** Telefonda ekranın altındaki sekme çubuğu. */
export function createMobileNav(opts: { items: { id: string; label: string }[]; onSelect(id: string): void }): {
  el: HTMLElement;
  setActive(id: string | null): void;
} {
  const buttons = opts.items.map((item) => {
    const b = h('button', { className: 'mnav-btn', text: item.label, 'aria-pressed': 'false' });
    b.addEventListener('click', () => opts.onSelect(item.id));
    return { id: item.id, b };
  });
  const el = h('nav', { className: 'mnav', 'aria-label': 'Paneller' }, buttons.map((x) => x.b));
  return {
    el,
    setActive(id) {
      for (const { id: bid, b } of buttons) {
        const on = bid === id;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    },
  };
}
