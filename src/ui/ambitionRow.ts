import type { AmbitionLine } from '../game/ambitions';
import type { GameState } from '../sim/types';
import { h } from './dom';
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
