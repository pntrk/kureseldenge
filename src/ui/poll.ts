import type { PollView } from '../game/elections';
import { SWING } from '../sim/elections/engine';
import { h } from './dom';

const pct = (x: number) => `${Math.min(100, Math.max(0, x)).toFixed(1).replace(/\.0$/, '')}%`;

/** İktidarın oyu: dolu kısım oy, açık bant sandıktaki olası sapma, çentik gereken oy. Sonuçta (`final`) bant yoktur. */
export function createPoll(poll: PollView, { big = false, final = false } = {}): HTMLElement {
  const label = `${final ? 'Oy' : 'Anket'} %${Math.round(poll.share)}, gereken %${poll.needed}. ${poll.word}`;
  const el = h('div', { className: `poll${big ? ' is-big' : ''}${final ? ' is-final' : ''} tone-${poll.tone}`, role: 'img', 'aria-label': label, title: label }, [
    h('i', { className: 'poll-fill' }),
    ...(final ? [] : [h('i', { className: 'poll-band' })]),
    h('i', { className: 'poll-need' }),
  ]);
  el.style.setProperty('--share', pct(poll.share));
  el.style.setProperty('--needed', pct(poll.needed));
  el.style.setProperty('--low', pct(poll.share - SWING));
  el.style.setProperty('--high', pct(poll.share + SWING));
  return el;
}
