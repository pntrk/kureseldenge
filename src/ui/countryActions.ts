import { outcomeOf, type Outcome } from '../game/outcome';
import { allTiles, findTile, mainTiles, opensWindow, type GroupId, type StateTileCommand, type Tile, type TileCommand, type TileGroup } from '../game/tiles';
import { isAtWar } from '../sim/military/war';
import type { GameState } from '../sim/types';
import { h, syncChildren } from './dom';
import { createCountryFlag } from './emblems';
import { createChip } from './gauges';
import { createIcon } from './icons';
import { createPressGuard } from './pressGuard';
import { reasonItems } from './reasons';
import { createTileGrid } from './tiles';

type View = 'main' | 'all' | 'reasons' | 'confirm';

const CONFIRM_LABELS: Record<StateTileCommand['kind'], string> = {
  treaty: 'Teklif et',
  cancelTreaty: 'İptal et',
  envoy: 'Elçi gönder',
  recallEnvoy: 'Geri çağır',
  guarantee: 'Garanti ver',
  revokeGuarantee: 'Garantiyi kaldır',
  sanction: 'Yaptırım uygula',
  liftSanction: 'Yaptırımı kaldır',
  aid: 'Yardım gönder',
  techTransfer: 'Teknolojiyi al',
  note: 'Nota ver',
  war: 'Savaş ilan et',
  blockade: 'Abluka kur',
  liftBlockade: 'Ablukayı kaldır',
  buyArms: 'Satın al',
  sellArms: 'Sat',
  inviteBloc: 'Davet et',
  ultimatum: 'Ültimatom ver',
};
const HARSH: ReadonlySet<TileCommand['kind']> = new Set(['war', 'sanction', 'ultimatum', 'cancelTreaty', 'revokeGuarantee', 'blockade', 'note']);

/** Ülke sırası. `named`: adlar bayrakların yanında yazar (telefonda ipucu yoktur). */
function countries(state: GameState, title: string, ids: readonly string[], total: number, named: boolean): HTMLElement[] {
  if (ids.length === 0) return [];
  const names = ids.map((id) => state.countries[id]?.name ?? id);
  return [
    h('div', { className: `outcome-countries${named ? ' neg' : ''}` }, [
      h('span', { text: title }),
      h('span', { className: 'outcome-flags', ...(named ? {} : { role: 'img' }), 'aria-label': `${names.join(', ')}${total > ids.length ? ` ve ${total - ids.length} ülke` : ''}` }, [
        ...ids.map((id, i) => h('span', { title: names[i] }, [createCountryFlag(id, { size: 'sm' }), ...(named ? [names[i]] : [])])),
        ...(total > ids.length ? [h('small', { text: `+${total - ids.length}` })] : []),
      ]),
    ]),
  ];
}

function outcomeBody(state: GameState, o: Outcome): HTMLElement[] {
  const side = (title: string, chips: Outcome['gains']) =>
    h('div', { className: 'outcome-side' }, [h('h4', { text: title }), ...(chips.length > 0 ? chips.map(createChip) : [h('span', { className: 'hint', text: 'Yok' })])]);
  return [
    h('div', { className: 'outcome-sides' }, [side(o.headings[0], o.gains), side(o.headings[1], o.losses)]),
    ...countries(state, 'Savaşa girer', o.enemies, o.enemies.length, true),
    ...countries(state, 'Tepki verir', o.angry.map((a) => a.id), o.angryTotal, false),
    ...(o.dropped.length > 0 ? [h('p', { className: 'outcome-dropped', text: `Bozulur: ${o.dropped.join(', ')}` })] : []),
    ...(o.notes.length > 0 ? [h('ul', { className: 'outcome-notes' }, o.notes.map((text) => h('li', { text })))] : []),
  ];
}

/**
 * Ülke kartının eylem alanı: ana karolar, bütün eylemler, nedenler ve onay özeti.
 * `more` düğmesini kart kendi alt satırına koyar.
 */
export function createCountryActions(o: { onCommand(c: TileCommand): void; onView?(main: boolean): void; now?: () => number }): {
  el: HTMLElement;
  more: HTMLButtonElement;
  update(state: GameState, target: string): void;
  /** Alt görünümü kapatır; ana görünümdeyse `false`. */
  back(): boolean;
} {
  const now = o.now ?? (() => performance.now());
  const guard = createPressGuard(now);
  let since = -Infinity; // görünümün kendiliğinden değiştiği an
  let last: GameState | null = null;
  let target = '';
  let atWar = false;
  let view: View = 'main';
  let origin: 'main' | 'all' = 'main';
  let group: GroupId = 'economy';
  let open: Tile | null = null; // nedenleri ya da özeti açık karo

  const button = (text: string, className: string, run: () => void) => {
    const b = h('button', { className, type: 'button', text });
    b.addEventListener('click', () => guard.accept(since) && run());
    return b;
  };

  const main = createTileGrid({ onPress: press });
  const more = button('Bütün eylemler', 'btn-secondary card-more', () => show('all'));

  const tabs = h('div', { className: 'action-tabs', role: 'group', 'aria-label': 'Eylem türü' });
  const sections = h('div', { className: 'action-sections' });
  const allBack = button('Geri', 'btn-secondary', () => back());
  const all = h('div', { className: 'action-view' }, [tabs, sections, allBack]);
  let shownGroup = '';
  let grids: { el: HTMLElement; grid: ReturnType<typeof createTileGrid> }[] = [];

  const reasonsBody = h('div', { className: 'tile-reasons' });
  const reasonsBack = button('Geri', 'btn-secondary', () => back());
  const reasons = h('div', { className: 'action-view' }, [reasonsBody, reasonsBack]);

  const cancel = button('Vazgeç', 'btn-secondary', () => back());
  const confirm = button('', 'btn-primary', () => {
    const command = open?.command;
    show(origin);
    if (command) o.onCommand(command);
  });
  const confirmBody = h('div', { className: 'outcome' });
  const confirmView = h('div', { className: 'action-view' }, [confirmBody, h('div', { className: 'action-choice' }, [cancel, confirm])]);
  let shownBody = '';

  const views: Record<View, HTMLElement> = { main: main.el, all, reasons, confirm: confirmView };
  const el = h('div', { className: 'country-actions' }, Object.values(views));

  const heading = (t: Tile) => h('h3', { className: 'action-title' }, [createIcon(t.icon), t.label]);

  function press(tile: Tile): void {
    if (!guard.accept(since)) return;
    const { state, command } = tile;
    if ((state === 'ready' || state === 'active') && command) {
      if (opensWindow(command) || !tile.confirm) o.onCommand(command);
      else openTile(tile, 'confirm');
    } else openTile(tile, 'reasons');
  }

  function openTile(tile: Tile, next: 'reasons' | 'confirm'): void {
    if (view === 'main' || view === 'all') origin = view;
    open = tile;
    show(next);
  }

  /** Görünümü değiştirir; odak içerideyse yeni görünümün ilk düğmesine ya da dönülen karoya geçer. */
  function show(next: View): void {
    const focused = el.contains(document.activeElement) || document.activeElement === more;
    const from = open;
    const leaving = view;
    view = next;
    if (next === 'main' || next === 'all') open = null;
    for (const [id, node] of Object.entries(views)) node.hidden = id !== next;
    more.hidden = next !== 'main';
    o.onView?.(next === 'main');
    draw();
    if (!focused || leaving === next) return;
    const tile = from && (next === 'main' || next === 'all') ? views[next].querySelector<HTMLElement>(`[data-key="tile-${from.id}"]`) : null;
    const fallback = next === 'main' ? more : views[next].querySelector<HTMLElement>('button');
    (tile ?? fallback)?.focus({ preventScroll: true });
    (tile ?? el).scrollIntoView?.({ block: 'nearest' });
  }

  function back(): boolean {
    if (view === 'main') return false;
    show(view === 'all' ? 'main' : origin);
    return true;
  }

  function drawAll(groups: TileGroup[]): void {
    if (tabs.childElementCount !== groups.length) {
      tabs.replaceChildren(
        ...groups.map((g) => {
          const b = h('button', { type: 'button', className: 'action-tab', 'data-key': `group-${g.id}`, text: g.label });
          b.addEventListener('click', () => {
            group = g.id;
            draw();
          });
          return b;
        }),
      );
    }
    groups.forEach((g, i) => tabs.children[i].setAttribute('aria-pressed', String(g.id === group)));
    const current = groups.find((g) => g.id === group);
    if (!current) return;
    if (shownGroup !== group) {
      shownGroup = group;
      grids = current.sections.map((s) => {
        const grid = createTileGrid({ onPress: press });
        return { grid, el: h('section', { className: 'tile-section', ...(s.title ? { 'aria-label': s.title } : {}) }, [...(s.title ? [h('h4', { text: s.title })] : []), grid.el]) };
      });
      syncChildren(sections, grids.map((x) => x.el));
    }
    current.sections.forEach((s, i) => grids[i].grid.update(s.tiles));
  }

  function draw(): void {
    if (!last) return;
    if (view === 'main') main.update(mainTiles(last, target));
    else if (view === 'all') drawAll(allTiles(last, target));
    else if (open && view === 'reasons') {
      const key = JSON.stringify(['reasons', target, open]);
      if (key === shownBody) return;
      shownBody = key;
      reasonsBody.replaceChildren(heading(open), h('p', { className: 'tile-hint', text: open.hint }), ...(open.reasons.length > 0 ? [h('ul', { className: 'clean-list' }, reasonItems(open.reasons))] : []));
    } else if (open?.command && !opensWindow(open.command)) {
      const { command } = open;
      confirm.textContent = CONFIRM_LABELS[command.kind];
      confirm.className = HARSH.has(command.kind) ? 'btn-danger' : 'btn-primary';
      const outcome = outcomeOf(last, command);
      const key = JSON.stringify(['confirm', target, open.label, outcome]);
      if (key === shownBody) return;
      shownBody = key;
      confirmBody.replaceChildren(heading(open), ...outcomeBody(last, outcome));
    }
  }

  /** Oyun ilerlerken açık karonun durumu değişmiş olabilir: eski duruma göre onay alınmaz. */
  function followTile(state: GameState): View {
    if (view !== 'reasons' && view !== 'confirm') return view;
    const fresh = findTile(state, target, open!.id);
    if (!fresh) return origin;
    const same = fresh.state === open!.state;
    open = fresh;
    if (same) return view;
    return fresh.state === 'locked' || fresh.state === 'refused' ? 'reasons' : origin;
  }

  for (const [id, node] of Object.entries(views)) node.hidden = id !== view;
  return {
    el,
    more,
    back,
    update(state, id) {
      const war = Boolean(state.playerId) && isAtWar(state, state.playerId!, id);
      const moved = id !== target;
      const turned = !moved && war !== atWar;
      const known = last !== null;
      last = state;
      target = id;
      atWar = war;
      const own = id === state.playerId;
      el.hidden = own;
      const next = moved || turned ? 'main' : followTile(state);
      if (known && (moved || turned || next !== view)) since = now(); // seçim ilhakla da değişir: elin altındaki karo artık başka iştir
      if (next !== view || turned) {
        show(next);
      } else draw();
      more.hidden = own || view !== 'main';
    },
  };
}
