import { tx } from '../../i18n';
import { zaman } from '../clock';
import type { Country, EliteId, GameState, TechId } from '../types';
import { armsMoney, payForArms } from './fund';
import { unitBuildDays, unitCost } from './recruit';

/**
 * Seçkin piyade: komando ve özel kuvvet, erlerin içinden eğitilir. Asker sayısı değişmez, nitelik artar. Pay olarak
 * tutulur: kayıp her sınıftan orantılı düşer, yeni er alınınca pay seyrelir. Kurallar bütün ülkeler için aynıdır.
 */
export interface EliteSpec { power: number; wage: number; max: number; batch: number; cost: number; days: number; tech: TechId }
export const ELITES: Record<EliteId, EliteSpec> = {
  commando: { power: 3, wage: 2, max: 0.3, batch: 0.05, cost: 1.6, days: 1, tech: 'mil_infantry' },
  special: { power: 6, wage: 4, max: 0.1, batch: 0.02, cost: 4, days: 1.6, tech: 'cyb_satellites' },
};
export const ELITE_IDS = Object.keys(ELITES) as EliteId[];
export const eliteShare = (c: Country, e: EliteId): number => c.elite?.[e] ?? 0;
/** Piyadenin er başına ortalama gücü. */
export const eliteMult = (c: Country): number => ELITE_IDS.reduce((n, e) => n + eliteShare(c, e) * (ELITES[e].power - 1), 1);
/** Seçkin asker daha yüksek maaş alır: piyadenin er başına ortalama maaş katı. */
export const eliteWage = (c: Country): number => ELITE_IDS.reduce((n, e) => n + eliteShare(c, e) * (ELITES[e].wage - 1), 1);
/** Yeni er gelince seçkinlerin payı seyrelir. */
export const diluted = (c: Country, added: number): Country['elite'] => {
  if (!c.elite || added <= 0) return c.elite;
  const k = c.forces.infantry / Math.max(1, c.forces.infantry + added);
  return { commando: (c.elite.commando ?? 0) * k, special: (c.elite.special ?? 0) * k };
};
/** Bir eğitim döneminde yetişecek asker. */
export const trainCount = (c: Country, e: EliteId): number =>
  Math.max(0, Math.floor(c.forces.infantry * Math.min(ELITES[e].batch, ELITES[e].max - eliteShare(c, e))));
export const trainCost = (c: Country, e: EliteId, n = trainCount(c, e)): number => n * unitCost(c, 'infantry') * ELITES[e].cost;
export const trainDays = (c: Country, e: EliteId): number => Math.round(unitBuildDays(c, 'infantry') * ELITES[e].days);

export function trainBlock(state: GameState, id: string, e: EliteId): { kind: 'tech' | 'busy' | 'full' | 'money'; text: string } | null {
  const c = state.countries[id], spec = ELITES[e], n = c ? trainCount(c, e) : 0;
  if (!c || !c.techs.includes(spec.tech)) return { kind: 'tech', text: tx('Araştırma gerekiyor') };
  const run = state.recruitment.find((r) => r.countryId === id && r.elite === e);
  if (run) return { kind: 'busy', text: tx`Eğitim sürüyor, ${zaman(Math.max(0, Math.ceil(run.arrives - state.day)))} kaldı` };
  if (n < c.forces.infantry * 0.005 || n < 1) return { kind: 'full', text: tx('Orduda en yüksek paya ulaştı') };
  return trainCost(c, e, n) > armsMoney(c) ? { kind: 'money', text: tx('Hazine yetmiyor') } : null;
}

export function trainElite(state: GameState, id: string, e: EliteId): GameState {
  if (trainBlock(state, id, e)) return state;
  const c = state.countries[id], count = trainCount(c, e);
  return {
    ...state,
    countries: { ...state.countries, [id]: payForArms(c, trainCost(c, e, count)) },
    recruitment: [...state.recruitment, { countryId: id, unitType: 'infantry', elite: e, count, arrives: state.day + trainDays(c, e), startedDay: state.day, source: 'domestic' }],
  };
}
/** Eğitimi biten birlik erlikten seçkin sınıfa geçer. */
export const graduate = (c: Country, e: EliteId, n: number): Country => ({
  ...c, elite: { ...c.elite, [e]: Math.min(ELITES[e].max, eliteShare(c, e) + n / Math.max(1, c.forces.infantry)) },
});
