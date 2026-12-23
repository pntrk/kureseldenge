import type { StopReason } from '../game/skip';
import { h } from './dom';
import { formatDate } from './format';
import { createIcon } from './icons';

const REST_MS = 4200;

/** Sarma sürerken geçen günü, bitince neden durduğunu söyler. */
export function createSkipPill(o: { onStop(): void; onOpen(countryId: string): void }): { el: HTMLElement; run(days: number, day: number): void; done(days: number, reason: StopReason | null): void; hide(): void } {
  const count = h('strong');
  const text = h('span', { className: 'skip-text' });
  const stop = h('button', { className: 'btn-secondary skip-stop', type: 'button', text: 'Dur' });
  const el = h('div', { className: 'skip-pill', role: 'status' }, [createIcon('skip'), count, text, stop]);
  el.hidden = true;
  let country: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const settle = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const hide = () => {
    settle();
    el.hidden = true;
  };
  stop.addEventListener('click', () => {
    if (country === null) return o.onStop();
    const id = country;
    hide();
    o.onOpen(id);
  });
  return {
    el,
    hide,
    run(days, day) {
      settle();
      country = null;
      el.classList.add('is-running');
      el.setAttribute('aria-live', 'off'); // her günü okumasın
      count.textContent = `${days} gün`;
      text.textContent = formatDate(day);
      stop.textContent = 'Dur';
      stop.hidden = el.hidden = false;
    },
    done(days, reason) {
      settle();
      country = reason?.countryId ?? null;
      el.classList.remove('is-running');
      el.setAttribute('aria-live', 'polite');
      count.textContent = `${days} gün geçti`;
      text.textContent = reason?.title ?? 'Önemli bir şey olmadı';
      stop.textContent = 'Göster';
      stop.hidden = country === null;
      el.hidden = false;
      timer = setTimeout(hide, REST_MS);
    },
  };
}
