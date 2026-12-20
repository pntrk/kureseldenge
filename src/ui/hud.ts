import type { Speed } from '../game/loop';
import type { GameState } from '../sim/types';
import { h } from './dom';
import { formatDate, formatDecimal, formatMoney } from './format';

const SPEEDS: [Speed, string][] = [
  [0, '⏸'],
  [1, '1x'],
  [2, '2x'],
  [4, '4x'],
];

export function createHud(handlers: { onSpeed(s: Speed): void; onSources(): void }): {
  el: HTMLElement;
  update(state: GameState, speed: Speed): void;
} {
  const date = h('span', { className: 'hud-date' });
  const buttons = SPEEDS.map(([speed, label]) => {
    const b = h('button', { text: label, title: speed === 0 ? 'Duraklat (Boşluk)' : `${label} hız` });
    b.addEventListener('click', () => handlers.onSpeed(speed));
    return { b, speed };
  });
  const stats = h('span', { className: 'hud-stats' });
  const sources = h('button', { text: 'Kaynaklar', className: 'hud-sources' });
  sources.addEventListener('click', () => handlers.onSources());
  const el = h('header', { className: 'hud' }, [date, h('span', { className: 'hud-speed' }, buttons.map((x) => x.b)), stats, sources]);

  return {
    el,
    update(state, speed) {
      date.textContent = formatDate(state.day);
      for (const { b, speed: s } of buttons) b.classList.toggle('active', s === speed);
      const p = state.playerId ? state.countries[state.playerId] : undefined;
      stats.textContent = p
        ? `${p.name} · GSYİH ${formatMoney(p.gdp)} · Hazine ${formatMoney(p.treasury)} · İstikrar ${formatDecimal(p.stability)}`
        : '';
    },
  };
}
