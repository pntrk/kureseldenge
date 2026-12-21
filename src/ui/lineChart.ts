const SVG_NS = 'http://www.w3.org/2000/svg';

export interface ChartPoint {
  x: number;
  y: number;
}

export interface LineChartOptions {
  label: string;
  formatY(v: number): string;
  formatX(v: number): string;
  width?: number;
  height?: number;
  color?: string;
}

const PAD = { left: 6, right: 6, top: 18, bottom: 18 };

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, text?: string): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (text !== undefined) el.textContent = text;
  return el;
}

/** Eksen etiketli, üzerine gelince değeri gösteren SVG çizgi grafik. */
export function createLineChart(points: ChartPoint[], opts: LineChartOptions): SVGSVGElement {
  const W = opts.width ?? 240;
  const H = opts.height ?? 104;
  const color = opts.color ?? 'var(--accent, #c9a24a)';
  const valid = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  const last = valid[valid.length - 1];
  const svg = svgEl('svg', {
    class: 'line-chart',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': last ? `${opts.label}: ${opts.formatY(last.y)}` : `${opts.label}: veri yok`,
  });
  if (!last) {
    svg.append(svgEl('text', { class: 'line-chart-empty', x: W / 2, y: H / 2, 'text-anchor': 'middle' }, 'Veri yok'));
    return svg;
  }

  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of valid) {
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const minX = valid[0].x;
  const maxX = last.x;
  const spanY = maxY - minY || Math.abs(maxY) || 1;
  const spanX = maxX - minX || 1;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const px = (x: number) => (valid.length === 1 ? PAD.left + innerW : PAD.left + ((x - minX) / spanX) * innerW);
  const py = (y: number) => (maxY === minY ? PAD.top + innerH / 2 : PAD.top + (1 - (y - minY) / spanY) * innerH);
  const coords = valid.map((p) => [px(p.x), py(p.y)] as const);
  const lineD = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const baseY = PAD.top + innerH;
  const areaD = `${lineD} L${coords[coords.length - 1][0].toFixed(1)} ${baseY} L${coords[0][0].toFixed(1)} ${baseY} Z`;

  svg.append(
    svgEl('line', { class: 'line-chart-grid', x1: PAD.left, x2: W - PAD.right, y1: PAD.top, y2: PAD.top }),
    svgEl('line', { class: 'line-chart-grid', x1: PAD.left, x2: W - PAD.right, y1: baseY, y2: baseY }),
    svgEl('path', { class: 'line-chart-area', d: areaD, fill: color }),
    svgEl('path', { class: 'line-chart-line', d: lineD, stroke: color, fill: 'none' }),
    svgEl('text', { class: 'line-chart-label', x: PAD.left, y: PAD.top - 5 }, opts.formatY(maxY)),
    svgEl('text', { class: 'line-chart-label', x: PAD.left, y: baseY - 4 }, opts.formatY(minY)),
    svgEl('text', { class: 'line-chart-label', x: PAD.left, y: H - 3 }, opts.formatX(minX)),
    svgEl('text', { class: 'line-chart-label', x: W - PAD.right, y: H - 3, 'text-anchor': 'end' }, opts.formatX(maxX)),
  );

  // Üzerine gelince en yakın noktanın değeri
  const cursor = svgEl('line', { class: 'line-chart-cursor', x1: 0, x2: 0, y1: PAD.top, y2: baseY, visibility: 'hidden' });
  const dot = svgEl('circle', { class: 'line-chart-dot', r: 3, cx: 0, cy: 0, fill: color, visibility: 'hidden' });
  const readout = svgEl('text', { class: 'line-chart-readout', x: W - PAD.right, y: PAD.top - 5, 'text-anchor': 'end' }, opts.formatY(last.y));
  const hit = svgEl('rect', { class: 'line-chart-hit', x: 0, y: 0, width: W, height: H, fill: 'transparent' });
  svg.append(cursor, dot, readout, hit);
  hit.addEventListener('mousemove', (e) => {
    const rect = svg.getBoundingClientRect();
    const sx = rect.width > 0 ? ((e.clientX - rect.left) / rect.width) * W : W;
    let best = 0;
    for (let i = 1; i < coords.length; i++) if (Math.abs(coords[i][0] - sx) < Math.abs(coords[best][0] - sx)) best = i;
    const [cx, cy] = coords[best];
    cursor.setAttribute('x1', cx.toFixed(1));
    cursor.setAttribute('x2', cx.toFixed(1));
    cursor.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', cx.toFixed(1));
    dot.setAttribute('cy', cy.toFixed(1));
    dot.setAttribute('visibility', 'visible');
    readout.textContent = `${opts.formatX(valid[best].x)} · ${opts.formatY(valid[best].y)}`;
  });
  hit.addEventListener('mouseleave', () => {
    cursor.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
    readout.textContent = opts.formatY(last.y);
  });
  return svg;
}
