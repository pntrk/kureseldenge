import type { Moment } from '../game/moments';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { createIcon } from './icons';

const SHOW_MS = 3600;
const MAX_WAITING = 3;
const SPARKS = 14;

/** Güzel anların kısa sahnesi. Oyunu durdurmaz; sıradakiler peş peşe gelir, basınca ilgili yer açılır. */
export function createMomentStage(o: { onOpen(m: Moment): void; /** Sıraya sığmayan an: başka yoldan bildirilir. */ onDrop?(m: Moment): void }): { el: HTMLElement; push(m: Moment): void; wait(on: boolean): void; clear(): void } {
  const el = h('div', { className: 'moment-stage', role: 'status', 'aria-live': 'polite' });
  let waiting: Moment[] = [];
  let playing: Moment | null = null;
  let held = false; // açık pencerenin arkasında oynamaz
  let timer: ReturnType<typeof setTimeout> | null = null;

  function next(): void {
    timer = null;
    el.replaceChildren();
    playing = held ? null : (waiting.shift() ?? null);
    const m = playing;
    if (!m) return;
    const sparks = Array.from({ length: SPARKS }, (_, i) => {
      const s = h('i');
      s.style.setProperty('--turn', `${(i / SPARKS) * 360}deg`);
      s.style.setProperty('--far', `${46 + ((i * 17) % 34)}px`);
      return s;
    });
    const card = h('button', { className: 'moment', type: 'button' }, [
      h('span', { className: 'moment-medal' }, [h('span', { className: 'moment-sparks', 'aria-hidden': 'true' }, sparks), m.countryId ? createCountryFlag(m.countryId, { size: 'md' }) : createIcon(m.icon)]),
      h('span', { className: 'moment-text' }, [h('small', { text: m.kicker }), h('strong', { text: m.title }), h('span', { text: m.text })]),
    ]);
    card.addEventListener('click', () => {
      if (timer !== null) clearTimeout(timer);
      next();
      o.onOpen(m);
    });
    el.append(card);
    timer = setTimeout(next, SHOW_MS);
  }

  return {
    el,
    push(m) {
      if (waiting.length >= MAX_WAITING) return o.onDrop?.(m);
      waiting.push(m);
      if (timer === null) next();
    },
    wait(on) {
      if (on === held) return;
      held = on;
      if (on && playing) waiting.unshift(playing);
      if (timer !== null) clearTimeout(timer);
      next();
    },
    clear() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      playing = null;
      waiting = [];
      el.replaceChildren();
    },
  };
}
