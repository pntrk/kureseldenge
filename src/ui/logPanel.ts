import type { LogEntry } from '../sim/types';
import { h, syncChildren } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate } from './format';
import { createLogCategoryIcon, type LogCategoryKind } from './visualAssets';

export type LogFilter = 'all' | LogCategoryKind;

const FILTERS: { id: LogFilter; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'war', label: 'Savaş' },
  { id: 'diplomacy', label: 'Diplomasi' },
  { id: 'economy', label: 'Ekonomi' },
  { id: 'events', label: 'Olaylar' },
];

function classifyEntry(text: string): LogCategoryKind {
  const lower = text.toLocaleLowerCase('tr');
  if (/ kesintisi: | stoğu tükendi: |kısıtla/.test(lower)) return 'economy'; // tedarik kaydı: metindeki "savaş" ve "yaptırım" yalnız nedendir
  if (/savaş|ilhak|barış|cephe|asker|sınırda|darbe|ültimatom/.test(lower)) return 'war';
  if (/anlaşma|pakt|ittifak|yaptırım|yardım|yakınlaşma|teklifi|reddedildi|elçi|garanti|blok|nota/.test(lower)) return 'diplomacy';
  if (/hazine|borç|istikrar|ekonomik|patlama|kaynak|teknoloji|büyüme|enerji|ticaret|gümrük/.test(lower)) return 'economy';
  return 'events';
}

const CAT_LABELS: Record<LogCategoryKind, string> = {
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
    const b = h('button', { className: 'seg-btn log-filter-btn', text: f.label });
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
      h('h2', { text: 'Küresel Haber ve Olay Akışı' }),
      h('div', { className: 'seg-group', role: 'tablist', 'aria-label': 'Günlük filtresi' }, filterBtns.map((b) => b.el)),
    ]),
    collapseBtn,
  ]);

  const el = h('section', { className: 'log-panel' }, [header, list]);

  /** Kaydın türü ve satırı; günlük her gün uzar ama eski satırlar yeniden kurulmaz. */
  const views = new WeakMap<LogEntry, { cat: LogCategoryKind; row(): HTMLElement }>();
  function viewOf(entry: LogEntry): { cat: LogCategoryKind; row(): HTMLElement } {
    let view = views.get(entry);
    if (!view) {
      const cat = classifyEntry(entry.text);
      let row: HTMLElement | null = null;
      view = { cat, row: () => (row ??= createRow(entry, cat)) };
      views.set(entry, view);
    }
    return view;
  }

  function createRow(e: LogEntry, cat: LogCategoryKind): HTMLElement {
    const isUrgent = cat === 'war' || /kriz|darbe|ültimatom|yaptırım| kesintisi: | stoğu tükendi: /.test(e.text.toLocaleLowerCase('tr'));
    const flagNode = e.countryId ? createCountryFlag(e.countryId, { size: 'sm' }) : null;
    const li = h('li', { className: `log-row log-cat-${cat}${isUrgent ? ' is-urgent' : ''}` }, [
      h('span', { className: 'log-date mono', text: formatDate(e.day) }),
      h('span', { className: 'log-cat-wrap' }, [
        createLogCategoryIcon(cat),
        h('span', { className: 'log-cat', text: CAT_LABELS[cat] }),
      ]),
      ...(flagNode ? [h('span', { className: 'log-flag-wrap' }, [flagNode])] : []),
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
  }

  function renderList(): void {
    const counts: Record<LogFilter, number> = { all: lastLog.length, war: 0, diplomacy: 0, economy: 0, events: 0 };
    const classified = [...lastLog].reverse().map(viewOf);
    for (const { cat } of classified) counts[cat] += 1;

    for (const b of filterBtns) {
      b.el.classList.toggle('active', b.id === filter);
      if (counts[b.id] > 0) b.el.setAttribute('data-count', String(counts[b.id]));
      else b.el.removeAttribute('data-count');
    }

    const items = classified.filter((x) => filter === 'all' || x.cat === filter);
    if (items.length === 0) {
      list.replaceChildren(
        h('li', { className: 'log-empty', text: filter === 'all' ? 'Henüz kaydedilen bir olay yok.' : 'Bu kategoride olay yok.' }),
      );
      return;
    }
    syncChildren(list, items.map((x) => x.row()));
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
