import type { Speed } from '../game/loop';
import type { MapMode } from '../map/renderer';
import type { GameState } from '../sim/types';
import { h } from './dom';
import { formatDate, formatDecimal, formatMoney } from './format';

const SPEEDS: [Speed, string][] = [
  [0, '⏸'],
  [1, '1x'],
  [2, '2x'],
  [4, '4x'],
];

export function createHud(handlers: { onSpeed(s: Speed): void; onSources(): void; onMapMode(mode: MapMode): void }): {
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
  let mode: MapMode = 'political';
  const mapMode = h('button', { text: 'Harita: Siyasi', className: 'hud-map-mode' });
  mapMode.addEventListener('click', () => {
    mode = mode === 'political' ? 'relations' : 'political';
    mapMode.textContent = mode === 'political' ? 'Harita: Siyasi' : 'Harita: İlişkiler';
    handlers.onMapMode(mode);
  });
  const el = h('header', { className: 'hud' }, [date, h('span', { className: 'hud-speed' }, buttons.map((x) => x.b)), stats, mapMode, sources]);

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
