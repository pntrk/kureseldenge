import { FLAG_COLUMNS, FLAG_ORDER, FLAG_ROWS } from '../data/flags';
import type { BlocKind } from '../sim/types';
import { h } from './dom';

const SVG_NS = 'http://www.w3.org/2000/svg';

export type FlagSize = 'xs' | 'sm' | 'md' | 'lg';

const CELLS = new Map(FLAG_ORDER.map((id, i) => [id, i]));
const at = (i: number, n: number) => `${((i / (n - 1)) * 100).toFixed(4)}%`;

/** Ülkenin gerçek bayrağı, tek görüntüdeki yerinden (ek istek ya da dış sunucu yok); bilinmeyen kimlikte boş bir plaka. */
export function createCountryFlag(countryId: string, opts: { size?: FlagSize; name?: string } = {}): HTMLElement {
  const label = `${opts.name ?? countryId} bayrağı`;
  const el = h('span', { className: `country-flag flag-${opts.size ?? 'sm'}`, role: 'img', 'aria-label': label });
  const cell = CELLS.get(countryId);
  if (cell === undefined) el.classList.add('flag-unknown');
  else el.style.backgroundPosition = `${at(cell % FLAG_COLUMNS, FLAG_COLUMNS)} ${at(Math.floor(cell / FLAG_COLUMNS), FLAG_ROWS)}`;
  return el;
}

function elSvg(tag: string, attrs: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function starPath(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.42;
    pts.push(`${(cx + Math.cos(a) * rad).toFixed(2)},${(cy + Math.sin(a) * rad).toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
}

const BLOC_COLORS: Record<BlocKind, { stroke: string; bg: string }> = {
  defense: { stroke: '#e5a93c', bg: 'rgba(229, 169, 60, 0.14)' },
  economic: { stroke: '#4caf7d', bg: 'rgba(76, 175, 125, 0.14)' },
  strategic: { stroke: '#60a5fa', bg: 'rgba(96, 165, 250, 0.14)' },
};

/** Bölgesel blok türleri (Savunma, Ekonomi, Stratejik) için özgün SVG amblem rozeti üretir. */
export function createBlocEmblem(kind: BlocKind, size: 'sm' | 'md' = 'sm'): SVGSVGElement {
  const palette = BLOC_COLORS[kind];
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `bloc-emblem bloc-emblem-${size} bloc-kind-${kind}`);
  svg.setAttribute('aria-hidden', 'true');

  svg.appendChild(elSvg('circle', { cx: 12, cy: 12, r: 10.5, fill: palette.bg, stroke: palette.stroke, 'stroke-width': 1.2 }));

  if (kind === 'defense') {
    svg.appendChild(elSvg('path', { d: 'M12 4.8l5.2 2v4.6c0 3.6-2.4 6.2-5.2 7.5-2.8-1.3-5.2-3.9-5.2-7.5V6.8z', fill: 'none', stroke: palette.stroke, 'stroke-width': 1.6, 'stroke-linejoin': 'round' }));
    svg.appendChild(elSvg('path', { d: starPath(12, 11.4, 2.3), fill: palette.stroke }));
  } else if (kind === 'economic') {
    svg.appendChild(elSvg('circle', { cx: 12, cy: 12, r: 5.8, fill: 'none', stroke: palette.stroke, 'stroke-width': 1.4 }));
    svg.appendChild(elSvg('path', { d: 'M6.4 12h11.2M12 6.2c1.8 1.6 2.5 3.6 2.5 5.8s-.7 4.2-2.5 5.8M12 6.2c-1.8 1.6-2.5 3.6-2.5 5.8s.7 4.2 2.5 5.8', fill: 'none', stroke: palette.stroke, 'stroke-width': 1.15 }));
  } else if (kind === 'strategic') {
    svg.appendChild(elSvg('path', { d: 'M12 4.8l1.9 5.3 5.3 1.9-5.3 1.9-1.9 5.3-1.9-5.3-5.3-1.9 5.3-1.9z', fill: palette.stroke }));
    svg.appendChild(elSvg('circle', { cx: 12, cy: 12, r: 1.5, fill: '#08111b' }));
  } else {
    svg.appendChild(elSvg('ellipse', { cx: 12, cy: 12, rx: 6.8, ry: 2.8, fill: 'none', stroke: palette.stroke, 'stroke-width': 1.2, transform: 'rotate(35 12 12)' }));
    svg.appendChild(elSvg('ellipse', { cx: 12, cy: 12, rx: 6.8, ry: 2.8, fill: 'none', stroke: palette.stroke, 'stroke-width': 1.2, transform: 'rotate(-35 12 12)' }));
    svg.appendChild(elSvg('circle', { cx: 12, cy: 12, r: 1.8, fill: palette.stroke }));
  }

  return svg;
}
