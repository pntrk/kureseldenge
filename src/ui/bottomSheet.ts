import { h } from './dom';

export type SheetDetent = 'closed' | 'half' | 'full';

const DRAG_THRESHOLD = 60; // piksel: bundan kısa hareket dokunma sayılır

/** Telefonda aşağıdan açılan panel: kapalı / yarım (harita görünür) / tam. */
export function createBottomSheet(opts: { onDetent?(d: SheetDetent): void }): {
  el: HTMLElement;
  body: HTMLElement;
  setDetent(d: SheetDetent): void;
  readonly detent: SheetDetent;
} {
  let detent: SheetDetent = 'closed';
  const handle = h('button', { className: 'sheet-handle', 'aria-label': 'Paneli büyüt/küçült' }, [h('span', { className: 'sheet-grip' })]);
  const body = h('div', { className: 'sheet-body' });
  const el = h('section', { className: 'sheet sheet-closed', 'aria-hidden': 'true' }, [handle, body]);

  function setDetent(d: SheetDetent): void {
    if (d === detent) return;
    detent = d;
    el.className = `sheet sheet-${d}`;
    el.setAttribute('aria-hidden', d === 'closed' ? 'true' : 'false');
    opts.onDetent?.(d);
  }

  let startY: number | null = null;
  handle.addEventListener('pointerdown', (e) => {
    startY = e.clientY;
  });
  handle.addEventListener('pointerup', (e) => {
    if (startY === null) return;
    const dy = e.clientY - startY;
    startY = null;
    if (dy < -DRAG_THRESHOLD) setDetent(detent === 'closed' ? 'half' : 'full');
    else if (dy > DRAG_THRESHOLD) setDetent(detent === 'full' ? 'half' : 'closed');
    else setDetent(detent === 'full' ? 'half' : 'full');
  });
  handle.addEventListener('pointercancel', () => (startY = null));

  // Sayfadaki dokunuşlar ve kaydırmalar alttaki haritaya geçmez.
  for (const type of ['pointerdown', 'wheel', 'touchstart', 'dblclick'] as const) {
    el.addEventListener(type, (e) => e.stopPropagation());
  }

  return {
    el,
    body,
    setDetent,
    get detent() {
      return detent;
    },
  };
}
