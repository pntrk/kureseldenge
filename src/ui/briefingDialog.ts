import type { GameState } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { createPriorityCards } from './priorityCards';

/** Yeni oyunun ilk penceresi: ülken ve önündeki üç öncelik. */
export function createBriefing(state: GameState, onStart: () => void): HTMLElement {
  const me = state.countries[state.playerId!];
  const cards = createPriorityCards(null);
  cards.update(state);
  const start = h('button', { type: 'button', className: 'btn-primary briefing-start', text: 'Göreve başla' });
  start.addEventListener('click', onStart);
  const dialog = h('div', { className: 'dialog briefing', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Göreve başlarken' }, [
    h('div', { className: 'briefing-head' }, [createCountryFlag(me.id, { size: 'lg', name: me.name }), h('div', {}, [h('h2', { text: me.name }), h('p', { className: 'hint', text: 'Önündeki üç öncelik. Hepsi Hedefler’de durur.' })])]),
    cards.el,
    start,
  ]);
  return h('div', { className: 'overlay' }, [dialog]);
}
