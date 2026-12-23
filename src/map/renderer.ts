import { geoGraticule10, geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, type ZoomTransform } from 'd3-zoom';
import type { MultiLineString } from 'geojson';
import { CAPITALS } from '../data/capitals';
import { STRAITS } from '../data/trade';
import { WorldFx } from './worldFx';
import type { MapEffect } from '../game/mapEffects';
import { alliesIndex, buildDiplomacyIndex } from '../sim/diplomacy/effects';
import { getRelation } from '../sim/diplomacy/relations';
import { strength } from '../sim/military/forces';
import { coalitionAgainst } from '../sim/military/strategy';
import { isAtWar } from '../sim/military/war';
import { techScore } from '../sim/tech/engine';
import { relianceOn } from '../sim/trade/restrictions';
import { tradeLines, type TradeLine } from '../sim/trade/view';
import type { GameState, StraitId, War } from '../sim/types';
import { lerpColor, multiStopColor, type RGB } from './colors';
import { arcControlPoint, CombatFxEngine, quadPoint, type WarArcGeometry } from './combatFx';
import { borderPairKey, invertClick, pickCountry, type MapCountry } from './geo';
import { ambitionArrows, ambitionFill, drawAmbitions, type AmbitionArrow } from './ambitionLayer';
import { drawNuclear, nuclearMarks } from './nuclearLayer';
import { drawTradeLayer, straitMarks, tradeFill, type StraitMark } from './tradeLayer';
import { drawVehicle, shuttle, VEHICLE_SIZE, type Vehicle } from './vehicles';
import { centerOn, clampView, NO_INSETS, usable, type Insets } from './viewport';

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

export type MapMode = 'political' | 'relations' | 'gdp' | 'military' | 'stability' | 'alliances' | 'tech' | 'threat' | 'trade' | 'intents';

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
  { id: 'intents', label: 'Niyetler', key: '0' },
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
  /** Alttan üste harita katmanları; sırayla haritanın alanına eklenir. İlki fare ve dokunmayı alır. */
  readonly layers: readonly HTMLCanvasElement[];
  render(state: GameState, selectedId: string | null, mode?: MapMode): void;
  focusCountry(id: string): void;
  focusFront(aId: string, bId: string): void;
  /** Ülkenin haritanın alanındaki yeri; görünmüyorsa `null`. */
  whereIs(id: string): [number, number] | null;
  zoomBy(factor: number): void;
  resetView(): void;
  /** Haritanın üstünde duran parçaların payı: odaklama kalan alana ortalar. */
  setInsets(insets: Insets): void;
  setFxEnabled(enabled: boolean): void;
  setSimRunning(running: boolean): void;
  /** Dünyada olanları bir kez canlandırır; efektler kapalıysa bir şey yapmaz. */
  play(effects: readonly MapEffect[]): void;
  destroy(): void;
}

/** Ekrana çizilenlerin durumdan süzülmüş özeti (bkz. buildScene). Sayı dizileri harita parçalarının sırasıdır. */
interface Scene {
  state: GameState;
  selectedId: string | null;
  mode: MapMode;
  player: string | null;
  /** Yayların ve ticaret yollarının çıktığı ülke: seçili ülke, yoksa oyuncu. */
  focus: string | null;
  owners: (string | null)[];
  fills: string[];
  unrest: number[];
  warZones: number[];
  captures: { winner: string; loser: string; progress: number }[];
  recent: Set<string>;
  proposals: Set<string>;
  allies: string[];
  trades: string[];
  energy: string[];
  envoys: NonNullable<GameState['envoys']>;
  supply: TradeLine[];
  arrows: AmbitionArrow[]; // Niyetler modunda bilinen hedefler
  nuclear: string[]; // silahlı ülkeler (yalnız Askeri modda)
  marks: StraitMark[];
  wars: [string, War][];
}

interface ProjectedMeta {
  path: Path2D;
  /** Bütün parçalarıyla ülkenin kapladığı alan; ekran dışındaysa boyanmaz. */
  extent: [[number, number], [number, number]] | null;
  centroid: [number, number] | null;
  bounds: [[number, number], [number, number]] | null;
  area: number;
}

/** Çok yoğun ekranlarda (telefon 3×) katmanlar en çok bu yoğunlukta boyanır. */
const MAX_PIXEL_RATIO = 2;
/** İki efekt karesi arasındaki bekleme: 60 Hz ekranda iki karede bir, ~30 kare/sn. */
const FX_REST_MS = 25;
const LONG_PRESS_MS = 450;
const PRESS_SLACK = 8; // parmağın titreme payı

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
    /** Harita kaydı ya da yakınlaştı. */
    onViewChange?(): void;
    /** Sağ tık ya da uzun basış: ülkenin hızlı işleri istenir. */
    onMenu?(id: string, x: number, y: number): void;
    sharedBorders?: Record<string, MultiLineString>;
  },
): MapView {
  // Üç katman: ülkeler (altta), hareketli yollar ve savaşlar, adlar ve vurgular (üstte).
  // Ülkeleri boyamak pahalıdır; her karede değişen yalnızca orta katmandır.
  const layerContext = (layer: HTMLCanvasElement): CanvasRenderingContext2D => {
    const context = layer.getContext('2d');
    if (!context) throw new Error('Canvas 2D desteklenmiyor');
    return context;
  };
  const overlay = (): HTMLCanvasElement => {
    const layer = document.createElement('canvas');
    layer.className = 'map-layer';
    return layer;
  };
  // Örtü: mod ya da sınır değişince eski renkler burada söner; geçişi tarayıcı yapar, harita bir kez boyanır
  const veil = overlay();
  veil.classList.add('map-veil');
  const layers = [canvas, veil, overlay(), overlay()];
  const [ctx, veilCtx, fxCtx, topCtx] = layers.map(layerContext);
  let paintedLook = '';
  let paintedView = '';
  const projection = geoNaturalEarth1();
  const selection = select(canvas);
  const sharedBorders = opts.sharedBorders ?? {};
  let projectedBorders = new Map<string, [number, number][][]>();
  let projectedCapitals: { id: string; name: string; pt: [number, number]; tier: 1 | 2 }[] = [];
  let projectedStraits = new Map<StraitId, [number, number]>();
  let oceanGradient: CanvasGradient | null = null;
  let transform: ZoomTransform = zoomIdentity;
  let insets = NO_INSETS;
  let meta: ProjectedMeta[] = [];
  let sphere = new Path2D();
  let graticule = new Path2D();
  let countryToIndex = new Map<string, number>();
  let labelOrder: number[] = [];
  let current: { state: GameState; selectedId: string | null; mode: MapMode } | null = null;
  let hoveredOwner: string | null = null;
  let hoveredWarKey: string | null = null;
  let width = 0;
  let height = 0;
  let ratio = 1;
  let scene: Scene | null = null;
  let warArcs: WarArcGeometry[] = [];
  let baseKey = ''; // alt ve üst katmanda şu an duran görüntü
  let topKey = '';
  let animFrame = 0;
  let drawFrame = 0;
  let fxFrame = 0;
  let fxTimer = 0;
  let fxLastTime = 0;
  let ambientPhase = 0;
  let fxEnabled = !(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  let simRunning = false;
  const combatFx = new CombatFxEngine();
  const worldFx = new WorldFx();

  // Savaş, ilerleyen işgal, direniş ve ince kara topografya dokusu (60fps için bir kez önbelleklenir)
  const warHatchPattern = makeDiagonalPattern(ctx, 'rgba(223, 91, 79, 0.24)', 10, 1.25);
  const playerCaptureHatch = makeDiagonalPattern(ctx, 'rgba(229, 169, 60, 0.56)', 9, 2.0);
  const enemyCaptureHatch = makeDiagonalPattern(ctx, 'rgba(232, 86, 74, 0.56)', 9, 2.0, true);
  const unrestHatchPattern = makeDiagonalPattern(ctx, 'rgba(229, 110, 66, 0.42)', 12, 1.35, true);
  const landTexturePattern = makeDiagonalPattern(ctx, 'rgba(255, 245, 220, 0.026)', 14, 0.75);

  const zoomBehavior = zoom<HTMLCanvasElement, unknown>()
    .scaleExtent([1, 12])
    .constrain((t) => viewAt(clampView(t.k, t.x, t.y, [width, height], insets), t.k))
    .on('zoom', (event: { transform: ZoomTransform }) => {
      transform = event.transform;
      scheduleDraw();
      opts.onViewChange?.();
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
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    [width, height, ratio] = [w, h, Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1)];
    for (const layer of layers) {
      layer.width = Math.round(w * ratio);
      layer.height = Math.round(h * ratio);
    }
    baseKey = topKey = '';
    scene = null;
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
      const e = m.feature === m.mainland ? b : toPath.bounds(m.feature);
      const extent = Number.isFinite(e[0][0]) && Number.isFinite(e[1][1]) ? e : null;
      return { path, extent, centroid: validC, bounds: validB, area };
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

    oceanGradient = ctx.createRadialGradient(w * 0.5, h * 0.46, Math.min(w, h) * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
    oceanGradient.addColorStop(0, '#122942');
    oceanGradient.addColorStop(0.55, '#0c1d31');
    oceanGradient.addColorStop(1, '#071321');

    zoomBehavior.extent([[0, 0], [w, h]]);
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
    if (mode === 'intents') return owner === player ? COLORS.player : (ambitionFill(state, owner) ?? COLORS.country);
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
    scene: Scene,
    targetOwner: string,
    fromPt: [number, number],
    toPt: [number, number],
    progress: number,
    isPlayerWinning: boolean,
  ): void {
    const dx = toPt[0] - fromPt[0];
    const dy = toPt[1] - fromPt[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) return;
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;
    const hatch = isPlayerWinning ? playerCaptureHatch : enemyCaptureHatch;

    scene.owners.forEach((owner, i) => {
      if (owner !== targetOwner) return;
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

  /** Bir çizimin ülke, savaş ve bağlantı bilgisi; yalnızca durum, seçim ya da mod değişince yeniden kurulur. */
  function buildScene({ state, selectedId, mode }: NonNullable<typeof current>): Scene {
    const player = state.playerId;
    const alliesMap = alliesIndex(state);
    const { tradePartners } = buildDiplomacyIndex(state);
    const focus = selectedId && state.countries[selectedId] ? selectedId : player;
    const playerAllies = new Set(player ? (alliesMap[player] ?? []) : []);
    const playerTrades = new Set(player ? (tradePartners[player] ?? []) : []);
    const playerCoalition = new Set(player ? (coalitionAgainst(state, player)?.members ?? []) : []);
    const alliedAny = new Set(Object.keys(alliesMap));
    const wars = Object.values(state.wars);
    const warAny = new Set(wars.flatMap((war) => [war.attacker, war.defender]));
    const scale = mode === 'gdp' || mode === 'military' ? computeScaleBounds(state, mode) : { minLog: 0, maxLog: 1 };
    const colors = new Map<string, string>();
    const owners = map.map((m) => (m.countryId === null ? null : ownerOf(state, m.countryId)));
    const fills = owners.map((owner) => {
      if (owner === null || !state.countries[owner]) return COLORS.unplayable;
      if (!colors.has(owner)) {
        colors.set(owner, countryFill(state, owner, mode, player, playerAllies, playerTrades, playerCoalition, alliedAny, warAny, scale, focus));
      }
      return colors.get(owner)!;
    });

    const energy = new Set<string>();
    for (const t of Object.values(state.treaties)) {
      if (t.type !== 'energyPact') continue;
      if (t.a === focus) energy.add(t.b);
      else if (t.b === focus) energy.add(t.a);
    }
    const links = focus && mode !== 'trade' && mode !== 'intents' && centroidOf(focus) ? focus : null;
    const tradeArcs = mode === 'political' || mode === 'alliances' || mode === 'gdp' || mode === 'relations';
    return {
      state,
      selectedId,
      mode,
      player,
      focus,
      owners,
      fills,
      unrest: map.flatMap((m, i) => (m.countryId && (state.occupations?.[m.countryId]?.resistance ?? 0) >= 28 ? [i] : [])),
      warZones: player && wars.length > 0 ? owners.flatMap((owner, i) => (owner !== null && isAtWar(state, player, owner) ? [i] : [])) : [],
      // Aktif savaşlarda yönlü ve kademeli işgal taraması (kontrol %4 → %100)
      captures: wars.flatMap((war) => {
        const control = Math.round(war.control);
        if (Math.abs(control) < 4) return [];
        const shown = [player, selectedId].some((id) => id === war.attacker || id === war.defender);
        if (!shown && mode !== 'military' && mode !== 'alliances') return [];
        const [winner, loser] = control > 0 ? [war.attacker, war.defender] : [war.defender, war.attacker];
        return [{ winner, loser, progress: Math.abs(control) / 100 }];
      }),
      recent: new Set(state.recentEvents.map((e) => e.countryId)),
      proposals: new Set((state.incomingProposals ?? []).map((p) => p.from)),
      allies: links ? (alliesMap[links] ?? []) : [],
      trades: links && tradeArcs ? (tradePartners[links] ?? []).filter((id) => !energy.has(id)) : [],
      energy: links ? [...energy] : [],
      envoys: links ? (state.envoys ?? []).filter((e) => e.from === links) : [],
      supply: mode === 'trade' && focus ? tradeLines(state, focus) : [],
      marks: straitMarks(state, mode),
      arrows: mode === 'intents' ? ambitionArrows(state, selectedId) : [],
      nuclear: mode === 'military' ? nuclearMarks(state) : [],
      wars: Object.entries(state.wars).filter(
        ([, war]) =>
          mode === 'alliances' ||
          mode === 'military' ||
          mode === 'threat' ||
          [player, selectedId].some((id) => id === war.attacker || id === war.defender),
      ),
    };
  }

  /** Katmanı temizler ve harita koordinatlarına geçirir; çağıran `restore` eder. */
  function begin(layer: CanvasRenderingContext2D): void {
    layer.setTransform(ratio, 0, 0, ratio, 0, 0);
    layer.clearRect(0, 0, width, height);
    layer.save();
    layer.translate(transform.x, transform.y);
    layer.scale(transform.k, transform.k);
  }

  /** Ülkenin ekranda görünen bir parçası var mı? */
  function onScreen(i: number): boolean {
    const b = meta[i].extent;
    if (!b) return true;
    const { x, y, k } = transform;
    const pad = 6;
    return b[1][0] * k + x > -pad && b[0][0] * k + x < width + pad && b[1][1] * k + y > -pad && b[0][1] * k + y < height + pad;
  }

  /** Alt katman: deniz, ülke renkleri, işgal ve direniş taraması. Görünümü aynı kaldıkça boyanmaz. */
  function paintBase(scene: Scene): void {
    const view = `${transform.x},${transform.y},${transform.k}`;
    const key = [
      view,
      scene.fills.join(),
      scene.unrest.join(),
      scene.warZones.join(),
      scene.captures.map((c) => `${c.winner}>${c.loser}:${c.progress}:${c.winner === scene.player}`).join(),
    ].join('|');
    if (key === baseKey) return;
    const look = `${scene.mode}|${scene.owners.join()}`;
    if (fxEnabled && baseKey !== '' && look !== paintedLook && view === paintedView) {
      veilCtx.setTransform(1, 0, 0, 1, 0, 0);
      veilCtx.drawImage(canvas, 0, 0);
      veil.classList.remove('is-fading');
      void veil.offsetWidth; // canlandırma baştan başlasın
      veil.classList.add('is-fading');
    } else if (view !== paintedView) veil.classList.remove('is-fading'); // harita kayarken eski görüntü asılı kalmasın
    [baseKey, paintedLook, paintedView] = [key, look, view];
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.translate(transform.x, transform.y);
    ctx.scale(transform.k, transform.k);
    const visible = meta.flatMap((_, i) => (onScreen(i) ? [i] : []));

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

    // Kıta sahanlığı / kıyı sığ deniz halesi
    ctx.save();
    ctx.clip(sphere);
    ctx.strokeStyle = COLORS.coastalShelf;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.2, 4.4 / Math.sqrt(transform.k)) / transform.k;
    for (const i of visible) ctx.stroke(meta[i].path);
    ctx.restore();

    ctx.lineWidth = 0.55 / transform.k;
    ctx.strokeStyle = COLORS.border;
    for (const i of visible) {
      const { path } = meta[i];
      ctx.fillStyle = scene.fills[i];
      ctx.fill(path);
      if (landTexturePattern && scene.owners[i] !== null) {
        ctx.fillStyle = landTexturePattern;
        ctx.fill(path);
      }
      ctx.stroke(path);
    }

    // Yüksek direnişli işgal altındaki topraklar üzerinde uyarı taraması
    if (unrestHatchPattern) {
      ctx.fillStyle = unrestHatchPattern;
      for (const i of scene.unrest) ctx.fill(meta[i].path);
    }
    for (const { winner, loser, progress } of scene.captures) {
      const [from, to] = [centroidOf(winner), centroidOf(loser)];
      if (from && to) drawDirectionalCapture(scene, loser, from, to, progress, winner === scene.player);
    }
    // Oyuncunun savaştığı ülkeler: çapraz tarama (nabız gibi atan sınır efekt katmanında)
    if (warHatchPattern) {
      ctx.fillStyle = warHatchPattern;
      for (const i of scene.warZones) ctx.fill(meta[i].path);
    }
    ctx.restore();
  }

  function strokeOwned(layer: CanvasRenderingContext2D, scene: Scene, color: string, lineWidth: number, owned: (owner: string) => boolean): void {
    layer.lineWidth = lineWidth / transform.k;
    layer.strokeStyle = color;
    scene.owners.forEach((owner, i) => {
      if (owner !== null && owned(owner)) layer.stroke(meta[i].path);
    });
  }

  /** Üst katman: olay, fare ve seçim sınırları, başkentler, adlar, geçit simgeleri, pusula. */
  function paintTop(scene: Scene): void {
    const { state, selectedId, player, recent } = scene;
    const key = [
      `${transform.x},${transform.y},${transform.k}`,
      scene.owners.join(),
      [...recent].join(),
      hoveredOwner,
      selectedId,
      player,
      scene.marks.map((m) => `${m.strait}:${m.status}`).join(),
      scene.arrows.map((a) => `${a.from}>${a.to}:${a.kind}:${a.strong}:${a.progress.toFixed(2)}`).join(),
      scene.nuclear.join(),
      `${insets.right},${insets.bottom}`,
    ].join('|');
    if (key === topKey) return;
    topKey = key;
    begin(topCtx);
    if (recent.size > 0) strokeOwned(topCtx, scene, COLORS.event, 1.35, (owner) => recent.has(owner)); // son 30 günün olayları
    if (hoveredOwner && hoveredOwner !== selectedId) strokeOwned(topCtx, scene, COLORS.hover, 1.4, (owner) => owner === hoveredOwner);
    if (selectedId) {
      // Seçili ülke: altın ışık çerçevesi ve net sınır
      strokeOwned(topCtx, scene, 'rgba(229, 169, 60, 0.34)', 4.2, (owner) => owner === selectedId);
      strokeOwned(topCtx, scene, '#f8e6b8', 1.9, (owner) => owner === selectedId);
    }
    if (scene.nuclear.length > 0) drawNuclear(topCtx, scene.nuclear, centroidOf, transform.k);
    if (scene.arrows.length > 0) drawAmbitions(topCtx, scene.arrows, centroidOf, transform.k);
    drawCapitals(topCtx, state, player, selectedId);
    topCtx.restore();

    // Ekran uzayında net, çakışmasız ve yakınlaştırmaya duyarlı ülke adları
    drawLabels(topCtx, state, player, selectedId, width, height);
    // Geçit simgeleri ülke adlarının üstünde: kapalı geçit her modda görünür
    topCtx.save();
    topCtx.translate(transform.x, transform.y);
    topCtx.scale(transform.k, transform.k);
    drawTradeLayer(topCtx, { ...tradeLayer(scene), lines: [], marks: scene.marks });
    topCtx.restore();
    const edge = usable([width, height], insets);
    drawCompassRose(topCtx, width - edge.right, height - edge.bottom);
  }

  const tradeLayer = (scene: Scene) => ({
    focus: scene.focus ?? '',
    at: centroidOf,
    strait: (id: StraitId) => projectedStraits.get(id) ?? null,
    k: transform.k,
    phase: fxEnabled ? ambientPhase : 0,
  });

  /** Efekt katmanında kendiliğinden oynayan bir şey var mı? Yoksa döngü çalışmaz. */
  function hasMotion(scene: Scene): boolean {
    if (worldFx.active || scene.wars.length > 0 || scene.proposals.size > 0 || scene.supply.length > 0) return true;
    return scene.allies.length + scene.trades.length + scene.energy.length + scene.envoys.length > 0;
  }

  /** Orta katman: hareketli yollar, savaş efektleri ve nabız halkaları. */
  function paintFx(scene: Scene): void {
    const ctx = fxCtx;
    const { state, mode, recent } = scene;
    begin(ctx);

    // Oyuncunun savaştığı ülkelerin nefes alan kırmızı sınırı
    if (scene.warZones.length > 0) {
      const warPulse = fxEnabled ? 0.55 + 0.45 * Math.sin(combatFx.timePhase * 3.2) : 0.8;
      ctx.lineWidth = (1.55 + warPulse * 0.65) / transform.k;
      ctx.strokeStyle = `rgba(235, 96, 84, ${(0.65 + warPulse * 0.32).toFixed(3)})`;
      for (const i of scene.warZones) ctx.stroke(meta[i].path);
    }

    // Canlı diplomatik, ticaret, enerji ve elçi koridorları
    const origin = scene.focus ? centroidOf(scene.focus) : null;
    if (origin) {
      const { allies, trades, energy: energyPartners, envoys: activeEnvoys } = scene;
      const vehicles: [Vehicle, ReturnType<typeof shuttle>, string][] = [];
      const nextDoor = (id: string) => scene.focus !== null && (state.neighbors[scene.focus] ?? []).includes(id);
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
          if (fxEnabled) vehicles.push(['jet', shuttle(origin, ctrl, target, ambientPhase * 0.16 + vehicles.length * 0.37), '#9fd0f8']);
        }
        ctx.restore();
      }

      // 2. Ticaret ve gümrük koridorları (altın-kehribar akan kesikli yaylar)
      if (trades.length > 0) {
        ctx.save();
        ctx.strokeStyle = mode === 'alliances' || mode === 'gdp' ? 'rgba(229, 169, 60, 0.66)' : COLORS.tradeArc;
        ctx.lineWidth = (mode === 'gdp' || mode === 'alliances' ? 1.15 : 0.9) / transform.k;
        ctx.setLineDash([4.5 / transform.k, 3.5 / transform.k]);
        ctx.lineDashOffset = dashOffset;
        for (const partner of trades) {
          const target = centroidOf(partner);
          if (!target) continue;
          const { ctrl } = drawArc(ctx, origin, target, transform.k, 0.22);
          if (fxEnabled) vehicles.push([nextDoor(partner) ? 'truck' : 'ship', shuttle(origin, ctrl, target, ambientPhase * 0.09 + vehicles.length * 0.37), '#f4c55b']);
        }
        ctx.restore();
      }

      // 3. Enerji boru hattı ve enerji paktı koridorları (zümrüt yaylar)
      if (energyPartners.length > 0) {
        ctx.save();
        ctx.strokeStyle = COLORS.energyArc;
        ctx.lineWidth = 1.25 / transform.k;
        ctx.setLineDash([6 / transform.k, 3 / transform.k]);
        ctx.lineDashOffset = dashOffset * 1.1;
        for (const partner of energyPartners) {
          const target = centroidOf(partner);
          if (!target) continue;
          const { ctrl } = drawArc(ctx, origin, target, transform.k, 0.12);
          if (fxEnabled) vehicles.push(['tanker', shuttle(origin, ctrl, target, ambientPhase * 0.08 + vehicles.length * 0.37), '#73dba2']);
        }
        ctx.restore();
      }

      // 4. Oyuncunun aktif elçilik görevlendirmeleri
      if (activeEnvoys.length > 0) {
        ctx.save();
        ctx.lineWidth = 1.15 / transform.k;
        for (const env of activeEnvoys) {
          const target = centroidOf(env.to);
          if (!target) continue;
          ctx.strokeStyle = env.mission === 'improve' ? COLORS.envoyArc : COLORS.envoyHostileArc;
          ctx.setLineDash(env.mission === 'improve' ? [2.5 / transform.k, 2.5 / transform.k] : [5 / transform.k, 2.5 / transform.k]);
          ctx.lineDashOffset = dashOffset * 0.85;
          const { mid, ctrl } = drawArc(ctx, origin, target, transform.k, 0.26);
          ctx.setLineDash([]);
          if (fxEnabled) {
            vehicles.push(['plane', shuttle(origin, ctrl, target, ambientPhase * 0.13 + vehicles.length * 0.37), env.mission === 'improve' ? '#d7c8fb' : '#f28b7d']);
            continue;
          }
          ctx.fillStyle = env.mission === 'improve' ? '#c8b4f7' : '#f28b7d';
          ctx.beginPath();
          ctx.arc(mid[0], mid[1], 2.1 / transform.k, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      // Araçlar bütün çizgilerin üstünde gider
      for (const [kind, { at, heading }, color] of vehicles) drawVehicle(ctx, kind, at, heading, VEHICLE_SIZE / transform.k, color);
    }

    // Tedarik yolları (Ticaret modu)
    if (scene.supply.length > 0) drawTradeLayer(ctx, { ...tradeLayer(scene), lines: scene.supply, marks: [] });

    // Aktif savaş cephe hatları, kayan çarpışma işaretçisi ve çok katmanlı canlı çatışma efektleri
    if (warArcs.length > 0) {
      ctx.save();
      if (fxEnabled) {
        combatFx.onDayChange(state, warArcs, transform.k);
        combatFx.drawWorld(ctx, warArcs, transform.k, hoveredWarKey);
      } else {
        for (const arc of warArcs) drawStillFront(ctx, arc);
      }
      ctx.restore();
    }

    // Son olay merkez halkaları ve canlı diplomasi teklifi / kriz işaretçileri
    const pulse = fxEnabled ? 0.5 + 0.5 * Math.sin(ambientPhase * 2.8) : 0.65;
    if (recent.size > 0 || scene.proposals.size > 0) {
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
      for (const sid of scene.proposals) {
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

    if (worldFx.active) {
      const { owners } = scene;
      worldFx.draw(ctx, { k: transform.k, x: transform.x, y: transform.y, ratio, width, centroid: centroidOf, shapes: (id) => meta.filter((_, i) => owners[i] === id).map((m) => m.path) });
    }
    ctx.restore();
    if (fxEnabled && warArcs.length > 0) combatFx.drawScreenFloats(ctx, transform);
  }

  /** Efektler kapalıyken savaş hattı: duran yay ve çarpışma noktası. */
  function drawStillFront(ctx: CanvasRenderingContext2D, { from: a, to: b, ctrl, clash, war, isFocus }: WarArcGeometry): void {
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

  function buildWarArcs({ state, wars, player, selectedId }: Scene): WarArcGeometry[] {
    const arcs: WarArcGeometry[] = [];
    for (const [key, war] of wars) {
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
      arcs.push({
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
    }
    return arcs;
  }

  /** Durum, görünüm ya da vurgu değişince: her katman yalnızca kendi görüntüsü değiştiyse boyanır. */
  function draw(): void {
    if (drawFrame) {
      cancelAnimationFrame(drawFrame);
      drawFrame = 0;
    }
    if (!current || meta.length === 0) return;
    scene ??= buildScene(current);
    warArcs = buildWarArcs(scene);
    paintBase(scene);
    paintFx(scene);
    paintTop(scene);
    ensureFxLoop();
  }

  /** Aynı karede gelen yakınlaştırma ve fare adımlarını tek çizimde toplar. */
  function scheduleDraw(): void {
    drawFrame ||= requestAnimationFrame(() => {
      drawFrame = 0;
      draw();
    });
  }

  function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, outerR: number, innerR: number): void {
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

  function drawCapitals(ctx: CanvasRenderingContext2D, state: GameState, player: string | null, selectedId: string | null): void {
    if (projectedCapitals.length === 0) return;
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

        drawStar(ctx, x, y, (isPlayer ? 3.4 : 2.7) / k, (isPlayer ? 1.45 : 1.15) / k);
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

  function drawCompassRose(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (w < 460 || h < 260) return;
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

  /** Hareketli katmanın döngüsü; oynayan bir şey yokken çalışmaz, çizmeyeceği kareyi istemez. */
  function ensureFxLoop(): void {
    if (!fxEnabled || !scene || !hasMotion(scene)) {
      stopFxLoop();
      return;
    }
    if (fxFrame || fxTimer) return;
    fxLastTime = performance.now();
    fxFrame = requestAnimationFrame(tickFx);
  }

  function stopFxLoop(): void {
    cancelAnimationFrame(fxFrame);
    clearTimeout(fxTimer);
    fxFrame = fxTimer = 0;
  }

  function tickFx(now: number): void {
    fxFrame = 0;
    if (!scene) return;
    const dt = Math.min(0.1, (now - fxLastTime) / 1000);
    fxLastTime = now;
    ambientPhase += dt;
    if (warArcs.length > 0) combatFx.step(dt, simRunning, scene.state, warArcs, transform.k);
    worldFx.step(dt);
    paintFx(scene);
    if (!hasMotion(scene)) return; // son efekt söndü: boş kare istenmez
    fxTimer = window.setTimeout(() => {
      fxTimer = 0;
      fxFrame = requestAnimationFrame(tickFx);
    }, FX_REST_MS);
  }

  function drawLabels(ctx: CanvasRenderingContext2D, state: GameState, player: string | null, selectedId: string | null, w: number, h: number): void {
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

  const viewAt = ([x, y]: [number, number], k: number) => zoomIdentity.translate(x, y).scale(k);

  function visibleSize(): [number, number] {
    const i = usable([width, height], insets);
    return [width - i.left - i.right, height - i.top - i.bottom];
  }

  function focusCountry(id: string): void {
    const idx = countryToIndex.get(id);
    if (idx === undefined) return;
    const [w, h] = [width, height];
    if (w === 0 || h === 0) return;
    const b = meta[idx]?.bounds;
    const c = meta[idx]?.centroid;
    if (!b || !c) return;
    const bw = Math.max(b[1][0] - b[0][0], 14);
    const bh = Math.max(b[1][1] - b[0][1], 14);
    const [vw, vh] = visibleSize();
    const k = Math.max(2.1, Math.min(6.5, Math.min(vw / bw, vh / bh) * 0.42));
    animateTo(viewAt(centerOn(c, k, [w, h], insets), k), 320);
  }

  function focusFront(aId: string, bId: string): void {
    const a = centroidOf(aId);
    const b = centroidOf(bId);
    if (!a || !b) {
      focusCountry(bId);
      return;
    }
    const [w, h] = [width, height];
    if (w === 0 || h === 0) return;
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const spanX = Math.max(Math.abs(a[0] - b[0]) * 1.65, 65);
    const spanY = Math.max(Math.abs(a[1] - b[1]) * 1.65, 50);
    const [vw, vh] = visibleSize();
    const k = Math.max(1.5, Math.min(5.2, Math.min(vw / spanX, vh / spanY) * 0.72));
    animateTo(viewAt(centerOn([mx, my], k, [w, h], insets), k), 340);
  }

  function zoomBy(factor: number): void {
    const [w, h] = [width, height];
    if (w === 0 || h === 0) return;
    const nextK = Math.max(1, Math.min(12, transform.k * factor));
    const i = usable([w, h], insets);
    const middle = transform.invert([(i.left + w - i.right) / 2, (i.top + h - i.bottom) / 2]);
    animateTo(viewAt(centerOn(middle, nextK, [w, h], insets), nextK), 180);
  }

  function resetView(): void {
    animateTo(zoomIdentity, 260);
  }

  // d3-zoom sürüklemeden sonra gelen tıklamayı bastırır; burada yalnızca gerçek tıklamalar işlenir.
  let pressed: { timer: number; x: number; y: number } | null = null;
  let menuShown = false; // uzun basış çarkı açtı: parmak kalkınca gelen tıklama ülke seçmesin
  const askMenu = (x: number, y: number): boolean => {
    const id = current && pickCountry(map, invertClick(projection, transform.invert([x, y])));
    const owner = id ? ownerOf(current!.state, id) : null;
    if (!owner || !current!.state.countries[owner] || !opts.onMenu) return false;
    opts.onMenu(owner, x, y);
    return true;
  };
  const dropPress = () => {
    if (pressed) clearTimeout(pressed.timer);
    pressed = null;
  };
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    dropPress();
    if (!menuShown) askMenu(event.offsetX, event.offsetY); // Android uzun basışta bunu da yollar
  });
  // iOS uzun basışta sağ tık olayı üretmez: süreyi harita tutar
  canvas.addEventListener('pointerdown', (event) => {
    dropPress();
    menuShown = false;
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    const { offsetX: x, offsetY: y } = event;
    pressed = { x, y, timer: window.setTimeout(() => (menuShown = askMenu(x, y)), LONG_PRESS_MS) };
  });
  canvas.addEventListener('pointermove', (event) => {
    if (pressed && Math.hypot(event.offsetX - pressed.x, event.offsetY - pressed.y) > PRESS_SLACK) dropPress();
  });
  for (const end of ['pointerup', 'pointercancel', 'pointerleave'] as const) canvas.addEventListener(end, dropPress);

  canvas.addEventListener('click', (event) => {
    if (menuShown) {
      menuShown = false;
      return;
    }
    // Önce oyuncunun aktif savaş çarpışma işaretçisine tıklanıp tıklanmadığını kontrol et
    if (current && opts.onWarClick && current.state.playerId) {
      const player = current.state.playerId;
      for (const arc of warArcs) {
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
        scheduleDraw();
      }
      return;
    }
    // Önce oyuncunun savaş çarpışma nişangâhı üzerinde mi kontrol et
    let nextWarHover: string | null = null;
    if (opts.onWarClick && current.state.playerId) {
      for (const arc of warArcs) {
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
      scheduleDraw();
    }
    opts.onHover?.(validOwner && rawId && !nextWarHover ? { countryId: validOwner, rawId, x: event.offsetX, y: event.offsetY } : null);
  });

  canvas.addEventListener('mouseleave', () => {
    if (hoveredOwner !== null || hoveredWarKey !== null) {
      hoveredOwner = null;
      hoveredWarKey = null;
      canvas.style.cursor = 'grab';
      scheduleDraw();
    }
    opts.onHover?.(null);
  });

  // Yazı tipi haritadan sonra gelirse adlar yedek yazı tipiyle kalmasın
  const repaintLabels = () => {
    topKey = '';
    draw();
  };
  document.fonts?.addEventListener('loadingdone', repaintLabels);

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  return {
    layers,
    whereIs(id) {
      const c = centroidOf(id);
      if (!c) return null;
      const [x, y] = transform.apply(c);
      return x >= 0 && y >= 0 && x <= width && y <= height ? [x, y] : null;
    },
    render(state, selectedId, mode = 'political') {
      const chosen = selectedId !== null && current !== null && current.selectedId !== selectedId;
      if (current?.state !== state || current.selectedId !== selectedId || current.mode !== mode) scene = null;
      current = { state, selectedId, mode };
      if (chosen && fxEnabled) worldFx.play([{ kind: 'glow', to: selectedId, tone: 'gold' }]);
      if (meta.length === 0) resize();
      else draw();
    },
    focusCountry,
    focusFront,
    zoomBy,
    resetView,
    setInsets(next) {
      if (Object.keys(next).every((side) => next[side as keyof Insets] === insets[side as keyof Insets])) return;
      insets = next;
      const [x, y] = clampView(transform.k, transform.x, transform.y, [width, height], insets);
      if (width > 0 && (x !== transform.x || y !== transform.y)) animateTo(viewAt([x, y], transform.k), 180); // kapanan panelin yerinde boşluk kalmasın
      else scheduleDraw();
    },
    setFxEnabled(enabled) {
      fxEnabled = enabled;
      if (!enabled) {
        combatFx.clear();
        worldFx.clear();
      }
      draw();
    },
    setSimRunning(running) {
      simRunning = running;
    },
    play(effects) {
      if (!fxEnabled || effects.length === 0 || document.hidden) return;
      worldFx.play(effects);
      scheduleDraw();
    },
    destroy() {
      dropPress();
      cancelAnim();
      stopFxLoop();
      cancelAnimationFrame(drawFrame);
      drawFrame = 0;
      document.fonts?.removeEventListener('loadingdone', repaintLabels);
      resizeObserver.disconnect();
    },
  };
}
