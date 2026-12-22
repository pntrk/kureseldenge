import { geoGraticule10, geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, type ZoomTransform } from 'd3-zoom';
import type { MultiLineString } from 'geojson';
import { CAPITALS } from '../data/capitals';
import { STRAITS } from '../data/trade';
import { alliesIndex, buildDiplomacyIndex } from '../sim/diplomacy/effects';
import { getRelation } from '../sim/diplomacy/relations';
import { strength } from '../sim/military/forces';
import { coalitionAgainst } from '../sim/military/strategy';
import { isAtWar } from '../sim/military/war';
import { techScore } from '../sim/tech/engine';
import { relianceOn } from '../sim/trade/restrictions';
import { tradeLines, type TradeLine } from '../sim/trade/view';
import type { GameState, StraitId } from '../sim/types';
import { lerpColor, multiStopColor, type RGB } from './colors';
import { arcControlPoint, CombatFxEngine, quadPoint, type WarArcGeometry } from './combatFx';
import { borderPairKey, invertClick, pickCountry, type MapCountry } from './geo';
import { drawTradeLayer, straitMarks, tradeFill } from './tradeLayer';

const COLORS = {
  background: '#060e18',
  ocean: '#0c1d30',
  graticule: 'rgba(164, 198, 228, 0.08)',
  sphereStroke: '#223b57',
  sphereBrass: 'rgba(229, 169, 60, 0.22)',
  coastalShelf: 'rgba(72, 138, 196, 0.14)',
  country: '#25374a',
  unplayable: '#141e2a',
  player: '#e5a93c',
  vassal: '#7f6e3c',
  ally: '#2d648f',
  tradePartner: '#2c6f59',
  enemy: '#9f3530',
  coalition: '#8a3552',
  border: '#09131f',
  hover: 'rgba(238, 241, 244, 0.58)',
  selected: '#f6f4ee',
  war: '#df5b4f',
  warBg: 'rgba(15, 27, 41, 0.92)',
  event: '#e5b84b',
  allyArc: 'rgba(75, 148, 214, 0.72)',
  tradeArc: 'rgba(229, 169, 60, 0.56)',
  energyArc: 'rgba(76, 175, 125, 0.68)',
  envoyArc: 'rgba(169, 139, 232, 0.74)',
  envoyHostileArc: 'rgba(224, 114, 108, 0.72)',
  proposalBeacon: '#f5c75d',
  labelText: '#dce5ef',
  labelPlayer: '#fff6e0',
  labelHalo: 'rgba(8, 17, 27, 0.88)',
};

const SPHERE: GeoPermissibleObjects = { type: 'Sphere' };

export type MapMode = 'political' | 'relations' | 'gdp' | 'military' | 'stability' | 'alliances' | 'tech' | 'threat' | 'trade';

export const MAP_MODES: readonly { id: MapMode; label: string; key: string }[] = [
  { id: 'political', label: 'Siyasi', key: '1' },
  { id: 'relations', label: 'İlişkiler', key: '2' },
  { id: 'gdp', label: 'Ekonomi', key: '3' },
  { id: 'military', label: 'Askeri', key: '4' },
  { id: 'stability', label: 'İstikrar', key: '5' },
  { id: 'alliances', label: 'Bloklar', key: '6' },
  { id: 'tech', label: 'Teknoloji', key: '7' },
  { id: 'threat', label: 'Tehdit', key: '8' },
  { id: 'trade', label: 'Ticaret', key: '9' },
];

/** İlhak edilmiş bir bölgenin bugünkü sahibi (yoksa kendisi). */
export function ownerOf(state: GameState, id: string): string {
  return state.annexed[id] ?? id;
}

const RELATION_STOPS = { hostile: [0xc4, 0x48, 0x3a] as RGB, neutral: [0x25, 0x37, 0x4a] as RGB, friendly: [0x3d, 0x8e, 0x64] as RGB };
const GDP_STOPS: readonly RGB[] = [[0x1b, 0x2a, 0x3b], [0x26, 0x52, 0x70], [0x47, 0x8d, 0xaa], [0xe5, 0xa9, 0x3c]];
const MIL_STOPS: readonly RGB[] = [[0x1b, 0x2a, 0x3b], [0x5d, 0x37, 0x44], [0xb4, 0x45, 0x3d], [0xe8, 0x83, 0x47]];
const STAB_STOPS: readonly RGB[] = [[0xb8, 0x3c, 0x34], [0xc4, 0x86, 0x36], [0x3b, 0x8c, 0x62]];
const TECH_STOPS: readonly RGB[] = [[0x18, 0x25, 0x34], [0x2b, 0x55, 0x78], [0x4b, 0x94, 0xd6], [0xe5, 0xa9, 0x3c]];
const THREAT_STOPS: readonly RGB[] = [[0x1d, 0x2c, 0x3d], [0x82, 0x5d, 0x2f], [0xc9, 0x55, 0x3d], [0xb8, 0x26, 0x36]];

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

function drawArc(
  ctx: CanvasRenderingContext2D,
  from: [number, number],
  to: [number, number],
  k: number,
  liftFactor = 0.18,
): { ctrl: [number, number]; mid: [number, number] } {
  const mx = (from[0] + to[0]) / 2;
  const my = (from[1] + to[1]) / 2;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dist = Math.hypot(dx, dy);
  const lift = Math.min(38 / Math.sqrt(k), dist * liftFactor);
  const cx = mx - (dy / Math.max(dist, 1)) * lift;
  const cy = my + (dx / Math.max(dist, 1)) * lift;
  ctx.beginPath();
  ctx.moveTo(from[0], from[1]);
  ctx.quadraticCurveTo(cx, cy, to[0], to[1]);
  ctx.stroke();
  return {
    ctrl: [cx, cy],
    mid: [0.25 * from[0] + 0.5 * cx + 0.25 * to[0], 0.25 * from[1] + 0.5 * cy + 0.25 * to[1]],
  };
}

function makeDiagonalPattern(ctx: CanvasRenderingContext2D, stroke: string, size = 10, lineWidth = 1.4, reverse = false): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;
  tctx.strokeStyle = stroke;
  tctx.lineWidth = lineWidth;
  tctx.beginPath();
  if (!reverse) {
    tctx.moveTo(-2, size);
    tctx.lineTo(size, -2);
    tctx.moveTo(size * 0.4, size + 2);
    tctx.lineTo(size + 2, size * 0.4);
  } else {
    tctx.moveTo(-2, 0);
    tctx.lineTo(size, size + 2);
    tctx.moveTo(size * 0.4, -2);
    tctx.lineTo(size + 2, size * 0.6);
  }
  tctx.stroke();
  return ctx.createPattern(tile, 'repeat');
}

export function createMapView(
  canvas: HTMLCanvasElement,
  map: MapCountry[],
  opts: {
    onSelect(id: string): void;
    onHover?(info: HoverInfo | null): void;
    onWarClick?(enemyId: string): void;
    sharedBorders?: Record<string, MultiLineString>;
  },
): MapView {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D desteklenmiyor');
  const projection = geoNaturalEarth1();
  const selection = select(canvas);
  const sharedBorders = opts.sharedBorders ?? {};
  let projectedBorders = new Map<string, [number, number][][]>();
  let projectedCapitals: { id: string; name: string; pt: [number, number]; tier: 1 | 2 }[] = [];
  let projectedStraits = new Map<StraitId, [number, number]>();
  let tradeView: { state: GameState; focus: string; lines: TradeLine[] } | null = null;
  let oceanGradient: CanvasGradient | null = null;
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
  let ambientPhase = 0;
  let ambientLastDraw = 0;
  let fxEnabled = !(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  let simRunning = false;
  let lastWarArcs: WarArcGeometry[] = [];
  const combatFx = new CombatFxEngine();

  // Savaş, ilerleyen işgal, direniş ve ince kara topografya dokusu (60fps için bir kez önbelleklenir)
  const warHatchPattern = makeDiagonalPattern(ctx, 'rgba(223, 91, 79, 0.24)', 10, 1.25);
  const playerCaptureHatch = makeDiagonalPattern(ctx, 'rgba(229, 169, 60, 0.56)', 9, 2.0);
  const enemyCaptureHatch = makeDiagonalPattern(ctx, 'rgba(232, 86, 74, 0.56)', 9, 2.0, true);
  const unrestHatchPattern = makeDiagonalPattern(ctx, 'rgba(229, 110, 66, 0.42)', 12, 1.35, true);
  const landTexturePattern = makeDiagonalPattern(ctx, 'rgba(255, 245, 220, 0.026)', 14, 0.75);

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

    projectedBorders = new Map();
    for (const [pair, geom] of Object.entries(sharedBorders)) {
      const lines: [number, number][][] = [];
      for (const ring of geom.coordinates) {
        const pts: [number, number][] = [];
        for (const coord of ring) {
          const p = projection([coord[0], coord[1]]);
          if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) pts.push([p[0], p[1]]);
        }
        if (pts.length >= 2) lines.push(pts);
      }
      if (lines.length > 0) projectedBorders.set(pair, lines);
    }

    projectedCapitals = [];
    for (const [cid, spec] of Object.entries(CAPITALS)) {
      const pt = projection(spec.coords);
      if (pt && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
        projectedCapitals.push({ id: cid, name: spec.name, pt: [pt[0], pt[1]], tier: spec.tier });
      }
    }

    projectedStraits = new Map();
    for (const [id, { point }] of Object.entries(STRAITS) as [StraitId, (typeof STRAITS)[StraitId]][]) {
      const pt = projection([point[0], point[1]]);
      if (pt && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) projectedStraits.set(id, [pt[0], pt[1]]);
    }

    if (ctx) {
      oceanGradient = ctx.createRadialGradient(w * 0.5, h * 0.46, Math.min(w, h) * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
      oceanGradient.addColorStop(0, '#122942');
      oceanGradient.addColorStop(0.55, '#0c1d31');
      oceanGradient.addColorStop(1, '#071321');
    }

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
    playerCoalition: Set<string>,
    alliedAny: Set<string>,
    warAny: Set<string>,
    scale: { minLog: number; maxLog: number },
    focus: string | null,
  ): string {
    const c = state.countries[owner];
    if (!c) return COLORS.unplayable;
    if (mode === 'trade') {
      if (owner === focus) return owner === player ? COLORS.player : '#3574a8';
      return tradeFill(focus ? relianceOn(state, focus, owner) : 0);
    }
    if (mode === 'political') {
      if (owner === player) return COLORS.player;
      if (player && isAtWar(state, player, owner)) return COLORS.enemy;
      if (player && c.overlordId === player) return COLORS.vassal;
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
    if (mode === 'threat') {
      if (player && playerCoalition.has(owner)) return COLORS.coalition;
      return multiStopColor(THREAT_STOPS, Math.min(1, (c.threat ?? 0) / 85));
    }
    // alliances / bloklar
    if (owner === player) return COLORS.player;
    if (player && isAtWar(state, player, owner)) return COLORS.war;
    if (player && c.overlordId === player) return COLORS.vassal;
    if (player && playerCoalition.has(owner)) return COLORS.coalition;
    if (player && playerAllies.has(owner)) return '#3574a8';
    if (player && playerTrades.has(owner)) return COLORS.tradePartner;
    if (warAny.has(owner)) return '#7c2e2b';
    if (alliedAny.has(owner)) return '#29435c';
    return '#1c2a39';
  }

  /** Odağın tedarik yolları; aynı gün aynı ülke için bir kez hesaplanır. */
  function tradeLinesOf(state: GameState, focus: string): TradeLine[] {
    if (tradeView?.state !== state || tradeView.focus !== focus) tradeView = { state, focus, lines: tradeLines(state, focus) };
    return tradeView.lines;
  }

  function centroidOf(id: string): [number, number] | null {
    const idx = countryToIndex.get(id);
    return idx !== undefined ? meta[idx]?.centroid ?? null : null;
  }

  /** İki savaşan ülkenin (ilhak edilen bölgeler dahil) tüm paylaşılan kara sınır segmentlerini toplar. */
  function collectWarBorders(state: GameState, att: string, def: string): [number, number][][] {
    const direct = projectedBorders.get(borderPairKey(att, def));
    const lines: [number, number][][] = direct ? [...direct] : [];
    if (Object.keys(state.annexed).length === 0) return lines;
    const attRegions = [att];
    const defRegions = [def];
    for (const [regionId, ownerId] of Object.entries(state.annexed)) {
      if (ownerId === att) attRegions.push(regionId);
      else if (ownerId === def) defRegions.push(regionId);
    }
    if (attRegions.length === 1 && defRegions.length === 1) return lines;
    const seen = new Set<string>([borderPairKey(att, def)]);
    for (const a of attRegions) {
      for (const b of defRegions) {
        const key = borderPairKey(a, b);
        if (seen.has(key)) continue;
        seen.add(key);
        const segs = projectedBorders.get(key);
        if (segs) lines.push(...segs);
      }
    }
    return lines;
  }

  /** Savaş kontrol puanına göre kaybeden ülkenin poligonunda sınır yönünden ilerleyen işgal taraması çizer. */
  function drawDirectionalCapture(
    targetOwner: string,
    fromPt: [number, number],
    toPt: [number, number],
    progress: number,
    isPlayerWinning: boolean,
  ): void {
    if (!ctx || progress < 0.04 || !current) return;
    const state = current.state;
    const dx = toPt[0] - fromPt[0];
    const dy = toPt[1] - fromPt[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) return;
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;
    const hatch = isPlayerWinning ? playerCaptureHatch : enemyCaptureHatch;

    map.forEach((m, i) => {
      if (m.countryId === null || ownerOf(state, m.countryId) !== targetOwner) return;
      const b = meta[i].bounds;
      if (!b) return;
      // Poligonun 4 köşesini (ux, uy) ilerleme eksenine izdüşürüp kapsama aralığını bul
      const corners: [number, number][] = [
        [b[0][0], b[0][1]],
        [b[1][0], b[0][1]],
        [b[1][0], b[1][1]],
        [b[0][0], b[1][1]],
      ];
      let minProj = Infinity;
      let maxProj = -Infinity;
      let minPerp = Infinity;
      let maxPerp = -Infinity;
      for (const [cx, cy] of corners) {
        const pr = cx * ux + cy * uy;
        const pe = cx * px + cy * py;
        if (pr < minProj) minProj = pr;
        if (pr > maxProj) maxProj = pr;
        if (pe < minPerp) minPerp = pe;
        if (pe > maxPerp) maxPerp = pe;
      }
      const cutProj = minProj + (maxProj - minProj) * Math.min(1, progress);
      const pad = 2 / transform.k;
      const p0: [number, number] = [ux * (minProj - pad) + px * (minPerp - pad), uy * (minProj - pad) + py * (minPerp - pad)];
      const p1: [number, number] = [ux * cutProj + px * (minPerp - pad), uy * cutProj + py * (minPerp - pad)];
      const p2: [number, number] = [ux * cutProj + px * (maxPerp + pad), uy * cutProj + py * (maxPerp + pad)];
      const p3: [number, number] = [ux * (minProj - pad) + px * (maxPerp + pad), uy * (minProj - pad) + py * (maxPerp + pad)];

      ctx.save();
      ctx.clip(meta[i].path);
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.lineTo(p3[0], p3[1]);
      ctx.closePath();
      ctx.fillStyle = isPlayerWinning ? 'rgba(229, 169, 60, 0.22)' : 'rgba(223, 91, 79, 0.22)';
      ctx.fill();
      if (hatch) {
        ctx.fillStyle = hatch;
        ctx.fill();
      }
      // İlerleyen işgal cephesi kesim çizgisi
      if (progress < 0.99) {
        ctx.beginPath();
        ctx.moveTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.strokeStyle = isPlayerWinning ? 'rgba(245, 200, 96, 0.9)' : 'rgba(242, 114, 102, 0.9)';
        ctx.lineWidth = 1.6 / transform.k;
        ctx.stroke();
      }
      ctx.restore();
    });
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

    // Okyanus batimetri gradyanı ve ince kartografik enlem/boylam ızgarası
    ctx.fillStyle = oceanGradient ?? COLORS.ocean;
    ctx.fill(sphere);
    ctx.lineWidth = 0.6 / transform.k;
    ctx.strokeStyle = COLORS.graticule;
    ctx.stroke(graticule);
    ctx.lineWidth = 1.15 / transform.k;
    ctx.strokeStyle = COLORS.sphereStroke;
    ctx.stroke(sphere);
    ctx.lineWidth = 0.65 / transform.k;
    ctx.strokeStyle = COLORS.sphereBrass;
    ctx.stroke(sphere);

    const alliesMap = alliesIndex(state);
    const diploIndex = buildDiplomacyIndex(state);
    const playerAllies = new Set(player ? (alliesMap[player] ?? []) : []);
    const playerTrades = new Set(player ? (diploIndex.tradePartners[player] ?? []) : []);
    const playerCoalition = new Set(player ? (coalitionAgainst(state, player)?.members ?? []) : []);
    const alliedAny = new Set(Object.keys(alliesMap));
    const warAny = new Set<string>();
    for (const war of Object.values(state.wars)) {
      warAny.add(war.attacker);
      warAny.add(war.defender);
    }
    const arcFocus = selectedId && state.countries[selectedId] ? selectedId : player;
    const scale = mode === 'gdp' || mode === 'military' ? computeScaleBounds(state, mode) : { minLog: 0, maxLog: 1 };

    // Kıta sahanlığı / kıyı sığ deniz halesi
    ctx.save();
    ctx.clip(sphere);
    ctx.strokeStyle = COLORS.coastalShelf;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.2, 4.4 / Math.sqrt(transform.k)) / transform.k;
    map.forEach((_, i) => {
      ctx.stroke(meta[i].path);
    });
    ctx.restore();

    ctx.lineWidth = 0.55 / transform.k;
    ctx.strokeStyle = COLORS.border;
    map.forEach((m, i) => {
      const owner = m.countryId === null ? null : ownerOf(state, m.countryId);
      ctx.fillStyle =
        owner === null || !state.countries[owner]
          ? COLORS.unplayable
          : countryFill(state, owner, mode, player, playerAllies, playerTrades, playerCoalition, alliedAny, warAny, scale, arcFocus);
      ctx.fill(meta[i].path);
      if (landTexturePattern && owner !== null) {
        ctx.fillStyle = landTexturePattern;
        ctx.fill(meta[i].path);
      }
      ctx.stroke(meta[i].path);
    });

    // Yüksek direnişli işgal altındaki topraklar üzerinde uyarı taraması
    if (unrestHatchPattern && Object.keys(state.occupations ?? {}).length > 0) {
      ctx.save();
      map.forEach((m, i) => {
        if (!m.countryId) return;
        const occ = state.occupations?.[m.countryId];
        if (occ && occ.resistance >= 28) {
          ctx.fillStyle = unrestHatchPattern;
          ctx.fill(meta[i].path);
        }
      });
      ctx.restore();
    }

    // Aktif savaşlarda yönlü ve kademeli işgal taraması (kontrol %4 → %100)
    for (const war of Object.values(state.wars)) {
      if (Math.abs(war.control) < 4) continue;
      const isPlayerWar = war.attacker === player || war.defender === player;
      if (!isPlayerWar && mode !== 'military' && mode !== 'alliances' && war.attacker !== selectedId && war.defender !== selectedId) continue;
      const a = centroidOf(war.attacker);
      const b = centroidOf(war.defender);
      if (!a || !b) continue;
      const attAdvancing = war.control > 0;
      const loser = attAdvancing ? war.defender : war.attacker;
      const winner = attAdvancing ? war.attacker : war.defender;
      drawDirectionalCapture(loser, attAdvancing ? a : b, attAdvancing ? b : a, Math.abs(war.control) / 100, winner === player);
    }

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

    // Seçili ülke altın ışık çerçevesi ve net sınırı
    if (selectedId) {
      ctx.save();
      ctx.lineWidth = 4.2 / transform.k;
      ctx.strokeStyle = 'rgba(229, 169, 60, 0.34)';
      map.forEach((m, i) => {
        if (m.countryId !== null && ownerOf(state, m.countryId) === selectedId) ctx.stroke(meta[i].path);
      });
      ctx.lineWidth = 1.9 / transform.k;
      ctx.strokeStyle = '#f8e6b8';
      map.forEach((m, i) => {
        if (m.countryId !== null && ownerOf(state, m.countryId) === selectedId) ctx.stroke(meta[i].path);
      });
      ctx.restore();
    }

    // Canlı diplomatik, ticaret, enerji ve elçi koridorları
    if (arcFocus && mode !== 'trade') {
      const origin = centroidOf(arcFocus);
      if (origin) {
        const allies = alliesMap[arcFocus] ?? [];
        const trades = diploIndex.tradePartners[arcFocus] ?? [];
        const energyPartners = new Set<string>();
        for (const t of Object.values(state.treaties)) {
          if (t.type !== 'energyPact') continue;
          if (t.a === arcFocus) energyPartners.add(t.b);
          else if (t.b === arcFocus) energyPartners.add(t.a);
        }
        const flowT = fxEnabled ? (ambientPhase * 0.22) % 1 : 0.5;
        const dashOffset = fxEnabled ? -(ambientPhase * 14) / transform.k : 0;

        // 1. Müttefik savunma hatları (kesintisiz lacivert-mavi yay + akan ışık noktası)
        if (allies.length > 0) {
          ctx.save();
          ctx.strokeStyle = COLORS.allyArc;
          ctx.lineWidth = (mode === 'alliances' ? 1.55 : 1.2) / transform.k;
          for (const partner of allies) {
            const target = centroidOf(partner);
            if (!target) continue;
            const { ctrl } = drawArc(ctx, origin, target, transform.k, 0.16);
            if (fxEnabled) {
              const pt = quadPoint(origin, ctrl, target, flowT);
              ctx.fillStyle = '#8ac4f4';
              ctx.beginPath();
              ctx.arc(pt[0], pt[1], 1.85 / transform.k, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }

        // 2. Ticaret ve gümrük koridorları (altın-kehribar akan kesikli yaylar)
        if (trades.length > 0 && (mode === 'political' || mode === 'alliances' || mode === 'gdp' || mode === 'relations')) {
          ctx.save();
          ctx.strokeStyle = mode === 'alliances' || mode === 'gdp' ? 'rgba(229, 169, 60, 0.66)' : COLORS.tradeArc;
          ctx.lineWidth = (mode === 'gdp' || mode === 'alliances' ? 1.15 : 0.9) / transform.k;
          ctx.setLineDash([4.5 / transform.k, 3.5 / transform.k]);
          ctx.lineDashOffset = dashOffset;
          for (const partner of trades) {
            if (energyPartners.has(partner)) continue;
            const target = centroidOf(partner);
            if (!target) continue;
            const { ctrl } = drawArc(ctx, origin, target, transform.k, 0.22);
            if (fxEnabled && (mode === 'alliances' || mode === 'gdp')) {
              const pt = quadPoint(origin, ctrl, target, (flowT + 0.35) % 1);
              ctx.fillStyle = '#f4c55b';
              ctx.beginPath();
              ctx.arc(pt[0], pt[1], 1.5 / transform.k, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }

        // 3. Enerji boru hattı ve enerji paktı koridorları (zümrüt yaylar)
        if (energyPartners.size > 0) {
          ctx.save();
          ctx.strokeStyle = COLORS.energyArc;
          ctx.lineWidth = 1.25 / transform.k;
          ctx.setLineDash([6 / transform.k, 3 / transform.k]);
          ctx.lineDashOffset = dashOffset * 1.1;
          for (const partner of energyPartners) {
            const target = centroidOf(partner);
            if (!target) continue;
            const { ctrl } = drawArc(ctx, origin, target, transform.k, 0.12);
            if (fxEnabled) {
              const pt = quadPoint(origin, ctrl, target, (flowT + 0.65) % 1);
              ctx.fillStyle = '#73dba2';
              ctx.beginPath();
              ctx.arc(pt[0], pt[1], 1.7 / transform.k, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }

        // 4. Oyuncunun aktif elçilik görevlendirmeleri
        const activeEnvoys = (state.envoys ?? []).filter((e) => e.from === arcFocus);
        if (activeEnvoys.length > 0) {
          ctx.save();
          ctx.lineWidth = 1.15 / transform.k;
          for (const env of activeEnvoys) {
            const target = centroidOf(env.to);
            if (!target) continue;
            ctx.strokeStyle = env.mission === 'improve' ? COLORS.envoyArc : COLORS.envoyHostileArc;
            ctx.setLineDash(env.mission === 'improve' ? [2.5 / transform.k, 2.5 / transform.k] : [5 / transform.k, 2.5 / transform.k]);
            ctx.lineDashOffset = dashOffset * 0.85;
            const { mid } = drawArc(ctx, origin, target, transform.k, 0.26);
            ctx.setLineDash([]);
            ctx.fillStyle = env.mission === 'improve' ? '#c8b4f7' : '#f28b7d';
            ctx.beginPath();
            ctx.arc(mid[0], mid[1], 2.1 / transform.k, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
    }

    // Tedarik yolları (Ticaret modu)
    const tradeLayer = {
      focus: arcFocus ?? '',
      at: centroidOf,
      strait: (id: StraitId) => projectedStraits.get(id) ?? null,
      k: transform.k,
      phase: fxEnabled ? ambientPhase : 0,
    };
    if (mode === 'trade' && arcFocus) drawTradeLayer(ctx, { ...tradeLayer, lines: tradeLinesOf(state, arcFocus), marks: [] });

    // Aktif savaş cephe hatları, kayan çarpışma işaretçisi ve çok katmanlı canlı çatışma efektleri
    const warsToDraw = Object.entries(state.wars).filter(
      ([, war]) =>
        mode === 'alliances' ||
        mode === 'military' ||
        mode === 'threat' ||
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
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const span = Math.max(1, Math.hypot(dx, dy));
        const pushDir: [number, number] = [dx / span, dy / span];
        const borderLines = war.kind === 'land' ? collectWarBorders(state, war.attacker, war.defender) : undefined;
        const attC = state.countries[war.attacker];
        const defC = state.countries[war.defender];
        warArcs.push({
          key,
          war,
          from: a,
          to: b,
          ctrl,
          clash,
          clashT,
          isFocus,
          isPlayerWar,
          playerIsAttacker,
          borderLines,
          pushDir,
          theaterSpan: span,
          attForces: attC
            ? { armor: attC.forces.armor, air: attC.forces.air, navy: attC.forces.navy, drones: attC.forces.drones }
            : undefined,
          defForces: defC
            ? { armor: defC.forces.armor, air: defC.forces.air, navy: defC.forces.navy, drones: defC.forces.drones }
            : undefined,
        });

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

    // Son olay merkez halkaları ve canlı diplomasi teklifi / kriz işaretçileri
    const proposalSenders = new Set((state.incomingProposals ?? []).map((p) => p.from));
    const pulse = fxEnabled ? 0.5 + 0.5 * Math.sin(ambientPhase * 2.8) : 0.65;
    if (recent.size > 0 || proposalSenders.size > 0) {
      ctx.save();
      for (const cid of recent) {
        const c = centroidOf(cid);
        if (!c) continue;
        const r = (5.2 + pulse * 2.2) / transform.k;
        ctx.strokeStyle = `rgba(229, 184, 75, ${(0.85 - pulse * 0.45).toFixed(3)})`;
        ctx.lineWidth = 1.15 / transform.k;
        ctx.beginPath();
        ctx.arc(c[0], c[1], r, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (const sid of proposalSenders) {
        const c = centroidOf(sid);
        if (!c) continue;
        const innerR = 3.4 / transform.k;
        const outerR = (5.8 + pulse * 3.2) / transform.k;
        ctx.strokeStyle = `rgba(245, 199, 93, ${(0.92 - pulse * 0.52).toFixed(3)})`;
        ctx.lineWidth = 1.25 / transform.k;
        ctx.beginPath();
        ctx.arc(c[0], c[1], outerR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(245, 199, 93, 0.22)';
        ctx.beginPath();
        ctx.arc(c[0], c[1], innerR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = COLORS.proposalBeacon;
        ctx.lineWidth = 1 / transform.k;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Başkent yıldız ve çift halka işaretçileri
    drawCapitals(state, player, selectedId);

    ctx.restore();

    // Ekran uzayında net, çakışmasız ve yakınlaştırmaya duyarlı ülke adları
    drawLabels(state, player, selectedId, w, h);
    // Geçit simgeleri ülke adlarının üstünde: kapalı geçit her modda görünür
    ctx.save();
    ctx.translate(transform.x, transform.y);
    ctx.scale(transform.k, transform.k);
    drawTradeLayer(ctx, { ...tradeLayer, lines: [], marks: straitMarks(state, mode) });
    ctx.restore();
    if (fxEnabled && warArcs.length > 0) {
      combatFx.drawScreenFloats(ctx, transform);
    }
    drawCompassRose(w, h);
  }

  function drawStar(cx: number, cy: number, outerR: number, innerR: number): void {
    if (!ctx) return;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawCapitals(state: GameState, player: string | null, selectedId: string | null): void {
    if (!ctx || projectedCapitals.length === 0) return;
    const k = transform.k;
    ctx.save();
    for (const cap of projectedCapitals) {
      // İlhak edilmiş eski devlet başkentlerini gizle
      if (!state.countries[cap.id]) continue;
      const isPlayer = cap.id === player;
      const isSelected = cap.id === selectedId;
      if (!isPlayer && !isSelected) {
        if (cap.tier === 1 && k < 1.55) continue;
        if (cap.tier === 2 && k < 2.7) continue;
      }
      const [x, y] = cap.pt;
      if (isPlayer || isSelected) {
        const ringR = (isPlayer ? 5.2 : 4.4) / k;
        ctx.beginPath();
        ctx.arc(x, y, ringR, 0, Math.PI * 2);
        ctx.fillStyle = isPlayer ? 'rgba(229, 169, 60, 0.24)' : 'rgba(248, 230, 184, 0.18)';
        ctx.fill();
        ctx.strokeStyle = isPlayer ? '#f4c55b' : '#eef1f4';
        ctx.lineWidth = 1.1 / k;
        ctx.stroke();

        drawStar(x, y, (isPlayer ? 3.4 : 2.7) / k, (isPlayer ? 1.45 : 1.15) / k);
        ctx.fillStyle = isPlayer ? '#fff3cf' : '#f4c55b';
        ctx.fill();
      } else {
        const r = (cap.tier === 1 ? 2.1 : 1.65) / k;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = '#08111b';
        ctx.fill();
        ctx.strokeStyle = 'rgba(229, 184, 88, 0.78)';
        ctx.lineWidth = 0.9 / k;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, r * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = '#f2d38a';
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawCompassRose(w: number, h: number): void {
    if (!ctx || w < 460 || h < 260) return;
    const cx = w - 42;
    const cy = h - 42;
    const r = 18;
    ctx.save();
    ctx.globalAlpha = 0.58;
    ctx.translate(cx, cy);

    // Dış kadran halkası
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8, 17, 27, 0.56)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(229, 169, 60, 0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 4 ana yön oku
    ctx.beginPath();
    ctx.moveTo(0, -r + 2);
    ctx.lineTo(3.2, -3.2);
    ctx.lineTo(r - 4, 0);
    ctx.lineTo(3.2, 3.2);
    ctx.lineTo(0, r - 4);
    ctx.lineTo(-3.2, 3.2);
    ctx.lineTo(-r + 4, 0);
    ctx.lineTo(-3.2, -3.2);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(229, 169, 60, 0.55)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Kuzey pirinç ok ucu
    ctx.beginPath();
    ctx.moveTo(0, -r + 2);
    ctx.lineTo(2.8, -2.5);
    ctx.lineTo(0, 0);
    ctx.lineTo(-2.8, -2.5);
    ctx.closePath();
    ctx.fillStyle = '#e5a93c';
    ctx.fill();

    // "K" (Kuzey) ibaresi
    ctx.font = '600 8px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#f2c86b';
    ctx.fillText('K', 0, -r - 3);
    ctx.restore();
  }

  function hasAmbientVisuals(): boolean {
    if (!current) return false;
    const st = current.state;
    if (Object.keys(st.wars).length > 0) return true;
    if ((st.incomingProposals?.length ?? 0) > 0) return true;
    if ((st.envoys?.length ?? 0) > 0) return true;
    const focus = current.selectedId && st.countries[current.selectedId] ? current.selectedId : st.playerId;
    if (!focus) return false;
    if (current.mode === 'trade') return true;
    return Object.values(st.treaties).some((t) => t.a === focus || t.b === focus);
  }

  function ensureFxLoop(): void {
    const shouldRun = fxEnabled && current !== null && hasAmbientVisuals();
    if (!shouldRun) {
      if (fxFrame) {
        cancelAnimationFrame(fxFrame);
        fxFrame = 0;
      }
      return;
    }
    if (fxFrame) return;
    fxLastTime = performance.now();
    ambientLastDraw = fxLastTime;
    const tickFx = (now: number) => {
      if (!fxEnabled || !current || !hasAmbientVisuals()) {
        fxFrame = 0;
        return;
      }
      const dt = Math.min(0.1, (now - fxLastTime) / 1000);
      fxLastTime = now;
      ambientPhase += dt;
      const hasWars = Object.keys(current.state.wars).length > 0;
      if (hasWars) {
        combatFx.step(dt, simRunning, current.state, lastWarArcs, transform.k);
        draw();
      } else if (now - ambientLastDraw >= 45) {
        // Savaş yokken zarif diplomasi/ticaret akışı için ~22fps hafif yenileme
        ambientLastDraw = now;
        draw();
      }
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

    // Yakınlaştırıldığında başkent adlarını ince altın-gri tipografiyle yerleştir (çakışma korumalı)
    if (transform.k >= 1.65 && projectedCapitals.length > 0) {
      ctx.save();
      ctx.font = '500 9.5px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      for (const cap of projectedCapitals) {
        if (!state.countries[cap.id]) continue;
        const isFocus = cap.id === player || cap.id === selectedId;
        if (!isFocus && cap.tier === 1 && transform.k < 2.35) continue;
        if (!isFocus && cap.tier === 2 && transform.k < 4.0) continue;
        const sx = cap.pt[0] * transform.k + transform.x + 7;
        const sy = cap.pt[1] * transform.k + transform.y;
        if (sx < 0 || sx > w - 30 || sy < 8 || sy > h - 8) continue;
        const tw = ctx.measureText(cap.name).width + 6;
        const box: [number, number, number, number] = [sx - 2, sy - 6, sx + tw, sy + 6];
        if (!isFocus && placed.some(([x0, y0, x1, y1]) => !(box[2] < x0 || box[0] > x1 || box[3] < y0 || box[1] > y1))) {
          continue;
        }
        placed.push(box);
        ctx.lineWidth = 2.6;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(6, 14, 24, 0.9)';
        ctx.strokeText(cap.name, sx, sy);
        ctx.fillStyle = isFocus ? '#f7d687' : 'rgba(219, 200, 152, 0.88)';
        ctx.fillText(cap.name, sx, sy);
      }
      ctx.restore();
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
