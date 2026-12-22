import type { Outcome } from '../game/outcome';
import type { Tile } from '../game/tiles';
import type { GameState } from '../sim/types';
import { h } from './dom';
import { createIcon } from './icons';
import { outcomeBody } from './outcomeView';
import { createPressGuard } from './pressGuard';
import { reasonItems } from './reasons';
import { createTileGrid } from './tiles';
import { createViews } from './views';

/** Basınca açılan görünümü kayan pencerede görünür yere getirir. */
export const reveal = (el: HTMLElement): void => el.scrollIntoView?.({ block: 'nearest' });

/** Karo ızgarası, kilidin nedeni ve onay özeti. Açık görünüm her yenilemede bugünkü karoyu izler: eski duruma göre onay alınmaz. */
export function createTileFlow<C>(o: {
  outcome(state: GameState, c: C): Outcome;
  confirmLabel(t: Tile<C>): string;
  onCommand(c: C): void;
  now?: () => number;
}): {
  el: HTMLElement;
  update(state: GameState, tiles: Tile<C>[]): void;
  /** Alt görünümü kapatır; karolar görünüyorsa `false`. */
  back(): boolean;
  reset(): void;
  /** Karolar az önce başka bir görünümün yerine geldi: çift tıklamanın ikincisi onlara basmasın. */
  settle(): void;
} {
  const now = o.now ?? (() => performance.now());
  const guard = createPressGuard(now);
  let since = -Infinity; // karoların kendiliğinden değiştiği an
  let last: GameState | null = null;
  let open: Tile<C> | null = null;
  let shownTiles: string | null = null;
  let shownBody = '';

  const button = (text: string, className: string, run: () => void) => {
    const b = h('button', { className, type: 'button', text });
    b.addEventListener('click', () => guard.accept(since) && run());
    return b;
  };
  const grid = createTileGrid<C>({
    onPress(t) {
      if (!guard.accept(since)) return;
      const go = t.command !== null && (t.state === 'ready' || t.state === 'active');
      if (go && !t.confirm) return o.onCommand(t.command!);
      open = t;
      draw(go ? 'confirm' : 'reasons');
      views.show(go ? 'confirm' : 'reasons');
      reveal(go ? confirmView : reasons);
    },
  });
  const reasonsBody = h('div', { className: 'tile-reasons' });
  const reasons = h('div', { className: 'action-view' }, [reasonsBody, button('Geri', 'btn-secondary', () => views.back())]);
  const confirmBody = h('div', { className: 'outcome' });
  const confirm = button('', 'btn-danger', () => {
    const command = open?.command;
    views.show('main');
    if (command) o.onCommand(command);
  });
  const confirmView = h('div', { className: 'action-view' }, [confirmBody, h('div', { className: 'action-choice' }, [button('Vazgeç', 'btn-secondary', () => views.back()), confirm])]);
  const views = createViews({ main: grid.el, reasons, confirm: confirmView }, 'main');

  function draw(view: 'reasons' | 'confirm'): void {
    if (!open || !last) return;
    const heading = h('h3', { className: 'action-title' }, [createIcon(open.icon), open.label]);
    if (view === 'reasons') {
      const key = JSON.stringify([view, open]);
      if (key === shownBody) return;
      shownBody = key;
      reasonsBody.replaceChildren(heading, h('p', { className: 'tile-hint', text: open.hint }), ...(open.reasons.length > 0 ? [h('ul', { className: 'clean-list' }, reasonItems(open.reasons))] : []));
      return;
    }
    const outcome = o.outcome(last, open.command!);
    confirm.textContent = o.confirmLabel(open);
    const key = JSON.stringify([view, open.id, open.label, outcome]);
    if (key === shownBody) return;
    shownBody = key;
    confirmBody.replaceChildren(heading, ...outcomeBody(last, outcome));
  }

  /** Karonun durumu değiştiyse görünüm de değişir. */
  function follow(tiles: Tile<C>[]): void {
    const { current } = views;
    if (current === 'main' || !open) return;
    const fresh = tiles.find((t) => t.id === open!.id);
    const same = fresh?.state === open.state;
    open = fresh ?? null;
    if (same) return draw(current);
    since = now();
    views.show('main');
    if (!fresh || (fresh.state !== 'locked' && fresh.state !== 'refused')) return;
    draw('reasons');
    views.show('reasons');
  }

  return {
    el: views.el,
    back: () => views.back(),
    reset: () => views.show('main'),
    settle: () => void (since = now()),
    update(state, tiles) {
      last = state;
      const key = JSON.stringify(tiles.map((t) => [t.id, t.state]));
      if (shownTiles !== null && key !== shownTiles) since = now();
      shownTiles = key;
      const focused = grid.el.contains(document.activeElement);
      grid.update(tiles);
      if (focused && !grid.el.contains(document.activeElement)) grid.el.querySelector('button')?.focus({ preventScroll: true }); // odaktaki karo kalktı
      follow(tiles);
    },
  };
}
