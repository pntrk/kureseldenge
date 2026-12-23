import type { IconId } from '../game/indicators';
import { h } from './dom';
import { createIcon } from './icons';

export type GuideStepId = 'gauge' | 'card' | 'country' | 'economy' | 'find' | 'time';

export interface GuideStep {
  id: GuideStepId;
  icon: IconId;
  title: string;
  text: string;
  /** Gösterilecek düğme; `null`: ekranda yok, adım atlanır. Alan yoksa adım haritayla ilgilidir. */
  target?: () => HTMLElement | null;
  onShow?(): void;
}

const GAP = 14;
const EDGE = 10;

const visible = (el: HTMLElement | null): el is HTMLElement => el !== null && el.getClientRects().length > 0;

/** Sayfada görünen ilk eşleşme. */
export const firstVisible = (root: ParentNode, selector: string): HTMLElement | null => [...root.querySelectorAll<HTMLElement>(selector)].find(visible) ?? null;

/**
 * İlk adımlar: ekrandaki gerçek düğmeyi halkayla gösterir. Oyuncu işi yapınca (`did`) ilerler; hiçbir şeyi kilitlemez.
 */
export function createGuide(o: { steps: readonly GuideStep[]; onEnd(finished: boolean): void }): {
  el: HTMLElement;
  start(): void;
  did(id: GuideStepId): void;
  /** Ekran değişince halka ve kart hedefi izler. */
  place(): void;
  close(): boolean;
  readonly step: GuideStepId | null;
} {
  let at = -1;
  const ring = h('div', { className: 'guide-ring' });
  const icon = h('span', { className: 'guide-icon' });
  const title = h('h3');
  const text = h('p');
  const dots = h('span', { className: 'guide-dots', role: 'img' }, o.steps.map(() => h('i')));
  const skip = h('button', { className: 'guide-next', type: 'button', text: 'Sonraki' });
  const quit = h('button', { className: 'icon-btn guide-quit', type: 'button', title: 'Rehberi kapat', 'aria-label': 'Rehberi kapat' }, [createIcon('close')]);
  const card = h('section', { className: 'guide-card', 'aria-label': 'İlk adımlar', 'aria-live': 'polite' }, [h('header', {}, [icon, title, quit]), text, h('footer', {}, [dots, skip])]);
  const el = h('div', { className: 'guide' }, [ring, card]);
  el.hidden = true;

  const end = (finished: boolean) => {
    at = -1;
    el.hidden = true;
    o.onEnd(finished);
  };

  function go(next: number): void {
    // Ekranda olmayan düğmenin adımı atlanır
    while (next < o.steps.length && o.steps[next].target && !o.steps[next].target!()) next++;
    if (next >= o.steps.length) return end(true);
    at = next;
    const s = o.steps[at];
    icon.replaceChildren(createIcon(s.icon));
    title.textContent = s.title;
    text.textContent = s.text;
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i <= at));
    dots.setAttribute('aria-label', `Adım ${at + 1} / ${o.steps.length}`);
    skip.textContent = at === o.steps.length - 1 ? 'Bitir' : 'Sonraki';
    el.hidden = false;
    el.prepend(ring); // halkanın birkaç kezlik nabzı her adımda yeniden atar
    s.onShow?.();
    place();
  }

  function place(): void {
    if (at < 0) return;
    const step = o.steps[at];
    const target = step.target?.() ?? null;
    ring.hidden = !target;
    const [vw, vh] = [window.innerWidth, window.innerHeight];
    const [w, hgt] = [card.offsetWidth, card.offsetHeight];
    let left = (vw - w) / 2;
    let top = vw > 760 ? 118 : vh - hgt - 66; // haritayla ilgili adım: ülkeyi örtmez
    if (target) {
      const r = target.getBoundingClientRect();
      const [x, y] = [Math.max(2, r.left - 5), Math.max(2, r.top - 5)];
      Object.assign(ring.style, { left: `${x}px`, top: `${y}px`, width: `${Math.min(vw - 2, r.right + 5) - x}px`, height: `${Math.min(vh - 2, r.bottom + 5) - y}px` });
      const below = r.bottom + GAP;
      const beside = r.right + GAP + w <= vw - EDGE && r.height < vh / 2 && r.left < 120; // sol menü
      if (beside && vw > 760) {
        left = r.right + GAP;
        top = r.top;
      } else {
        left = r.left + r.width / 2 - w / 2;
        top = below + hgt <= vh - EDGE ? below : r.top - GAP - hgt;
      }
    }
    card.style.left = `${Math.round(Math.max(EDGE, Math.min(left, vw - w - EDGE)))}px`;
    card.style.top = `${Math.round(Math.max(EDGE, Math.min(top, vh - hgt - EDGE)))}px`;
  }

  skip.addEventListener('click', () => go(at + 1));
  quit.addEventListener('click', () => end(false));

  return {
    el,
    start: () => go(0),
    did(id) {
      if (at >= 0 && o.steps[at].id === id) go(at + 1);
    },
    place,
    close() {
      if (at < 0) return false;
      end(false);
      return true;
    },
    get step() {
      return at < 0 ? null : o.steps[at].id;
    },
  };
}
