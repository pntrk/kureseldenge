import { ADVANCED_GENERATION, chipSpeed } from '../trade/effects';
import { logForPlayer } from '../log';
import { TECHS } from '../tech/catalog';
import type {
  Country,
  DefenseProgram,
  GameState,
  ModelBranch,
  ModelDef,
  ModelId,
  ProgramGeneration,
  ProgramKind,
  TechId,
  TraitId,
} from '../types';
import { modelDef, modelsOfOrigin, type CustomModels } from './models';
import { UNITS } from './units';
import { copyTable } from '../table';
import { isHuman } from '../seats';
import { tx } from '../../i18n';

export const MAX_ACTIVE_PROGRAMS = 2;
export const MAX_PROGRAM_NAME_LEN = 24;
export const INITIAL_CUSTOM_POWER_SCALE = 0.9;

const DAYS_PER_YEAR = 365;

export interface ProgramTierSpec {
  generation: ProgramGeneration;
  minGdp: number;
  years: number;
  gdpCostShare: number;
}

export const PROGRAM_TIERS: Record<ProgramGeneration, ProgramTierSpec> = {
  2: { generation: 2, minGdp: 1e11, years: .45, gdpCostShare: 0.01 },
  3: { generation: 3, minGdp: 1e11, years: .7, gdpCostShare: 0.02 },
  4: { generation: 4, minGdp: 2.5e11, years: 1, gdpCostShare: 0.035 },
};

/** 3. nesil yerli program için kol bazında gereken ek teknoloji. */
export const GEN3_BRANCH_TECH: Record<ModelBranch, TechId> = {
  armor: 'mil_armor',
  air: 'mil_air',
  navy: 'ind_ports',
  drones: 'cyb_satellites',
};

/** Kola uygun seçilebilir özellikler. */
export const BRANCH_TRAITS: Record<ModelBranch, readonly TraitId[]> = {
  armor: ['armored', 'mobile', 'defensive', 'antiArmor', 'cheap'],
  air: ['stealth', 'mobile', 'antiShip', 'cheap'],
  navy: ['antiAir', 'antiShip', 'stealth', 'carrier', 'cheap'],
  drones: ['antiArmor', 'antiAir', 'stealth', 'defensive', 'cheap'],
};

const DEFAULT_MODEL_NOUN: Record<ModelBranch, string> = {
  armor: tx('Yerli Tankı'),
  air: tx('Yerli Savaş Uçağı'),
  navy: tx('Yerli Savaş Gemisi'),
  drones: tx('Yerli SİHA Sistemi'),
};

export function defaultProgramModelName(c: Pick<Country, 'name'>, branch: ModelBranch, generation: ProgramGeneration): string {
  return tx`${c.name} ${DEFAULT_MODEL_NOUN[branch]} (${generation}. nesil)`;
}

/** Ana ihracatı Sanayi ya da Teknoloji olan ülkede geliştirme süresi %20 kısalır. */
export function hasIndustrialExportBonus(c: Pick<Country, 'exports'>): boolean {
  return Boolean(c.exports?.includes('industry') || c.exports?.includes('tech'));
}

export function programCostAndDays(
  c: Pick<Country, 'gdp' | 'exports'>,
  generation: ProgramGeneration,
  kind: ProgramKind = 'new',
): { totalDays: number; totalCost: number; dailyCost: number } {
  const tier = PROGRAM_TIERS[generation];
  const exportMult = hasIndustrialExportBonus(c) ? 0.8 : 1;
  const newDays = Math.max(1, Math.round(tier.years * DAYS_PER_YEAR * exportMult));
  const totalDays = kind === 'upgrade' ? Math.max(1, Math.round(newDays / 2)) : newDays;
  const totalCost = c.gdp * tier.gdpCostShare * (kind === 'upgrade' ? 0.5 : 1);
  const dailyCost = totalCost / totalDays;
  return { totalDays, totalCost, dailyCost };
}

/** Ülkenin bu kolda kendisine ait (katalog veya yerli) ve gerektirdiği teknolojisi açık 3.+ nesil modeli var mı? */
export function hasOwnGen3Model(c: Country, branch: ModelBranch, custom?: CustomModels): boolean {
  return modelsOfOrigin(c.id, custom).some(
    (m) => m.branch === branch && !m.generic && m.generation >= 3 && (!m.requires || c.techs.includes(m.requires)),
  );
}

/** Ülkenin bu kol ve nesilde zaten üretebildiği (katalog veya yerli) bir modeli var mı? */
export function hasOwnModelAtGen(c: Country, branch: ModelBranch, generation: ProgramGeneration, custom?: CustomModels): boolean {
  return modelsOfOrigin(c.id, custom).some(
    (m) => m.branch === branch && !m.generic && m.generation >= generation && (!m.requires || c.techs.includes(m.requires)),
  );
}

function formatGdpReq(minGdp: number): string {
  if (minGdp >= 1e12) return tx`${minGdp / 1e12} trilyon $`;
  return tx`${minGdp / 1e9} milyar $`;
}

/**
 * Yeni yerli savunma sanayii programı başlatma şartlarını denetler.
 * Başlatılabiliyorsa `null`, engelliyse Türkçe gerekçe döner.
 */
export function canStartProgram(
  c: Country,
  branch: ModelBranch,
  generation: ProgramGeneration,
  trait?: TraitId,
  custom?: CustomModels,
): string | null {
  if (!PROGRAM_TIERS[generation]) return tx('Geçersiz nesil');
  if (branch === 'navy' && !c.coastal) return tx('Kıyı gerekli');
  if (trait !== undefined && !BRANCH_TRAITS[branch].includes(trait)) return tx('Bu kol için uygun olmayan özellik');

  const programs = c.programs ?? [];
  if (programs.some((p) => p.branch === branch)) return tx`Bu kolda zaten aktif bir program var (${UNITS[branch].short})`;
  if (programs.length >= MAX_ACTIVE_PROGRAMS) return tx`Aynı anda en fazla ${MAX_ACTIVE_PROGRAMS} program yürütülebilir`;

  const tier = PROGRAM_TIERS[generation];
  if (c.gdp < tier.minGdp) return tx`GSYİH en az ${formatGdpReq(tier.minGdp)} olmalı`;

  if (generation === 2) {
    if (!c.techs.includes('ind_modular')) return tx`${TECHS.ind_modular.name} gerekir`;
  } else if (generation === 3) {
    if (!c.techs.includes('ind_automation')) return tx`${TECHS.ind_automation.name} gerekir`;
    const branchTech = GEN3_BRANCH_TECH[branch];
    if (!c.techs.includes(branchTech)) return tx`${TECHS[branchTech].name} gerekir`;
  } else if (generation === 4) {
    if (!hasOwnGen3Model(c, branch, custom)) return tx`Bu kolda kendi 3. nesil modelin olmalı`;
    if (!c.techs.includes('ind_logistics') && !c.techs.includes('mil_hypersonic')) {
      return tx`${TECHS.ind_logistics.short} ya da ${TECHS.mil_hypersonic.short} gerekir`;
    }
  }
  return null;
}

/** Ülkenin ×0,9 güçte olan ve şu an yükseltilmeyen geliştirilebilir yerli modelleri. */
export function upgradeableModels(c: Country, custom?: CustomModels): ModelDef[] {
  if (!custom) return [];
  const programs = c.programs ?? [];
  return modelsOfOrigin(c.id, custom)
    .filter((m) => m.custom && (m.powerScale ?? 1) < 1 && !programs.some((p) => p.targetModelId === m.id))
    .sort((a, b) => b.generation - a.generation);
}

/** Mevcut bir yerli modeli (×0,9 → ×1,0) geliştirme programı başlatılabilir mi? */
export function canStartUpgradeProgram(c: Country, modelId: ModelId, custom?: CustomModels): string | null {
  const def = modelDef(modelId, custom);
  if (!def || !def.custom || !def.origins.includes(c.id)) return tx('Yalnızca kendi yerli modellerin geliştirilebilir');
  if ((def.powerScale ?? 1) >= 1) return tx('Bu model zaten tam kapasiteye (×1,0) ulaştı');
  if (def.branch === 'navy' && !c.coastal) return tx('Kıyı gerekli');

  const programs = c.programs ?? [];
  if (programs.some((p) => p.branch === def.branch)) return tx`Bu kolda zaten aktif bir program var (${UNITS[def.branch].short})`;
  if (programs.length >= MAX_ACTIVE_PROGRAMS) return tx`Aynı anda en fazla ${MAX_ACTIVE_PROGRAMS} program yürütülebilir`;
  return null;
}

function nextProgramId(c: Country, day: number): string {
  const existing = new Set((c.programs ?? []).map((p) => p.id));
  let idx = 1;
  while (existing.has(`prog-${c.id.toLowerCase()}-${day}-${idx}`)) idx++;
  return `prog-${c.id.toLowerCase()}-${day}-${idx}`;
}

function nextCustomModelId(countryId: string, branch: ModelBranch, generation: ProgramGeneration, custom: CustomModels): ModelId {
  const base = `custom-${countryId.toLowerCase()}-${branch}-g${generation}`;
  if (!custom[base] && !modelDef(base, custom)) return base;
  let idx = 2;
  while (modelDef(`${base}-${idx}`, custom)) idx++;
  return `${base}-${idx}`;
}

function sanitizeProgramName(rawName: string | undefined, c: Country, branch: ModelBranch, generation: ProgramGeneration): string {
  const trimmed = (rawName ?? '').trim();
  if (!trimmed) return defaultProgramModelName(c, branch, generation);
  return trimmed.slice(0, MAX_PROGRAM_NAME_LEN);
}

export function startProgram(
  state: GameState,
  countryId: string,
  opts: { branch: ModelBranch; generation: ProgramGeneration; trait: TraitId; name?: string },
): GameState {
  const c = state.countries[countryId];
  if (!c) return state;
  if (canStartProgram(c, opts.branch, opts.generation, opts.trait, state.customModels)) return state;

  const { totalDays, totalCost, dailyCost } = programCostAndDays(c, opts.generation, 'new');
  const program: DefenseProgram = {
    id: nextProgramId(c, state.day),
    kind: 'new',
    branch: opts.branch,
    generation: opts.generation,
    trait: opts.trait,
    name: sanitizeProgramName(opts.name, c, opts.branch, opts.generation),
    progress: 0,
    totalDays,
    dailyCost,
    totalCost,
  };
  const nextCountry: Country = { ...c, programs: [...(c.programs ?? []), program] };
  const updated: GameState = { ...state, countries: { ...state.countries, [countryId]: nextCountry } };
  return logForPlayer(updated, [countryId], tx`Savunma sanayii programı başlatıldı: ${program.name}`);
}

export function startUpgradeProgram(state: GameState, countryId: string, modelId: ModelId): GameState {
  const c = state.countries[countryId];
  if (!c) return state;
  if (canStartUpgradeProgram(c, modelId, state.customModels)) return state;
  const def = modelDef(modelId, state.customModels)!;
  const gen = def.generation as ProgramGeneration;
  const { totalDays, totalCost, dailyCost } = programCostAndDays(c, gen, 'upgrade');
  const program: DefenseProgram = {
    id: nextProgramId(c, state.day),
    kind: 'upgrade',
    branch: def.branch,
    generation: gen,
    trait: def.traits[0] ?? BRANCH_TRAITS[def.branch][0],
    name: def.name,
    progress: 0,
    totalDays,
    dailyCost,
    totalCost,
    targetModelId: def.id,
  };
  const nextCountry: Country = { ...c, programs: [...(c.programs ?? []), program] };
  const updated: GameState = { ...state, countries: { ...state.countries, [countryId]: nextCountry } };
  return logForPlayer(updated, [countryId], tx`Model geliştirme programı başlatıldı: ${def.name}`);
}

export function cancelProgram(state: GameState, countryId: string, programId: string): GameState {
  const c = state.countries[countryId];
  if (!c || !(c.programs ?? []).some((p) => p.id === programId)) return state;
  const nextCountry: Country = {
    ...c,
    programs: c.programs.filter((p) => p.id !== programId),
  };
  return { ...state, countries: { ...state.countries, [countryId]: nextCountry } };
}

/** Tüm ülkelerin aktif savunma sanayii programlarını 1 gün ilerletir. Hazine yetmezse o gün ilerlemez. */
export function stepPrograms(state: GameState): GameState {
  let countries: GameState['countries'] | null = null;
  let customModels = state.customModels ?? {};
  let customChanged = false;
  const playerLogs: [string, string][] = [];

  for (const id in state.countries) {
    const c = state.countries[id];
    const list = c.programs;
    if (!list || list.length === 0) continue;

    let treasury = c.treasury;
    let countryChanged = false;
    const remaining: DefenseProgram[] = [];

    for (const p of list) {
      const speed = p.generation >= ADVANCED_GENERATION ? chipSpeed(state, id) : 1; // çip eksiği ileri programı yavaşlatır
      const cost = p.dailyCost * speed;
      if (treasury < cost) {
        remaining.push(p);
        continue;
      }
      treasury = Math.max(0, treasury - cost);
      countryChanged = true;
      const nextProgress = p.progress + speed;
      if (nextProgress >= p.totalDays) {
        if (!customChanged) {
          customModels = { ...customModels };
          customChanged = true;
        }
        if (p.kind === 'upgrade' && p.targetModelId && customModels[p.targetModelId]) {
          const prev = customModels[p.targetModelId];
          customModels[p.targetModelId] = { ...prev, powerScale: 1 };
          if (isHuman(state, id)) {
            playerLogs.push([id, tx`Yerli model geliştirildi: ${prev.name} tam kapasiteye (×1,0) ulaştı`]);
          }
        } else {
          const newId = nextCustomModelId(id, p.branch, p.generation, customModels);
          customModels[newId] = {
            id: newId,
            name: p.name,
            branch: p.branch,
            generation: p.generation,
            origins: [id],
            traits: [p.trait],
            requires: null,
            exportable: true,
            custom: true,
            powerScale: INITIAL_CUSTOM_POWER_SCALE,
          };
          if (isHuman(state, id)) {
            playerLogs.push([id, tx`Yerli savunma sanayii programı tamamlandı: ${p.name} üretime hazır`]);
          }
        }
      } else {
        remaining.push({ ...p, progress: nextProgress });
      }
    }

    if (countryChanged) {
      (countries ??= copyTable(state.countries))[id] = { ...c, treasury, programs: remaining };
    }
  }

  if (!countries) return state;
  let next: GameState = {
    ...state,
    countries,
    ...(customChanged ? { customModels } : {}),
  };
  for (const [id, msg] of playerLogs) next = logForPlayer(next, [id], msg);
  return next;
}
