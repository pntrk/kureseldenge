import type { IconId } from '../game/indicators';
import { h } from './dom';
import { createIcon } from './icons';

/** Telefonda ekranın altındaki düğme çubuğu. */
export function createMobileNav(opts: { items: { id: string; label: string; icon: IconId }[]; onSelect(id: string): void }): {
  el: HTMLElement;
  setActive(id: string | null): void;
  setBadges(badges: Partial<Record<string, number>>): void;
} {
  const buttons = opts.items.map(({ id, label, icon }) => {
    const badge = h('span', { className: 'badge' });
    badge.hidden = true;
    const b = h('button', { className: 'mnav-btn', type: 'button', 'aria-pressed': 'false' }, [createIcon(icon), h('span', { className: 'mnav-label', text: label }), badge]);
    b.addEventListener('click', () => opts.onSelect(id));
    return { id, b, badge };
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
    setBadges(badges) {
      for (const { id, badge } of buttons) {
        const count = badges[id] ?? 0;
        badge.hidden = count === 0;
        badge.textContent = count > 0 ? String(count) : '';
      }
    },
  };
}
