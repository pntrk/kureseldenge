import { MAP_MODES, type HoverInfo, type MapMode } from '../map/renderer';
import { getRelation, hasTreaty, relationLabel } from '../sim/diplomacy/relations';
import { strength } from '../sim/military/forces';
import { isAtWar } from '../sim/military/war';
import { TECH_IDS } from '../sim/tech/catalog';
import { techScore } from '../sim/tech/engine';
import type { GameState } from '../sim/types';
import { h } from './dom';
import { formatDecimal, formatInt, formatMoney } from './format';

interface LegendSpec {
  title: string;
  gradient?: string;
  minLabel?: string;
  midLabel?: string;
  maxLabel?: string;
  items?: { color: string; label: string }[];
}

const LEGENDS: Record<MapMode, LegendSpec> = {
  political: {
    title: 'Siyasi Görünüm',
    items: [
      { color: '#e5a93c', label: 'Ülken' },
      { color: '#2d648f', label: 'Müttefik' },
      { color: '#9f3530', label: 'Savaşta' },
      { color: '#25374a', label: 'Tarafsız' },
    ],
  },
  relations: {
    title: 'İlişki Düzeyi',
    gradient: 'linear-gradient(90deg, #c4483a 0%, #25374a 50%, #3d8e64 100%)',
    minLabel: '−100 Düşman',
    midLabel: '0 Nötr',
    maxLabel: '+100 Dost',
  },
  gdp: {
    title: 'Ekonomik Büyüklük (GSYİH)',
    gradient: 'linear-gradient(90deg, #1b2a3b 0%, #265270 35%, #478daa 70%, #e5a93c 100%)',
    minLabel: 'Düşük',
    maxLabel: 'Küresel Lider',
  },
  military: {
    title: 'Askeri Güç Yoğunluğu',
    gradient: 'linear-gradient(90deg, #1b2a3b 0%, #5d3744 35%, #b4453d 70%, #e88347 100%)',
    minLabel: 'Sınırlı',
    maxLabel: 'Süper Güç',
  },
  stability: {
    title: 'Siyasi İstikrar',
    gradient: 'linear-gradient(90deg, #b83c34 0%, #c48636 50%, #3b8c62 100%)',
    minLabel: '0 Kriz',
    midLabel: '50 Kırılgan',
    maxLabel: '100 Sağlam',
  },
  alliances: {
    title: 'Bloklar ve Çatışmalar',
    items: [
      { color: '#e5a93c', label: 'Ülken' },
      { color: '#3574a8', label: 'Müttefik' },
      { color: '#2c6f59', label: 'Ticaret Ortağı' },
      { color: '#df5b4f', label: 'Aktif Savaş' },
    ],
  },
  tech: {
    title: 'Teknoloji Seviyesi (Ar-Ge)',
    gradient: 'linear-gradient(90deg, #182534 0%, #2b5578 35%, #4b94d6 70%, #e5a93c 100%)',
    minLabel: 'Başlangıç',
    maxLabel: 'İleri Teknoloji',
  },
};

export interface MapOverlayControls {
  elements: HTMLElement[];
  setMode(mode: MapMode): void;
  updateTooltip(state: GameState, info: HoverInfo | null, containerWidth: number, containerHeight: number): void;
}

export function createMapControls(handlers: {
  onMode(mode: MapMode): void;
  onZoomIn(): void;
  onZoomOut(): void;
  onResetView(): void;
  onFocusPlayer(): void;
  onToggleFx(): boolean;
  initialFxEnabled: boolean;
}): MapOverlayControls {
  // Sol alt: harita modu seçici + dinamik lejant
  const modeButtons = MAP_MODES.map((m) => {
    const b = h('button', { className: 'map-mode-btn', title: `${m.label} haritası (${m.key})` }, [
      h('span', { className: 'map-mode-key', text: m.key }),
      h('span', { text: m.label }),
    ]);
    b.addEventListener('click', () => handlers.onMode(m.id));
    return { id: m.id, el: b };
  });
  const modeBar = h('div', { className: 'map-mode-bar', role: 'toolbar', 'aria-label': 'Harita katmanları' }, modeButtons.map((x) => x.el));
  const legendEl = h('div', { className: 'map-legend' });
  const bottomLeft = h('div', { className: 'map-dock-bl' }, [legendEl, modeBar]);

  // Sağ üst: kamera kontrolleri + çatışma efektleri anahtarı
  const mkCamBtn = (text: string, title: string, onClick: () => void) => {
    const b = h('button', { className: 'map-cam-btn', text, title, 'aria-label': title });
    b.addEventListener('click', onClick);
    return b;
  };
  const fxBtn = h('button', {
    className: `map-cam-btn ${handlers.initialFxEnabled ? 'is-fx-on' : ''}`,
    text: handlers.initialFxEnabled ? 'Efekt: Açık' : 'Efekt: Kapalı',
    title: 'Harita çatışma animasyonlarını aç/kapat',
  });
  fxBtn.addEventListener('click', () => {
    const enabled = handlers.onToggleFx();
    fxBtn.textContent = enabled ? 'Efekt: Açık' : 'Efekt: Kapalı';
    fxBtn.classList.toggle('is-fx-on', enabled);
  });
  const topRight = h('div', { className: 'map-dock-tr' }, [
    mkCamBtn('+', 'Yakınlaştır', handlers.onZoomIn),
    mkCamBtn('−', 'Uzaklaştır', handlers.onZoomOut),
    mkCamBtn('Dünya', 'Tüm dünyayı sığdır', handlers.onResetView),
    mkCamBtn('Ülkem', 'Ülkene odaklan (Home)', handlers.onFocusPlayer),
    fxBtn,
  ]);

  // Hover bilgi kartı
  const tooltip = h('div', { className: 'map-tooltip', hidden: 'true' });
  tooltip.hidden = true;

  function renderLegend(mode: MapMode): void {
    const spec = LEGENDS[mode];
    const children: HTMLElement[] = [h('div', { className: 'map-legend-title', text: spec.title })];
    if (spec.gradient) {
      const bar = h('div', { className: 'map-legend-gradient' });
      bar.style.background = spec.gradient;
      const ticks = h('div', { className: 'map-legend-ticks' }, [
        h('span', { text: spec.minLabel ?? '' }),
        ...(spec.midLabel ? [h('span', { text: spec.midLabel })] : []),
        h('span', { text: spec.maxLabel ?? '' }),
      ]);
      children.push(bar, ticks);
    } else if (spec.items) {
      const row = h(
        'div',
        { className: 'map-legend-items' },
        spec.items.map((it) => {
          const swatch = h('span', { className: 'map-legend-swatch' });
          swatch.style.backgroundColor = it.color;
          return h('span', { className: 'map-legend-item' }, [swatch, h('span', { text: it.label })]);
        }),
      );
      children.push(row);
    }
    legendEl.replaceChildren(...children);
  }

  function setMode(mode: MapMode): void {
    for (const b of modeButtons) b.el.classList.toggle('active', b.id === mode);
    renderLegend(mode);
  }

  let lastKey = '';
  function updateTooltip(state: GameState, info: HoverInfo | null, containerWidth: number, containerHeight: number): void {
    if (!info) {
      if (!tooltip.hidden) tooltip.hidden = true;
      lastKey = '';
      return;
    }
    const c = state.countries[info.countryId];
    if (!c) {
      tooltip.hidden = true;
      return;
    }
    const key = `${info.countryId}:${state.day}:${info.rawId}`;
    if (key !== lastKey) {
      lastKey = key;
      const player = state.playerId;
      const tags: string[] = [];
      if (player === c.id) {
        tags.push('Yönettiğin ülke');
      } else if (player && state.countries[player]) {
        if (isAtWar(state, player, c.id)) tags.push('Savaşta');
        else if (hasTreaty(state, player, c.id, 'alliance')) tags.push('Müttefik');
        else if (hasTreaty(state, player, c.id, 'trade')) tags.push('Ticaret ortağı');
        const rel = getRelation(state, player, c.id);
        tags.push(`İlişki ${Math.round(rel)} (${relationLabel(rel)})`);
      }
      if (info.rawId !== info.countryId) tags.push('Bağlı / ilhak bölgesi');
      tags.push(c.coastal ? 'Deniz kıyısı' : 'Kara ülkesi');

      tooltip.replaceChildren(
        h('div', { className: 'tooltip-head' }, [h('strong', { text: c.name })]),
        ...(tags.length > 0 ? [h('div', { className: 'tooltip-meta', text: tags.join(' · ') })] : []),
        h('dl', { className: 'tooltip-grid' }, [
          h('dt', { text: 'GSYİH' }),
          h('dd', { text: formatMoney(c.gdp) }),
          h('dt', { text: 'Askeri Güç' }),
          h('dd', { text: formatInt(strength(c, state.customModels)) }),
          h('dt', { text: 'Teknoloji' }),
          h('dd', { text: `%${Math.round(techScore(c))} (${c.techs.length}/${TECH_IDS.length})` }),
          h('dt', { text: 'İstikrar' }),
          h('dd', { text: `${formatDecimal(c.stability)} / 100` }),
        ]),
      );
    }

    tooltip.hidden = false;
    const pad = 16;
    const tw = tooltip.offsetWidth || 230;
    const th = tooltip.offsetHeight || 110;
    const left = info.x + pad + tw > containerWidth ? Math.max(8, info.x - tw - pad) : info.x + pad;
    const top = info.y + pad + th > containerHeight ? Math.max(8, info.y - th - pad) : info.y + pad;
    tooltip.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  }

  setMode('political');

  return {
    elements: [bottomLeft, topRight, tooltip],
    setMode,
    updateTooltip,
  };
}
