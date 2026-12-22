import type { IconId } from '../game/indicators';
import { h, onOutsidePress } from './dom';
import { createIcon } from './icons';

/** Telefonda üst şeridin "⋯" düğmesiyle açılan iş listesi. */
export function createMobileMenu(o: { items: { id: string; label: string; icon: IconId }[]; onSelect(id: string): void }): {
  el: HTMLElement;
  toggle(): void;
  /** Açıksa kapatır ve `true` döner. */
  close(): boolean;
} {
  let stopWatch = () => {};
  const el = h('nav', { className: 'mobile-menu', 'aria-label': 'Menü' }, o.items.map(({ id, label, icon }) => {
    const b = h('button', { type: 'button' }, [createIcon(icon), label]);
    b.addEventListener('click', () => {
      close();
      o.onSelect(id);
    });
    return b;
  }));
  el.hidden = true;

  function close(): boolean {
    if (el.hidden) return false;
    el.hidden = true;
    stopWatch();
    return true;
  }

  return {
    el,
    close,
    toggle() {
      if (close()) return;
      el.hidden = false;
      stopWatch = onOutsidePress((t) => el.contains(t) || (t instanceof Element && t.closest('.hud-more') !== null), close); // düğmenin kendisi `toggle` çağırır
    },
  };
}
