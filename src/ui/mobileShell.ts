import { createBottomSheet } from './bottomSheet';
import { h } from './dom';
import { createMobileNav } from './mobileNav';

export type MobileTab = 'country' | 'economy' | 'diplomacy' | 'military' | 'tech' | 'log';

const TABS: { id: MobileTab; label: string }[] = [
  { id: 'country', label: 'Ülke' },
  { id: 'economy', label: 'Ekonomi' },
  { id: 'diplomacy', label: 'Diplomasi' },
  { id: 'military', label: 'Askeri' },
  { id: 'tech', label: 'Ar-Ge' },
  { id: 'log', label: 'Günlük' },
];

interface Home {
  parent: Node;
  /** Bağlanma anındaki kardeş sırası: panel geri dönerken doğru yere girsin diye. */
  siblings: Node[];
}

/**
 * Telefon kabuğu: masaüstündeki panel elemanlarını (aynı bileşenler) alt sayfaya taşır
 * ve masaüstüne dönüldüğünde eski yerlerine, eski sıralarıyla geri koyar.
 */
export function createMobileShell(opts: {
  panels: Record<MobileTab, HTMLElement>;
  onDetach?(): void;
  onSheetChange?(open: boolean): void;
  /** Panel açılınca; kapalıyken yenilenmeyen panel güncel durumu o an alır. */
  onShow?(tab: MobileTab): void;
}): {
  el: HTMLElement;
  attach(): void;
  detach(): void;
  show(tab: MobileTab): void;
  close(): void;
  onCountrySelected(): void;
  readonly current: MobileTab | null;
  readonly attached: boolean;
} {
  let attached = false;
  let current: MobileTab | null = null;
  const homes = new Map<MobileTab, Home>();

  const sheet = createBottomSheet({
    onDetent: (d) => {
      if (d === 'closed') {
        current = null;
        nav.setActive(null);
      }
      opts.onSheetChange?.(d !== 'closed');
    },
  });
  const nav = createMobileNav({ items: TABS, onSelect: (id) => show(id as MobileTab) });
  const el = h('div', { className: 'mobile-shell' }, [sheet.el, nav.el]);

  function returnHome(tab: MobileTab): void {
    const panel = opts.panels[tab];
    const home = homes.get(tab);
    if (!home || panel.parentNode === home.parent) return;
    const after = home.siblings.slice(home.siblings.indexOf(panel) + 1).find((s) => s.parentNode === home.parent) ?? null;
    home.parent.insertBefore(panel, after);
  }

  function show(tab: MobileTab): void {
    if (!attached) return;
    if (tab === current && sheet.detent !== 'closed') {
      close();
      return;
    }
    if (current !== tab) {
      for (const t of TABS) if (t.id !== tab) returnHome(t.id);
      const panel = opts.panels[tab];
      panel.hidden = false;
      sheet.body.replaceChildren(panel);
      sheet.body.scrollTop = 0;
    }
    current = tab;
    nav.setActive(tab);
    if (sheet.detent === 'closed') sheet.setDetent('half');
    opts.onShow?.(tab);
  }

  function close(): void {
    sheet.setDetent('closed');
    current = null;
    nav.setActive(null);
  }

  return {
    el,
    attach() {
      if (attached) return;
      homes.clear();
      for (const t of TABS) {
        const panel = opts.panels[t.id];
        const parent = panel.parentNode;
        if (parent) homes.set(t.id, { parent, siblings: [...parent.childNodes] });
      }
      attached = true;
    },
    detach() {
      if (!attached) return;
      close();
      for (const t of TABS) returnHome(t.id);
      sheet.body.replaceChildren();
      attached = false;
      opts.onDetach?.();
    },
    show,
    close,
    onCountrySelected() {
      if (attached && sheet.detent === 'closed') show('country');
    },
    get current() {
      return current;
    },
    get attached() {
      return attached;
    },
  };
}
