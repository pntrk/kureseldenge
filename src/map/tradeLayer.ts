import { STRAITS } from '../data/trade';
import { STRAIT_NAMES } from '../sim/trade/goods';
import { straitStatus, type StraitStatus, type TradeLine } from '../sim/trade/view';
import type { GameState, StraitId } from '../sim/types';
import { multiStopColor, type RGB } from './colors';
import { drawVehicle, VEHICLE_SIZE } from './vehicles';
import type { MapMode } from './renderer';

type Point = readonly [number, number];

const STRAIT_IDS = Object.keys(STRAITS) as StraitId[];
const FILL_STOPS: readonly RGB[] = [[0x1b, 0x2a, 0x3b], [0x5f, 0x55, 0x3d], [0xe5, 0xa9, 0x3c]];
const FULL_NEED = 0.3; // bu bağımlılıkta renk altına, çizgi en kalına ulaşır
const LABEL_ZOOM = 1.65;
const LINE_COLORS: Record<TradeLine['status'], string> = {
  open: 'rgba(244, 197, 91, 0.82)',
  risk: 'rgba(240, 150, 84, 0.9)',
  cut: 'rgba(235, 96, 84, 0.95)',
};
export const MARK_COLORS: Record<StraitStatus, string> = { open: '#f4e3b5', limited: '#f4c55b', closed: '#f27266', forced: '#6db6f2' };

/** Odaktaki ülkenin bu ülkeye bağımlılığının rengi. */
export function tradeFill(need: number): string {
  return multiStopColor(FILL_STOPS, need / FULL_NEED);
}

export interface StraitMark {
  strait: StraitId;
  status: StraitStatus;
}

/** Çizilecek geçit simgeleri: Ticaret modunda hepsi, öteki modlarda yalnız açık olmayanlar. */
export function straitMarks(state: GameState, mode: MapMode): StraitMark[] {
  const marks = STRAIT_IDS.map((strait) => ({ strait, status: straitStatus(state, strait) }));
  return mode === 'trade' ? marks : marks.filter((m) => m.status !== 'open');
}

export interface TradeLayerInput {
  focus: string; // yolların vardığı ülke
  lines: readonly TradeLine[];
  marks: readonly StraitMark[];
  at(id: string): Point | null;
  strait(id: StraitId): Point | null;
  k: number; // yakınlaştırma
  phase: number; // akış animasyonu (0 ise durağan)
}

/** İki nokta arasındaki yayın denetim noktası. */
function bend(from: Point, to: Point, k: number): Point {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.max(Math.hypot(dx, dy), 1);
  const lift = Math.min(30 / Math.sqrt(k), length * 0.14);
  return [(from[0] + to[0]) / 2 - (dy / length) * lift, (from[1] + to[1]) / 2 + (dx / length) * lift];
}

function dot(ctx: CanvasRenderingContext2D, [x, y]: Point, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawLine(ctx: CanvasRenderingContext2D, line: TradeLine, points: Point[], k: number, flow: number | null): void {
  const color = LINE_COLORS[line.status];
  ctx.strokeStyle = color;
  ctx.lineWidth = (0.8 + 2.2 * Math.min(1, line.need / FULL_NEED)) / k;
  ctx.setLineDash(line.status === 'cut' ? [6 / k, 5 / k] : line.status === 'risk' ? [1.5 / k, 3.5 / k] : []);
  const bends = line.land ? null : points.slice(1).map((to, i) => bend(points[i], to, k));
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  points.slice(1).forEach((to, i) => {
    if (bends) ctx.quadraticCurveTo(bends[i][0], bends[i][1], to[0], to[1]);
    else ctx.lineTo(to[0], to[1]);
  });
  ctx.stroke();
  if (flow === null || line.status === 'cut') return;
  // Malı getiren araç
  const position = flow * (points.length - 1);
  const leg = Math.min(points.length - 2, Math.floor(position));
  const t = position - leg;
  const [a, b] = [points[leg], points[leg + 1]];
  const c = bends ? bends[leg] : ([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const);
  const mix = (i: 0 | 1) => (1 - t) ** 2 * a[i] + 2 * (1 - t) * t * c[i] + t * t * b[i];
  ctx.setLineDash([]);
  const heading: Point = [2 * (1 - t) * (c[0] - a[0]) + 2 * t * (b[0] - c[0]), 2 * (1 - t) * (c[1] - a[1]) + 2 * t * (b[1] - c[1])];
  drawVehicle(ctx, line.land ? 'truck' : 'ship', [mix(0), mix(1)], heading, VEHICLE_SIZE / k, '#f8dc94');
}

function drawMark(ctx: CanvasRenderingContext2D, { strait, status }: StraitMark, [x, y]: Point, k: number): void {
  const r = 5 / k;
  const color = MARK_COLORS[status];
  dot(ctx, [x, y], r, 'rgba(8, 17, 27, 0.9)');
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5 / k;
  ctx.stroke();
  if (status === 'limited') {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.fill();
  } else if (status === 'closed') {
    const d = r * 0.5;
    ctx.beginPath();
    ctx.moveTo(x - d, y - d);
    ctx.lineTo(x + d, y + d);
    ctx.moveTo(x + d, y - d);
    ctx.lineTo(x - d, y + d);
    ctx.stroke();
  } else if (status === 'forced') {
    dot(ctx, [x, y], r * 0.4, color);
  }
  if (k < LABEL_ZOOM) return;
  ctx.font = `600 ${11 / k}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(8, 17, 27, 0.88)';
  ctx.lineWidth = 3 / k;
  ctx.strokeText(STRAIT_NAMES[strait], x + 8 / k, y);
  ctx.fillStyle = color;
  ctx.fillText(STRAIT_NAMES[strait], x + 8 / k, y);
}

/** Odaktaki ülkenin tedarik yolları ve geçit simgeleri (harita koordinatlarında). */
export function drawTradeLayer(ctx: CanvasRenderingContext2D, input: TradeLayerInput): void {
  const { focus, lines, marks, k, phase } = input;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const end = input.at(focus);
  if (end) {
    // İnce yollar altta, en büyük paylar üstte kalsın
    [...lines].reverse().forEach((line, i) => {
      const start = input.at(line.seller);
      if (!start) return;
      const via = line.straits.map((s) => input.strait(s)).filter((p) => p !== null);
      drawLine(ctx, line, [start, ...via, end], k, phase > 0 ? (phase * 0.16 + i * 0.29) % 1 : null);
    });
  }
  ctx.setLineDash([]);
  for (const mark of marks) {
    const point = input.strait(mark.strait);
    if (point) drawMark(ctx, mark, point, k);
  }
  ctx.restore();
}
