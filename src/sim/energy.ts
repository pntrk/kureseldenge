import { moodOf } from './fortune/mood';
import { energyPactShield, type DiplomacyIndex } from './diplomacy/effects';
import { hasResource, isEnergyExporter } from './identity';
import { warsOf } from './military/war';
import { STRAITS } from '../data/trade';
import { barriersOf } from './trade/barriers';
import { clamp, type GameState, type Reason } from './types';
import { tx } from '../i18n';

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

const closedStraitPremium = (state: GameState) => {
  const b = barriersOf(state);
  if (!b) return 0;
  let sum = b.full.reduce((acc, strait) => acc + STRAITS[strait].price, 0);
  // Seçici geçit kapatmaları da enerji piyasasında risk primi oluşturur
  const selective = new Set<keyof typeof STRAITS>();
  for (const list of b.named.values()) {
    for (const st of list) if (!b.full.includes(st)) selective.add(st);
  }
  for (const st of selective) sum += STRAITS[st].price * 0.35;
  return sum;
};

const exporter = (state: GameState, id: string) => {
  const c = state.countries[id];
  return c !== undefined && isEnergyExporter(c);
};

/** Fiyatın yöneldiği değer: 1 + savaş, yaptırım, kısıtlama ve kapalı geçit primleri + geçici şok. */
export function energyTarget(state: GameState): number {
  const wars = Object.values(state.wars).filter((w) => exporter(state, w.attacker) || exporter(state, w.defender)).length;
  const worldGdp = Object.values(state.countries).reduce((s, c) => s + c.gdp, 0);
  const sanctions = Object.values(state.sanctions).filter((s) => {
    const by = state.countries[s.by];
    return by !== undefined && worldGdp > 0 && by.gdp / worldGdp >= BIG_ECONOMY_SHARE && exporter(state, s.target);
  }).length;
  const energyRestrictions = Object.values(state.trade?.restrictions ?? {}).filter((r) => r.good === 'energy').length;
  return (
    1 +
    WAR_PREMIUM * Math.min(MAX_COUNTED, wars) +
    SANCTION_PREMIUM * Math.min(MAX_COUNTED, sanctions) +
    0.025 * Math.min(4, energyRestrictions) +
    closedStraitPremium(state) +
    state.energyShock +
    (moodOf(state)?.energy ?? 0)
  );
}

/** Günlük adım: şok sönümlenir, fiyat hedefe yaklaşır. */
export function stepEnergy(state: GameState): GameState {
  const energyShock = state.energyShock * (1 - SHOCK_DECAY);
  const target = energyTarget({ ...state, energyShock });
  const energyPrice = clamp(state.energyPrice + PRICE_ADJUST * (target - state.energyPrice), ...ENERGY_LIMITS);
  return { ...state, energyPrice, energyShock };
}

/** Ana ihracattan gelen yıllık büyüme nedenleri (enerji fiyatı, turizm, stratejik ihracat fazlası). */
export function resourceGrowth(state: GameState, id: string, dipIndex?: DiplomacyIndex): Reason[] {
  const c = state.countries[id];
  if (!c) return [];
  const reasons: Reason[] = [];
  const gap = state.energyPrice - 1;
  if (Math.abs(gap) > 1e-9) {
    if (isEnergyExporter(c)) {
      // Yüksek fiyattan yalnız satabildiği kadarı kazandırır
      const sold = gap > 0 ? 1 - (state.trade?.losses[id]?.energy?.lost ?? 0) : 1;
      if (sold > 0) reasons.push({ label: tx('Enerji fiyatı'), amount: EXPORTER_SENSITIVITY * gap * sold });
    } else {
      const shield = gap > 0 ? energyPactShield(state, id, dipIndex) : 0;
      reasons.push({ label: tx('Enerji fiyatı'), amount: -IMPORTER_SENSITIVITY * gap * (1 - shield) });
    }
  }
  if (hasResource(c, 'tourism')) {
    if (warsOf(state, id).length > 0) reasons.push({ label: tx('Turizm'), amount: TOURISM_WAR });
    else if (c.stability >= TOURISM_MIN_STABILITY) reasons.push({ label: tx('Turizm'), amount: TOURISM_STABLE });
  }
  // Stratejik mal ihracatçısı (çip, sanayi, enerji) tedarik zinciri sağlamsa dış ticaret fazlası büyümeyi destekler
  const exp = state.trade?.exports;
  if (exp && c.gdp > 0) {
    const strategicExports = (exp.chips?.[id] ?? 0) + (exp.industry?.[id] ?? 0) + (exp.energy?.[id] ?? 0);
    const ratio = strategicExports / c.gdp;
    if (ratio >= 0.04) {
      const loss = state.trade?.losses[id];
      const avgLoss = loss ? ((loss.chips?.lost ?? 0) + (loss.industry?.lost ?? 0) + (loss.energy?.lost ?? 0)) / 3 : 0;
      const bonus = clamp(ratio * 0.04 * (1 - avgLoss), 0, 0.008);
      if (bonus >= 0.0015) reasons.push({ label: tx('Stratejik ihracat fazlası'), amount: bonus });
    }
  }
  return reasons;
}
