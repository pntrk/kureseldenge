import type { BlocKind } from '../sim/types';

const SVG_NS = 'http://www.w3.org/2000/svg';

export type FlagSize = 'xs' | 'sm' | 'md' | 'lg';

type FlagEmblem = 'star' | 'circle' | 'shield' | 'crescent' | 'sun' | 'eagle' | 'maple';

type FlagPattern =
  | { type: 'h3'; colors: [string, string, string]; emblem?: FlagEmblem }
  | { type: 'v3'; colors: [string, string, string]; emblem?: FlagEmblem }
  | { type: 'h2'; colors: [string, string]; emblem?: FlagEmblem }
  | { type: 'cross'; bg: string; cross: string; fimb?: string; offset?: number }
  | { type: 'solid'; bg: string; motif: 'tur' | 'jpn' | 'kor' | 'chn' | 'che' | 'bra' | 'isr' | 'usa' | 'gbr' | 'aus' | 'zaf' | 'grc' | 'pak' | 'sau' | 'qat' | 'are' | 'kwt' | 'jor' | 'kaz' | 'vnm' | 'mar' | 'dza' | 'tun' | 'sgp' | 'mys' | 'chl' | 'cub' | 'phl' | 'cze' | 'biH' | 'geo' | 'cyp' | 'nzl' };

const FLAG_SPECS: Record<string, FlagPattern> = {
  TUR: { type: 'solid', bg: '#C8102E', motif: 'tur' },
  USA: { type: 'solid', bg: '#B22234', motif: 'usa' },
  CHN: { type: 'solid', bg: '#DE2910', motif: 'chn' },
  RUS: { type: 'h3', colors: ['#FFFFFF', '#0039A6', '#D52B1E'] },
  DEU: { type: 'h3', colors: ['#111111', '#DD0000', '#FFCE00'] },
  FRA: { type: 'v3', colors: ['#002395', '#FFFFFF', '#ED2939'] },
  GBR: { type: 'solid', bg: '#012169', motif: 'gbr' },
  JPN: { type: 'solid', bg: '#FFFFFF', motif: 'jpn' },
  KOR: { type: 'solid', bg: '#FFFFFF', motif: 'kor' },
  IND: { type: 'h3', colors: ['#FF9933', '#FFFFFF', '#138808'], emblem: 'circle' },
  BRA: { type: 'solid', bg: '#009C3B', motif: 'bra' },
  ITA: { type: 'v3', colors: ['#009246', '#FFFFFF', '#CE2B37'] },
  ESP: { type: 'h3', colors: ['#AA151B', '#F1BF00', '#AA151B'], emblem: 'shield' },
  CAN: { type: 'v3', colors: ['#D80621', '#FFFFFF', '#D80621'], emblem: 'maple' },
  AUS: { type: 'solid', bg: '#012169', motif: 'aus' },
  NZL: { type: 'solid', bg: '#012169', motif: 'nzl' },
  MEX: { type: 'v3', colors: ['#006847', '#FFFFFF', '#CE1126'], emblem: 'eagle' },
  ARG: { type: 'h3', colors: ['#75AADB', '#FFFFFF', '#75AADB'], emblem: 'sun' },
  COL: { type: 'h3', colors: ['#FCD116', '#003893', '#CE1126'] },
  CHL: { type: 'solid', bg: '#FFFFFF', motif: 'chl' },
  PER: { type: 'v3', colors: ['#D91023', '#FFFFFF', '#D91023'] },
  VEN: { type: 'h3', colors: ['#FFCC00', '#00247D', '#CF142B'], emblem: 'star' },
  CUB: { type: 'solid', bg: '#002A8F', motif: 'cub' },
  IDN: { type: 'h2', colors: ['#CE1126', '#FFFFFF'] },
  POL: { type: 'h2', colors: ['#FFFFFF', '#DC143C'] },
  UKR: { type: 'h2', colors: ['#0057B7', '#FFD700'] },
  NLD: { type: 'h3', colors: ['#AE1C28', '#FFFFFF', '#21468B'] },
  BEL: { type: 'v3', colors: ['#111111', '#FAE042', '#ED2939'] },
  CHE: { type: 'solid', bg: '#D52B1E', motif: 'che' },
  AUT: { type: 'h3', colors: ['#ED2939', '#FFFFFF', '#ED2939'] },
  SWE: { type: 'cross', bg: '#006AA7', cross: '#FECC02', offset: -3 },
  NOR: { type: 'cross', bg: '#BA0C2F', cross: '#00205B', fimb: '#FFFFFF', offset: -3 },
  FIN: { type: 'cross', bg: '#FFFFFF', cross: '#003580', offset: -3 },
  DNK: { type: 'cross', bg: '#C60C30', cross: '#FFFFFF', offset: -3 },
  ISL: { type: 'cross', bg: '#02529C', cross: '#DC1E35', fimb: '#FFFFFF', offset: -3 },
  GRC: { type: 'solid', bg: '#0D5EAF', motif: 'grc' },
  PRT: { type: 'v3', colors: ['#046A38', '#DA291C', '#DA291C'], emblem: 'shield' },
  IRL: { type: 'v3', colors: ['#169B62', '#FFFFFF', '#FF883E'] },
  ROU: { type: 'v3', colors: ['#002B7F', '#FCD116', '#CE1126'] },
  BGR: { type: 'h3', colors: ['#FFFFFF', '#00966E', '#D62612'] },
  HUN: { type: 'h3', colors: ['#CE2939', '#FFFFFF', '#477050'] },
  CZE: { type: 'solid', bg: '#FFFFFF', motif: 'cze' },
  SVK: { type: 'h3', colors: ['#FFFFFF', '#0B4EA2', '#EE1C25'], emblem: 'shield' },
  SRB: { type: 'h3', colors: ['#C6363C', '#0C4076', '#FFFFFF'], emblem: 'shield' },
  HRV: { type: 'h3', colors: ['#FF0000', '#FFFFFF', '#171796'], emblem: 'shield' },
  SVN: { type: 'h3', colors: ['#FFFFFF', '#005DA4', '#ED1C24'] },
  BIH: { type: 'solid', bg: '#002395', motif: 'biH' },
  ALB: { type: 'h3', colors: ['#E41E20', '#E41E20', '#E41E20'], emblem: 'eagle' },
  EST: { type: 'h3', colors: ['#0072CE', '#111111', '#FFFFFF'] },
  LVA: { type: 'h3', colors: ['#9E3039', '#FFFFFF', '#9E3039'] },
  LTU: { type: 'h3', colors: ['#FDB913', '#006A44', '#C1272D'] },
  BLR: { type: 'h2', colors: ['#C8313E', '#4AA657'] },
  GEO: { type: 'solid', bg: '#FFFFFF', motif: 'geo' },
  ARM: { type: 'h3', colors: ['#D90012', '#0033A0', '#F2A800'] },
  AZE: { type: 'h3', colors: ['#00B5E2', '#EF3340', '#509E2F'], emblem: 'crescent' },
  KAZ: { type: 'solid', bg: '#00AFCA', motif: 'kaz' },
  UZB: { type: 'h3', colors: ['#0099B5', '#FFFFFF', '#1EB53A'], emblem: 'crescent' },
  TKM: { type: 'h3', colors: ['#00843D', '#00843D', '#00843D'], emblem: 'crescent' },
  KGZ: { type: 'h3', colors: ['#E8112D', '#E8112D', '#E8112D'], emblem: 'sun' },
  TJK: { type: 'h3', colors: ['#CC0000', '#FFFFFF', '#006600'], emblem: 'star' },
  IRN: { type: 'h3', colors: ['#239F40', '#FFFFFF', '#DA0000'], emblem: 'circle' },
  IRQ: { type: 'h3', colors: ['#CE1126', '#FFFFFF', '#111111'], emblem: 'star' },
  SYR: { type: 'h3', colors: ['#CE1126', '#FFFFFF', '#111111'], emblem: 'star' },
  ISR: { type: 'solid', bg: '#FFFFFF', motif: 'isr' },
  SAU: { type: 'solid', bg: '#006C35', motif: 'sau' },
  ARE: { type: 'solid', bg: '#00732F', motif: 'are' },
  QAT: { type: 'solid', bg: '#8D1B3D', motif: 'qat' },
  KWT: { type: 'solid', bg: '#007A3D', motif: 'kwt' },
  JOR: { type: 'solid', bg: '#111111', motif: 'jor' },
  LBN: { type: 'h3', colors: ['#ED1C24', '#FFFFFF', '#ED1C24'], emblem: 'maple' },
  OMN: { type: 'h3', colors: ['#FFFFFF', '#DB161B', '#008000'] },
  YEM: { type: 'h3', colors: ['#CE1126', '#FFFFFF', '#111111'] },
  EGY: { type: 'h3', colors: ['#CE1126', '#FFFFFF', '#111111'], emblem: 'eagle' },
  LBY: { type: 'h3', colors: ['#E70013', '#111111', '#239E46'], emblem: 'crescent' },
  TUN: { type: 'solid', bg: '#E70013', motif: 'tun' },
  DZA: { type: 'solid', bg: '#006633', motif: 'dza' },
  MAR: { type: 'solid', bg: '#C1272D', motif: 'mar' },
  PAK: { type: 'solid', bg: '#01411C', motif: 'pak' },
  AFG: { type: 'v3', colors: ['#111111', '#D32011', '#007A36'] },
  BGD: { type: 'h3', colors: ['#006A4E', '#006A4E', '#006A4E'], emblem: 'circle' },
  VNM: { type: 'solid', bg: '#DA251D', motif: 'vnm' },
  THA: { type: 'h3', colors: ['#A51931', '#2D2A4A', '#A51931'] },
  MYS: { type: 'solid', bg: '#CC0001', motif: 'mys' },
  SGP: { type: 'solid', bg: '#ED2939', motif: 'sgp' },
  PHL: { type: 'solid', bg: '#0038A8', motif: 'phl' },
  PRK: { type: 'h3', colors: ['#024FA2', '#ED1C27', '#024FA2'], emblem: 'star' },
  TWN: { type: 'h2', colors: ['#000095', '#FE0000'], emblem: 'sun' },
  ZAF: { type: 'solid', bg: '#007A4D', motif: 'zaf' },
  NGA: { type: 'v3', colors: ['#008751', '#FFFFFF', '#008751'] },
  ETH: { type: 'h3', colors: ['#078930', '#FCDD09', '#DA121A'], emblem: 'star' },
  KEN: { type: 'h3', colors: ['#111111', '#BB0000', '#006600'], emblem: 'shield' },
  GHA: { type: 'h3', colors: ['#CE1126', '#FCD116', '#006B3F'], emblem: 'star' },
  SEN: { type: 'v3', colors: ['#00853F', '#FDEF42', '#E31B23'], emblem: 'star' },
  CYP: { type: 'solid', bg: '#FFFFFF', motif: 'cyp' },
  LUX: { type: 'h3', colors: ['#EA141D', '#FFFFFF', '#51ADDA'] },
  MDA: { type: 'v3', colors: ['#003DA5', '#FFD200', '#CC092F'], emblem: 'eagle' },
  MNG: { type: 'v3', colors: ['#DA2032', '#0066B3', '#DA2032'], emblem: 'sun' },
  BOL: { type: 'h3', colors: ['#D52B1E', '#F9E300', '#007934'] },
  ECU: { type: 'h3', colors: ['#FFD100', '#034EA2', '#ED1C24'], emblem: 'shield' },
  PRY: { type: 'h3', colors: ['#D52B1E', '#FFFFFF', '#0038A8'], emblem: 'circle' },
  URY: { type: 'h3', colors: ['#FFFFFF', '#0038A8', '#FFFFFF'], emblem: 'sun' },
};

const FALLBACK_PALETTES: readonly [string, string, string][] = [
  ['#1B4D89', '#F0F4F8', '#C53030'],
  ['#0F6E4A', '#F4C430', '#1E3A5F'],
  ['#B83227', '#F2C94C', '#1D5B3A'],
  ['#1C3B6E', '#E8B931', '#1C3B6E'],
  ['#2A6F56', '#FFFFFF', '#183C5A'],
  ['#A62639', '#FFFFFF', '#1C355E'],
  ['#1A5632', '#F7D046', '#B3282D'],
  ['#0C4A6E', '#E2E8F0', '#0F766E'],
];

function hashCode(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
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

function drawEmblem(svg: SVGSVGElement, emblem: NonNullable<Extract<FlagPattern, { type: 'h3' | 'v3' | 'h2' }>['emblem']>, fill: string): void {
  if (emblem === 'star') {
    svg.appendChild(elSvg('path', { d: starPath(18, 12, 3.1), fill }));
  } else if (emblem === 'circle') {
    svg.appendChild(elSvg('circle', { cx: 18, cy: 12, r: 3.1, fill: 'none', stroke: fill, 'stroke-width': 1.2 }));
    svg.appendChild(elSvg('circle', { cx: 18, cy: 12, r: 1.1, fill }));
  } else if (emblem === 'sun') {
    svg.appendChild(elSvg('circle', { cx: 18, cy: 12, r: 2.6, fill: '#E5A93C' }));
  } else if (emblem === 'shield') {
    svg.appendChild(elSvg('path', { d: 'M15.8 9.2h4.4v3.1c0 1.6-2.2 2.9-2.2 2.9s-2.2-1.3-2.2-2.9z', fill: '#D99B26', stroke: '#7A4F0A', 'stroke-width': 0.5 }));
  } else if (emblem === 'crescent') {
    svg.appendChild(elSvg('circle', { cx: 17.5, cy: 12, r: 2.8, fill: '#FFFFFF' }));
    svg.appendChild(elSvg('circle', { cx: 18.4, cy: 12, r: 2.2, fill }));
    svg.appendChild(elSvg('path', { d: starPath(20.6, 12, 1.3), fill: '#FFFFFF' }));
  } else if (emblem === 'maple') {
    svg.appendChild(elSvg('path', { d: 'M18 7.6l1.1 2.4 2.3-.5-.9 2.1 1.7 1.1-2.5.7.4 1.9-1.6-.6v1.9h-1v-1.9l-1.6.6.4-1.9-2.5-.7 1.7-1.1-.9-2.1 2.3.5z', fill }));
  } else if (emblem === 'eagle') {
    svg.appendChild(elSvg('path', { d: 'M14.5 11.2l3.5-1.7 3.5 1.7-1.2 1.8-2.3-.7-2.3.7z M17.1 12.2h1.8l-.9 2.6z', fill }));
  }
}

function drawSolidMotif(svg: SVGSVGElement, motif: Extract<FlagPattern, { type: 'solid' }>['motif'], bg: string): void {
  svg.appendChild(elSvg('rect', { x: 0, y: 0, width: 36, height: 24, fill: bg }));
  switch (motif) {
    case 'tur':
      svg.appendChild(elSvg('circle', { cx: 14.5, cy: 12, r: 5.5, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('circle', { cx: 16.0, cy: 12, r: 4.4, fill: bg }));
      svg.appendChild(elSvg('path', { d: starPath(22.2, 12, 2.5), fill: '#FFFFFF' }));
      break;
    case 'usa':
      for (let i = 1; i < 13; i += 2) {
        svg.appendChild(elSvg('rect', { x: 0, y: (i * 24) / 13, width: 36, height: 24 / 13, fill: '#FFFFFF' }));
      }
      svg.appendChild(elSvg('rect', { x: 0, y: 0, width: 15.5, height: 12.9, fill: '#3C3B6E' }));
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          svg.appendChild(elSvg('circle', { cx: 2.3 + c * 3.6, cy: 2.5 + r * 3.9, r: 0.75, fill: '#FFFFFF' }));
        }
      }
      break;
    case 'chn':
      svg.appendChild(elSvg('path', { d: starPath(7.2, 7.2, 3.2), fill: '#FFDE00' }));
      svg.appendChild(elSvg('circle', { cx: 12.6, cy: 4.2, r: 0.9, fill: '#FFDE00' }));
      svg.appendChild(elSvg('circle', { cx: 14.2, cy: 6.4, r: 0.9, fill: '#FFDE00' }));
      svg.appendChild(elSvg('circle', { cx: 14.2, cy: 9.2, r: 0.9, fill: '#FFDE00' }));
      svg.appendChild(elSvg('circle', { cx: 12.4, cy: 11.4, r: 0.9, fill: '#FFDE00' }));
      break;
    case 'gbr':
      svg.appendChild(elSvg('path', { d: 'M0 0L36 24M36 0L0 24', stroke: '#FFFFFF', 'stroke-width': 4.4 }));
      svg.appendChild(elSvg('path', { d: 'M0 0L36 24M36 0L0 24', stroke: '#C8102E', 'stroke-width': 1.8 }));
      svg.appendChild(elSvg('path', { d: 'M18 0V24M0 12H36', stroke: '#FFFFFF', 'stroke-width': 6.4 }));
      svg.appendChild(elSvg('path', { d: 'M18 0V24M0 12H36', stroke: '#C8102E', 'stroke-width': 3.6 }));
      break;
    case 'jpn':
      svg.appendChild(elSvg('circle', { cx: 18, cy: 12, r: 6.2, fill: '#BC002D' }));
      break;
    case 'kor':
      svg.appendChild(elSvg('circle', { cx: 18, cy: 12, r: 5.4, fill: '#CD2E3A' }));
      svg.appendChild(elSvg('path', { d: 'M12.6 12a5.4 5.4 0 0 0 10.8 0a2.7 2.7 0 0 1-5.4 0a2.7 2.7 0 0 0-5.4 0z', fill: '#0047A0' }));
      svg.appendChild(elSvg('path', { d: 'M7 6l3 2.5M26 8.5L29 6M7 18l3-2.5M26 15.5L29 18', stroke: '#111111', 'stroke-width': 1.4 }));
      break;
    case 'bra':
      svg.appendChild(elSvg('polygon', { points: '18,3 32,12 18,21 4,12', fill: '#FFDF00' }));
      svg.appendChild(elSvg('circle', { cx: 18, cy: 12, r: 4.4, fill: '#002776' }));
      svg.appendChild(elSvg('path', { d: 'M13.9 11.4c2.8-1 5.6-.7 8.2.9', fill: 'none', stroke: '#FFFFFF', 'stroke-width': 1 }));
      break;
    case 'che':
      svg.appendChild(elSvg('rect', { x: 15.2, y: 5.5, width: 5.6, height: 13, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('rect', { x: 11.5, y: 9.2, width: 13, height: 5.6, fill: '#FFFFFF' }));
      break;
    case 'isr':
      svg.appendChild(elSvg('rect', { x: 0, y: 2.8, width: 36, height: 3, fill: '#0038B8' }));
      svg.appendChild(elSvg('rect', { x: 0, y: 18.2, width: 36, height: 3, fill: '#0038B8' }));
      svg.appendChild(elSvg('polygon', { points: '18,7.2 21.8,14 14.2,14', fill: 'none', stroke: '#0038B8', 'stroke-width': 1.1 }));
      svg.appendChild(elSvg('polygon', { points: '18,16.8 21.8,10 14.2,10', fill: 'none', stroke: '#0038B8', 'stroke-width': 1.1 }));
      break;
    case 'grc':
      for (let i = 1; i < 9; i += 2) {
        svg.appendChild(elSvg('rect', { x: 0, y: (i * 24) / 9, width: 36, height: 24 / 9, fill: '#FFFFFF' }));
      }
      svg.appendChild(elSvg('rect', { x: 0, y: 0, width: 13.5, height: 13.3, fill: '#0D5EAF' }));
      svg.appendChild(elSvg('path', { d: 'M6.75 0V13.3M0 6.65H13.5', stroke: '#FFFFFF', 'stroke-width': 2.5 }));
      break;
    case 'aus':
    case 'nzl':
      svg.appendChild(elSvg('rect', { x: 0, y: 0, width: 16, height: 12, fill: '#012169' }));
      svg.appendChild(elSvg('path', { d: 'M0 0L16 12M16 0L0 12', stroke: '#FFFFFF', 'stroke-width': 2 }));
      svg.appendChild(elSvg('path', { d: 'M8 0V12M0 6H16', stroke: '#FFFFFF', 'stroke-width': 3.2 }));
      svg.appendChild(elSvg('path', { d: 'M8 0V12M0 6H16', stroke: '#C8102E', 'stroke-width': 1.8 }));
      svg.appendChild(elSvg('path', { d: starPath(27, 7, 1.5), fill: motif === 'nzl' ? '#E4002B' : '#FFFFFF' }));
      svg.appendChild(elSvg('path', { d: starPath(24, 15, 1.5), fill: motif === 'nzl' ? '#E4002B' : '#FFFFFF' }));
      svg.appendChild(elSvg('path', { d: starPath(30, 14, 1.4), fill: motif === 'nzl' ? '#E4002B' : '#FFFFFF' }));
      if (motif === 'aus') svg.appendChild(elSvg('path', { d: starPath(8, 18, 2.2), fill: '#FFFFFF' }));
      break;
    case 'zaf':
      svg.appendChild(elSvg('rect', { x: 0, y: 0, width: 36, height: 8, fill: '#E03C31' }));
      svg.appendChild(elSvg('rect', { x: 0, y: 16, width: 36, height: 8, fill: '#001489' }));
      svg.appendChild(elSvg('path', { d: 'M0 0L15 12L0 24', fill: '#111111', stroke: '#FFB81C', 'stroke-width': 2 }));
      svg.appendChild(elSvg('path', { d: 'M0 0L15 12H36M0 24L15 12', fill: 'none', stroke: '#FFFFFF', 'stroke-width': 5.2 }));
      svg.appendChild(elSvg('path', { d: 'M0 0L15 12H36M0 24L15 12', fill: 'none', stroke: '#007A4D', 'stroke-width': 3.4 }));
      break;
    case 'pak':
      svg.appendChild(elSvg('rect', { x: 0, y: 0, width: 9, height: 24, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('circle', { cx: 22.5, cy: 12, r: 5.2, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('circle', { cx: 24.1, cy: 10.7, r: 4.6, fill: bg }));
      svg.appendChild(elSvg('path', { d: starPath(25.2, 9.8, 1.8), fill: '#FFFFFF' }));
      break;
    case 'sau':
      svg.appendChild(elSvg('rect', { x: 9, y: 8, width: 18, height: 3, rx: 1, fill: '#FFFFFF', opacity: 0.9 }));
      svg.appendChild(elSvg('rect', { x: 10, y: 14.5, width: 16, height: 1.5, rx: 0.7, fill: '#FFFFFF' }));
      break;
    case 'qat':
      svg.appendChild(elSvg('polygon', { points: '0,0 10,0 13,2.4 10,4.8 13,7.2 10,9.6 13,12 10,14.4 13,16.8 10,19.2 13,21.6 10,24 0,24', fill: '#FFFFFF' }));
      break;
    case 'are':
      svg.appendChild(elSvg('rect', { x: 9, y: 0, width: 27, height: 8, fill: '#00732F' }));
      svg.appendChild(elSvg('rect', { x: 9, y: 8, width: 27, height: 8, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('rect', { x: 9, y: 16, width: 27, height: 8, fill: '#111111' }));
      svg.appendChild(elSvg('rect', { x: 0, y: 0, width: 9.5, height: 24, fill: '#FF0000' }));
      break;
    case 'kwt':
      svg.appendChild(elSvg('rect', { x: 0, y: 0, width: 36, height: 8, fill: '#007A3D' }));
      svg.appendChild(elSvg('rect', { x: 0, y: 8, width: 36, height: 8, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('rect', { x: 0, y: 16, width: 36, height: 8, fill: '#CE1126' }));
      svg.appendChild(elSvg('polygon', { points: '0,0 9,8 9,16 0,24', fill: '#111111' }));
      break;
    case 'jor':
      svg.appendChild(elSvg('rect', { x: 0, y: 8, width: 36, height: 8, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('rect', { x: 0, y: 16, width: 36, height: 8, fill: '#007A3D' }));
      svg.appendChild(elSvg('polygon', { points: '0,0 16,12 0,24', fill: '#CE1126' }));
      svg.appendChild(elSvg('path', { d: starPath(5.5, 12, 1.8), fill: '#FFFFFF' }));
      break;
    case 'kaz':
      svg.appendChild(elSvg('circle', { cx: 18, cy: 11, r: 4.1, fill: '#FEC50C' }));
      svg.appendChild(elSvg('path', { d: 'M12 16.5c2.2-1.4 9.8-1.4 12 0', fill: 'none', stroke: '#FEC50C', 'stroke-width': 1.5 }));
      svg.appendChild(elSvg('rect', { x: 2.2, y: 2, width: 1.6, height: 20, fill: '#FEC50C', opacity: 0.85 }));
      break;
    case 'vnm':
      svg.appendChild(elSvg('path', { d: starPath(18, 12, 5.2), fill: '#FFFF00' }));
      break;
    case 'mar':
      svg.appendChild(elSvg('path', { d: starPath(18, 12, 4.6), fill: 'none', stroke: '#006233', 'stroke-width': 1.4 }));
      break;
    case 'dza':
      svg.appendChild(elSvg('rect', { x: 18, y: 0, width: 18, height: 24, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('circle', { cx: 18, cy: 12, r: 5.2, fill: '#D21034' }));
      svg.appendChild(elSvg('circle', { cx: 19.6, cy: 12, r: 4.1, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('path', { d: starPath(20.6, 12, 1.8), fill: '#D21034' }));
      break;
    case 'tun':
      svg.appendChild(elSvg('circle', { cx: 18, cy: 12, r: 6.2, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('circle', { cx: 18.2, cy: 12, r: 4.2, fill: bg }));
      svg.appendChild(elSvg('circle', { cx: 19.4, cy: 12, r: 3.3, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('path', { d: starPath(20.2, 12, 1.6), fill: bg }));
      break;
    case 'sgp':
      svg.appendChild(elSvg('rect', { x: 0, y: 12, width: 36, height: 12, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('circle', { cx: 8.5, cy: 6, r: 3.6, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('circle', { cx: 9.8, cy: 6, r: 3.1, fill: bg }));
      svg.appendChild(elSvg('circle', { cx: 12.6, cy: 4.5, r: 0.7, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('circle', { cx: 14.3, cy: 6.2, r: 0.7, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('circle', { cx: 12.6, cy: 7.8, r: 0.7, fill: '#FFFFFF' }));
      break;
    case 'mys':
      for (let i = 1; i < 10; i += 2) {
        svg.appendChild(elSvg('rect', { x: 0, y: (i * 24) / 10, width: 36, height: 24 / 10, fill: '#FFFFFF' }));
      }
      svg.appendChild(elSvg('rect', { x: 0, y: 0, width: 17, height: 12, fill: '#010066' }));
      svg.appendChild(elSvg('circle', { cx: 7.5, cy: 6, r: 3.5, fill: '#FFCC00' }));
      svg.appendChild(elSvg('circle', { cx: 8.8, cy: 6, r: 2.9, fill: '#010066' }));
      svg.appendChild(elSvg('path', { d: starPath(12.2, 6, 1.8), fill: '#FFCC00' }));
      break;
    case 'chl':
      svg.appendChild(elSvg('rect', { x: 0, y: 12, width: 36, height: 12, fill: '#D52B1E' }));
      svg.appendChild(elSvg('rect', { x: 0, y: 0, width: 12, height: 12, fill: '#0039A6' }));
      svg.appendChild(elSvg('path', { d: starPath(6, 6, 2.7), fill: '#FFFFFF' }));
      break;
    case 'cub':
      svg.appendChild(elSvg('rect', { x: 0, y: 4.8, width: 36, height: 4.8, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('rect', { x: 0, y: 14.4, width: 36, height: 4.8, fill: '#FFFFFF' }));
      svg.appendChild(elSvg('polygon', { points: '0,0 16,12 0,24', fill: '#CF142B' }));
      svg.appendChild(elSvg('path', { d: starPath(5.4, 12, 2.4), fill: '#FFFFFF' }));
      break;
    case 'phl':
      svg.appendChild(elSvg('rect', { x: 0, y: 12, width: 36, height: 12, fill: '#CE1126' }));
      svg.appendChild(elSvg('polygon', { points: '0,0 16,12 0,24', fill: '#FFFFFF' }));
      svg.appendChild(elSvg('circle', { cx: 5.8, cy: 12, r: 2.4, fill: '#FCD116' }));
      break;
    case 'cze':
      svg.appendChild(elSvg('rect', { x: 0, y: 12, width: 36, height: 12, fill: '#D7141A' }));
      svg.appendChild(elSvg('polygon', { points: '0,0 16,12 0,24', fill: '#11457E' }));
      break;
    case 'biH':
      svg.appendChild(elSvg('polygon', { points: '9,0 26,0 26,24', fill: '#FECB00' }));
      for (let i = 0; i < 4; i++) {
        svg.appendChild(elSvg('circle', { cx: 8 + i * 3.8, cy: 3.5 + i * 5.2, r: 1, fill: '#FFFFFF' }));
      }
      break;
    case 'geo':
      svg.appendChild(elSvg('path', { d: 'M18 0V24M0 12H36', stroke: '#FF0000', 'stroke-width': 4.4 }));
      for (const [cx, cy] of [[7.5, 5.5], [28.5, 5.5], [7.5, 18.5], [28.5, 18.5]]) {
        svg.appendChild(elSvg('path', { d: `M${cx} ${cy - 2}V${cy + 2}M${cx - 2} ${cy}H${cx + 2}`, stroke: '#FF0000', 'stroke-width': 1.2 }));
      }
      break;
    case 'cyp':
      svg.appendChild(elSvg('path', { d: 'M12 12c2.5-3 7.5-3.5 11.5-2.5l-2 2.5-4.5 1.8-5-1.8z', fill: '#D57800' }));
      svg.appendChild(elSvg('path', { d: 'M13.5 16.5c2.5 1.2 6.5 1.2 9 0', fill: 'none', stroke: '#4E5B31', 'stroke-width': 1.3 }));
      break;
  }
}

export function flagPatternFor(countryId: string): FlagPattern {
  const known = FLAG_SPECS[countryId];
  if (known) return known;
  const h = hashCode(countryId);
  const pal = FALLBACK_PALETTES[h % FALLBACK_PALETTES.length];
  const mode = h % 3;
  if (mode === 0) return { type: 'h3', colors: pal, emblem: h % 2 === 0 ? 'star' : undefined };
  if (mode === 1) return { type: 'v3', colors: pal };
  return { type: 'h2', colors: [pal[0], pal[2]], emblem: 'star' };
}

/** 211 ülkenin tamamı için harici API'siz, keskin ve deterministik SVG bayrak bileşeni üretir. */
export function createCountryFlag(countryId: string, opts: { size?: FlagSize; name?: string } = {}): SVGSVGElement {
  const size = opts.size ?? 'sm';
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 36 24');
  svg.setAttribute('class', `country-flag flag-${size}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', opts.name ? `${opts.name} bayrağı` : `${countryId} bayrağı`);

  const pat = flagPatternFor(countryId);
  if (pat.type === 'h3') {
    svg.appendChild(elSvg('rect', { x: 0, y: 0, width: 36, height: 8, fill: pat.colors[0] }));
    svg.appendChild(elSvg('rect', { x: 0, y: 8, width: 36, height: 8, fill: pat.colors[1] }));
    svg.appendChild(elSvg('rect', { x: 0, y: 16, width: 36, height: 8, fill: pat.colors[2] }));
    if (pat.emblem) drawEmblem(svg, pat.emblem, pat.colors[1] === '#FFFFFF' ? pat.colors[0] : '#F2C464');
  } else if (pat.type === 'v3') {
    svg.appendChild(elSvg('rect', { x: 0, y: 0, width: 12, height: 24, fill: pat.colors[0] }));
    svg.appendChild(elSvg('rect', { x: 12, y: 0, width: 12, height: 24, fill: pat.colors[1] }));
    svg.appendChild(elSvg('rect', { x: 24, y: 0, width: 12, height: 24, fill: pat.colors[2] }));
    if (pat.emblem) drawEmblem(svg, pat.emblem, pat.colors[0]);
  } else if (pat.type === 'h2') {
    svg.appendChild(elSvg('rect', { x: 0, y: 0, width: 36, height: 12, fill: pat.colors[0] }));
    svg.appendChild(elSvg('rect', { x: 0, y: 12, width: 36, height: 12, fill: pat.colors[1] }));
    if (pat.emblem) drawEmblem(svg, pat.emblem, '#F2C464');
  } else if (pat.type === 'cross') {
    const cx = 18 + (pat.offset ?? 0);
    svg.appendChild(elSvg('rect', { x: 0, y: 0, width: 36, height: 24, fill: pat.bg }));
    if (pat.fimb) {
      svg.appendChild(elSvg('rect', { x: cx - 3.6, y: 0, width: 7.2, height: 24, fill: pat.fimb }));
      svg.appendChild(elSvg('rect', { x: 0, y: 8.4, width: 36, height: 7.2, fill: pat.fimb }));
    }
    svg.appendChild(elSvg('rect', { x: cx - 2.1, y: 0, width: 4.2, height: 24, fill: pat.cross }));
    svg.appendChild(elSvg('rect', { x: 0, y: 9.9, width: 36, height: 4.2, fill: pat.cross }));
  } else {
    drawSolidMotif(svg, pat.motif, pat.bg);
  }

  // İnce cam parlama ve pirinç çerçeve katmanı
  svg.appendChild(elSvg('rect', { x: 0.5, y: 0.5, width: 35, height: 23, rx: 1.5, fill: 'none', stroke: 'rgba(255,255,255,0.22)', 'stroke-width': 1 }));
  return svg;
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
