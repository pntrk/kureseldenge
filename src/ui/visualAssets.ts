import type { EventNotice } from '../game/notifications';
import briefingGlobeImg from '../assets/images/briefing_geopolitical_globe_1797879456202.jpg';
import defenseHangarImg from '../assets/images/defense_design_hangar_1797881228547.jpg';
import eventDiplomacyImg from '../assets/images/event_diplomacy_summit_1797879458495.jpg';
import eventEconomyImg from '../assets/images/event_economic_markets_1797879456791.jpg';
import eventCrisisImg from '../assets/images/event_geopolitical_crisis_1797879455906.jpg';
import finaleDefeatImg from '../assets/images/finale_state_collapse_1797881229974.jpg';
import finaleVictoryImg from '../assets/images/finale_global_victory_1797881229630.jpg';
import heroCommandImg from '../assets/images/hero_command_desk_1797879454725.jpg';
import hqCommandImg from '../assets/images/hq_command_center_1797879457118.jpg';
import peaceHallImg from '../assets/images/peace_treaty_hall_1797881229650.jpg';
import techLabImg from '../assets/images/tech_research_lab_1797881227435.jpg';
import type { EventKind, TechBranch } from '../sim/types';
import { h } from './dom';

export type SceneKey =
  | 'hero'
  | 'briefing'
  | 'hq'
  | 'diplomacy'
  | 'economy'
  | 'crisis'
  | 'tech'
  | 'hangar'
  | 'peace'
  | 'victory'
  | 'defeat';

export const SCENE_IMAGES: Record<SceneKey, { src: string; alt: string }> = {
  hero: {
    src: heroCommandImg,
    alt: 'Gece diplomatik komuta masası ve ışıklı dünya küresi',
  },
  briefing: {
    src: briefingGlobeImg,
    alt: 'Altın meridyen çizgili jeopolitik dünya topografyası',
  },
  hq: {
    src: hqCommandImg,
    alt: 'Stratejik Ordu Karargâhı komuta merkezi harekât masası',
  },
  diplomacy: {
    src: eventDiplomacyImg,
    alt: 'Uluslararası diplomatik zirve ve barış müzakere salonu',
  },
  economy: {
    src: eventEconomyImg,
    alt: 'Küresel deniz ticaret limanı, enerji altyapısı ve finans merkezi',
  },
  crisis: {
    src: eventCrisisImg,
    alt: 'Gece sınır gözetleme ve kriz masası görünümü',
  },
  tech: {
    src: techLabImg,
    alt: 'Ulusal stratejik teknoloji, havacılık ve Ar-Ge laboratuvarı',
  },
  hangar: {
    src: defenseHangarImg,
    alt: 'Savunma sanayii ileri teknoloji tasarım ve mühendislik hangarı',
  },
  peace: {
    src: peaceHallImg,
    alt: 'Uluslararası barış antlaşması ve diplomatik imza salonu',
  },
  victory: {
    src: finaleVictoryImg,
    alt: 'Altın alacakaranlıkta aydınlatılmış diplomatik başkent ve devlet meclisi',
  },
  defeat: {
    src: finaleDefeatImg,
    alt: 'Tarihi kriz sonrası haritalarla dolu sessiz devlet komuta salonu',
  },
};

const DIPLOMACY_EVENTS = new Set<string>([
  'rapprochement',
  'summit',
  'peaceInitiative',
  'diplomaticBreakthrough',
  'regionalForum',
  'sanctionRelief',
]);

const ECONOMY_EVENTS = new Set<string>([
  'crisis',
  'boom',
  'discovery',
  'tech',
  'opecCut',
  'opecRetaliation',
  'shaleBoom',
  'pipelineDeal',
  'pipelineCut',
  'techExportBoom',
  'tourismBoom',
  'harvestFailure',
  'industrialStrike',
  'debtShock',
  'currencyCrisis',
  'commodityBoom',
  'tradeCut',
  'stockOut',
]);

/** Olay türüne en uygun sinematik başlık görselini seçer. */
export function sceneForEvent(kind: EventNotice['kind']): SceneKey {
  if (DIPLOMACY_EVENTS.has(kind)) return 'diplomacy';
  if (ECONOMY_EVENTS.has(kind)) return 'economy';
  return 'crisis';
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function makeGlyphSvg(paths: string[], className: string, viewBox = '0 0 24 24'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', className);
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

const TECH_BRANCH_PATHS: Record<TechBranch, string[]> = {
  military: [
    'M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z',
    'M9 12l2 2 4-4',
  ],
  defense: [
    'M3 20h18',
    'M4 20v-8l5 3v-3l5 3v-3l3 2V4h3v16',
    'M8 17h2',
    'M13 17h2',
  ],
  economy: [
    'M3 19h18',
    'M5 15l4-4 4 2 6-7',
    'M15 6h4v4',
  ],
  industry: [
    'M3 20h18',
    'M4 20v-7l5 3v-3l5 3V8h6v12',
    'M16 4v4',
  ],
  cyber: [
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    'M3.6 9h16.8',
    'M3.6 15h16.8',
    'M12 3a13 13 0 0 1 0 18',
    'M12 3a13 13 0 0 0 0 18',
  ],
  energy: ['M13 3L5 14h6l-1 7 8-11h-6l1-7z'],
  society: ['M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', 'M3 20c0-3.5 2.6-6 6-6s6 2.5 6 6', 'M16 5a3 3 0 0 1 0 6', 'M17.5 14.5c2.2.7 3.5 2.7 3.5 5.5'],
};

/** Teknoloji ağacı ve yan panel için dal temalı keskin vektör simgesi üretir. */
export function createTechBranchIcon(branch: TechBranch, className = 'tech-branch-icon'): SVGSVGElement {
  return makeGlyphSvg(TECH_BRANCH_PATHS[branch], className);
}

export type LogCategoryKind = 'war' | 'diplomacy' | 'economy' | 'events';

const LOG_CATEGORY_PATHS: Record<LogCategoryKind, string[]> = {
  war: [
    'M14.5 4.5L19.5 9.5L9.5 19.5H4.5V14.5L14.5 4.5z',
    'M12 7l5 5',
  ],
  diplomacy: [
    'M4 12h16',
    'M7 8l-3 4 3 4',
    'M17 8l3 4-3 4',
    'M12 6v12',
  ],
  economy: [
    'M4 18h16',
    'M6 15v-4',
    'M12 15V7',
    'M18 15v-6',
  ],
  events: [
    'M12 3l8 16H4L12 3z',
    'M12 9v4',
    'M12 16h.01',
  ],
};

/** Canlı olay günlüğü kategorileri için zarif tek renkli SVG simgesi üretir. */
export function createLogCategoryIcon(cat: LogCategoryKind, className = 'log-cat-icon'): SVGSVGElement {
  return makeGlyphSvg(LOG_CATEGORY_PATHS[cat], className);
}

/**
 * Kontrast perdeli ve kırık görsel korumalı sinematik sahne başlık bandı üretir.
 */
export function createSceneBanner(opts: {
  scene: SceneKey;
  kicker?: string;
  title?: string;
  subtitle?: string;
  compact?: boolean;
  className?: string;
  leftNode?: Node;
  rightNode?: Node;
}): HTMLElement {
  const asset = SCENE_IMAGES[opts.scene];
  const img = h('img', {
    className: 'scene-banner-img',
    src: asset.src,
    alt: asset.alt,
    referrerpolicy: 'no-referrer',
    decoding: 'async',
  });
  img.addEventListener('error', () => {
    img.style.display = 'none';
  });

  const textNodes: HTMLElement[] = [];
  if (opts.kicker) textNodes.push(h('span', { className: 'scene-banner-kicker mono', text: opts.kicker }));
  if (opts.title) textNodes.push(h('strong', { className: 'scene-banner-title', text: opts.title }));
  if (opts.subtitle) textNodes.push(h('span', { className: 'scene-banner-sub', text: opts.subtitle }));

  const contentChildren: Node[] = [];
  if (opts.leftNode) contentChildren.push(opts.leftNode);
  if (textNodes.length > 0) contentChildren.push(h('div', { className: 'scene-banner-copy' }, textNodes));
  if (opts.rightNode) contentChildren.push(opts.rightNode);

  return h(
    'div',
    {
      className: `scene-banner scene-${opts.scene}${opts.compact ? ' is-compact' : ''}${opts.className ? ` ${opts.className}` : ''}`,
    },
    [
      img,
      h('div', { className: 'scene-banner-scrim' }),
      ...(contentChildren.length > 0 ? [h('div', { className: 'scene-banner-content' }, contentChildren)] : []),
    ],
  );
}
