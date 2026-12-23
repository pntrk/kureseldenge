import { moveTitle, sinceChips } from '../game/journal';
import type { IconId } from '../game/indicators';
import type { GameState } from '../sim/types';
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
  let shown = '';
  return {
    el,
    update(state) {
      const rows = (state.moves ?? []).map((m) => ({ m, title: moveTitle(state, m), chips: sinceChips(state, m), alive: m.target !== undefined && m.target in state.countries }));
      const key = JSON.stringify(rows);
      if (key === shown) return;
      shown = key;
      empty.hidden = rows.length > 0;
      list.replaceChildren(
        ...rows.map(({ m, title, chips, alive }) => {
          const icon: IconId = m.icon in ICONS ? (m.icon as IconId) : 'later';
          const days = state.day - m.day;
          const name = h(alive ? 'button' : 'span', { className: 'journal-name', ...(alive ? { type: 'button', title: 'Haritada göster' } : {}) }, [...(m.target ? [createCountryFlag(m.target, { size: 'sm' })] : []), title]);
          if (alive) name.addEventListener('click', () => o.onSelectCountry(m.target!));
          return h('li', {}, [
            h('span', { className: 'journal-icon' }, [createIcon(icon)]),
            h('div', {}, [
              h('div', { className: 'journal-head' }, [name, h('small', { text: `${formatDate(m.day)} · ${days === 0 ? 'bugün' : `${days} gün önce`}` })]),
              h('div', { className: 'journal-chips' }, chips.length > 0 ? chips.map(createChip) : [h('small', { text: 'Henüz belirgin bir değişiklik yok' })]),
            ]),
          ]);
        }),
      );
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
