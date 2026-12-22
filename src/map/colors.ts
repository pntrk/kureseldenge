/** Harita renk ölçekleri. */
export type RGB = readonly [number, number, number];

export function lerpColor(a: RGB, b: RGB, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}

export function multiStopColor(stops: readonly RGB[], t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const scaled = k * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  return lerpColor(stops[idx], stops[idx + 1], scaled - idx);
}
