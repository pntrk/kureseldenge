import type { PanelId } from '../game/indicators';
import { h } from './dom';
import { createIcon } from './icons';
import { MENU } from './sideMenu';

/** Sol menünün yanında açılan panel yüzeyi; aynı anda tek panel görünür, oyun durmaz. */
export function createDrawer(o: { panels: Record<PanelId, HTMLElement>; onChange(id: PanelId | null): void }): {
  el: HTMLElement;
  toggle(id: PanelId): void;
  open(id: PanelId): void;
  /** Açık panel varsa kapatır ve `true` döner. */
  close(): boolean;
  /** Telefon sayfasından dönen panellerin görünürlüğünü düzeltir. */
  restore(): void;
  readonly current: PanelId | null;
} {
  const ids = Object.keys(o.panels) as PanelId[];
  let current: PanelId | null = null;

  const title = h('h2');
  const closeBtn = h('button', { className: 'drawer-close icon-btn', type: 'button', title: 'Kapat (Esc)', 'aria-label': 'Paneli kapat' }, [createIcon('close')]);
  closeBtn.addEventListener('click', () => close());
  const body = h('div', { className: 'drawer-body' }, ids.map((id) => o.panels[id]));
  const el = h('aside', { className: 'drawer' }, [h('header', { className: 'drawer-head' }, [title, closeBtn]), body]);

  function restore(): void {
    el.hidden = current === null;
    for (const id of ids) o.panels[id].hidden = id !== current;
  }

  function set(id: PanelId | null): void {
    current = id;
    restore();
    if (id) {
      title.textContent = MENU.find((m) => m.id === id)!.label;
      body.scrollTop = 0;
    }
    o.onChange(id);
  }

  function close(): boolean {
    if (current === null) return false;
    set(null);
    return true;
  }

  restore();
  return {
    el,
    toggle: (id) => set(current === id ? null : id),
    open(id) {
      if (current !== id) set(id);
    },
    close,
    restore,
    get current() {
      return current;
    },
  };
}
