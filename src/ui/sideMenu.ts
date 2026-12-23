import type { IconId, MenuId } from '../game/indicators';
import { h } from './dom';
import { createIcon } from './icons';

export const MENU: readonly { id: MenuId; label: string; icon: IconId; hint: string }[] = [
  { id: 'economy', label: 'Ekonomi', icon: 'money', hint: 'Vergi, harcama ve bütçe (E)' },
  { id: 'diplomacy', label: 'Diplomasi', icon: 'relation', hint: 'Teklifler, anlaşmalar ve elçiler (D)' },
  { id: 'military', label: 'Ordu', icon: 'army', hint: 'Birlikler, cepheler ve savaş' },
  { id: 'tech', label: 'Ar-Ge', icon: 'tech', hint: 'Araştırmalar' },
  { id: 'trade', label: 'Ticaret', icon: 'trade', hint: 'Tedarikçiler, stoklar ve geçitler (B)' },
  { id: 'goals', label: 'Hedefler', icon: 'goal', hint: 'Zafer yolları ve gidişat (H)' },
];

/** Sol menü: her düğmenin rozeti orada bekleyen işi sayar. */
export function createSideMenu(o: { onSelect(id: MenuId): void }): {
  el: HTMLElement;
  setActive(id: MenuId | null): void;
  setBadges(badges: Record<MenuId, number>): void;
} {
  const items = MENU.map(({ id, label, icon, hint }) => {
    const badge = h('span', { className: 'badge' });
    badge.hidden = true;
    const el = h('button', { className: 'menu-btn', type: 'button', title: hint, 'aria-label': label, 'aria-pressed': 'false' }, [
      createIcon(icon),
      h('span', { className: 'menu-label', text: label }),
      badge,
    ]);
    el.addEventListener('click', () => o.onSelect(id));
    return { id, label, el, badge, count: 0 };
  });
  return {
    el: h('nav', { className: 'side-menu', 'aria-label': 'Ana menü' }, items.map((x) => x.el)),
    setActive(id) {
      for (const x of items) x.el.setAttribute('aria-pressed', String(x.id === id));
    },
    setBadges(badges) {
      for (const x of items) {
        const count = badges[x.id];
        if (count === x.count) continue;
        x.count = count;
        x.badge.hidden = count === 0;
        x.badge.textContent = String(count);
        x.el.setAttribute('aria-label', count > 0 ? `${x.label}, ${count} yeni ya da bekleyen iş` : x.label);
      }
    },
  };
}
