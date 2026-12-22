import type { ConceptIcon, IconId } from '../game/indicators';

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

/** Tek renk çizgi simgeler (24'lük kutu). `label` hem ekran okuyucunun hem simge listesinin adıdır. */
export const ICONS: Record<IconId, { label: string; paths: string[] }> = {
  stability: { label: 'İstikrar', paths: ['M12 4v16', 'M7 20h10', 'M5 8h14', 'M5 8l-2.5 6h5z', 'M19 8l-2.5 6h5z'] },
  people: { label: 'Halk desteği', paths: [circle(9, 8, 3), 'M3.5 19c0-3.5 2.5-5.5 5.5-5.5s5.5 2 5.5 5.5', 'M16 6a3 3 0 0 1 0 5.6', 'M17.5 14c2 .7 3 2.5 3 5'] },
  money: { label: 'Para', paths: ['M5 7a7 3 0 1 0 14 0a7 3 0 1 0-14 0z', 'M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7', 'M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5'] },
  supply: { label: 'Tedarik', paths: ['M3 9h8v6h10', 'M3 13h4v6h14'] },
  capital: { label: 'Diplomatik sermaye', paths: ['M13 3L5 13.5h6L10 21l8-10.5h-6z'] },
  credibility: { label: 'İtibar', paths: ['M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z'] },
  army: { label: 'Ordu', paths: ['M3 14h18l-2 4H5z', 'M6 14l1.5-4h7L16 14', 'M14.5 11H22', 'M7.5 16h.01', 'M12 16h.01', 'M16.5 16h.01'] },
  tech: { label: 'Teknoloji', paths: ['M9 3h6', 'M10 3v6L4.8 18a2 2 0 0 0 1.8 3h10.8a2 2 0 0 0 1.8-3L14 9V3', 'M7.5 15h9'] },
  relation: { label: 'İlişki', paths: ['M3 11l4-4 5 2 5-2 4 4-3 4-5 4-6-4z', 'M12 9l-3 3 2 1.5 3-2 4 3.5'] },
  threat: { label: 'Tehdit', paths: ['M12 4l9 15H3z', 'M12 10v4', 'M12 16.5h.01'] },
  exhaustion: { label: 'Savaş yorgunluğu', paths: ['M7 3h10', 'M7 21h10', 'M8 3c0 5 8 5 8 9s-8 4-8 9', 'M16 3c0 5-8 5-8 9s8 4 8 9'] },
  war: { label: 'Savaş', paths: ['M5 19l3-3', 'M4 15l5 5', 'M8 16L19 5V3h-2L6 14', 'M19 19l-3-3', 'M20 15l-5 5'] },
  offer: { label: 'Teklif', paths: ['M5 6h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 6z', 'M4 7l8 6 8-6'] },
  trade: { label: 'Ticaret', paths: ['M3 14h18l-2.5 5H6z', 'M6 14V9h9l3 5', 'M9 9V5h3v4'] },
  goal: { label: 'Hedef', paths: [circle(12, 12, 8.5), circle(12, 12, 4.5), 'M12 12h.01'] },
  world: { label: 'Dünya', paths: [circle(12, 12, 8.5), 'M3.5 12h17', 'M12 3.5c3 3 3 14 0 17', 'M12 3.5c-3 3-3 14 0 17'] },
  fit: { label: 'Dünyayı sığdır', paths: ['M4 9V4h5', 'M15 4h5v5', 'M20 15v5h-5', 'M9 20H4v-5'] },
  bloc: { label: 'Blok', paths: [circle(12, 6, 2.5), circle(6, 17, 2.5), circle(18, 17, 2.5), 'M10.8 8.3l-3.6 6.4', 'M13.2 8.3l3.6 6.4', 'M8.5 17h7'] },
  lock: { label: 'Kilitli', paths: ['M7.5 11h9a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 18.5v-6A1.5 1.5 0 0 1 7.5 11z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'] },
  search: { label: 'Ara', paths: [circle(11, 11, 6), 'M15.5 15.5L20 20'] },
  ranking: { label: 'Sıralama', paths: ['M4 19h16', 'M6 16l4-5 3.5 3L19 7', 'M15 7h4v4'] },
  settings: {
    label: 'Ayarlar',
    paths: [circle(12, 12, 3.2), 'M12 3v3', 'M12 18v3', 'M3 12h3', 'M18 12h3', 'M5.6 5.6l2.2 2.2', 'M16.2 16.2l2.2 2.2', 'M18.4 5.6l-2.2 2.2', 'M7.8 16.2l-2.2 2.2'],
  },
  menu: { label: 'Menü', paths: ['M5 7h14', 'M5 12h14', 'M5 17h14'] },
  close: { label: 'Kapat', paths: ['M6 6l12 12', 'M18 6L6 18'] },
  chevron: { label: 'Aç', paths: ['M9 5l7 7-7 7'] },
  up: { label: 'Genişlet', paths: ['M6 15l6-6 6 6'] },
  look: { label: 'Bak', paths: ['M2.5 12C5 7.5 8.5 5.5 12 5.5s7 2 9.5 6.5c-2.5 4.5-6 6.5-9.5 6.5S5 16.5 2.5 12z', circle(12, 12, 2.8)] },
  plus: { label: 'Daha fazla', paths: ['M12 5v14', 'M5 12h14'] },
  minus: { label: 'Uzaklaştır', paths: ['M5 12h14'] },
  home: { label: 'Ülkem', paths: ['M4 11l8-7 8 7', 'M6 10v9h12v-9'] },
  pause: { label: 'Duraklat', paths: ['M9 6v12', 'M15 6v12'] },
  news: { label: 'Haberler', paths: ['M4 5h13v14H6a2 2 0 0 1-2-2z', 'M17 9h3v8a2 2 0 0 1-2 2', 'M7 9h7', 'M7 12h7', 'M7 15h4'] },
  later: { label: 'Sonra', paths: [circle(12, 12, 8.5), 'M12 7v5l3 2'] },
};

/** Ayarlar'daki "Göstergeler" listesinin sırası. */
export const CONCEPTS: readonly ConceptIcon[] = [
  'stability',
  'people',
  'money',
  'supply',
  'capital',
  'credibility',
  'army',
  'tech',
  'relation',
  'threat',
  'exhaustion',
  'war',
  'offer',
  'trade',
  'goal',
];

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Simge her zaman süstür: adını, onu taşıyan düğme ya da gösterge söyler. */
export function createIcon(id: IconId, className = ''): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  const attributes = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
  for (const [name, value] of Object.entries(attributes)) svg.setAttribute(name, value);
  svg.setAttribute('class', className ? `icon ${className}` : 'icon');
  for (const d of ICONS[id].paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}
