import type { LogEntry } from '../sim/types';
import { h } from './dom';
import { formatDate } from './format';

export type LogFilter = 'all' | 'war' | 'diplomacy' | 'economy' | 'events';

const FILTERS: { id: LogFilter; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'war', label: 'Savaş' },
  { id: 'diplomacy', label: 'Diplomasi' },
  { id: 'economy', label: 'Ekonomi' },
  { id: 'events', label: 'Olaylar' },
];

function classifyEntry(text: string): Exclude<LogFilter, 'all'> {
  const lower = text.toLocaleLowerCase('tr');
  if (/savaş|ilhak|barış|cephe|asker|sınırda|darbe/.test(lower)) return 'war';
  if (/anlaşma|pakt|ittifak|yaptırım|yardım|yakınlaşma|teklifi|reddedildi/.test(lower)) return 'diplomacy';
  if (/hazine|borç|istikrar|ekonomik|patlama|kaynak|teknoloji|büyüme/.test(lower)) return 'economy';
  return 'events';
}

const CAT_LABELS: Record<Exclude<LogFilter, 'all'>, string> = {
  war: 'Savaş',
  diplomacy: 'Diplomasi',
  economy: 'Ekonomi',
  events: 'Olay',
};

export function createLogPanel(handlers: {
  onSelectCountry(id: string): void;
  onToggleCollapse(collapsed: boolean): void;
}): {
  el: HTMLElement;
  update(log: LogEntry[]): void;
} {
  let filter: LogFilter = 'all';
  let collapsed = false;
  let lastLog: LogEntry[] = [];

  const list = h('ul', { className: 'log-list' });
  const filterBtns = FILTERS.map((f) => {
    const b = h('button', { className: 'seg-btn', text: f.label });
    b.addEventListener('click', () => {
      filter = f.id;
      if (collapsed) {
        collapsed = false;
        collapseBtn.textContent = 'Daralt';
        handlers.onToggleCollapse(false);
      }
      renderList();
    });
    return { id: f.id, el: b };
  });

  const collapseBtn = h('button', { className: 'btn-subtle btn-xs', text: 'Daralt', title: 'Olay günlüğünü daralt/genişlet' });
  collapseBtn.addEventListener('click', () => {
    collapsed = !collapsed;
    collapseBtn.textContent = collapsed ? 'Genişlet' : 'Daralt';
    handlers.onToggleCollapse(collapsed);
  });

  const header = h('div', { className: 'log-header' }, [
    h('div', { className: 'log-header-left' }, [
      h('h2', { text: 'Olay Günlüğü' }),
      h('div', { className: 'seg-group', role: 'tablist', 'aria-label': 'Günlük filtresi' }, filterBtns.map((b) => b.el)),
    ]),
    collapseBtn,
  ]);

  const el = h('section', { className: 'log-panel' }, [header, list]);

  function renderList(): void {
    for (const b of filterBtns) b.el.classList.toggle('active', b.id === filter);
    const items = [...lastLog].reverse().filter((e) => filter === 'all' || classifyEntry(e.text) === filter);
    if (items.length === 0) {
      list.replaceChildren(h('li', { className: 'log-empty', text: filter === 'all' ? 'Henüz kaydedilen bir olay yok.' : 'Bu kategoride olay yok.' }));
      return;
    }
    list.replaceChildren(
      ...items.map((e) => {
        const cat = classifyEntry(e.text);
        const li = h('li', { className: `log-row log-cat-${cat}` }, [
          h('span', { className: 'log-date mono', text: formatDate(e.day) }),
          h('span', { className: 'log-cat', text: CAT_LABELS[cat] }),
          h('span', { className: 'log-text', text: e.text }),
        ]);
        li.tabIndex = 0;
        li.title = 'Haritada ilgili ülkeye odaklan';
        li.addEventListener('click', () => handlers.onSelectCountry(e.countryId));
        li.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            handlers.onSelectCountry(e.countryId);
          }
        });
        return li;
      }),
    );
  }

  let renderedRef: LogEntry[] | null = null;

  renderList();

  return {
    el,
    update(log) {
      if (log === renderedRef) return;
      renderedRef = log;
      lastLog = log;
      renderList();
    },
  };
}
