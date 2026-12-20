import type { LogEntry } from '../sim/types';
import { h } from './dom';
import { formatDate } from './format';

export function createLogPanel(): { el: HTMLElement; update(log: LogEntry[]): void } {
  const list = h('ul');
  const el = h('section', { className: 'panel log-panel' }, [h('h2', { text: 'Olaylar' }), list]);
  let shown: LogEntry[] | null = null;
  return {
    el,
    update(log) {
      if (log === shown) return;
      shown = log;
      if (log.length === 0) {
        list.replaceChildren(h('li', { className: 'hint', text: 'Henüz olay yok.' }));
        return;
      }
      list.replaceChildren(...[...log].reverse().map((e) => h('li', { text: `${formatDate(e.day)} — ${e.text}` })));
    },
  };
}
