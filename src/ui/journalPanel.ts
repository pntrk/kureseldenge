import { moveTitle, sinceChips } from '../game/journal';
import type { IconId } from '../game/indicators';
import type { GameState, PlayerMove } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate } from './format';
import { createChip } from './gauges';
import { createIcon, ICONS } from './icons';

/** Hamle defteri: ne yaptın ve o günden beri ne değişti. */
export function createJournalPanel(o: { onSelectCountry(id: string): void }): { el: HTMLElement; update(state: GameState): void } {
  const list = h('ol', { className: 'journal-list' });
  const empty = h('p', { className: 'journal-empty', text: 'Henüz hamle yapmadın. Bir anlaşma, vergi ya da yaptırım kararı verince sonucu burada izlersin.' });
  const el = h('section', { className: 'journal-panel' }, [h('p', { className: 'journal-note', text: 'Rozetler o günden beri değişenleri gösterir; dünyadaki başka olayların payı da vardır.' }), list, empty]);
  type Row = { li: HTMLElement; age: HTMLElement; chips: HTMLElement; shown: string };
  let rows = new Map<string, Row>();

  const createRow = (m: PlayerMove, title: string, alive: boolean): Row => {
    const icon: IconId = Object.hasOwn(ICONS, m.icon) ? (m.icon as IconId) : 'later';
    const name = h(alive ? 'button' : 'span', { className: 'journal-name', ...(alive ? { type: 'button', title: 'Haritada göster' } : {}) }, [...(m.target ? [createCountryFlag(m.target, { size: 'sm' })] : []), title]);
    if (alive) name.addEventListener('click', () => o.onSelectCountry(m.target!));
    const age = h('small');
    const chips = h('div', { className: 'journal-chips' });
    return { age, chips, shown: '', li: h('li', {}, [h('span', { className: 'journal-icon' }, [createIcon(icon)]), h('div', {}, [h('div', { className: 'journal-head' }, [name, age]), chips])]) };
  };

  return {
    el,
    update(state) {
      const next = new Map<string, Row>();
      for (const m of state.moves ?? []) {
        const title = moveTitle(state, m);
        const alive = m.target !== undefined && m.target in state.countries;
        const key = JSON.stringify([m.day, m.key, m.target, m.icon, title, alive]);
        const row = rows.get(key) ?? createRow(m, title, alive);
        next.set(key, row);
        const days = state.day - m.day;
        const age = `${formatDate(m.day)} · ${days === 0 ? 'bugün' : `${days} gün önce`}`;
        if (row.age.textContent !== age) row.age.textContent = age;
        const chips = sinceChips(state, m);
        const shown = JSON.stringify(chips);
        if (shown === row.shown) continue;
        row.shown = shown;
        row.chips.replaceChildren(...(chips.length > 0 ? chips.map(createChip) : [h('small', { text: 'Henüz belirgin bir değişiklik yok' })]));
      }
      for (const [key, row] of rows) if (!next.has(key)) row.li.remove();
      // Yerinde duran satıra dokunulmaz: odak, basış ve canlandırma bozulmasın
      [...next.values()].forEach(({ li }, i) => list.children[i] !== li && list.insertBefore(li, list.children[i] ?? null));
      rows = next;
      empty.hidden = next.size > 0;
    },
  };
}

/** Haberler panelinin iki yüzü: dünyada olanlar ve oyuncunun hamleleri. */
export function createChronicle(o: { log: HTMLElement; journal: HTMLElement; onShow(view: 'log' | 'journal'): void }): { el: HTMLElement; show(view: 'log' | 'journal'): void; readonly current: 'log' | 'journal' } {
  let current: 'log' | 'journal' = 'log';
  const tabs = (['log', 'journal'] as const).map((id) => {
    const b = h('button', { className: 'chron-tab', type: 'button' }, [createIcon(id === 'log' ? 'news' : 'later'), id === 'log' ? 'Haberler' : 'Hamlelerin']);
    b.addEventListener('click', () => {
      show(id);
      o.onShow(id);
    });
    return { id, b };
  });
  const el = h('div', { className: 'chronicle' }, [h('div', { className: 'chron-tabs', role: 'group', 'aria-label': 'Görünüm' }, tabs.map((t) => t.b)), o.log, o.journal]);
  function show(view: 'log' | 'journal'): void {
    current = view;
    o.log.hidden = view !== 'log';
    o.journal.hidden = view !== 'journal';
    for (const t of tabs) t.b.setAttribute('aria-pressed', String(t.id === view));
  }
  show('log');
  return {
    el,
    show,
    get current() {
      return current;
    },
  };
}
