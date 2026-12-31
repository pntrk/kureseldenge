// İkmal depoları, cephane/yakıt stoku ve füze üretimi. Füze vuruşları: strikes.ts
import { zaman } from '../clock';
import { supplyPace } from '../output';
import { warsOf } from '../military/war';
import {
  clamp,
  type Country,
  type CountryLogistics,
  type GameState,
  type LogisticsState,
} from '../types';
import { countryFacilities, ensureFacilities, reserveCap, siteDamage } from './facilities';
import { healDamage, repairRate } from './strikes';
import { armsMoney, payForArms } from '../military/fund';
import { isHuman } from '../seats';
import { ensureWorldMarket } from './market';
import { tx } from '../../i18n';

export const MISSILE_COOLDOWN_DAYS = 10;
export const MAX_MISSILES_PER_SILO = 4;
export const BASE_MAX_MISSILES = 4;

export function initialCountryLogistics(state: GameState, c: Country): CountryLogistics {
  const cf = countryFacilities(state, c.id);
  const startMissiles = Math.min(8, 2 + cf.counts.missileSilo * 2);
  return {
    ammoDays: 82,
    fuelDays: 84,
    ammoNet: 0.4,
    fuelNet: 0.4,
    missiles: startMissiles,
    missileProgress: 0,
    lastStrikeDay: -999,
  };
}

export function createLogistics(state: GameState): LogisticsState {
  const withFac = ensureFacilities(state);
  const byCountry: Record<string, CountryLogistics> = {};
  for (const id in withFac.countries) {
    byCountry[id] = initialCountryLogistics(withFac, withFac.countries[id]);
  }
  return { byCountry, recentStrikes: [], nextStrikeId: 1 };
}

export function ensureLogistics(state: GameState): GameState {
  const withFac = ensureFacilities(state);
  if (withFac.logistics) {
    let missing = false;
    for (const id in withFac.countries) {
      if (!withFac.logistics.byCountry[id]) {
        missing = true;
        break;
      }
    }
    if (!missing) return withFac;
    const byCountry = { ...withFac.logistics.byCountry };
    for (const id in withFac.countries) {
      if (!byCountry[id]) byCountry[id] = initialCountryLogistics(withFac, withFac.countries[id]);
    }
    return { ...withFac, logistics: { ...withFac.logistics, byCountry } };
  }
  return { ...withFac, logistics: createLogistics(withFac) };
}

export function countryLogistics(state: GameState, countryId: string): CountryLogistics {
  const existing = state.logistics?.byCountry[countryId];
  if (existing) return existing;
  const c = state.countries[countryId];
  return c
    ? initialCountryLogistics(state, c)
    : {
        ammoDays: 80,
        fuelDays: 80,
        ammoNet: 0,
        fuelNet: 0,
        missiles: 2,
        missileProgress: 0,
        lastStrikeDay: -999,
      };
}

export function maxMissileCap(state: GameState, countryId: string): number {
  const cf = countryFacilities(state, countryId);
  return BASE_MAX_MISSILES + cf.counts.missileSilo * MAX_MISSILES_PER_SILO;
}

/** Cephane yeterlilik çarpanı (0.42..1.0): kritik stok düşüşünde ateş gücü keskin düşer. */
export function ammoCombatFactor(state: GameState, countryId: string): number {
  const log = countryLogistics(state, countryId);
  const raw = log.ammoDays >= 45 ? 1 : log.ammoDays >= 20 ? 0.72 + ((log.ammoDays - 20) / 25) * 0.28 : 0.44 + (log.ammoDays / 20) * 0.28;
  return clamp(raw, 0.4, 1);
}

/** Yakıt stoku cephe çarpanı (0.46..1.0). */
export function fuelReserveFactor(state: GameState, countryId: string): number {
  const log = countryLogistics(state, countryId);
  const raw = log.fuelDays >= 45 ? 1 : log.fuelDays >= 20 ? 0.75 + ((log.fuelDays - 20) / 25) * 0.25 : 0.48 + (log.fuelDays / 20) * 0.27;
  return clamp(raw, 0.44, 1);
}

/** Harita 'ikmal' katmanı ve HUD için birleşik lojistik skoru (0..100). */
export function supplyHealthScore(state: GameState, countryId: string): number {
  const log = countryLogistics(state, countryId);
  const cf = countryFacilities(state, countryId);
  const minReserve = Math.min(log.ammoDays, log.fuelDays);
  const avgReserve = (log.ammoDays + log.fuelDays) / 2;
  const depotBonus = Math.min(10, cf.counts.supplyDepot * 2);
  const hitPenalty = 24 * siteDamage(state, countryId, 'supply');
  return Math.round(clamp(minReserve * 0.6 + avgReserve * 0.4 + depotBonus - hitPenalty, 0, 100));
}

/** Günlük cephane/yakıt üretimi, ordu tüketimi ve stratejik füze üretimi. */
export function stepLogistics(state: GameState): GameState {
  const base = ensureLogistics(state);
  const byCountry = { ...base.logistics!.byCountry };

  for (const id in base.countries) {
    const c = base.countries[id];
    const cur = byCountry[id];
    if (!cur) continue;
    const cf = countryFacilities(base, id);
    const activeWars = warsOf(base, id);
    const atWar = activeWars.length > 0;
    const hitFactor = 1 - 0.5 * siteDamage(base, id, 'supply');
    const facHit = (1 - 0.4 * siteDamage(base, id, 'facility')) * supplyPace(c); // çarklar yavaşsa cephane de yavaş gelir

    // Enerji ve sanayi dış tedarik durumu yakıt ve cephane üretimini besler
    const energySup = base.trade?.supply[id]?.energy;
    const indSup = base.trade?.supply[id]?.industry;
    const energyCut = energySup ? energySup.cut : 0;
    const indCut = indSup ? indSup.cut : 0;

    const ammoProd =
      (1.35 + cf.counts.armsFactory * 0.55 + cf.counts.heavyIndustry * 0.22 + cf.counts.supplyDepot * 0.18 + c.spending.military * 18) *
      (1 - indCut * 0.55) *
      hitFactor *
      facHit;
    const fuelProd =
      (1.4 + cf.counts.energyPlant * 0.52 + cf.counts.supplyDepot * 0.2 + c.spending.infrastructure * 14) *
      (1 - energyCut * 0.6) *
      hitFactor *
      facHit;

    // Ordu büyüklüğü ve savaş/taarruz yoğunluğuna göre günlük tüketim
    const mechLoad = (c.forces.armor / 3000 + c.forces.air / 450 + c.forces.navy / 70 + c.forces.drones / 600) * 0.45;
    let assaultCount = 0;
    for (const w of activeWars) {
      const stance = w.attacker === id ? w.attackerStance : w.defenderStance;
      if (stance === 'assault') assaultCount++;
    }
    const basePeaceDrain = 0.85 + Math.min(1.4, mechLoad * 0.55);
    const warAmmoDrain = atWar ? 1.55 + activeWars.length * 0.95 + assaultCount * 0.85 + Math.min(1.5, mechLoad * 0.65) : 0;
    const warFuelDrain = atWar ? 1.35 + activeWars.length * 0.85 + assaultCount * 0.7 + Math.min(1.8, mechLoad * 0.85) : 0;

    const ammoNet = Math.round((ammoProd - (basePeaceDrain + warAmmoDrain)) * 100) / 100;
    const fuelNet = Math.round((fuelProd - (basePeaceDrain + warFuelDrain)) * 100) / 100;

    const maxStock = reserveCap(base, id);
    const ammoDays = clamp(cur.ammoDays + ammoNet * 0.55, 0, maxStock);
    const fuelDays = clamp(cur.fuelDays + fuelNet * 0.55, 0, maxStock);

    // Stratejik füze üretimi (füze silosu + askerî fabrika)
    const cap = maxMissileCap(base, id);
    let missiles = cur.missiles;
    let missileProgress = cur.missileProgress;
    if (missiles < cap) {
      const dailyRate = (0.025 + cf.counts.missileSilo * 0.045 + cf.counts.armsFactory * 0.012) * facHit * (1 - siteDamage(base, id, 'silo'));
      missileProgress += dailyRate;
      while (missileProgress >= 1 && missiles < cap) {
        missileProgress -= 1;
        missiles++;
      }
    } else {
      missileProgress = 0;
    }

    byCountry[id] = {
      ...cur,
      ammoDays: Math.round(ammoDays * 10) / 10,
      fuelDays: Math.round(fuelDays * 10) / 10,
      ammoNet,
      fuelNet,
      missiles,
      missileProgress: Math.round(missileProgress * 1000) / 1000,
      damage: cur.damage && healDamage(cur.damage, repairRate(base, id)),
    };
  }

  let next: GameState = { ...base, logistics: { ...base.logistics!, byCountry } };
  // Savaştaki yapay zekâ ülkeleri de biten cephane ve yakıtı parasıyla yeniler; yoksa her uzun savaş kilitlenir
  if (next.day % AI_RESUPPLY_STEP === 0) {
    const fighting = new Set(Object.values(next.wars).flatMap((w) => [w.attacker, w.defender]));
    for (const id of fighting) {
      const log = next.logistics!.byCountry[id];
      if (!log || !next.countries[id] || isHuman(next, id) || Math.min(log.ammoDays, log.fuelDays) >= AI_RESUPPLY_BELOW) continue;
      if (armsMoney(next.countries[id]) < resupplyCost(next, id) * 1.25) continue;
      next = emergencyResupply(next, id).state;
    }
  }
  return next;
}
const AI_RESUPPLY_STEP = 5;
const AI_RESUPPLY_BELOW = 35;

export function resupplyCost(state: GameState, countryId: string): number {
  const withM = ensureWorldMarket(state);
  const c = withM.countries[countryId];
  if (!c) return 0;
  const priceAvg = ((withM.market?.goods.energy.price ?? 1) + (withM.market?.goods.industry.price ?? 1)) / 2;
  const gdpBase = Math.max(1.2e11, Math.min(c.gdp, 5.5e11));
  return Math.round(gdpBase * 0.0014 * priceAvg);
}

/** Acil ikmalin depoya giren kısmı (gün): vurulmuş depo gelen malın hepsini alamaz. */
export const resupplyDays = (state: GameState, countryId: string): number => Math.round(24 * (1 - 0.6 * siteDamage(state, countryId, 'supply')));

/** Acil cephane ve yakıt spot ikmal takviyesi (sağlam depoda +24 gün cephane, +24 gün yakıt). */
export function emergencyResupply(state: GameState, countryId: string): { state: GameState; ok: boolean; message: string } {
  const base = ensureLogistics(ensureWorldMarket(state));
  const c = base.countries[countryId];
  if (!c) return { state, ok: false, message: tx('Ülke bulunamadı') };
  const log = countryLogistics(base, countryId);
  const cap = reserveCap(base, countryId);
  if (log.ammoDays >= cap - 3 && log.fuelDays >= cap - 3) {
    return { state, ok: false, message: tx('İkmal depoları zaten dolu.') };
  }
  const cost = resupplyCost(base, countryId);
  if (armsMoney(c) < cost) return { state, ok: false, message: tx('Hazine yetersiz.') };

  return {
    state: {
      ...base,
      countries: {
        ...base.countries,
        [countryId]: payForArms(c, cost),
      },
      logistics: {
        ...base.logistics!,
        byCountry: {
          ...base.logistics!.byCountry,
          [countryId]: {
            ...log,
            ammoDays: clamp(log.ammoDays + resupplyDays(base, countryId), 0, cap),
            fuelDays: clamp(log.fuelDays + resupplyDays(base, countryId), 0, cap),
          },
        },
      },
    },
    ok: true,
    message: tx`Acil cephane ve yakıt ikmali depolara ulaştı (+${zaman(resupplyDays(base, countryId))}).`,
  };
}
