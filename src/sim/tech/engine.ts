import { PLANT_RESEARCH, plantsOf } from '../course';
import { researchPace } from '../output';
import { TEMPO } from '../clock';
import { chipSpeed } from '../trade/effects';
import { buildDiplomacyIndex, diplomaticResearchBonus, type DiplomacyIndex } from '../diplomacy/effects';
import { logForPlayer } from '../log';
import type { Country, GameState, TechId } from '../types';
import { techCost, TECHS, type TechEffects } from './catalog';
import { copyTable } from '../table';
import { isHuman } from '../seats';
import { tx } from '../../i18n';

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
  jobsBonus: number;
  inflationCut: number;
  ventureYield: number;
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
  jobsBonus: 0,
  inflationCut: 0,
  ventureYield: 0,
};

const FROZEN_ZERO: AggregatedTechEffects = Object.freeze(ZERO_EFFECTS);
const techEffectsMemo = new WeakMap<readonly TechId[], AggregatedTechEffects>();

export function aggregateTechEffects(techs: readonly TechId[]): AggregatedTechEffects {
  if (techs.length === 0) return FROZEN_ZERO;
  const cached = techEffectsMemo.get(techs);
  if (cached) return cached;
  const out = { ...ZERO_EFFECTS };
  for (let i = 0; i < techs.length; i++) {
    const def = TECHS[techs[i]];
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
    if (e.jobsBonus) out.jobsBonus += e.jobsBonus;
    if (e.inflationCut) out.inflationCut += e.inflationCut;
    if (e.ventureYield) out.ventureYield += e.ventureYield;
  }
  techEffectsMemo.set(techs, out);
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

export function dailyResearchPoints(c: Country, dipBonus = 0): number {
  const effects = aggregateTechEffects(c.techs);
  const eduFactor = 0.55 + c.spending.education * 14; // %5 eğitim → 1.25; %10 → 1.95
  const gdpPerCap = c.gdp / Math.max(c.population, 1);
  const devFactor = Math.min(1.65, Math.max(0.6, Math.log10(Math.max(gdpPerCap, 500)) / 3.2));
  const scaleFactor = Math.min(1.5, Math.max(0.75, Math.log10(Math.max(c.gdp, 1e8)) / 9.2));
  const stabPenalty = c.stability < 30 ? 0.75 : 1;
  const techExporter = c.exports?.includes('tech') ? TECH_EXPORTER_RESEARCH : 1;
  return TEMPO * researchPace(c) * eduFactor * devFactor * scaleFactor * stabPenalty * techExporter * (1 + effects.researchSpeed + dipBonus + PLANT_RESEARCH * plantsOf(c, 'chipFab'));
}

/** Bu kadar teknolojisi olan ülke öncüdür: ağaç geniştir, kimse hepsine yetişmez. */
const FULL_SCORE = 20;

/** 0–100 arası teknoloji seviyesi puanı (harita katmanı ve sıralama için). */
export function techScore(c: Country): number {
  const completed = c.techs.length;
  const partial = c.research.reduce((s, r) => s + Math.min(0.95, r.progress / Math.max(r.cost, 1)), 0);
  return Math.min(100, ((completed + partial * 0.5) / FULL_SCORE) * 100);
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
  if (!def) return tx('Bilinmeyen teknoloji');
  if (c.techs.includes(techId)) return tx('Zaten tamamlandı');
  if (c.research.some((r) => r.techId === techId)) return tx('Zaten araştırılıyor');
  if (def.rival && (c.techs.includes(def.rival) || c.research.some((r) => r.techId === def.rival))) return tx`Yol seçildi: ${TECHS[def.rival].short}`;
  if (def.prereq && !c.techs.includes(def.prereq)) return tx`Önkoşul gerekli: ${TECHS[def.prereq].short}`;
  if (def.anyOf && !def.anyOf.some((t) => c.techs.includes(t))) return tx`Önkoşul gerekli: ${def.anyOf.map((t) => TECHS[t].short).join(tx(' ya da '))}`;
  if (c.research.length >= maxResearchSlots(c)) return tx('Araştırma yuvası dolu');
  return null;
}

/** İlhakta yitiren ülkeden geçen tek teknoloji; kazananın seçtiği yolun karşıtı geçmez. */
export function mergeTechs(winner: readonly TechId[], loser: readonly TechId[]): TechId[] {
  const gain = loser.find((t) => !winner.includes(t) && !(TECHS[t]?.rival && winner.includes(TECHS[t].rival!)));
  return gain ? [...winner, gain] : [...winner];
}

export function startResearch(state: GameState, countryId: string, techId: TechId): GameState {
  const c = state.countries[countryId];
  if (!c || canStartResearch(c, techId)) return state;
  const def = TECHS[techId];
  const next: Country = {
    ...c,
    research: [...c.research, { techId, progress: 0, cost: techCost(c, techId) }],
  };
  const updated = { ...state, countries: { ...state.countries, [countryId]: next } };
  return logForPlayer(updated, [countryId], tx`Ar-Ge başlatıldı: ${def.name}`);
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
export function stepResearch(state: GameState, dipIndex?: DiplomacyIndex): GameState {
  let countries: GameState['countries'] | null = null;
  const completedPlayer: [string, string][] = [];
  const idx = dipIndex ?? buildDiplomacyIndex(state);

  for (const id in state.countries) {
    const c = state.countries[id];
    if (c.research.length === 0) continue;
    const dipBonus = diplomaticResearchBonus(state, id, idx);
    const rate = (dailyResearchPoints(c, dipBonus) * chipSpeed(state, id)) / c.research.length;
    const remaining: Country['research'] = [];
    let techs = c.techs;
    for (const r of c.research) {
      const nextProgress = r.progress + rate;
      if (nextProgress >= r.cost) {
        if (!techs.includes(r.techId)) {
          if (techs === c.techs) techs = [...c.techs];
          techs.push(r.techId);
          if (isHuman(state, id)) completedPlayer.push([id, TECHS[r.techId].name]);
        }
      } else {
        remaining.push({ ...r, progress: nextProgress });
      }
    }
    (countries ??= copyTable(state.countries))[id] = { ...c, techs, research: remaining };
  }

  let next = countries ? { ...state, countries } : state;
  for (const [id, name] of completedPlayer) {
    next = logForPlayer(next, [id], tx`Teknoloji tamamlandı: ${name}`);
  }
  return next;
}
