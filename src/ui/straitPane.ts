import { GOODS } from '../sim/trade/goods';
import { blockadeRows, closureImpact, straitRows, straitTargets, type BlockadeRow, type ClosureImpact, type StraitRow, type StraitStatus } from '../sim/trade/view';
import type { GameState, StraitId } from '../sim/types';
import { h, keepFocus } from './dom';
import { formatScore, formatShare } from './format';

export interface StraitHandlers {
  /** `target` null ise herkes için. */
  onStrait(strait: StraitId, action: 'close' | 'open' | 'force', target: string | null): void;
  onBlockade(target: string, on: boolean): void;
}

const STATUS_ICONS: Record<StraitStatus, string> = { open: '●', limited: '◐', closed: '✕', forced: '⚓' };
const MIN_SHOWN_NEED = 0.005;

function impactText(impact: ClosureImpact): string {
  const [worst] = impact.worst;
  const parts = [
    `${impact.countries} ülkeyle ilişki düşer${worst ? ` (en çok ${worst.name} −${formatScore(worst.loss)})` : ''}`,
    `itibar −${formatScore(-impact.credibility)}`,
    `tehdit +${formatScore(impact.threat)}`,
    ...(impact.price > 0 ? [`enerji fiyatı +${formatShare(impact.price)}`] : []),
    `sermaye ${impact.start}, sonra 30 günde bir ${impact.hold}`,
  ];
  return parts.join(' · ');
}

/** Ticaret penceresinin "Geçitler" sekmesi. Öğeler kalıcıdır: günlük yenileme süren tıklamayı, seçimi ve odağı bozmaz. */
export function createStraitPane(handlers: StraitHandlers, countryButton: (id: string, name: string) => HTMLElement): { el: HTMLElement; update(state: GameState, id: string): void } {
  const createRow = (strait: StraitId) => {
    const owners = h('span', { className: 'strait-owners' });
    const need = h('span', { className: 'hint' });
    const status = h('span', { className: 'trade-status' });
    const title = h('strong');
    const head = h('div', { className: 'strait-head' }, [title, owners, need, status]);

    const targets = h('ul', { className: 'clean-list strait-targets' });
    const select = h('select', { className: 'strait-select' });
    const closeOne = h('button', { className: 'btn-subtle', text: 'Bu ülkeye kapat' });
    const closeAll = h('button', { className: 'btn-danger-subtle', text: 'Herkese kapat', 'aria-expanded': 'false' });
    const openAll = h('button', { className: 'btn-subtle', text: 'Herkese aç' });
    const force = h('button', { className: 'btn-danger-subtle', text: 'Zorla aç' });
    const block = h('p', { className: 'hint strait-block' });
    const impact = h('p');
    const confirm = h('button', { className: 'btn-danger-subtle', text: 'Kapat' });
    const cancel = h('button', { className: 'btn-subtle', text: 'Vazgeç' });
    const preview = h('div', { className: 'strait-preview' }, [impact, h('div', { className: 'strait-actions' }, [confirm, cancel])]);
    const actions = h('div', { className: 'strait-actions' }, [select, closeOne, closeAll, openAll, force]);
    const el = h('li', { className: 'strait-row', 'data-strait': strait }, [head, targets, actions, block, preview]);

    let current: { state: GameState; id: string } | null = null;
    let previewing = false;
    const showPreview = (on: boolean) => {
      previewing = on;
      preview.hidden = !on;
      closeAll.setAttribute('aria-expanded', String(on));
      if (on && current) impact.textContent = impactText(closureImpact(current.state, strait, current.id));
    };
    closeOne.addEventListener('click', () => {
      if (select.value) handlers.onStrait(strait, 'close', select.value);
    });
    closeAll.addEventListener('click', () => showPreview(!previewing));
    cancel.addEventListener('click', () => {
      showPreview(false);
      closeAll.focus();
    });
    confirm.addEventListener('click', () => {
      showPreview(false);
      handlers.onStrait(strait, 'close', null);
      (openAll.hidden ? closeAll : openAll).focus();
    });
    openAll.addEventListener('click', () => handlers.onStrait(strait, 'open', null));
    force.addEventListener('click', () => handlers.onStrait(strait, 'force', null));

    let shownOwners = '';
    let shownTargets = '';
    let shownOptions = '';
    const updateTargets = (row: StraitRow) => {
      const signature = JSON.stringify(row.targets);
      targets.hidden = row.targets.length === 0;
      if (signature === shownTargets) return;
      shownTargets = signature;
      keepFocus(targets, () =>
        targets.replaceChildren(
          ...row.targets.map((t) => {
            const free = h('button', { className: 'link-inline', text: 'aç', 'aria-label': `${row.name}: ${t.name} gemilerine aç`, 'data-key': `free:${t.id}` });
            free.addEventListener('click', () => handlers.onStrait(strait, 'open', t.id));
            return h('li', { className: 'strait-target' }, [`${t.name}${t.war ? ' (savaşta)' : ''} `, free]);
          }),
        ),
      );
    };
    const updateOptions = (state: GameState, id: string, row: StraitRow) => {
      const closed = new Set(row.targets.map((t) => t.id));
      const options = straitTargets(state, strait, id).filter((t) => !closed.has(t.id));
      const signature = JSON.stringify(options.map((t) => [t.id, formatShare(t.need), t.war]));
      if (signature === shownOptions || document.activeElement === select) return; // açık listeyi kapatma
      shownOptions = signature;
      const chosen = select.value;
      select.replaceChildren(
        ...options.map((t) => h('option', { value: t.id, text: `${t.name} · ${t.war ? 'savaşta, bedelsiz' : `ihtiyacının ${formatShare(t.need)} kadarı`}` })),
      );
      if (options.some((t) => t.id === chosen)) select.value = chosen;
    };

    const update = (state: GameState, id: string, row: StraitRow) => {
      current = { state, id };
      title.textContent = row.name;
      const signature = JSON.stringify(row.controllers);
      if (signature !== shownOwners) {
        shownOwners = signature;
        keepFocus(owners, () => owners.replaceChildren(...row.controllers.flatMap((c, i) => [i > 0 ? ', ' : '', countryButton(c.id, c.name)])));
      }
      need.textContent = row.good && row.need >= MIN_SHOWN_NEED ? `ihtiyacının ${formatShare(row.need)} kadarı (${GOODS[row.good].label.toLocaleLowerCase('tr')})` : 'senin için önemsiz';
      status.textContent = `${STATUS_ICONS[row.status]} ${row.note}`;
      el.dataset.status = row.status;

      updateTargets(row);
      if (row.mine) updateOptions(state, id, row);
      const closable = row.mine && !row.shut;
      select.hidden = closeOne.hidden = !closable || (select.options.length === 0);
      closeOne.disabled = row.namedBlock !== null;
      closeAll.hidden = !closable;
      closeAll.disabled = row.closeBlock !== null;
      openAll.hidden = !row.shut && row.targets.length < 2;
      force.hidden = !row.against;
      force.disabled = row.forceBlock !== null;
      select.setAttribute('aria-label', `${row.name}: kapatılacak ülke`);
      const reason = closable ? row.closeBlock : row.against ? row.forceBlock : null;
      block.textContent = reason ?? '';
      block.hidden = reason === null;
      actions.hidden = [select, closeOne, closeAll, openAll, force].every((b) => b.hidden);
      showPreview(previewing && closable && row.closeBlock === null);
    };
    return { el, update };
  };

  const list = h('ul', { className: 'clean-list strait-list' });
  const rows = new Map<StraitId, ReturnType<typeof createRow>>();

  const createBlockade = (id: string) => {
    const text = h('span', { className: 'hint' });
    const note = h('p', { className: 'hint' });
    const action = h('button');
    let on = false;
    action.addEventListener('click', () => handlers.onBlockade(id, !on));
    const name = h('span');
    const el = h('li', { className: 'trade-dependent' }, [h('div', { className: 'trade-dependent-text' }, [name, text, note]), action]);
    const update = (row: BlockadeRow) => {
      on = row.on;
      if (!name.hasChildNodes()) name.append(countryButton(row.id, row.name));
      text.textContent = ` · donanma oranı ×${formatScore(row.ratio)}${row.against ? ' · ✕ seni ablukada tutuyor' : ''}`;
      note.textContent = row.on ? 'Abluka sürüyor: denizden ne alabilir ne satabilir.' : (row.block ?? '');
      note.hidden = note.textContent === '';
      action.className = row.on ? 'btn-subtle' : 'btn-danger-subtle';
      action.textContent = row.on ? 'Ablukayı kaldır' : 'Abluka kur';
      action.disabled = row.block !== null;
    };
    return { el, update };
  };
  const blockades = h('ul', { className: 'clean-list trade-blockades' });
  const enemies = new Map<string, ReturnType<typeof createBlockade>>();
  let shownEnemies: string | null = null;
  const updateBlockades = (found: BlockadeRow[]) => {
    const ids = found.map((r) => r.id);
    for (const id of enemies.keys()) if (!ids.includes(id)) enemies.delete(id);
    for (const row of found) {
      const item = enemies.get(row.id) ?? createBlockade(row.id);
      enemies.set(row.id, item);
      item.update(row);
    }
    const order = ids.join(' ');
    if (order === shownEnemies) return;
    shownEnemies = order;
    keepFocus(blockades, () => blockades.replaceChildren(...(ids.length > 0 ? ids.map((id) => enemies.get(id)!.el) : [h('li', { className: 'hint', text: 'Savaşta değilsin.' })])));
  };

  const el = h('div', { className: 'trade-straits' }, [
    h('p', { className: 'hint', text: 'Bir geçidi savaştaki düşmanına bedelsiz kapatırsın; barışta ilişki 25, itibar 5 puan düşer. Zorla açma, kapatanla ilişkiyi 40 puan düşürür ve geçidi 90 gün açık tutar.' }),
    list,
    h('h3', { className: 'strait-subtitle', text: 'Abluka' }),
    h('p', { className: 'hint', text: 'Savaştaki düşmanın bütün deniz ticaretini keser. Kurmak için donanman iki kat, sürdürmek için bir buçuk kat güçlü olmalı; güç ablukalar arasında bölünür.' }),
    blockades,
  ]);
  const update = (state: GameState, id: string) => {
    for (const row of straitRows(state, id)) {
      let item = rows.get(row.strait);
      if (!item) {
        item = createRow(row.strait);
        rows.set(row.strait, item);
        list.append(item.el);
      }
      item.update(state, id, row);
    }
    updateBlockades(blockadeRows(state, id));
  };
  return { el, update };
}
