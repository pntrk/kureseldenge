import { logForPlayer } from '../log';
import type { Country, GameState, TechId } from '../types';
import { TECH_IDS, TECHS, type TechEffects } from './catalog';

export interface AggregatedTechEffects {
  infantryBonus: number;
  armorBonus: number;
  airBonus: number;
  navyBonus: number;
  dronesBonus: number;
  gdpGrowth: number;
  taxEfficiency: number;
  debtInterestCut: number;
  stabilityBonus: number;
  productionCostCut: number;
  productionTimeCut: number;
  supplyBonus: number;
  researchSpeed: number;
  extraResearchSlot: number;
  cyberDefense: number;
  electronicWarfare: number;
  intelBonus: number;
}

const ZERO_EFFECTS: AggregatedTechEffects = {
  infantryBonus: 0,
  armorBonus: 0,
  airBonus: 0,
  navyBonus: 0,
  dronesBonus: 0,
  gdpGrowth: 0,
  taxEfficiency: 0,
  debtInterestCut: 0,
  stabilityBonus: 0,
  productionCostCut: 0,
  productionTimeCut: 0,
  supplyBonus: 0,
  researchSpeed: 0,
  extraResearchSlot: 0,
  cyberDefense: 0,
  electronicWarfare: 0,
  intelBonus: 0,
};

export function aggregateTechEffects(techs: readonly TechId[]): AggregatedTechEffects {
  const out = { ...ZERO_EFFECTS };
  for (const id of techs) {
    const def = TECHS[id];
    if (!def) continue;
    const e: TechEffects = def.effects;
    if (e.infantryBonus) out.infantryBonus += e.infantryBonus;
    if (e.armorBonus) out.armorBonus += e.armorBonus;
    if (e.airBonus) out.airBonus += e.airBonus;
    if (e.navyBonus) out.navyBonus += e.navyBonus;
    if (e.dronesBonus) out.dronesBonus += e.dronesBonus;
    if (e.gdpGrowth) out.gdpGrowth += e.gdpGrowth;
    if (e.taxEfficiency) out.taxEfficiency += e.taxEfficiency;
    if (e.debtInterestCut) out.debtInterestCut += e.debtInterestCut;
    if (e.stabilityBonus) out.stabilityBonus += e.stabilityBonus;
    if (e.productionCostCut) out.productionCostCut += e.productionCostCut;
    if (e.productionTimeCut) out.productionTimeCut += e.productionTimeCut;
    if (e.supplyBonus) out.supplyBonus += e.supplyBonus;
    if (e.researchSpeed) out.researchSpeed += e.researchSpeed;
    if (e.extraResearchSlot) out.extraResearchSlot += e.extraResearchSlot;
    if (e.cyberDefense) out.cyberDefense += e.cyberDefense;
    if (e.electronicWarfare) out.electronicWarfare += e.electronicWarfare;
    if (e.intelBonus) out.intelBonus += e.intelBonus;
  }
  return out;
}

export function maxResearchSlots(c: Country): number {
  return 1 + aggregateTechEffects(c.techs).extraResearchSlot;
}

/**
 * Günlük Ar-Ge hızı (puan/gün):
 * Eğitim bütçesi payı, kişi başı GSYİH ve GSYİH ölçeğine bağlıdır.
 * Ortalama bir ülke ~1.0–2.4 puan/gün üretir (Tier 1: 120 puan ≈ 50–120 gün).
 */
const TECH_EXPORTER_RESEARCH = 1.15; // teknoloji ihracatçısı Ar-Ge'yi %15 hızlı yapar

export function dailyResearchPoints(c: Country): number {
  const effects = aggregateTechEffects(c.techs);
  const eduFactor = 0.55 + c.spending.education * 14; // %5 eğitim → 1.25; %10 → 1.95
  const gdpPerCap = c.gdp / Math.max(c.population, 1);
  const devFactor = Math.min(1.65, Math.max(0.6, Math.log10(Math.max(gdpPerCap, 500)) / 3.2));
  const scaleFactor = Math.min(1.5, Math.max(0.75, Math.log10(Math.max(c.gdp, 1e8)) / 9.2));
  const stabPenalty = c.stability < 30 ? 0.75 : 1;
  const techExporter = c.exports?.includes('tech') ? TECH_EXPORTER_RESEARCH : 1;
  return eduFactor * devFactor * scaleFactor * stabPenalty * techExporter * (1 + effects.researchSpeed);
}

/** 0–100 arası teknoloji seviyesi puanı (harita katmanı ve sıralama için). */
export function techScore(c: Country): number {
  const completed = c.techs.length;
  const partial = c.research.reduce((s, r) => s + Math.min(0.95, r.progress / Math.max(r.cost, 1)), 0);
  return Math.min(100, ((completed + partial * 0.5) / TECH_IDS.length) * 100);
}

/** Oyunun başında ülkenin ekonomik gelişmişliğine göre gerçekçi başlangıç teknolojileri. */
export function initialTechsFor(gdp: number, population: number, militarySpending: number): TechId[] {
  const gdpPerCap = gdp / Math.max(population, 1);
  const out: TechId[] = [];
  if (gdpPerCap >= 28_000 || gdp >= 1.5e12) out.push('eco_digital');
  if (gdpPerCap >= 22_000 && gdp >= 5e11) out.push('ind_ports');
  if ((gdp >= 1e12 && militarySpending >= 0.018) || gdpPerCap >= 40_000) out.push('mil_infantry');
  if (gdpPerCap >= 35_000 && gdp >= 8e11) out.push('cyb_shield');
  return out;
}

export function canStartResearch(c: Country, techId: TechId): string | null {
  const def = TECHS[techId];
  if (!def) return 'Bilinmeyen teknoloji';
  if (c.techs.includes(techId)) return 'Zaten tamamlandı';
  if (c.research.some((r) => r.techId === techId)) return 'Zaten araştırılıyor';
  if (def.prereq && !c.techs.includes(def.prereq)) return `Önkoşul gerekli: ${TECHS[def.prereq].short}`;
  if (c.research.length >= maxResearchSlots(c)) return 'Araştırma yuvası dolu';
  return null;
}

export function startResearch(state: GameState, countryId: string, techId: TechId): GameState {
  const c = state.countries[countryId];
  if (!c || canStartResearch(c, techId)) return state;
  const def = TECHS[techId];
  const next: Country = {
    ...c,
    research: [...c.research, { techId, progress: 0, cost: def.cost }],
  };
  const updated = { ...state, countries: { ...state.countries, [countryId]: next } };
  return logForPlayer(updated, [countryId], `Ar-Ge başlatıldı: ${def.name}`);
}

export function cancelResearch(state: GameState, countryId: string, techId: TechId): GameState {
  const c = state.countries[countryId];
  if (!c || !c.research.some((r) => r.techId === techId)) return state;
  const next: Country = {
    ...c,
    research: c.research.filter((r) => r.techId !== techId),
  };
  return { ...state, countries: { ...state.countries, [countryId]: next } };
}

/** Tüm ülkelerin aktif Ar-Ge projelerini 1 gün ilerletir. */
export function stepResearch(state: GameState): GameState {
  let changed = false;
  const countries = { ...state.countries };
  const completedPlayer: string[] = [];

  for (const [id, c] of Object.entries(state.countries)) {
    if (c.research.length === 0) continue;
    changed = true;
    const rate = dailyResearchPoints(c) / c.research.length;
    const remaining: Country['research'] = [];
    const techs = [...c.techs];
    for (const r of c.research) {
      const nextProgress = r.progress + rate;
      if (nextProgress >= r.cost) {
        if (!techs.includes(r.techId)) {
          techs.push(r.techId);
          if (id === state.playerId) completedPlayer.push(TECHS[r.techId].name);
        }
      } else {
        remaining.push({ ...r, progress: nextProgress });
      }
    }
    countries[id] = { ...c, techs, research: remaining };
  }

  let next = changed ? { ...state, countries } : state;
  for (const name of completedPlayer) {
    next = logForPlayer(next, [state.playerId!], `Teknoloji tamamlandı: ${name}`);
  }
  return next;
}
