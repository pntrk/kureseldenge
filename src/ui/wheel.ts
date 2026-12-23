import type { WheelItem } from '../game/wheel';
import { h, onOutsidePress } from './dom';
import { createCountryFlag } from './emblems';
import { createIcon } from './icons';

const RADIUS = 98;
const REACH = RADIUS + 38; // düğmenin dış kenarı

/** Çarktaki düğmelerin yeri: ilki tepede, saat yönünde. */
export function spokes(count: number, radius = RADIUS): [number, number][] {
  return Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (i / count) * Math.PI * 2;
    return [Math.round(Math.cos(angle) * radius), Math.round(Math.sin(angle) * radius)];
  });
}

/** Basılan yerin çevresinde açılan hızlı işler. Kararı vermez: işin özetini ya da yerini açar. */
export function createWheel(o: { onPick(item: WheelItem): void }): {
  el: HTMLElement;
  open(at: [number, number], country: { id: string; name: string }, items: readonly WheelItem[], room: { left: number; top: number; right: number; bottom: number }): void;
  close(): boolean;
} {
  const el = h('div', { className: 'wheel', role: 'menu' });
  el.hidden = true;
  let stopWatch = () => {};
  let opener: HTMLElement | null = null;

  function close(): boolean {
    if (el.hidden) return false;
    const inside = el.contains(document.activeElement);
    el.hidden = true;
    stopWatch();
    if (inside) opener?.focus({ preventScroll: true });
    return true;
  }

  el.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = [...el.querySelectorAll<HTMLButtonElement>('.wheel-item')];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    all[(at + step + all.length) % all.length]?.focus();
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    el,
    close,
    open([x, y], country, items, room) {
      close();
      if (items.length === 0) return;
      const places = spokes(items.length);
      el.setAttribute('aria-label', `${country.name}: hızlı işler`);
      el.replaceChildren(
        h('div', { className: 'wheel-hub' }, [createCountryFlag(country.id, { size: 'md' }), h('span', { text: country.name })]),
        ...items.map((item, i) => {
          const b = h('button', { className: `wheel-item${item.off ? ' is-off' : ''}${item.tone === 'bad' ? ' is-harsh' : ''}`, type: 'button', role: 'menuitem', title: item.note ? `${item.label}: ${item.note}` : item.label }, [createIcon(item.icon), h('span', { text: item.label }), ...(item.note ? [h('small', { text: item.note })] : [])]);
          b.style.setProperty('--x', `${places[i][0]}px`);
          b.style.setProperty('--y', `${places[i][1]}px`);
          b.style.setProperty('--i', String(i));
          b.addEventListener('click', () => {
            opener = null; // odak açılan yere geçsin
            close();
            o.onPick(item);
          });
          return b;
        }),
      );
      // Bütün düğmeler haritanın açık alanında kalsın; yer dar ise ortaya yerleşir
      const fit = (v: number, low: number, high: number) => (high < low ? (low + high) / 2 : Math.max(low, Math.min(high, v)));
      el.style.left = `${Math.round(fit(x, room.left + REACH, room.right - REACH))}px`;
      el.style.top = `${Math.round(fit(y, room.top + REACH, room.bottom - REACH))}px`;
      const active = document.activeElement;
      opener = active instanceof HTMLElement && active !== document.body ? active : null;
      el.hidden = false;
      el.querySelector<HTMLButtonElement>('.wheel-item')?.focus({ preventScroll: true });
      stopWatch = onOutsidePress((t) => el.contains(t), close);
    },
  };
}
