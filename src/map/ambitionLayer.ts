import { ambitionLine } from '../game/ambitions';
import type { AmbitionKind, GameState } from '../sim/types';

type Point = readonly [number, number];

export const MAX_ARROWS = 40;

/** Türün ülke dolgusu ve ok rengi. */
export const AMBITION_COLORS: Record<AmbitionKind | 'secret', { fill: string; line: string }> = {
  dominate: { fill: '#82332f', line: '#f27468' },
  contain: { fill: '#5b3d80', line: '#bd95f5' },
  shelter: { fill: '#2a5c8c', line: '#74bdf6' },
  surpass: { fill: '#5e5846', line: '#ddd0a4' },
  selfRely: { fill: '#3a7040', line: '#83d17f' },
  circle: { fill: '#1f6b70', line: '#58cdd0' },
  secret: { fill: '#4a5463', line: '#9aa8ba' },
};

export interface AmbitionArrow {
  from: string;
  to: string;
  kind: AmbitionKind;
  progress: number; // 0–1
  strong: boolean; // seçili ülkeyi ya da oyuncuyu ilgilendirir
}

/** Ülkenin "Niyetler" modundaki rengi; niyeti yoksa `null`. */
export function ambitionFill(state: GameState, id: string): string | null {
  const line = ambitionLine(state, id);
  return line ? AMBITION_COLORS[line.kind ?? 'secret'].fill : null;
}

const isThreat = (kind: AmbitionKind) => kind === 'dominate' || kind === 'contain';
const isEconomic = (kind: AmbitionKind) => kind === 'surpass' || kind === 'selfRely';

/** Çizilecek oklar: yalnız bilinen niyetler; ekonomik olanlar yalnız seçiliyi ya da oyuncuyu ilgilendiriyorsa. Seçiliyi ve oyuncuyu ilgilendirenler, sonra tehditler, sonra büyük ülkeler önde. */
export function ambitionArrows(state: GameState, selected: string | null): AmbitionArrow[] {
  const arrows: AmbitionArrow[] = [];
  for (const from in state.ambitions?.active) {
    if (!state.countries[from]) continue;
    const line = ambitionLine(state, from);
    if (!line?.kind || !line.target || !state.countries[line.target]) continue;
    const { kind, target: to, progress } = line;
    const strong = to === state.playerId || from === selected || to === selected;
    if (strong || !isEconomic(kind)) arrows.push({ from, to, kind, progress, strong });
  }
  const rank = (a: AmbitionArrow) => (a.strong ? 2 : 0) + (isThreat(a.kind) ? 1 : 0);
  return arrows.sort((a, b) => rank(b) - rank(a) || state.countries[b.from].gdp - state.countries[a.from].gdp || (a.from < b.from ? -1 : 1)).slice(0, MAX_ARROWS);
}

/** Niyet okları (harita koordinatlarında). Durağandır: yalnız üst katman yenilenince çizilir. */
export function drawAmbitions(ctx: CanvasRenderingContext2D, arrows: readonly AmbitionArrow[], at: (id: string) => Point | null, k: number): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (const arrow of [...arrows].reverse()) {
    const [start, end] = [at(arrow.from), at(arrow.to)];
    if (!start || !end) continue;
    const [dx, dy] = [end[0] - start[0], end[1] - start[1]];
    const length = Math.hypot(dx, dy);
    if (length * k < 14) continue; // bu yakınlıkta ok seçilmez
    const width = (1.3 + arrow.progress * 2.2) / k;
    const head = Math.min((6 + arrow.progress * 4) / k, length * 0.45);
    const lift = Math.min(34 / Math.sqrt(k), length * 0.18);
    const via: Point = [(start[0] + end[0]) / 2 - (dy / length) * lift, (start[1] + end[1]) / 2 + (dx / length) * lift];
    const angle = Math.atan2(end[1] - via[1], end[0] - via[0]);
    const neck: Point = [end[0] - Math.cos(angle) * head * 0.8, end[1] - Math.sin(angle) * head * 0.8];
    ctx.globalAlpha = arrow.strong ? 1 : 0.6;
    ctx.beginPath();
    ctx.moveTo(start[0], start[1]);
    ctx.quadraticCurveTo(via[0], via[1], neck[0], neck[1]);
    ctx.strokeStyle = 'rgba(8, 17, 27, 0.7)';
    ctx.lineWidth = width + 1.8 / k;
    ctx.stroke();
    ctx.strokeStyle = AMBITION_COLORS[arrow.kind].line;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(end[0], end[1]);
    ctx.lineTo(end[0] - Math.cos(angle - 0.45) * head, end[1] - Math.sin(angle - 0.45) * head);
    ctx.lineTo(end[0] - Math.cos(angle + 0.45) * head, end[1] - Math.sin(angle + 0.45) * head);
    ctx.closePath();
    ctx.fillStyle = AMBITION_COLORS[arrow.kind].line;
    ctx.fill();
  }
  ctx.restore();
}
