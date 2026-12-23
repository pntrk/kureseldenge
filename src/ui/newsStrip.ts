import type { LogEntry } from '../sim/types';
import { h, syncChildren } from './dom';
import { createCountryFlag } from './emblems';
import { formatShortDate } from './format';
import { createIcon } from './icons';
import { classifyEntry } from './logPanel';
import { createLogCategoryIcon } from './visualAssets';

const SHOWN = 3;

/** Metni kelime sınırında kısaltır; `…` dahil en çok `max` harf. */
export function shortNews(text: string, max = 36): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = text[max - 1] === ' ' ? max - 1 : cut.lastIndexOf(' ');
  return `${(space > 0 ? cut.slice(0, space) : cut).replace(/[\s,.:;—-]+$/, '')}…`;
}

/** En yeni haberlerin şeridi; basınca bütün günlük üstünde açılır. */
export function createNewsStrip(o: { panel: HTMLElement; onToggle(open: boolean): void }): {
  el: HTMLElement;
  update(log: readonly LogEntry[]): void;
  show(): void;
  close(): boolean;
  readonly open: boolean;
} {
  const box = h('div', { className: 'news-box' }, [o.panel]);
  box.hidden = true;
  const list = h('span', { className: 'news-items' });
  const bar = h('button', { className: 'news-bar', type: 'button', title: 'Bütün haberler', 'aria-expanded': 'false' }, [list, createIcon('chevron')]);
  const empty = h('span', { className: 'news-empty', text: 'Haber yok' });
  let nodes = new Map<LogEntry, HTMLElement>();

  const createItem = (e: LogEntry) => {
    const cat = classifyEntry(e.text);
    return h('span', { className: `news-item log-cat-${cat}`, title: e.text }, [
      h('span', { className: 'log-cat-wrap' }, [createLogCategoryIcon(cat)]),
      ...(e.countryId ? [createCountryFlag(e.countryId, { size: 'sm' })] : []),
      h('span', { className: 'news-text', text: shortNews(e.text) }),
      h('small', { text: formatShortDate(e.day).replace(/ \d{4}$/, '') }),
    ]);
  };
  const setOpen = (open: boolean) => {
    box.hidden = !open;
    bar.setAttribute('aria-expanded', String(open));
    o.onToggle(open);
  };
  bar.addEventListener('click', () => setOpen(!!box.hidden));

  const update = (log: readonly LogEntry[]) => {
    const latest = log.slice(-SHOWN).reverse();
    nodes = new Map(latest.map((e) => [e, nodes.get(e) ?? createItem(e)]));
    syncChildren(list, nodes.size > 0 ? [...nodes.values()] : [empty]);
  };
  update([]);

  return {
    el: h('div', { className: 'news' }, [box, bar]),
    update,
    show() {
      if (box.hidden) setOpen(true);
    },
    close() {
      if (box.hidden) return false;
      setOpen(false);
      return true;
    },
    get open() {
      return !box.hidden;
    },
  };
}
