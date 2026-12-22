import { worldWants, type AmbitionLine } from '../game/ambitions';
import type { GameState } from '../sim/types';
import { h, syncChildren } from './dom';
import { createCountryFlag } from './emblems';
import { createIcon } from './icons';

const percent = (line: AmbitionLine) => Math.round(line.progress * 100);

/** Dolan küçük halka: hedefe ne kadar yaklaştığı. Gizliyken içinde "?" yazar. */
function dial(line: AmbitionLine): HTMLElement {
  const el = h('span', { className: `ambition-dial${line.known ? '' : ' is-secret'}` }, [line.known ? createIcon(line.icon) : h('b', { text: '?' })]);
  el.style.setProperty('--fill', String(line.progress));
  return el;
}

/** Ülke kartında tek satır: niyetin adı, hedefteki ülke ve ilerlemesi. Basınca niyet görünümü açılır. */
export function createAmbitionRow(onPress: () => void): { el: HTMLButtonElement; update(state: GameState, line: AmbitionLine | null): void } {
  const el = h('button', { type: 'button', className: 'ambition-row' });
  el.hidden = true;
  el.addEventListener('click', onPress);
  let shown = '';
  return {
    el,
    update(state, line) {
      el.hidden = !line;
      if (!line) return;
      const name = line.target ? (state.countries[line.target]?.name ?? line.target) : '';
      const key = [line.known, line.kind, line.target, name, percent(line)].join('|');
      if (key === shown) return;
      shown = key;
      el.setAttribute('aria-label', line.known ? `Niyeti: ${line.label}${name ? `, hedefi ${name}` : ''}, yüzde ${percent(line)}` : line.label);
      el.replaceChildren(dial(line), h('span', { className: 'ambition-name', text: line.label }), ...(line.target ? [createCountryFlag(line.target, { size: 'sm', name })] : []), createIcon('chevron'));
    },
  };
}

/** Niyet görünümünün başı: ne istiyor, kimden, ne kadar yaklaştı. */
export function ambitionHead(state: GameState, line: AmbitionLine): HTMLElement[] {
  const name = line.target ? (state.countries[line.target]?.name ?? line.target) : '';
  return [
    h('h3', { className: 'action-title' }, [dial(line), line.label]),
    h('p', { className: 'tile-hint', text: line.summary }),
    ...(line.known
      ? [
          h('div', { className: 'ambition-state' }, [
            ...(line.target ? [h('span', { className: 'ambition-target' }, [createCountryFlag(line.target, { size: 'sm', name }), name])] : []),
            h('span', { className: 'ambition-detail', text: line.detail }),
            h('strong', { text: `%${percent(line)}` }),
          ]),
        ]
      : []),
  ];
}

const MAX_WANTS = 6;

/** "Dünya ne istiyor": bilinen niyetlerin kısa listesi. Satıra basınca ülke açılır. */
export function createWants(onCountry: (id: string) => void): { el: HTMLElement; update(state: GameState): void } {
  const list = h('div', { className: 'wants-list' });
  const hiddenNote = h('p', { className: 'hint' });
  const el = h('section', { className: 'wants' }, [h('h3', { text: 'Dünya ne istiyor' }), list, hiddenNote]);
  let views = new Map<string, { el: HTMLButtonElement; key: string }>();
  return {
    el,
    update(state) {
      const { rows, hidden } = worldWants(state, MAX_WANTS);
      el.hidden = rows.length + hidden === 0;
      hiddenNote.hidden = hidden === 0;
      hiddenNote.textContent = `${hidden} ülkenin niyeti gizli`;
      const next: typeof views = new Map();
      for (const { id, line } of rows) {
        const nameOf = (x: string) => state.countries[x]?.name ?? x;
        const mine = line.target !== null && line.target === state.playerId;
        const key = [line.kind, line.target, nameOf(id), percent(line)].join('|');
        const view = views.get(id) ?? { el: h('button', { type: 'button', className: 'want', 'data-id': id }), key: '' };
        if (!views.has(id)) view.el.addEventListener('click', () => onCountry(id));
        if (view.key !== key) {
          view.key = key;
          view.el.classList.toggle('is-mine', mine);
          view.el.setAttribute('aria-label', `${nameOf(id)}: ${line.label}${line.target ? `, hedefi ${mine ? 'sensin' : nameOf(line.target)}` : ''}, yüzde ${percent(line)}`);
          view.el.replaceChildren(
            createCountryFlag(id, { size: 'sm', name: nameOf(id) }),
            h('span', { className: 'want-who' }, [h('strong', { text: nameOf(id) }), h('small', { text: line.label })]),
            ...(line.target ? [h('span', { className: 'want-to', text: '→' }), createCountryFlag(line.target, { size: 'sm', name: nameOf(line.target) })] : []),
            dial(line),
          );
        }
        next.set(id, view);
      }
      views = next;
      syncChildren(list, [...views.values()].map((v) => v.el));
    },
  };
}
