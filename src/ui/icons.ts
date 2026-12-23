import type { ActionIcon, ConceptIcon, IconId } from '../game/indicators';

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

/** Tek renk çizgi simgeler (24'lük kutu). `label` hem ekran okuyucunun hem simge listesinin adıdır. */
export const ICONS: Record<IconId, { label: string; paths: string[] }> = {
  stability: { label: 'İstikrar', paths: ['M12 4v16', 'M7 20h10', 'M5 8h14', 'M5 8l-2.5 6h5z', 'M19 8l-2.5 6h5z'] },
  inflation: { label: 'Enflasyon', paths: ['M4 12.5V4h8.5L21 12.5 12.5 21z', circle(8, 8, 1.2), 'M11 14.5l4-4', 'M12 10.5h3v3'] },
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
  nuclear: { label: 'Nükleer silah', paths: [circle(12, 12, 1.3), 'M8.4 11.9L3.2 11.7A8.8 8.8 0 0 1 7.3 4.5L10.1 8.9A3.6 3.6 0 0 0 8.4 11.9z', 'M13.9 8.9L16.7 4.5A8.8 8.8 0 0 1 20.8 11.7L15.6 11.9A3.6 3.6 0 0 0 13.9 8.9z', 'M13.7 15.2L16.1 19.8A8.8 8.8 0 0 1 7.9 19.8L10.3 15.2A3.6 3.6 0 0 0 13.7 15.2z'] },
  war: { label: 'Savaş', paths: ['M5 19l3-3', 'M4 15l5 5', 'M8 16L19 5V3h-2L6 14', 'M19 19l-3-3', 'M20 15l-5 5'] },
  offer: { label: 'Teklif', paths: ['M5 6h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 6z', 'M4 7l8 6 8-6'] },
  trade: { label: 'Ticaret', paths: ['M3 14h18l-2.5 5H6z', 'M6 14V9h9l3 5', 'M9 9V5h3v4'] },
  goal: { label: 'Hedef', paths: [circle(12, 12, 8.5), circle(12, 12, 4.5), 'M12 12h.01'] },
  growth: { label: 'Büyüme', paths: ['M4 19V5', 'M4 19h16', 'M7 15l4-4 3 2.5L20 7', 'M15.5 7H20v4.5'] },
  jobs: { label: 'İstihdam', paths: ['M4 8h16v11H4z', 'M9 8V5.5h6V8', 'M4 12.5c5 2.5 11 2.5 16 0', 'M12 13v2'] },
  food: { label: 'Gıda', paths: ['M12 21V8', 'M12 8c-2-1.5-2-4 0-5.5 2 1.5 2 4 0 5.5z', 'M12 13c-3 .5-5-1-5-4 3-.5 5 1 5 4z', 'M12 13c3 .5 5-1 5-4-3-.5-5 1-5 4z', 'M12 18c-3 .5-5-1-5-4 3-.5 5 1 5 4z', 'M12 18c3 .5 5-1 5-4-3-.5-5 1-5 4z'] },
  industry: { label: 'Sanayi', paths: ['M3 20V9l5 3V9l5 3V9l3 2V4h4v16z', 'M7 16h2', 'M12 16h2'] },
  chips: { label: 'Çip', paths: ['M7 7h10v10H7z', 'M10 10h4v4h-4z', 'M9 4v3', 'M15 4v3', 'M9 17v3', 'M15 17v3', 'M4 9h3', 'M4 15h3', 'M17 9h3', 'M17 15h3'] },
  cyber: { label: 'Siber ve uzay', paths: [circle(12, 12, 3), 'M4 17c-2-3 1-8 6-11s9-3 10-1-1 7-6 10-9 4-10 2z', 'M18.5 18.5h.01'] },
  alliance: { label: 'İttifak', paths: ['M12 3l7.5 2.7v5.6c0 4.7-3.2 7.9-7.5 9.7-4.3-1.8-7.5-5-7.5-9.7V5.7z', 'M8.5 12l2.5 2.5 4.5-5'] },
  pact: { label: 'Saldırmazlık', paths: ['M5 19L15 9V6h3v3L8 19', 'M5 16l3 3', 'M4 4l16 16'] },
  customs: { label: 'Gümrük birliği', paths: [circle(8.5, 12, 5.5), circle(15.5, 12, 5.5)] },
  energy: { label: 'Enerji', paths: ['M12 3c3.5 4.5 6 7.3 6 11a6 6 0 0 1-12 0c0-3.7 2.5-6.5 6-11z', 'M12.5 10l-2 4h3.5l-2 3.5'] },
  invest: { label: 'Ortak yatırım', paths: ['M4 20h16', 'M6 20v-5h3v5', 'M11 20v-8h3v8', 'M16 20V9h3v11', 'M5 10l6-5 4 2 4-4'] },
  credit: { label: 'Kredi hattı', paths: ['M3.5 6h17v12h-17z', 'M3.5 10h17', 'M7 14.5h4'] },
  access: { label: 'Geçiş hakkı', paths: ['M5 21L9.5 4', 'M19 21L14.5 4', 'M12 5v2.5', 'M12 11v3', 'M12 17.5V21'] },
  base: { label: 'Askeri üs', paths: ['M6 21V3', 'M6 4h12l-3 4 3 4H6', 'M3 21h18'] },
  intel: { label: 'İstihbarat', paths: ['M4 12a8 8 0 0 1 8-8', 'M4 12a8 8 0 0 0 16 0', 'M8 12a4 4 0 0 0 8 0', 'M12 12l7-7'] },
  council: { label: 'Birleşmiş Milletler', paths: [circle(12, 11, 5.5), 'M6.5 11h11', 'M12 5.5c-2.6 3.4-2.6 7.6 0 11 2.6-3.4 2.6-7.6 0-11z', 'M3.5 7c-1.5 6 1.5 11 8.5 14 7-3 10-8 8.5-14'] },
  election: { label: 'Seçim', paths: ['M3.5 13h17v7.5h-17z', 'M7.5 13V4h9v9', 'M9.8 8.4l1.7 1.7 3-3.2', 'M7 16.8h10'] },
  envoy: { label: 'Elçi', paths: [circle(12, 7, 3.5), 'M5 20c0-4 3-6.5 7-6.5s7 2.5 7 6.5z', 'M12 13.5l-1.5 3 1.5 2 1.5-2z'] },
  pressure: { label: 'Baskı elçisi', paths: [circle(9.5, 7, 3.5), 'M3 20c0-4 2.5-6.5 6.5-6.5 2.5 0 4.5 1 5.5 3', 'M18.5 5v7', 'M18.5 15.5h.01'] },
  guarantee: { label: 'Garanti', paths: ['M12 11V20a2 2 0 0 0 4 0', 'M3 12a9 9 0 0 1 18 0c-1.5-1.5-4.5-1.5-6 0-1.5-1.5-4.5-1.5-6 0-1.5-1.5-4.5-1.5-6 0z'] },
  sanction: { label: 'Yaptırım', paths: [circle(12, 12, 8.5), 'M6 6l12 12'] },
  aid: { label: 'Mali yardım', paths: ['M4 11h16v9H4z', 'M3 7.5h18V11H3z', 'M12 7.5V20', 'M12 7.5c-4 0-5-1.5-4.5-3s3.5-1.5 4.5 3z', 'M12 7.5c4 0 5-1.5 4.5-3s-3.5-1.5-4.5 3z'] },
  arms: { label: 'Silah paketi', paths: ['M4 8h16v11H4z', 'M4 12h16', 'M9 8V5h6v3', 'M12 11v3'] },
  note: { label: 'Nota', paths: ['M6 3h8l4 4v14H6z', 'M14 3v4h4', 'M12 10v5', 'M12 18h.01'] },
  ultimatum: { label: 'Ültimatom', paths: ['M4 10v4h3l8 4V6l-8 4z', 'M18 9.5c1.3 1.5 1.3 3.5 0 5', 'M8 14l1 5h2.5l-1-4'] },
  blockade: { label: 'Abluka', paths: ['M12 4v16', circle(12, 5, 1.8), 'M8 10h8', 'M4.5 13c.5 4.5 3.5 7 7.5 7s7-2.5 7.5-7', 'M3 15.5l1.5-2.5 2.5 1.5'] },
  peace: { label: 'Barış masası', paths: ['M3 13h18', 'M6 13v6', 'M18 13v6', circle(7.5, 7.5, 2), circle(16.5, 7.5, 2), 'M10.5 10.5h3'] },
  warRoom: { label: 'Harekât odası', paths: ['M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z', 'M9 4v14', 'M15 6v14'] },
  vassal: { label: 'Uydu devlet', paths: [circle(11, 13, 5), circle(19, 5, 2), 'M4 18c-2 3 1.5 3.5 6 1s8.5-7 8.5-10'] },
  infantry: { label: 'Piyade', paths: ['M6 19v-3a6 6 0 0 1 12 0v3', 'M12 10a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z', 'M16.5 14.5l4.5-3.5M19 12.5l2 1.5'] },
  armor: { label: 'Zırhlı', paths: ['M3 16.5a2 2 0 0 1 2-2h14a2 2 0 0 1 0 4H5a2 2 0 0 1-2-2z', 'M6.5 14.5l1.5-4h6.5l2 4', 'M14.5 11.5h7', 'M6.5 16.5h.01M10 16.5h.01M13.5 16.5h.01M17 16.5h.01'] },
  air: { label: 'Hava', paths: ['M12 3l2.2 6.5L21 13l-1 1.8-6-1.3-.8 4.8 2.8 1.7v1.2L12 19.8 8 21.2V20l2.8-1.7L10 13.5l-6 1.3L3 13l6.8-3.5L12 3z'] },
  navy: { label: 'Deniz', paths: ['M3 15.5l2.2 3.5h13.6L21 15.5l-9-2-9 2z', 'M8 14.2V9.5h8v4.7', 'M11 9.5V5.5h2v4', 'M12 5.5V3.5'] },
  drones: { label: 'SİHA/Füze', paths: ['M12 7l9 6-1.4 1.6L14 12.2l-2 5.3-2-5.3-5.6 2.4L3 13l9-6z', 'M12 17.5l3 2.5h-6l3-2.5z', 'M12 10.5a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z'] },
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
  forge: { label: 'Üretim', paths: ['M3.5 20.5V11l5 3v-3l5 3v-3l3 1.8V4h3.5v16.5z', 'M7.5 17.5h2M13 17.5h2'] },
  hull: { label: 'Gövde', paths: ['M12 3.5l7.5 3v5.2c0 4.4-3.1 7.3-7.5 8.8-4.4-1.5-7.5-4.4-7.5-8.8V6.500z', 'M12 3.500v17', 'M4.5 11.500h15'] },
  engine: { label: 'Motor', paths: [circle(12, 12, 3), 'M12 3.500v3M12 17.500v3M3.5 12h3M17.5 12h3M6 6l2.1 2.100M15.9 15.900L18 18M18 6l-2.1 2.100M8.1 15.900L6 18', circle(12, 12, 6)] },
  electronics: { label: 'Elektronik', paths: ['M7 7h10v10H7z', 'M10 10h4v4h-4z', 'M10 3.500V7M14 3.500V7M10 17v3.500M14 17v3.500M3.5 10H7M3.5 14H7M17 10h3.500M17 14h3.5'] },
  minerals: { label: 'Kritik mineral', paths: ['M12 3.5l6 5-6 12-6-12z', 'M6 8.5h12', 'M12 3.5v17'] },
  munitions: { label: 'Mühimmat', paths: ['M9 20.500V9.500C9 6.5 10.5 4.5 12 3.500c1.5 1 3 3 3 6v11z', 'M9 16h6', 'M9 13l-3 3v4.500h3M15 13l3 3v4.500h-3'] },
  skip: { label: 'Sıradaki ana sar', paths: ['M5 6.5l6.5 5.5L5 17.5z', 'M12 6.5l6.5 5.5-6.5 5.5z', 'M20 6.5v11'] },
  auto: { label: 'Danışmana bırak', paths: ['M19.5 9A8 8 0 0 0 5.2 7.6', 'M4.5 4v4h4', 'M4.5 15a8 8 0 0 0 14.3 1.4', 'M19.5 20v-4h-4'] },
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
  'nuclear',
  'offer',
  'trade',
  'goal',
  'growth',
  'jobs',
  'food',
  'industry',
  'chips',
  'cyber',
];

/** Aynı bölümün "Eylemler" listesinin sırası. */
export const ACTIONS: readonly ActionIcon[] = [
  'alliance',
  'pact',
  'customs',
  'energy',
  'invest',
  'credit',
  'access',
  'base',
  'intel',
  'envoy',
  'pressure',
  'guarantee',
  'sanction',
  'aid',
  'arms',
  'note',
  'ultimatum',
  'blockade',
  'peace',
  'warRoom',
  'vassal',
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
