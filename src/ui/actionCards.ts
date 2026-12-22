import type { ActionCard, CardCommand } from '../game/actionCards';
import type { AdviceAction } from '../game/advisor';
import { h, syncChildren } from './dom';
import { createCountryFlag } from './emblems';
import { createChip } from './gauges';
import { createIcon } from './icons';

/** Yeni gelen ya da yeri değişen kart, bir basıştan sonra da bütün kartlar bu süre tıklama almaz: çift tıklama ikinci bir iş yapmasın. */
export const SETTLE_MS = 400;

interface Options {
  onCommand(c: CardCommand): void;
  onLook(a: AdviceAction): void;
  onSnooze(id: string): void;
  now?: () => number;
}

function createCard(first: ActionCard, accept: () => boolean, o: Options): { el: HTMLElement; update(card: ActionCard, place: string): void } {
  let card = first;
  let shown = '';
  const icon = h('span', { className: 'action-icon' });
  const title = h('h3');
  const count = h('small', { className: 'action-count' }); // telefonda kartlar yana kayar
  const later = h('button', { className: 'icon-btn action-later', type: 'button', title: '30 gün sonra hatırlat', 'aria-label': 'Sonra' }, [createIcon('later')]);
  const flags = h('span', { className: 'action-flags' });
  const note = h('span', { className: 'action-note' });
  const chips = h('span', { className: 'action-chips' });
  const main = h('button', { className: 'btn-primary action-main', type: 'button' });
  const look = h('button', { className: 'btn-secondary action-look', type: 'button', title: 'İlgili yere git', 'aria-label': 'Bak' }, [createIcon('look')]);
  const el = h('article', {}, [h('header', {}, [icon, title, count, later]), h('div', { className: 'action-row' }, [flags, note, chips]), h('footer', {}, [main, look])]);

  const press = (button: HTMLElement, run: () => void) => button.addEventListener('click', () => accept() && run());
  press(main, () => o.onCommand(card.main.command));
  press(look, () => card.look && o.onLook(card.look));
  press(later, () => o.onSnooze(card.id));

  return {
    el,
    update(next, place) {
      card = next;
      count.textContent = place;
      count.hidden = place === '';
      const key = JSON.stringify(next);
      if (key === shown) return;
      shown = key;
      el.className = `action-card sev-${card.severity}`;
      el.title = card.hint;
      icon.replaceChildren(createIcon(card.icon));
      title.textContent = card.title;
      later.hidden = card.severity === 'critical';
      flags.replaceChildren(...card.flags.map((id) => createCountryFlag(id, { size: 'sm' })));
      note.textContent = card.note;
      chips.replaceChildren(...card.chips.map(createChip));
      main.textContent = card.main.blocked ?? card.main.label;
      main.disabled = card.main.blocked !== null;
      look.hidden = card.look === null;
    },
  };
}

/** Haritanın altındaki eylem kartları. Aynı kimlikli kartın düğümü korunur. */
export function createActionCards(o: Options): { el: HTMLElement; update(cards: ActionCard[]): void } {
  const now = o.now ?? (() => performance.now());
  /** Tıklama geçerliyse basışı kaydeder. */
  const accept = (id: string): boolean => {
    const t = now();
    if (t - Math.max(shown.get(id)?.since ?? 0, pressed) < SETTLE_MS) return false;
    pressed = t;
    return true;
  };
  const el = h('section', { className: 'action-cards', 'aria-label': 'Yapılacaklar' });
  el.hidden = true;
  let pressed = -Infinity;
  let shown = new Map<string, { view: ReturnType<typeof createCard>; at: number; since: number }>();

  return {
    el,
    update(cards) {
      const next: typeof shown = new Map();
      cards.forEach((card, at) => {
        const old = shown.get(card.id);
        const view = old?.view ?? createCard(card, () => accept(card.id), o);
        next.set(card.id, { view, at, since: old && old.at === at ? old.since : now() });
        view.update(card, cards.length > 1 ? `${at + 1}/${cards.length}` : '');
      });
      shown = next;
      syncChildren(el, [...shown.values()].map((x) => x.view.el));
      el.hidden = cards.length === 0;
    },
  };
}
