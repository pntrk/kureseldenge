import { outcomeOf } from '../game/outcome';
import { ambitionLine } from '../game/ambitions';
import { allTiles, ambitionTiles, findTile, mainTiles, opensWindow, type GroupId, type StateTileCommand, type Tile, type TileCommand, type TileGroup } from '../game/tiles';
import { isAtWar } from '../sim/military/war';
import type { GameState } from '../sim/types';
import { ambitionHead, createAmbitionRow } from './ambitionRow';
import { h, syncChildren } from './dom';
import { createIcon } from './icons';
import { outcomeBody } from './outcomeView';
import { createPressGuard } from './pressGuard';
import { reasonItems } from './reasons';
import { createTileGrid } from './tiles';

type View = 'main' | 'all' | 'ambition' | 'reasons' | 'confirm';
type Origin = Exclude<View, 'reasons' | 'confirm'>;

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
  lend: 'Kredi ver',
  askLoan: 'Kredi iste',
  venture: 'Tesisi kur',
  techTransfer: 'Teknolojiyi al',
  note: 'Nota ver',
  war: 'Savaş ilan et',
  probe: 'Niyetini öğren',
  expose: 'İfşa et',
  back: 'Destekle',
  blockade: 'Abluka kur',
  liftBlockade: 'Ablukayı kaldır',
  buyArms: 'Satın al',
  sellArms: 'Sat',
  license: 'Lisansı al',
  inviteBloc: 'Davet et',
  ultimatum: 'Ültimatom ver',
  strikeSite: 'Baskın yap',
};
const HARSH: ReadonlySet<TileCommand['kind']> = new Set(['war', 'sanction', 'ultimatum', 'cancelTreaty', 'revokeGuarantee', 'blockade', 'note', 'expose', 'strikeSite']);

/**
 * Ülke kartının eylem alanı: ana karolar, bütün eylemler, nedenler ve onay özeti.
 * `more` düğmesini kart kendi alt satırına koyar.
 */
export function createCountryActions(o: { onCommand(c: TileCommand): void; onView?(main: boolean): void; now?: () => number }): {
  el: HTMLElement;
  more: HTMLButtonElement;
  /** Niyet satırı; kart ilişki göstergesinin altına koyar. */
  row: HTMLButtonElement;
  /** Seçili ülkenin niyet görünümünü açar; niyeti yoksa bir şey yapmaz. */
  openAmbition(): void;
  /** Karoyu kimliğiyle açar: yapılabiliyorsa özeti, yapılamıyorsa nedenleri. */
  openAct(id: string): void;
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
  let origin: Origin = 'main';
  let group: GroupId = 'economy';
  let open: Tile | null = null; // nedenleri ya da özeti açık karo

  const button = (text: string, className: string, run: () => void) => {
    const b = h('button', { className, type: 'button', text });
    b.addEventListener('click', () => guard.accept(since) && run());
    return b;
  };

  const main = createTileGrid({ onPress: press });
  const more = button('Bütün eylemler', 'btn-secondary card-more', () => show('all'));

  const row = createAmbitionRow(() => guard.accept(since) && show('ambition'));
  const ambitionBody = h('div', { className: 'ambition-head' });
  const ambitionGrid = createTileGrid({ onPress: press });
  const ambition = h('div', { className: 'action-view ambition-view' }, [ambitionBody, ambitionGrid.el, button('Geri', 'btn-secondary', () => back())]);
  let shownAmbition = '';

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

  const views: Record<View, HTMLElement> = { main: main.el, all, ambition, reasons, confirm: confirmView };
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
    if (view !== 'reasons' && view !== 'confirm') origin = view;
    open = tile;
    show(next);
  }

  /** Görünümü değiştirir; odak içerideyse yeni görünümün ilk düğmesine ya da dönülen karoya geçer. */
  function show(next: View): void {
    const focused = el.contains(document.activeElement) || document.activeElement === more || document.activeElement === row.el;
    const from = open;
    const leaving = view;
    view = next;
    const home = next !== 'reasons' && next !== 'confirm';
    if (home) open = null;
    for (const [id, node] of Object.entries(views)) node.hidden = id !== next;
    more.hidden = next !== 'main';
    drawRow();
    o.onView?.(next === 'main');
    draw();
    if (!focused || leaving === next) return;
    const tile = from && home ? views[next].querySelector<HTMLElement>(`[data-key="tile-${from.id}"]`) : null;
    const fallback = next === 'main' ? (leaving === 'ambition' && !row.el.hidden ? row.el : more) : views[next].querySelector<HTMLElement>('button');
    (tile ?? fallback)?.focus({ preventScroll: true });
    (tile ?? el).scrollIntoView?.({ block: 'nearest' });
  }

  function back(): boolean {
    if (view === 'main') return false;
    show(view === 'all' || view === 'ambition' ? 'main' : origin);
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

  const lineOf = () => (last ? ambitionLine(last, target) : null);

  function drawRow(): void {
    if (!last) return;
    row.update(last, view === 'main' ? lineOf() : null);
  }

  function drawAmbition(): void {
    const line = lineOf();
    if (!line) return;
    const key = JSON.stringify([target, line]);
    if (key !== shownAmbition) {
      shownAmbition = key;
      ambitionBody.replaceChildren(...ambitionHead(last!, line));
    }
    ambitionGrid.update(ambitionTiles(last!, target));
  }

  function draw(): void {
    if (!last) return;
    if (view === 'main') main.update(mainTiles(last, target));
    else if (view === 'all') drawAll(allTiles(last, target));
    else if (view === 'ambition') drawAmbition();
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
    const base = origin === 'ambition' && !ambitionLine(state, target) ? 'main' : origin; // hedef bu arada bitmiş olabilir
    if (view === 'ambition') return ambitionLine(state, target) ? view : 'main';
    if (view !== 'reasons' && view !== 'confirm') return view;
    const fresh = findTile(state, target, open!.id);
    if (!fresh) return base;
    const same = fresh.state === open!.state;
    open = fresh;
    if (same) return view;
    return fresh.state === 'locked' || fresh.state === 'refused' ? 'reasons' : base;
  }

  for (const [id, node] of Object.entries(views)) node.hidden = id !== view;
  return {
    el,
    more,
    row: row.el,
    back,
    openAct(id) {
      const tile = last && findTile(last, target, id);
      if (!tile) return;
      const { state, command } = tile;
      const go = (state === 'ready' || state === 'active') && command !== null;
      if (go && opensWindow(command)) return o.onCommand(command);
      if (view === 'reasons' || view === 'confirm') show('main');
      since = now(); // aramadaki ikinci basış özeti onaylamasın
      openTile(tile, go ? 'confirm' : 'reasons');
    },
    openAmbition() {
      if (view !== 'ambition' && lineOf()) show('ambition');
    },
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
      drawRow();
      more.hidden = own || view !== 'main';
    },
  };
}
