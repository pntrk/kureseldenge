import type { Chip, Tone } from '../game/indicators';
import { outcomeOf } from '../game/outcome';
import { blockadeTiles, closeTargets, playerStraits, straitOutcome, straitTiles, type PickTarget, type StraitCommand } from '../game/straitTiles';
import type { StateTileCommand } from '../game/tiles';
import { GOODS } from '../sim/trade/goods';
import { CREDIBILITY_ON_NAMED, RELATION_ON_NAMED } from '../sim/trade/straits';
import type { StraitRow, StraitStatus } from '../sim/trade/view';
import type { GameState, StraitId } from '../sim/types';
import { h, syncChildren } from './dom';
import { createCountryFlag } from './emblems';
import { formatShare } from './format';
import { createChip } from './gauges';
import { createIcon } from './icons';
import { createPressGuard } from './pressGuard';
import { createTileFlow, reveal } from './tileFlow';
import { createViews } from './views';

export interface StraitHandlers {
  onStrait(c: StraitCommand): void;
  onTile(c: StateTileCommand): void;
}

const SIGNS: Record<StraitStatus, string> = { open: '✓', limited: '◐', closed: '✕', forced: '⚓' };
const MIN_SHOWN_NEED = 0.005;

const toneOf = (row: StraitRow): Tone => (row.against ? 'bad' : row.status === 'open' ? 'good' : 'mid');
/** İlk açılışta bakılacak geçit: sana kapalı olan, yoksa denetlediğin. */
const firstChoice = (rows: StraitRow[]): StraitId | null => (rows.find((r) => r.against) ?? rows.find((r) => r.mine))?.strait ?? null;

/** Geçit hattı: yedi ışık, seçilen geçidin karoları ve savaştaysan ablukalar. */
export function createStraitPane(o: StraitHandlers & { onVisit(id: string): void; now?: () => number }): {
  el: HTMLElement;
  update(state: GameState): void;
  /** Açık özeti ya da ülke listesini kapatır. */
  back(): boolean;
} {
  const now = o.now ?? (() => performance.now());
  const guard = createPressGuard(now);
  let since = -Infinity; // ülke listesinin açıldığı ya da sırasının değiştiği an
  let last: GameState | null = null;
  let selected: StraitId | null | undefined; // undefined: henüz seçilmedi

  const line = h('div', { className: 'strait-line', role: 'group', 'aria-label': 'Geçitler' });
  const lights = new Map<StraitId, { el: HTMLButtonElement; update(row: StraitRow): void }>();
  const createLight = (strait: StraitId) => {
    const sign = h('span', { className: 'strait-sign', 'aria-hidden': 'true' });
    const name = h('small');
    const el = h('button', { type: 'button' }, [sign, name]);
    const key = createIcon('lock', 'strait-key');
    el.addEventListener('click', () => {
      selected = strait;
      flow.reset();
      views.show('actions');
      draw();
    });
    return {
      el,
      update(row: StraitRow) {
        if (sign.textContent !== SIGNS[row.status]) sign.textContent = SIGNS[row.status];
        if (name.textContent !== row.name) name.textContent = row.name;
        if (row.mine !== key.isConnected) row.mine ? el.append(key) : key.remove();
        el.className = `strait-light tone-${toneOf(row)}`;
        el.setAttribute('aria-pressed', String(row.strait === selected));
        const label = `${row.name}: ${row.note}${row.mine ? ', sen denetliyorsun' : ''}`;
        if (el.title !== label) {
          el.title = label;
          el.setAttribute('aria-label', label);
        }
      },
    };
  };

  const title = h('strong');
  const owners = h('span', { className: 'strait-owners' });
  const need = h('span', { className: 'hint' });
  const note = h('p', { className: 'strait-note' });
  const idle = h('p', { className: 'hint', text: 'Yapılacak iş yok' });
  let shownOwners = '';
  const flow = createTileFlow<StraitCommand | PickTarget>({
    outcome: (s, c) => straitOutcome(s, c as StraitCommand),
    confirmLabel: (t) => t.label,
    onCommand(c) {
      if (c.kind !== 'pickTarget') return o.onStrait(c);
      const row = last && playerStraits(last).find((r) => r.strait === c.strait);
      if (!last || !row) return;
      drawTargets(last, row);
      since = now();
      views.show('targets');
      reveal(targets);
    },
    now: o.now,
  });

  const signed = (icon: Chip['icon'], n: number): Chip => ({ icon, text: `−${-n}`, tone: 'bad' });
  const list = h('div', { className: 'strait-targets' });
  const back = h('button', { className: 'btn-secondary', type: 'button', text: 'Geri' });
  back.addEventListener('click', () => {
    views.back();
    flow.settle();
  });
  const targets = h('div', { className: 'action-view' }, [
    h('p', { className: 'strait-price' }, ['Barışta bedeli', createChip(signed('relation', RELATION_ON_NAMED)), createChip(signed('credibility', CREDIBILITY_ON_NAMED))]),
    list,
    back,
  ]);
  let options = new Map<string, { el: HTMLElement; note: HTMLElement }>();
  const createOption = (id: string, name: string) => {
    const small = h('small');
    const el = h('button', { className: 'strait-target', type: 'button' }, [createCountryFlag(id, { size: 'sm' }), h('strong', { text: name }), small]);
    el.addEventListener('click', () => {
      if (!selected || !guard.accept(since)) return;
      views.show('actions');
      flow.settle();
      o.onStrait({ kind: 'closeStrait', strait: selected, target: id });
    });
    return { el, note: small };
  };
  const drawTargets = (state: GameState, row: StraitRow) => {
    const next: typeof options = new Map();
    for (const t of closeTargets(state, row)) {
      const option = options.get(t.id) ?? createOption(t.id, t.name);
      if (option.note.textContent !== t.note) option.note.textContent = t.note;
      next.set(t.id, option);
    }
    if (options.size > 0 && [...next.keys()].join() !== [...options.keys()].join()) since = now();
    options = next;
    syncChildren(list, [...next.values()].map((x) => x.el));
  };

  const views = createViews({ actions: h('div', {}, [flow.el, idle]), targets }, 'actions');
  const panel = h('div', { className: 'strait-panel' }, [h('div', { className: 'strait-head' }, [title, owners, need]), note, views.el]);

  const blockade = createTileFlow<StateTileCommand>({ outcome: outcomeOf, confirmLabel: (t) => (t.command?.kind === 'liftBlockade' ? 'Ablukayı kaldır' : 'Abluka kur'), onCommand: (c) => o.onTile(c), now: o.now });
  const blockades = h('section', { className: 'blockades', 'aria-label': 'Abluka' }, [h('h3', { text: 'Abluka' }), blockade.el]);

  const el = h('section', { className: 'straits', 'aria-label': 'Geçitler ve abluka' }, [line, panel, blockades]);

  function draw(): void {
    if (!last) return;
    const rows = playerStraits(last);
    if (selected === undefined && rows.length > 0) selected = firstChoice(rows);
    for (const row of rows) {
      let light = lights.get(row.strait);
      if (!light) {
        lights.set(row.strait, (light = createLight(row.strait)));
        line.append(light.el);
      }
      light.update(row);
    }
    const row = rows.find((r) => r.strait === selected);
    panel.hidden = !row;
    if (row) {
      title.textContent = row.name;
      const key = JSON.stringify(row.controllers);
      if (key !== shownOwners) {
        shownOwners = key;
        owners.replaceChildren(
          ...row.controllers.map((c) => {
            const b = h('button', { className: 'strait-owner', type: 'button', title: `Denetleyen: ${c.name}`, 'aria-label': `Denetleyen: ${c.name}` }, [createCountryFlag(c.id, { size: 'sm' })]);
            b.addEventListener('click', () => o.onVisit(c.id));
            return b;
          }),
        );
      }
      need.textContent = row.good && row.need >= MIN_SHOWN_NEED ? `ihtiyacının ${formatShare(row.need)} kadarı (${GOODS[row.good].label.toLocaleLowerCase('tr')})` : 'senin için önemsiz';
      note.textContent = `${SIGNS[row.status]} ${row.note}`;
      note.className = `strait-note tone-${toneOf(row)}`;
      const tiles = straitTiles(last, row.strait, row);
      flow.update(last, tiles);
      idle.hidden = tiles.length > 0;
      if (views.current === 'targets') {
        if (tiles.find((t) => t.id === 'closeOne')?.state === 'ready') drawTargets(last, row);
        else views.show('actions'); // geçit artık adıyla kapatılamaz
      } else options = new Map();
    }
    const tiles = blockadeTiles(last);
    blockades.hidden = tiles.length === 0;
    blockade.update(last, tiles);
  }

  return {
    el,
    back: () => (views.current === 'targets' ? views.back() : flow.back() || blockade.back()),
    update(state) {
      last = state;
      draw();
    },
  };
}
