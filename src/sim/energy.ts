import { energyPactShield, type DiplomacyIndex } from './diplomacy/effects';
import { hasResource, isEnergyExporter } from './identity';
import { warsOf } from './military/war';
import { clamp, type GameState, type Reason } from './types';

export const ENERGY_LIMITS = [0.5, 2.5] as const;
const WAR_PREMIUM = 0.08; // enerji ihracatçısının taraf olduğu savaş başına
const SANCTION_PREMIUM = 0.04; // büyük ekonomilerin enerji ihracatçısına yaptırımı başına
const MAX_COUNTED = 5;
const BIG_ECONOMY_SHARE = 0.01; // dünya GSYİH'sının %1'i
const PRICE_ADJUST = 0.02; // günlük, hedefe yaklaşma
const SHOCK_DECAY = 0.01; // günlük şok sönümü
const EXPORTER_SENSITIVITY = 0.04;
const IMPORTER_SENSITIVITY = 0.015;
const TOURISM_STABLE = 0.005;
const TOURISM_WAR = -0.015;
const TOURISM_MIN_STABILITY = 60;

const exporter = (state: GameState, id: string) => {
  const c = state.countries[id];
  return c !== undefined && isEnergyExporter(c);
};

/** Fiyatın yöneldiği değer: 1 + savaş ve yaptırım primleri + geçici şok. */
export function energyTarget(state: GameState): number {
  const wars = Object.values(state.wars).filter((w) => exporter(state, w.attacker) || exporter(state, w.defender)).length;
  const worldGdp = Object.values(state.countries).reduce((s, c) => s + c.gdp, 0);
  const sanctions = Object.values(state.sanctions).filter((s) => {
    const by = state.countries[s.by];
    return by !== undefined && worldGdp > 0 && by.gdp / worldGdp >= BIG_ECONOMY_SHARE && exporter(state, s.target);
  }).length;
  return 1 + WAR_PREMIUM * Math.min(MAX_COUNTED, wars) + SANCTION_PREMIUM * Math.min(MAX_COUNTED, sanctions) + state.energyShock;
}

/** Günlük adım: şok sönümlenir, fiyat hedefe yaklaşır. */
export function stepEnergy(state: GameState): GameState {
  const energyShock = state.energyShock * (1 - SHOCK_DECAY);
  const target = energyTarget({ ...state, energyShock });
  const energyPrice = clamp(state.energyPrice + PRICE_ADJUST * (target - state.energyPrice), ...ENERGY_LIMITS);
  return { ...state, energyPrice, energyShock };
}

/** Ana ihracattan gelen yıllık büyüme nedenleri (enerji fiyatı, turizm). */
export function resourceGrowth(state: GameState, id: string, dipIndex?: DiplomacyIndex): Reason[] {
  const c = state.countries[id];
  if (!c) return [];
  const reasons: Reason[] = [];
  const gap = state.energyPrice - 1;
  if (Math.abs(gap) > 1e-9) {
    if (isEnergyExporter(c)) {
      reasons.push({ label: 'Enerji fiyatı', amount: EXPORTER_SENSITIVITY * gap });
    } else {
      const shield = gap > 0 ? energyPactShield(state, id, dipIndex) : 0;
      reasons.push({ label: 'Enerji fiyatı', amount: -IMPORTER_SENSITIVITY * gap * (1 - shield) });
    }
  }
  if (hasResource(c, 'tourism')) {
    if (warsOf(state, id).length > 0) reasons.push({ label: 'Turizm', amount: TOURISM_WAR });
    else if (c.stability >= TOURISM_MIN_STABILITY) reasons.push({ label: 'Turizm', amount: TOURISM_STABLE });
  }
  return reasons;
}
