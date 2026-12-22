import type { MenuId } from '../game/indicators';
import { createBottomSheet } from './bottomSheet';
import { h } from './dom';
import { createMobileNav } from './mobileNav';
import { MENU } from './sideMenu';

export type MobileTab = 'country' | 'economy' | 'diplomacy' | 'military' | 'tech' | 'log';

const TABS: readonly MobileTab[] = ['country', 'economy', 'diplomacy', 'military', 'tech', 'log'];
const NAV = MENU.filter((m) => m.id !== 'goals'); // Hedefler, Haberler ve Ülkem üstteki menüdedir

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
  /** Ticaret bir panel değil penceredir; sayfayı açmaz. */
  onTrade(): void;
  onDetach?(): void;
  onSheetChange?(open: boolean): void;
  /** Panel açılınca; kapalıyken yenilenmeyen panel güncel durumu o an alır. */
  onShow?(tab: MobileTab): void;
}): {
  el: HTMLElement;
  attach(): void;
  detach(): void;
  /** Sekmeye dokunma: açık olan panele ikinci dokunuş sayfayı kapatır. */
  show(tab: MobileTab): void;
  /** Paneli açar; zaten açıksa açık kalır. */
  open(tab: MobileTab): void;
  close(): void;
  onCountrySelected(): void;
  setBadges(badges: Record<MenuId, number>): void;
  readonly current: MobileTab | null;
  /** Yarım açık sayfanın haritanın altından kapattığı pay (piksel). */
  readonly covers: number;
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
  const nav = createMobileNav({ items: NAV, onSelect: (id) => (id === 'trade' ? opts.onTrade() : show(id as MobileTab)) });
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
      for (const t of TABS) if (t !== tab) returnHome(t);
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

  const open = (tab: MobileTab) => {
    if (tab !== current || sheet.detent === 'closed') show(tab);
  };

  function close(): void {
    sheet.setDetent('closed');
    current = null;
    nav.setActive(null);
  }

  return {
    el,
    setBadges: nav.setBadges,
    attach() {
      if (attached) return;
      homes.clear();
      for (const t of TABS) {
        const panel = opts.panels[t];
        const parent = panel.parentNode;
        if (parent) homes.set(t, { parent, siblings: [...parent.childNodes] });
      }
      attached = true;
    },
    detach() {
      if (!attached) return;
      close();
      for (const t of TABS) returnHome(t);
      sheet.body.replaceChildren();
      attached = false;
      opts.onDetach?.();
    },
    show,
    open,
    close,
    onCountrySelected() {
      if (attached && sheet.detent === 'closed') show('country');
    },
    get current() {
      return current;
    },
    get covers() {
      return sheet.detent === 'half' ? sheet.el.offsetHeight : 0;
    },
    get attached() {
      return attached;
    },
  };
}
