import type { Outcome } from '../game/outcome';
import type { GameState } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { createChip } from './gauges';

/** Ülke sırası. `named`: adlar bayrakların yanında yazar (telefonda ipucu yoktur). */
function countries(state: GameState, title: string, ids: readonly string[], total: number, named: boolean): HTMLElement[] {
  if (ids.length === 0) return [];
  const names = ids.map((id) => state.countries[id]?.name ?? id);
  return [
    h('div', { className: `outcome-countries${named ? ' neg' : ''}` }, [
      h('span', { text: title }),
      h('span', { className: 'outcome-flags', ...(named ? {} : { role: 'img' }), 'aria-label': `${names.join(', ')}${total > ids.length ? ` ve ${total - ids.length} ülke` : ''}` }, [
        ...ids.map((id, i) => h('span', { title: names[i] }, [createCountryFlag(id, { size: 'sm' }), ...(named ? [names[i]] : [])])),
        ...(total > ids.length ? [h('small', { text: `+${total - ids.length}` })] : []),
      ]),
    ]),
  ];
}

/** Onaydan önceki kazanç–kayıp özeti. */
export function outcomeBody(state: GameState, o: Outcome): HTMLElement[] {
  const side = (title: string, chips: Outcome['gains']) =>
    h('div', { className: 'outcome-side' }, [h('h4', { text: title }), ...(chips.length > 0 ? chips.map(createChip) : [h('span', { className: 'hint', text: 'Yok' })])]);
  return [
    h('div', { className: 'outcome-sides' }, [side(o.headings[0], o.gains), side(o.headings[1], o.losses)]),
    ...countries(state, 'Savaşa girer', o.enemies, o.enemies.length, true),
    ...countries(state, 'Tepki verir', o.angry.map((a) => a.id), o.angryTotal, false),
    ...(o.dropped.length > 0 ? [h('p', { className: 'outcome-dropped', text: `Bozulur: ${o.dropped.join(', ')}` })] : []),
    ...(o.notes.length > 0 ? [h('ul', { className: 'outcome-notes' }, o.notes.map((text) => h('li', { text })))] : []),
  ];
}
