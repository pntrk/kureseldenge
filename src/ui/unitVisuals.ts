import battleTheaterImg from '../assets/images/battle_theater_backdrop_1797834893429.jpg';
import theaterLandImg from '../assets/images/theater_land_combat_1797836059708.jpg';
import theaterNavalImg from '../assets/images/theater_naval_combat_1797836058828.jpg';
import airImg from '../assets/images/unit_air_1797834889525.jpg';
import armorImg from '../assets/images/unit_armor_1797834888448.jpg';
import dronesImg from '../assets/images/unit_drones_1797834892823.jpg';
import infantryImg from '../assets/images/unit_infantry_1797834888108.jpg';
import navyImg from '../assets/images/unit_navy_1797834892405.jpg';
import warAlertImg from '../assets/images/war_alert_banner_1797836058879.jpg';
import warVictoryImg from '../assets/images/war_victory_banner_1797836059399.jpg';
import { UNITS } from '../sim/military/units';
import { UNIT_TYPES, type ArmyRole, type Forces, type UnitType } from '../sim/types';
import { h } from './dom';

export const UNIT_IMAGES: Record<UnitType, string> = {
  infantry: infantryImg,
  armor: armorImg,
  air: airImg,
  navy: navyImg,
  drones: dronesImg,
};

export const BATTLE_THEATER_IMAGE = battleTheaterImg;

export const THEATER_IMAGES = {
  land: theaterLandImg,
  naval: theaterNavalImg,
  combined: battleTheaterImg,
} as const;

export const WAR_EVENT_IMAGES = {
  alert: warAlertImg,
  victory: warVictoryImg,
} as const;

export const ROLE_FALLBACK_UNIT: Record<ArmyRole, UnitType> = {
  assault: 'armor',
  defense: 'infantry',
  fleet: 'navy',
  airWing: 'air',
  mixed: 'infantry',
};

/** Bir ordu/filo grubunun en baskın muharebe kolunu (görsel temsili için) belirler. */
export function dominantUnitOfForces(forces: Forces, role: ArmyRole): UnitType {
  if (role === 'fleet' && (forces.navy ?? 0) > 0) return 'navy';
  if (role === 'airWing' && ((forces.air ?? 0) > 0 || (forces.drones ?? 0) > 0)) {
    return (forces.drones ?? 0) * UNITS.drones.powerPerUnit > (forces.air ?? 0) * UNITS.air.powerPerUnit ? 'drones' : 'air';
  }
  let best: UnitType = ROLE_FALLBACK_UNIT[role];
  let bestScore = -1;
  for (const u of UNIT_TYPES) {
    const score = (forces[u] ?? 0) * UNITS[u].powerPerUnit;
    if (score > bestScore && (forces[u] ?? 0) > 0) {
      bestScore = score;
      best = u;
    }
  }
  return best;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

const UNIT_SVG_PATHS: Record<UnitType, string[]> = {
  infantry: [
    'M6 19v-3a6 6 0 0 1 12 0v3',
    'M12 10a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z',
    'M16.5 14.5l4.5-3.5M19 12.5l2 1.5',
  ],
  armor: [
    'M3 16.5a2 2 0 0 1 2-2h14a2 2 0 0 1 0 4H5a2 2 0 0 1-2-2z',
    'M6.5 14.5l1.5-4h6.5l2 4',
    'M14.5 11.5h7',
    'M6.5 16.5h.01M10 16.5h.01M13.5 16.5h.01M17 16.5h.01',
  ],
  air: [
    'M12 3l2.2 6.5L21 13l-1 1.8-6-1.3-.8 4.8 2.8 1.7v1.2L12 19.8 8 21.2V20l2.8-1.7L10 13.5l-6 1.3L3 13l6.8-3.5L12 3z',
  ],
  navy: [
    'M3 15.5l2.2 3.5h13.6L21 15.5l-9-2-9 2z',
    'M8 14.2V9.5h8v4.7',
    'M11 9.5V5.5h2v4',
    'M12 5.5V3.5',
  ],
  drones: [
    'M12 7l9 6-1.4 1.6L14 12.2l-2 5.3-2-5.3-5.6 2.4L3 13l9-6z',
    'M12 17.5l3 2.5h-6l3-2.5z',
    'M12 10.5a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z',
  ],
};

/** Birlik koluna ait temiz, keskin SVG siluet simgesi (yedek görsel ve küçük taktik ikonlar için). */
export function createUnitSvgIcon(unit: UnitType, className = 'unit-svg-icon'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', className);
  for (const d of UNIT_SVG_PATHS[unit]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}

export type UnitVisualVariant = 'card' | 'preview' | 'thumb' | 'mini';

/**
 * Birlik kolu için yedek SVG katmanlı, kırık görsel korumalı ve kontrast perdeli medya çerçevesi üretir.
 */
export function createUnitVisual(
  unit: UnitType,
  opts: {
    variant?: UnitVisualVariant;
    title?: string;
    subtitle?: string;
    muted?: boolean;
  } = {},
): HTMLElement {
  const variant = opts.variant ?? 'card';
  const spec = UNITS[unit];

  const fallback = h('div', { className: 'unit-visual-fallback' }, [
    createUnitSvgIcon(unit, 'unit-svg-icon'),
  ]);

  const img = h('img', {
    className: 'unit-visual-img',
    src: UNIT_IMAGES[unit],
    alt: `${spec.label} askeri birlik görseli`,
    referrerpolicy: 'no-referrer',
    loading: 'lazy',
    decoding: 'async',
  });
  img.addEventListener('error', () => {
    img.style.display = 'none';
  });

  const children: (Node | string)[] = [fallback, img];
  if (opts.title || opts.subtitle) {
    children.push(
      h('div', { className: 'unit-visual-scrim' }, [
        ...(opts.title ? [h('strong', { className: 'unit-visual-title', text: opts.title })] : []),
        ...(opts.subtitle ? [h('span', { className: 'unit-visual-sub mono', text: opts.subtitle })] : []),
      ]),
    );
  }

  return h(
    'div',
    {
      className: `unit-visual unit-visual-${variant} unit-accent-${unit}${opts.muted ? ' is-muted' : ''}`,
    },
    children,
  );
}
