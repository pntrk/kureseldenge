import type { GameState } from '../sim/types';

type Point = [number, number];
export const NUCLEAR_COLOR = '#f4d35e';

/** Askeri haritada işaretlenecek ülkeler: silahı olanlar (herkesçe bilinir). */
export const nuclearMarks = (state: GameState): string[] => Object.keys(state.nuclear?.arms ?? {}).filter((id) => state.countries[id]).sort();

/** Ülkenin ortasına üç kanatlı küçük işaret; boyu ekranda sabittir. */
export function drawNuclear(ctx: CanvasRenderingContext2D, ids: readonly string[], at: (id: string) => Point | null, k: number): void {
  ctx.save();
  for (const id of ids) {
    const p = at(id);
    if (!p) continue;
    const [x, y] = [p[0], p[1] - 11 / k]; // ülke adının üstünde
    ctx.beginPath();
    ctx.arc(x, y, 7.5 / k, 0, 2 * Math.PI);
    ctx.fillStyle = 'rgba(8, 17, 27, 0.85)';
    ctx.fill();
    ctx.lineWidth = 1 / k;
    ctx.strokeStyle = NUCLEAR_COLOR;
    ctx.stroke();
    ctx.fillStyle = NUCLEAR_COLOR;
    for (const turn of [-150, -30, 90]) {
      const [a, b] = [((turn - 28) * Math.PI) / 180, ((turn + 28) * Math.PI) / 180];
      ctx.beginPath();
      ctx.arc(x, y, 5.6 / k, a, b);
      ctx.arc(x, y, 1.9 / k, b, a, true);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(x, y, 0.9 / k, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
}
