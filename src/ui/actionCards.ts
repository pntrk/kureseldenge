import { snoozeDays, type ActionCard, type CardCommand } from '../game/actionCards';
import { AUTO_LOOK } from '../game/autopilot';
import type { AdviceAction } from '../game/advisor';
import type { AutoTask } from '../sim/types';
import { h, syncChildren } from './dom';
import { createCountryFlag } from './emblems';
import { createChip } from './gauges';
import { createIcon } from './icons';
import { createPressGuard } from './pressGuard';

interface Options {
  onCommand(c: CardCommand): void;
  onLook(a: AdviceAction): void;
  onSnooze(card: ActionCard): void;
  /** "Hep yap": bu tür işler artık danışmanındır. */
  onAuto?(task: AutoTask): void;
  now?: () => number;
}

function createCard(first: ActionCard, accept: () => boolean, o: Options): { el: HTMLElement; update(card: ActionCard, place: string): void; focus(): void } {
  let card = first;
  let shown = '';
  const icon = h('span', { className: 'action-icon' });
  const title = h('h3');
  const count = h('small', { className: 'action-count' }); // telefonda kartlar yana kayar
  const later = h('button', { className: 'icon-btn action-later', type: 'button', 'aria-label': 'Sonra' }, [createIcon('later')]);
  const auto = h('button', { className: 'icon-btn action-auto', type: 'button', 'aria-label': 'Hep yap: danışmana bırak' }, [createIcon('auto')]);
  const flags = h('span', { className: 'action-flags' });
  const note = h('span', { className: 'action-note' });
  const chips = h('span', { className: 'action-chips' });
  const main = h('button', { className: 'btn-primary action-main', type: 'button' });
  const look = h('button', { className: 'btn-secondary action-look', type: 'button', title: 'İlgili yere git', 'aria-label': 'Bak' }, [createIcon('look')]);
  const el = h('article', {}, [h('header', {}, [icon, title, count, auto, later]), h('div', { className: 'action-row' }, [flags, note, chips]), h('footer', {}, [main, look])]);

  const press = (button: HTMLElement, run: () => void) => button.addEventListener('click', () => accept() && run());
  press(main, () => o.onCommand(card.main.command));
  press(look, () => card.look && o.onLook(card.look));
  press(auto, () => card.auto && o.onAuto?.(card.auto));
  press(later, () => o.onSnooze(card));

  return {
    el,
    focus: () => (main.disabled ? later : main).focus(),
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
      auto.hidden = !card.auto;
      auto.title = card.auto ? `Hep yap: ${AUTO_LOOK[card.auto].hint}` : '';
      later.hidden = card.severity === 'critical';
      later.title = `${snoozeDays(card.severity)} gün gösterme`;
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
  const guard = createPressGuard(now);
  const el = h('section', { className: 'action-cards', 'aria-label': 'Yapılacaklar' });
  el.hidden = true;
  let shown = new Map<string, { view: ReturnType<typeof createCard>; at: number; since: number }>();

  return {
    el,
    update(cards) {
      const next: typeof shown = new Map();
      cards.forEach((card, at) => {
        const old = shown.get(card.id);
        const view = old?.view ?? createCard(card, () => guard.accept(shown.get(card.id)?.since), o);
        next.set(card.id, { view, at, since: old && old.at === at ? old.since : now() });
        view.update(card, cards.length > 1 ? `${at + 1}/${cards.length}` : '');
      });
      const focused = [...shown].find(([id, { view }]) => !next.has(id) && view.el.contains(document.activeElement));
      shown = next;
      syncChildren(el, [...shown.values()].map((x) => x.view.el));
      el.hidden = cards.length === 0;
      if (focused && cards.length > 0) [...shown.values()][Math.min(focused[1].at, cards.length - 1)].view.focus(); // klavyeyle gezen başa dönmesin
    },
  };
}
