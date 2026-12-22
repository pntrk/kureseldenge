import { MAP_MODES, type HoverInfo, type MapMode } from '../map/renderer';
import { CAPITALS } from '../data/capitals';
import { getRelation, hasTreaty, relationLabel } from '../sim/diplomacy/relations';
import { strength } from '../sim/military/forces';
import { TERRAIN_DEFS } from '../sim/military/strategy';
import { isAtWar } from '../sim/military/war';
import { TECH_IDS } from '../sim/tech/catalog';
import { techScore } from '../sim/tech/engine';
import type { GameState, RegimeId } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDecimal, formatInt, formatMoney } from './format';

const REGIME_LABELS: Record<RegimeId, string> = {
  democracy: 'Demokrasi',
  hybrid: 'Karma Rejim',
  authoritarian: 'Otoriter',
};

function formatPopCompact(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2).replace('.', ',')} Mr`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace('.', ',')} M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)} B`;
  return formatInt(n);
}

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
    title: 'Siyasi Görünüm ve Hatlar',
    items: [
      { color: '#e5a93c', label: 'Ülken / Ticaret' },
      { color: '#2d648f', label: 'Müttefik' },
      { color: '#4caf7d', label: 'Enerji Paktı' },
      { color: '#a98be8', label: 'Elçilik' },
      { color: '#9f3530', label: 'Savaşta' },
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
      { color: '#8a3552', label: 'Koalisyon' },
      { color: '#df5b4f', label: 'Aktif Savaş' },
    ],
  },
  tech: {
    title: 'Teknoloji Seviyesi (Ar-Ge)',
    gradient: 'linear-gradient(90deg, #182534 0%, #2b5578 35%, #4b94d6 70%, #e5a93c 100%)',
    minLabel: 'Başlangıç',
    maxLabel: 'İleri Teknoloji',
  },
  threat: {
    title: 'Uluslararası Tehdit ve Koalisyon',
    gradient: 'linear-gradient(90deg, #1d2c3d 0%, #825d2f 40%, #c9553d 75%, #b82636 100%)',
    minLabel: '0 Sakin',
    midLabel: '45 Gergin',
    maxLabel: '85+ Kritik',
  },
  trade: {
    title: 'Bağımlılık ve Tedarik Yolları',
    gradient: 'linear-gradient(90deg, #1b2a3b 0%, #5f553d 50%, #e5a93c 100%)',
    minLabel: '%0',
    midLabel: '%15',
    maxLabel: '%30+ muhtaç',
    items: [
      { color: '#f4c55b', label: 'Açık yol' },
      { color: '#f09654', label: 'İlişki gergin (noktalı)' },
      { color: '#eb6054', label: 'Kesik yol (kesikli)' },
    ],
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
    title: 'Harita çatışma ve koridor animasyonlarını aç/kapat',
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

  // Zengin Hover Bilgi Kartı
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
    }
    if (spec.items) {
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
    const key = `${info.countryId}:${state.day}:${info.rawId}:${state.incomingProposals?.length ?? 0}`;
    if (key !== lastKey) {
      lastKey = key;
      const player = state.playerId;
      const subtitleParts: string[] = [];
      const cap = CAPITALS[c.id];
      if (cap) subtitleParts.push(cap.name);
      subtitleParts.push(REGIME_LABELS[c.regime ?? 'democracy']);
      subtitleParts.push(TERRAIN_DEFS[c.terrain ?? 'plains'].label);

      const statusParts: string[] = [];
      let relValue: number | null = null;
      if (player === c.id) {
        statusParts.push('Yönettiğin devlet');
      } else if (player && state.countries[player]) {
        relValue = getRelation(state, player, c.id);
        if (isAtWar(state, player, c.id)) statusParts.push('Aktif savaş');
        else if (c.overlordId === player) statusParts.push('Bağlı uydu');
        else if (hasTreaty(state, player, c.id, 'alliance')) statusParts.push('Müttefik');
        if (hasTreaty(state, player, c.id, 'trade') || hasTreaty(state, player, c.id, 'customsUnion')) {
          statusParts.push('Ticaret ortağı');
        }
        if (hasTreaty(state, player, c.id, 'energyPact')) statusParts.push('Enerji paktı');
        const envoy = (state.envoys ?? []).find((e) => e.from === player && e.to === c.id);
        if (envoy) statusParts.push(envoy.mission === 'improve' ? 'Elçi görevde' : 'Baskı görevi');
        const hasOffer = (state.incomingProposals ?? []).some((p) => p.from === c.id);
        if (hasOffer) statusParts.push('Bekleyen teklif');
      }

      const memberBlocs = Object.values(state.blocs ?? {})
        .filter((b) => b.members.includes(c.id))
        .map((b) => b.short);
      if (memberBlocs.length > 0) statusParts.push(memberBlocs.slice(0, 2).join(', '));

      const occ = state.occupations?.[info.rawId];
      if (occ) {
        statusParts.push(`İşgal: ${occ.originalName} (%${Math.round(occ.resistance)} direniş)`);
      } else if (info.rawId !== info.countryId) {
        statusParts.push('İlhak bölgesi');
      }
      if ((c.threat ?? 0) >= 25) statusParts.push(`Tehdit ${Math.round(c.threat)}`);

      const gauges: HTMLElement[] = [];
      if (relValue !== null) {
        const relPct = Math.max(0, Math.min(100, ((relValue + 100) / 200) * 100));
        const relTone = relValue >= 25 ? 'pos' : relValue <= -25 ? 'neg' : '';
        const fill = h('div', { className: `tooltip-bar-fill ${relTone}` });
        fill.style.width = `${relPct.toFixed(1)}%`;
        gauges.push(
          h('div', { className: 'tooltip-gauge' }, [
            h('div', { className: 'tooltip-gauge-row' }, [
              h('span', { className: 'hint', text: 'İlişki' }),
              h('span', { className: `mono ${relTone}`, text: `${Math.round(relValue)} · ${relationLabel(relValue)}` }),
            ]),
            h('div', { className: 'tooltip-bar-track' }, [fill]),
          ]),
        );
      }

      const stabPct = Math.max(0, Math.min(100, c.stability));
      const stabTone = stabPct >= 62 ? 'pos' : stabPct <= 35 ? 'neg' : 'warn';
      const stabFill = h('div', { className: `tooltip-bar-fill ${stabTone}` });
      stabFill.style.width = `${stabPct.toFixed(1)}%`;
      gauges.push(
        h('div', { className: 'tooltip-gauge' }, [
          h('div', { className: 'tooltip-gauge-row' }, [
            h('span', { className: 'hint', text: 'İstikrar' }),
            h('span', { className: `mono ${stabTone}`, text: `${formatDecimal(c.stability)} / 100` }),
          ]),
          h('div', { className: 'tooltip-bar-track' }, [stabFill]),
        ]),
      );

      tooltip.replaceChildren(
        h('div', { className: 'tooltip-head' }, [
          createCountryFlag(c.id, { size: 'md', name: c.name }),
          h('div', { className: 'tooltip-title-col' }, [
            h('strong', { text: c.name }),
            h('span', { className: 'tooltip-sub', text: subtitleParts.join(' · ') }),
          ]),
        ]),
        ...(statusParts.length > 0 ? [h('div', { className: 'tooltip-meta', text: statusParts.join(' · ') })] : []),
        h('div', { className: 'tooltip-gauges' }, gauges),
        h('dl', { className: 'tooltip-grid' }, [
          h('dt', { text: 'GSYİH' }),
          h('dd', { text: formatMoney(c.gdp) }),
          h('dt', { text: 'Askeri Güç' }),
          h('dd', { text: formatInt(strength(c, state.customModels)) }),
          h('dt', { text: 'Teknoloji' }),
          h('dd', { text: `%${Math.round(techScore(c))} (${c.techs.length}/${TECH_IDS.length})` }),
          h('dt', { text: 'Nüfus' }),
          h('dd', { text: formatPopCompact(c.population) }),
        ]),
      );
    }

    tooltip.hidden = false;
    const pad = 16;
    const tw = tooltip.offsetWidth || 268;
    const th = tooltip.offsetHeight || 175;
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
