type Point = readonly [number, number];

/** Yollarda giden araçlar; kuşbakışı, burnu doğuya bakar. */
export type Vehicle = 'ship' | 'jet' | 'plane' | 'truck' | 'tanker';

/** Aracın ekrandaki büyüklüğü: 1 iken gemi 11 piksel boyundadır. */
export const VEHICLE_SIZE = 1.45;

const SHAPES: Record<Vehicle, readonly Point[]> = {
  ship: [[5.5, 0], [3, 1.7], [-4.5, 1.7], [-5.2, 0.9], [-5.2, -0.9], [-4.5, -1.7], [3, -1.7]],
  tanker: [[6, 0], [4.4, 1.9], [-5, 1.9], [-6, 0], [-5, -1.9], [4.4, -1.9]],
  truck: [[4.4, -1.5], [4.4, 1.5], [2, 1.5], [2, 1.9], [-4.2, 1.9], [-4.2, -1.9], [2, -1.9], [2, -1.5]],
  jet: [[6, 0], [1.6, 1], [-2.6, 4.2], [-3.2, 3.6], [-1.9, 1], [-4.4, 1.9], [-4, 0], [-4.4, -1.9], [-1.9, -1], [-3.2, -3.6], [-2.6, -4.2], [1.6, -1]],
  plane: [[5.6, 0], [4.4, 0.8], [1.4, 0.8], [-0.8, 5], [-2, 5], [-0.9, 0.8], [-3.4, 0.7], [-4.4, 2], [-5.2, 2], [-4.7, 0], [-5.2, -2], [-4.4, -2], [-3.4, -0.7], [-0.9, -0.8], [-2, -5], [-0.8, -5], [1.4, -0.8], [4.4, -0.8]],
};

/** Aracı `at` noktasına, `heading` yönünde çizer. `size`: harita biriminde bir ekran pikseli. */
export function drawVehicle(ctx: CanvasRenderingContext2D, kind: Vehicle, at: Point, heading: Point, size: number, color: string): void {
  const length = Math.hypot(heading[0], heading[1]);
  if (!(length > 0)) return;
  const [cos, sin] = [(heading[0] / length) * size, (heading[1] / length) * size];
  ctx.beginPath();
  SHAPES[kind].forEach(([x, y], i) => {
    const [px, py] = [at[0] + x * cos - y * sin, at[1] + x * sin + y * cos];
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.lineWidth = 1.6 * size;
  ctx.strokeStyle = 'rgba(8, 17, 27, 0.85)';
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
}

/** Yolun `t` anındaki yeri ve yönü (ikinci derece eğri). */
export function along(a: Point, c: Point, b: Point, t: number): { at: Point; heading: Point } {
  const u = 1 - t;
  return {
    at: [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]],
    heading: [2 * u * (c[0] - a[0]) + 2 * t * (b[0] - c[0]), 2 * u * (c[1] - a[1]) + 2 * t * (b[1] - c[1])],
  };
}

/** Gidip gelen aracın yolu: önce ileri, sonra geri. */
export function shuttle(a: Point, c: Point, b: Point, phase: number): { at: Point; heading: Point } {
  const p = ((phase % 2) + 2) % 2;
  if (p < 1) return along(a, c, b, p);
  const back = along(a, c, b, 2 - p);
  return { at: back.at, heading: [-back.heading[0], -back.heading[1]] };
}
