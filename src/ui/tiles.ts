import type { Tile, TileCommand, TileState } from '../game/tiles';
import { h, syncChildren } from './dom';
import { createChip } from './gauges';
import { createIcon, ICONS } from './icons';

const MAX_EFFECTS = 3;

const STATE_WORDS: Partial<Record<TileState, string>> = { refused: 'reddedilir', locked: 'kilitli' };

function spokenName<C>(t: Tile<C>): string {
  if (t.state === 'active') return `${t.label}, var`;
  const word = STATE_WORDS[t.state];
  if (word) return `${t.label}, ${word}: ${t.note}`;
  const chips = [...(t.cost ? [t.cost] : []), ...t.effects.slice(0, MAX_EFFECTS)].map((c) => `${ICONS[c.icon].label} ${c.text}`);
  return [t.label, ...(t.note ? [t.note] : []), ...chips].join(', ');
}

function createTile<C>(first: Tile<C>, onPress: (t: Tile<C>) => void): { el: HTMLButtonElement; update(t: Tile<C>): void } {
  let tile = first;
  let shown = '';
  const icon = h('span', { className: 'tile-icon' });
  const top = h('span', { className: 'tile-top' }, [icon]);
  const label = h('strong', { className: 'tile-label' });
  const foot = h('span', { className: 'tile-foot' });
  const el = h('button', { type: 'button', 'data-key': `tile-${first.id}` }, [top, label, foot]);
  el.addEventListener('click', () => onPress(tile));

  return {
    el,
    update(next) {
      tile = next;
      const key = JSON.stringify([next.icon, next.label, next.cost, next.effects, next.state, next.note, next.hint]);
      if (key === shown) return;
      shown = key;
      const ready = next.state === 'ready';
      el.className = `tile is-${next.state}`;
      el.title = next.hint;
      el.setAttribute('aria-label', spokenName(next));
      icon.replaceChildren(createIcon(next.icon));
      top.replaceChildren(icon, ...(next.state === 'active' ? [h('span', { className: 'tile-mark', text: '✓ var' })] : ready && next.cost ? [createChip(next.cost)] : []));
      label.textContent = next.label;
      const blocked = next.state === 'refused' || next.state === 'locked';
      foot.replaceChildren(
        ...(next.note ? [h('span', { className: 'tile-note' }, [...(blocked ? [createIcon('lock')] : []), next.note])] : []),
        ...(ready ? next.effects.slice(0, MAX_EFFECTS).map(createChip) : []),
      );
    },
  };
}

/** İki sütunlu karo ızgarası. Aynı kimlikli karonun düğümü korunur. */
export function createTileGrid<C = TileCommand>(o: { onPress(tile: Tile<C>): void }): { el: HTMLElement; update(tiles: Tile<C>[]): void } {
  const el = h('div', { className: 'tiles' });
  let views = new Map<string, ReturnType<typeof createTile<C>>>();
  return {
    el,
    update(tiles) {
      const next: typeof views = new Map();
      for (const t of tiles) {
        const view = views.get(t.id) ?? createTile(t, o.onPress);
        view.update(t);
        next.set(t.id, view);
      }
      const focused = document.activeElement;
      const lost = focused !== null && el.contains(focused);
      views = next;
      syncChildren(el, [...views.values()].map((v) => v.el));
      if (lost && !el.contains(focused)) el.querySelector('button')?.focus(); // basılan karo gittiyse odak ızgarada kalır
    },
  };
}
