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
import { createIcon } from './icons';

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

/** Birlik koluna ait temiz, keskin SVG siluet simgesi (yedek görsel ve küçük taktik ikonlar için). */
export function createUnitSvgIcon(unit: UnitType, className = 'unit-svg-icon'): SVGSVGElement {
  const svg = createIcon(unit);
  svg.setAttribute('class', className);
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
