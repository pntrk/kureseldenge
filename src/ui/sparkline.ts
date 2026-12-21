import { h } from './dom';

const SVG_NS = 'http://www.w3.org/2000/svg';

export interface SparklineOptions {
  label: string;
  values: number[];
  formattedCurrent: string;
  strokeColor: string;
  higherIsBetter?: boolean;
}

export function createSparkline(opts: SparklineOptions): HTMLElement {
  const { label, values, formattedCurrent, strokeColor, higherIsBetter = true } = opts;
  const w = 104;
  const hPx = 28;
  const pad = 2.5;

  const first = values[0];
  const last = values[values.length - 1];
  let deltaText = '—';
  let deltaCls = '';
  if (values.length >= 2 && Number.isFinite(first) && Number.isFinite(last)) {
    const diff = last - first;
    if (Math.abs(first) > 1e-6) {
      const pct = (diff / Math.abs(first)) * 100;
      if (Math.abs(pct) >= 0.05) {
        const sign = pct > 0 ? '+' : '';
        deltaText = `${sign}${pct.toFixed(1).replace('.', ',')}%`;
        const good = higherIsBetter ? diff >= 0 : diff <= 0;
        deltaCls = good ? 'pos' : 'neg';
      } else {
        deltaText = '%0,0';
      }
    }
  }

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${hPx}`);
  svg.setAttribute('class', 'spark-svg');
  svg.setAttribute('aria-hidden', 'true');

  if (values.length >= 2) {
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const pts = values.map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (w - pad * 2);
      const y = hPx - pad - ((v - min) / span) * (hPx - pad * 2);
      return [x, y] as const;
    });
    const lineD = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const areaD = `${lineD} L${pts[pts.length - 1][0].toFixed(1)},${hPx} L${pts[0][0].toFixed(1)},${hPx} Z`;

    const area = document.createElementNS(SVG_NS, 'path');
    area.setAttribute('d', areaD);
    area.setAttribute('fill', strokeColor);
    area.setAttribute('fill-opacity', '0.14');
    svg.appendChild(area);

    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', lineD);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', strokeColor);
    path.setAttribute('stroke-width', '1.5');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);

    const [lx, ly] = pts[pts.length - 1];
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', lx.toFixed(1));
    dot.setAttribute('cy', ly.toFixed(1));
    dot.setAttribute('r', '2.2');
    dot.setAttribute('fill', strokeColor);
    svg.appendChild(dot);
  } else {
    const mid = document.createElementNS(SVG_NS, 'line');
    mid.setAttribute('x1', String(pad));
    mid.setAttribute('x2', String(w - pad));
    mid.setAttribute('y1', String(hPx / 2));
    mid.setAttribute('y2', String(hPx / 2));
    mid.setAttribute('stroke', strokeColor);
    mid.setAttribute('stroke-opacity', '0.35');
    mid.setAttribute('stroke-dasharray', '3 3');
    svg.appendChild(mid);
  }

  return h('div', { className: 'spark-item' }, [
    h('div', { className: 'spark-top' }, [
      h('span', { className: 'spark-label', text: label }),
      h('span', { className: `spark-delta ${deltaCls}`, text: deltaText }),
    ]),
    svg,
    h('div', { className: 'spark-val', text: formattedCurrent }),
  ]);
}
