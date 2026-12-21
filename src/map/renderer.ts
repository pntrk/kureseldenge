import { geoGraticule10, geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, type ZoomTransform } from 'd3-zoom';
import { alliesIndex, buildDiplomacyIndex } from '../sim/diplomacy/effects';
import { getRelation } from '../sim/diplomacy/relations';
import { strength } from '../sim/military/forces';
import { isAtWar } from '../sim/military/war';
import { techScore } from '../sim/tech/engine';
import type { GameState } from '../sim/types';
import { arcControlPoint, CombatFxEngine, quadPoint, type WarArcGeometry } from './combatFx';
import { invertClick, pickCountry, type MapCountry } from './geo';

const COLORS = {
  background: '#08111b',
  ocean: '#0c1b2c',
  graticule: 'rgba(148, 179, 210, 0.065)',
  sphereStroke: '#1a2e45',
  country: '#25374a',
  unplayable: '#141e2a',
  player: '#e5a93c',
  ally: '#2d648f',
  tradePartner: '#2c6f59',
  enemy: '#9f3530',
  border: '#09131f',
  hover: 'rgba(238, 241, 244, 0.58)',
  selected: '#f6f4ee',
  war: '#df5b4f',
  warBg: 'rgba(15, 27, 41, 0.92)',
  event: '#e5b84b',
  allyArc: 'rgba(75, 148, 214, 0.65)',
  tradeArc: 'rgba(229, 169, 60, 0.42)',
  labelText: '#dce5ef',
  labelPlayer: '#fff6e0',
  labelHalo: 'rgba(8, 17, 27, 0.88)',
};

const SPHERE: GeoPermissibleObjects = { type: 'Sphere' };

export type MapMode = 'political' | 'relations' | 'gdp' | 'military' | 'stability' | 'alliances' | 'tech';

export const MAP_MODES: readonly { id: MapMode; label: string; key: string }[] = [
  { id: 'political', label: 'Siyasi', key: '1' },
  { id: 'relations', label: 'İlişkiler', key: '2' },
  { id: 'gdp', label: 'Ekonomi', key: '3' },
  { id: 'military', label: 'Askeri', key: '4' },
  { id: 'stability', label: 'İstikrar', key: '5' },
  { id: 'alliances', label: 'Bloklar', key: '6' },
  { id: 'tech', label: 'Teknoloji', key: '7' },
];

/** İlhak edilmiş bir bölgenin bugünkü sahibi (yoksa kendisi). */
export function ownerOf(state: GameState, id: string): string {
  return state.annexed[id] ?? id;
}

type RGB = readonly [number, number, number];

function lerpColor(a: RGB, b: RGB, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}

function multiStopColor(stops: readonly RGB[], t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const scaled = k * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  return lerpColor(stops[idx], stops[idx + 1], scaled - idx);
}

const RELATION_STOPS = { hostile: [0xc4, 0x48, 0x3a] as RGB, neutral: [0x25, 0x37, 0x4a] as RGB, friendly: [0x3d, 0x8e, 0x64] as RGB };
const GDP_STOPS: readonly RGB[] = [[0x1b, 0x2a, 0x3b], [0x26, 0x52, 0x70], [0x47, 0x8d, 0xaa], [0xe5, 0xa9, 0x3c]];
const MIL_STOPS: readonly RGB[] = [[0x1b, 0x2a, 0x3b], [0x5d, 0x37, 0x44], [0xb4, 0x45, 0x3d], [0xe8, 0x83, 0x47]];
const STAB_STOPS: readonly RGB[] = [[0xb8, 0x3c, 0x34], [0xc4, 0x86, 0x36], [0x3b, 0x8c, 0x62]];
const TECH_STOPS: readonly RGB[] = [[0x18, 0x25, 0x34], [0x2b, 0x55, 0x78], [0x4b, 0x94, 0xd6], [0xe5, 0xa9, 0x3c]];

/** −100 kırmızı → 0 nötr → +100 yeşil, doğrusal karışım. */
export function relationColor(value: number): string {
  const t = Math.max(-1, Math.min(1, value / 100));
  return lerpColor(RELATION_STOPS.neutral, t < 0 ? RELATION_STOPS.hostile : RELATION_STOPS.friendly, Math.abs(t));
}

export interface HoverInfo {
  countryId: string;
  rawId: string;
  x: number;
  y: number;
}

export interface MapView {
  render(state: GameState, selectedId: string | null, mode?: MapMode): void;
  focusCountry(id: string): void;
  focusFront(aId: string, bId: string): void;
  zoomBy(factor: number): void;
  resetView(): void;
  setFxEnabled(enabled: boolean): void;
  setSimRunning(running: boolean): void;
  destroy(): void;
}

interface ProjectedMeta {
  path: Path2D;
  centroid: [number, number] | null;
  bounds: [[number, number], [number, number]] | null;
  area: number;
}

function drawArc(ctx: CanvasRenderingContext2D, from: [number, number], to: [number, number], k: number): [number, number] {
  const mx = (from[0] + to[0]) / 2;
  const my = (from[1] + to[1]) / 2;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dist = Math.hypot(dx, dy);
  const lift = Math.min(36 / Math.sqrt(k), dist * 0.18);
  const cx = mx - (dy / Math.max(dist, 1)) * lift;
  const cy = my + (dx / Math.max(dist, 1)) * lift;
  ctx.beginPath();
  ctx.moveTo(from[0], from[1]);
  ctx.quadraticCurveTo(cx, cy, to[0], to[1]);
  ctx.stroke();
  // Bezier eğrisinin orta noktası (t = 0.5)
  return [0.25 * from[0] + 0.5 * cx + 0.25 * to[0], 0.25 * from[1] + 0.5 * cy + 0.25 * to[1]];
}

export function createMapView(
  canvas: HTMLCanvasElement,
  map: MapCountry[],
  opts: {
    onSelect(id: string): void;
    onHover?(info: HoverInfo | null): void;
    onWarClick?(enemyId: string): void;
  },
): MapView {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D desteklenmiyor');
  const projection = geoNaturalEarth1();
  const selection = select(canvas);
  let transform: ZoomTransform = zoomIdentity;
  let meta: ProjectedMeta[] = [];
  let sphere = new Path2D();
  let graticule = new Path2D();
  let countryToIndex = new Map<string, number>();
  let labelOrder: number[] = [];
  let current: { state: GameState; selectedId: string | null; mode: MapMode } | null = null;
  let hoveredOwner: string | null = null;
  let hoveredWarKey: string | null = null;
  let animFrame = 0;
  let fxFrame = 0;
  let fxLastTime = 0;
  let fxEnabled = !(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  let simRunning = false;
  let lastWarArcs: WarArcGeometry[] = [];
  const combatFx = new CombatFxEngine();

  // Savaş bölgesi çapraz tarama deseni (60fps performansı için bir kez önbelleklenir)
  const warHatchPattern: CanvasPattern | null = (() => {
    const tile = document.createElement('canvas');
    tile.width = 10;
    tile.height = 10;
    const tctx = tile.getContext('2d');
    if (!tctx) return null;
    tctx.strokeStyle = 'rgba(223, 91, 79, 0.28)';
    tctx.lineWidth = 1.3;
    tctx.beginPath();
    tctx.moveTo(-2, 10);
    tctx.lineTo(10, -2);
    tctx.moveTo(4, 12);
    tctx.lineTo(12, 4);
    tctx.stroke();
    return ctx.createPattern(tile, 'repeat');
  })();

  const zoomBehavior = zoom<HTMLCanvasElement, unknown>()
    .scaleExtent([1, 12])
    .on('zoom', (event: { transform: ZoomTransform }) => {
      transform = event.transform;
      draw();
    });
  selection.call(zoomBehavior);

  function cancelAnim(): void {
    if (animFrame) {
      cancelAnimationFrame(animFrame);
      animFrame = 0;
    }
  }

  function animateTo(target: ZoomTransform, durationMs = 300): void {
    cancelAnim();
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || durationMs <= 0) {
      selection.call(zoomBehavior.transform, target);
      return;
    }
    const start = transform;
    const t0 = performance.now();
    const step = (now: number) => {
      const raw = Math.min(1, (now - t0) / durationMs);
      const ease = 1 - Math.pow(1 - raw, 3);
      const next = zoomIdentity
        .translate(start.x + (target.x - start.x) * ease, start.y + (target.y - start.y) * ease)
        .scale(start.k + (target.k - start.k) * ease);
      selection.call(zoomBehavior.transform, next);
      if (raw < 1) animFrame = requestAnimationFrame(step);
      else animFrame = 0;
    };
    animFrame = requestAnimationFrame(step);
  }

  function resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    projection.fitSize([w, h], SPHERE);
    const toPath = geoPath(projection);
    sphere = new Path2D(toPath(SPHERE) ?? '');
    graticule = new Path2D(toPath(geoGraticule10()) ?? '');
    countryToIndex = new Map();
    meta = map.map((m, idx) => {
      const path = new Path2D(toPath(m.feature) ?? '');
      const c = toPath.centroid(m.mainland);
      const b = toPath.bounds(m.mainland);
      const validC = Number.isFinite(c[0]) && Number.isFinite(c[1]) ? ([c[0], c[1]] as [number, number]) : null;
      const validB = Number.isFinite(b[0][0]) && Number.isFinite(b[1][1]) ? b : null;
      const area = toPath.area(m.mainland);
      if (m.countryId) {
        const prev = countryToIndex.get(m.countryId);
        if (prev === undefined || area > meta[prev]?.area) countryToIndex.set(m.countryId, idx);
      }
      return { path, centroid: validC, bounds: validB, area };
    });
    labelOrder = map
      .map((m, i) => ({ i, area: meta[i].area, playable: m.countryId !== null }))
      .filter((x) => x.playable && x.area > 0)
      .sort((a, b) => b.area - a.area)
      .map((x) => x.i);
    zoomBehavior.translateExtent([[0, 0], [w, h]]).extent([[0, 0], [w, h]]);
    draw();
  }

  function computeScaleBounds(state: GameState, mode: MapMode): { minLog: number; maxLog: number } {
    const countries = Object.values(state.countries);
    if (countries.length === 0) return { minLog: 0, maxLog: 1 };
    if (mode === 'gdp') {
      const vals = countries.map((c) => Math.log10(Math.max(c.gdp, 1e7)));
      return { minLog: Math.min(...vals), maxLog: Math.max(...vals) };
    }
    const vals = countries.map((c) => Math.log10(Math.max(strength(c, state.customModels), 100)));
    return { minLog: Math.min(...vals), maxLog: Math.max(...vals) };
  }

  function countryFill(
    state: GameState,
    owner: string,
    mode: MapMode,
    player: string | null,
    playerAllies: Set<string>,
    playerTrades: Set<string>,
    alliedAny: Set<string>,
    warAny: Set<string>,
    scale: { minLog: number; maxLog: number },
  ): string {
    const c = state.countries[owner];
    if (!c) return COLORS.unplayable;
    if (mode === 'political') {
      if (owner === player) return COLORS.player;
      if (player && isAtWar(state, player, owner)) return COLORS.enemy;
      if (player && playerAllies.has(owner)) return COLORS.ally;
      return COLORS.country;
    }
    if (mode === 'relations') {
      if (owner === player) return COLORS.player;
      return player ? relationColor(getRelation(state, player, owner)) : COLORS.country;
    }
    if (mode === 'gdp') {
      const val = Math.log10(Math.max(c.gdp, 1e7));
      const t = (val - scale.minLog) / Math.max(scale.maxLog - scale.minLog, 0.01);
      return multiStopColor(GDP_STOPS, t);
    }
    if (mode === 'military') {
      const val = Math.log10(Math.max(strength(c, state.customModels), 100));
      const t = (val - scale.minLog) / Math.max(scale.maxLog - scale.minLog, 0.01);
      return multiStopColor(MIL_STOPS, t);
    }
    if (mode === 'stability') {
      return multiStopColor(STAB_STOPS, c.stability / 100);
    }
    if (mode === 'tech') {
      return multiStopColor(TECH_STOPS, techScore(c) / 100);
    }
    // alliances / bloklar
    if (owner === player) return COLORS.player;
    if (player && isAtWar(state, player, owner)) return COLORS.war;
    if (player && playerAllies.has(owner)) return '#3574a8';
    if (player && playerTrades.has(owner)) return COLORS.tradePartner;
    if (warAny.has(owner)) return '#7c2e2b';
    if (alliedAny.has(owner)) return '#29435c';
    return '#1c2a39';
  }

  function centroidOf(id: string): [number, number] | null {
    const idx = countryToIndex.get(id);
    return idx !== undefined ? meta[idx]?.centroid ?? null : null;
  }

  function draw(): void {
    if (!current || !ctx || meta.length === 0) return;
    const { state, selectedId, mode } = current;
    const player = state.playerId;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(transform.x, transform.y);
    ctx.scale(transform.k, transform.k);

    // Okyanus ve ince kartografik enlem/boylam ızgarası
    ctx.fillStyle = COLORS.ocean;
    ctx.fill(sphere);
    ctx.lineWidth = 0.6 / transform.k;
    ctx.strokeStyle = COLORS.graticule;
    ctx.stroke(graticule);
    ctx.lineWidth = 1 / transform.k;
    ctx.strokeStyle = COLORS.sphereStroke;
    ctx.stroke(sphere);

    const alliesMap = alliesIndex(state);
    const diploIndex = buildDiplomacyIndex(state);
    const playerAllies = new Set(player ? (alliesMap[player] ?? []) : []);
    const playerTrades = new Set(player ? (diploIndex.tradePartners[player] ?? []) : []);
    const alliedAny = new Set(Object.keys(alliesMap));
    const warAny = new Set<string>();
    for (const war of Object.values(state.wars)) {
      warAny.add(war.attacker);
      warAny.add(war.defender);
    }
    const scale = mode === 'gdp' || mode === 'military' ? computeScaleBounds(state, mode) : { minLog: 0, maxLog: 1 };

    ctx.lineWidth = 0.55 / transform.k;
    ctx.strokeStyle = COLORS.border;
    map.forEach((m, i) => {
      const owner = m.countryId === null ? null : ownerOf(state, m.countryId);
      ctx.fillStyle =
        owner === null || !state.countries[owner]
          ? COLORS.unplayable
          : countryFill(state, owner, mode, player, playerAllies, playerTrades, alliedAny, warAny, scale);
      ctx.fill(meta[i].path);
      ctx.stroke(meta[i].path);
    });

    // Oyuncu savaş bölgesi çapraz tarama + nefes alan kırmızı sınır vurgusu
    if (player && Object.keys(state.wars).length > 0) {
      const warPulse = fxEnabled ? 0.55 + 0.45 * Math.sin(combatFx.timePhase * 3.2) : 0.8;
      ctx.save();
      map.forEach((m, i) => {
        if (m.countryId !== null && isAtWar(state, player, ownerOf(state, m.countryId))) {
          if (warHatchPattern) {
            ctx.fillStyle = warHatchPattern;
            ctx.fill(meta[i].path);
          }
          ctx.lineWidth = (1.55 + warPulse * 0.65) / transform.k;
          ctx.strokeStyle = `rgba(235, 96, 84, ${(0.65 + warPulse * 0.32).toFixed(3)})`;
          ctx.stroke(meta[i].path);
        }
      });
      ctx.restore();
    }

    // Son 30 günün olay vurgusu
    const recent = new Set(state.recentEvents.map((e) => e.countryId));
    if (recent.size > 0) {
      ctx.lineWidth = 1.35 / transform.k;
      ctx.strokeStyle = COLORS.event;
      map.forEach((m, i) => {
        if (m.countryId !== null && recent.has(ownerOf(state, m.countryId))) ctx.stroke(meta[i].path);
      });
    }

    // Hover sınırı
    if (hoveredOwner && hoveredOwner !== selectedId) {
      ctx.lineWidth = 1.4 / transform.k;
      ctx.strokeStyle = COLORS.hover;
      map.forEach((m, i) => {
        if (m.countryId !== null && ownerOf(state, m.countryId) === hoveredOwner) ctx.stroke(meta[i].path);
      });
    }

    // Seçili ülke sınırı
    if (selectedId) {
      ctx.lineWidth = 2.1 / transform.k;
      ctx.strokeStyle = COLORS.selected;
      map.forEach((m, i) => {
        if (m.countryId !== null && ownerOf(state, m.countryId) === selectedId) ctx.stroke(meta[i].path);
      });
    }

    // Diplomatik yaylar (seçili ülkenin müttefikleri ve bloklar modunda ticaret ortakları)
    const arcFocus = selectedId && state.countries[selectedId] ? selectedId : player;
    if (arcFocus && (mode === 'alliances' || mode === 'relations' || selectedId === arcFocus)) {
      const origin = centroidOf(arcFocus);
      if (origin) {
        const allies = alliesMap[arcFocus] ?? [];
        if (allies.length > 0) {
          ctx.save();
          ctx.strokeStyle = COLORS.allyArc;
          ctx.lineWidth = 1.25 / transform.k;
          for (const partner of allies) {
            const target = centroidOf(partner);
            if (target) drawArc(ctx, origin, target, transform.k);
          }
          ctx.restore();
        }
        if (mode === 'alliances') {
          const trades = diploIndex.tradePartners[arcFocus] ?? [];
          if (trades.length > 0) {
            ctx.save();
            ctx.strokeStyle = COLORS.tradeArc;
            ctx.lineWidth = 0.9 / transform.k;
            ctx.setLineDash([4 / transform.k, 3 / transform.k]);
            for (const partner of trades) {
              const target = centroidOf(partner);
              if (target) drawArc(ctx, origin, target, transform.k);
            }
            ctx.restore();
          }
        }
      }
    }

    // Aktif savaş cephe hatları, kayan çarpışma işaretçisi ve 4 katmanlı canlı çatışma efektleri
    const warsToDraw = Object.entries(state.wars).filter(
      ([, war]) =>
        mode === 'alliances' ||
        mode === 'military' ||
        war.attacker === player ||
        war.defender === player ||
        war.attacker === selectedId ||
        war.defender === selectedId,
    );
    const warArcs: WarArcGeometry[] = [];
    if (warsToDraw.length > 0) {
      ctx.save();
      for (const [key, war] of warsToDraw) {
        const a = centroidOf(war.attacker);
        const b = centroidOf(war.defender);
        if (!a || !b) continue;
        const ctrl = arcControlPoint(a, b, transform.k, 0.18);
        const clashT = Math.max(0.22, Math.min(0.78, 0.5 + (war.control / 100) * 0.28));
        const clash = quadPoint(a, ctrl, b, clashT);
        const isPlayerWar = war.attacker === player || war.defender === player;
        const playerIsAttacker = war.attacker === player;
        const isFocus = isPlayerWar || war.attacker === selectedId || war.defender === selectedId;
        warArcs.push({ key, war, from: a, to: b, ctrl, clash, clashT, isFocus, isPlayerWar, playerIsAttacker });

        if (!fxEnabled) {
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.quadraticCurveTo(ctrl[0], ctrl[1], b[0], b[1]);
          if (war.kind === 'naval') {
            ctx.strokeStyle = 'rgba(75, 148, 214, 0.72)';
            ctx.lineWidth = 2.6 / transform.k;
            ctx.setLineDash([]);
            ctx.stroke();
            ctx.strokeStyle = COLORS.war;
            ctx.lineWidth = 1.4 / transform.k;
            ctx.setLineDash([5 / transform.k, 3 / transform.k]);
            ctx.stroke();
            ctx.setLineDash([]);
          } else {
            ctx.strokeStyle = COLORS.war;
            ctx.lineWidth = 1.65 / transform.k;
            ctx.setLineDash([5 / transform.k, 3 / transform.k]);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          const r = (isFocus ? 4.8 : 3.8) / transform.k;
          ctx.fillStyle = COLORS.warBg;
          ctx.beginPath();
          ctx.arc(clash[0], clash[1], r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = war.kind === 'naval' ? '#4b94d6' : COLORS.war;
          ctx.lineWidth = 1.4 / transform.k;
          ctx.stroke();
        }
      }
      if (fxEnabled) {
        combatFx.onDayChange(state, warArcs, transform.k);
        combatFx.drawWorld(ctx, warArcs, transform.k, hoveredWarKey);
      }
      ctx.restore();
    }
    lastWarArcs = warArcs;

    // Son olay merkez halkaları
    if (recent.size > 0) {
      ctx.save();
      ctx.strokeStyle = COLORS.event;
      ctx.lineWidth = 1.2 / transform.k;
      const r = 5.5 / transform.k;
      for (const cid of recent) {
        const c = centroidOf(cid);
        if (!c) continue;
        ctx.beginPath();
        ctx.arc(c[0], c[1], r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();

    // Ekran uzayında net, çakışmasız ve yakınlaştırmaya duyarlı ülke adları
    drawLabels(state, player, selectedId, w, h);
    if (fxEnabled && warArcs.length > 0) {
      combatFx.drawScreenFloats(ctx, transform);
    }
  }

  function ensureFxLoop(): void {
    const shouldRun = fxEnabled && current !== null && Object.keys(current.state.wars).length > 0;
    if (!shouldRun) {
      if (fxFrame) {
        cancelAnimationFrame(fxFrame);
        fxFrame = 0;
      }
      return;
    }
    if (fxFrame) return;
    fxLastTime = performance.now();
    const tickFx = (now: number) => {
      if (!fxEnabled || !current || Object.keys(current.state.wars).length === 0) {
        fxFrame = 0;
        return;
      }
      const dt = (now - fxLastTime) / 1000;
      fxLastTime = now;
      combatFx.step(dt, simRunning, current.state, lastWarArcs, transform.k);
      draw();
      fxFrame = requestAnimationFrame(tickFx);
    };
    fxFrame = requestAnimationFrame(tickFx);
  }

  function drawLabels(state: GameState, player: string | null, selectedId: string | null, w: number, h: number): void {
    if (!ctx) return;
    const placed: [number, number, number, number][] = [];
    const seen = new Set<string>();
    const fontSize = Math.max(10, Math.min(12.5, 9.5 + Math.log2(transform.k) * 1.1));
    ctx.font = `600 ${fontSize.toFixed(1)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Öncelik sırası: oyuncu ve seçili ülke her zaman önce yerleştirilir
    const priorityIndices: number[] = [];
    if (selectedId) {
      const idx = countryToIndex.get(selectedId);
      if (idx !== undefined) priorityIndices.push(idx);
    }
    if (player && player !== selectedId) {
      const idx = countryToIndex.get(player);
      if (idx !== undefined) priorityIndices.push(idx);
    }
    const ordered = [...priorityIndices, ...labelOrder];
    const minVisualSpan = 34; // ekranda kapladığı minimum genişlik (px)

    for (const idx of ordered) {
      const rawId = map[idx].countryId;
      if (!rawId) continue;
      const owner = ownerOf(state, rawId);
      if (seen.has(owner)) continue;
      const country = state.countries[owner];
      if (!country) continue;
      const isFocus = owner === player || owner === selectedId;
      const span = Math.sqrt(meta[idx].area) * transform.k;
      if (!isFocus && span < minVisualSpan) continue;

      const c = meta[idx].centroid;
      if (!c) continue;
      const sx = c[0] * transform.k + transform.x;
      const sy = c[1] * transform.k + transform.y;
      if (sx < -40 || sx > w + 40 || sy < -20 || sy > h + 20) continue;

      const label = country.name;
      const tw = ctx.measureText(label).width + 10;
      const th = fontSize + 6;
      const box: [number, number, number, number] = [sx - tw / 2, sy - th / 2, sx + tw / 2, sy + th / 2];

      if (!isFocus && placed.some(([x0, y0, x1, y1]) => !(box[2] < x0 || box[0] > x1 || box[3] < y0 || box[1] > y1))) {
        continue;
      }
      placed.push(box);
      seen.add(owner);

      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = COLORS.labelHalo;
      ctx.strokeText(label, sx, sy);
      ctx.fillStyle = owner === player ? COLORS.labelPlayer : COLORS.labelText;
      ctx.fillText(label, sx, sy);
    }
  }

  function focusCountry(id: string): void {
    const idx = countryToIndex.get(id);
    if (idx === undefined) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    const b = meta[idx]?.bounds;
    const c = meta[idx]?.centroid;
    if (!b || !c) return;
    const bw = Math.max(b[1][0] - b[0][0], 14);
    const bh = Math.max(b[1][1] - b[0][1], 14);
    const k = Math.max(2.1, Math.min(6.5, Math.min(w / bw, h / bh) * 0.42));
    const tx = Math.min(0, Math.max(w - w * k, w / 2 - c[0] * k));
    const ty = Math.min(0, Math.max(h - h * k, h / 2 - c[1] * k));
    animateTo(zoomIdentity.translate(tx, ty).scale(k), 320);
  }

  function focusFront(aId: string, bId: string): void {
    const a = centroidOf(aId);
    const b = centroidOf(bId);
    if (!a || !b) {
      focusCountry(bId);
      return;
    }
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const spanX = Math.max(Math.abs(a[0] - b[0]) * 1.65, 65);
    const spanY = Math.max(Math.abs(a[1] - b[1]) * 1.65, 50);
    const k = Math.max(1.5, Math.min(5.2, Math.min(w / spanX, h / spanY) * 0.72));
    const tx = Math.min(0, Math.max(w - w * k, w / 2 - mx * k));
    const ty = Math.min(0, Math.max(h - h * k, h / 2 - my * k));
    animateTo(zoomIdentity.translate(tx, ty).scale(k), 340);
  }

  function zoomBy(factor: number): void {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    const nextK = Math.max(1, Math.min(12, transform.k * factor));
    const cx = (w / 2 - transform.x) / transform.k;
    const cy = (h / 2 - transform.y) / transform.k;
    const tx = Math.min(0, Math.max(w - w * nextK, w / 2 - cx * nextK));
    const ty = Math.min(0, Math.max(h - h * nextK, h / 2 - cy * nextK));
    animateTo(zoomIdentity.translate(tx, ty).scale(nextK), 180);
  }

  function resetView(): void {
    animateTo(zoomIdentity, 260);
  }

  // d3-zoom sürüklemeden sonra gelen tıklamayı bastırır; burada yalnızca gerçek tıklamalar işlenir.
  canvas.addEventListener('click', (event) => {
    // Önce oyuncunun aktif savaş çarpışma işaretçisine tıklanıp tıklanmadığını kontrol et
    if (current && opts.onWarClick && current.state.playerId) {
      const player = current.state.playerId;
      for (const arc of lastWarArcs) {
        if (arc.war.attacker !== player && arc.war.defender !== player) continue;
        const sx = arc.clash[0] * transform.k + transform.x;
        const sy = arc.clash[1] * transform.k + transform.y;
        if (Math.hypot(event.offsetX - sx, event.offsetY - sy) <= 13) {
          const enemy = arc.war.attacker === player ? arc.war.defender : arc.war.attacker;
          opts.onWarClick(enemy);
          return;
        }
      }
    }
    const [x, y] = transform.invert([event.offsetX, event.offsetY]);
    const id = pickCountry(map, invertClick(projection, [x, y]));
    if (id) opts.onSelect(id);
  });

  canvas.addEventListener('mousemove', (event) => {
    if (!current || event.buttons !== 0) {
      if (hoveredOwner !== null || hoveredWarKey !== null) {
        hoveredOwner = null;
        hoveredWarKey = null;
        opts.onHover?.(null);
        draw();
      }
      return;
    }
    // Önce oyuncunun savaş çarpışma nişangâhı üzerinde mi kontrol et
    let nextWarHover: string | null = null;
    if (opts.onWarClick && current.state.playerId) {
      for (const arc of lastWarArcs) {
        if (!arc.isPlayerWar) continue;
        const sx = arc.clash[0] * transform.k + transform.x;
        const sy = arc.clash[1] * transform.k + transform.y;
        if (Math.hypot(event.offsetX - sx, event.offsetY - sy) <= 14) {
          nextWarHover = arc.key;
          break;
        }
      }
    }
    const [x, y] = transform.invert([event.offsetX, event.offsetY]);
    const rawId = pickCountry(map, invertClick(projection, [x, y]));
    const owner = rawId ? ownerOf(current.state, rawId) : null;
    const validOwner = owner && current.state.countries[owner] ? owner : null;
    if (validOwner !== hoveredOwner || nextWarHover !== hoveredWarKey) {
      hoveredOwner = validOwner;
      hoveredWarKey = nextWarHover;
      canvas.style.cursor = nextWarHover || validOwner ? 'pointer' : 'grab';
      draw();
    }
    opts.onHover?.(validOwner && rawId && !nextWarHover ? { countryId: validOwner, rawId, x: event.offsetX, y: event.offsetY } : null);
  });

  canvas.addEventListener('mouseleave', () => {
    if (hoveredOwner !== null || hoveredWarKey !== null) {
      hoveredOwner = null;
      hoveredWarKey = null;
      canvas.style.cursor = 'grab';
      draw();
    }
    opts.onHover?.(null);
  });

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  return {
    render(state, selectedId, mode = 'political') {
      current = { state, selectedId, mode };
      if (meta.length === 0) resize();
      else draw();
      ensureFxLoop();
    },
    focusCountry,
    focusFront,
    zoomBy,
    resetView,
    setFxEnabled(enabled) {
      fxEnabled = enabled;
      if (!enabled) combatFx.clear();
      draw();
      ensureFxLoop();
    },
    setSimRunning(running) {
      simRunning = running;
    },
    destroy() {
      cancelAnim();
      if (fxFrame) {
        cancelAnimationFrame(fxFrame);
        fxFrame = 0;
      }
      resizeObserver.disconnect();
    },
  };
}
