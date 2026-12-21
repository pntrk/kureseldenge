import { GENERIC_MODEL, MODELS } from '../../data/models';
import { TECHS } from '../tech/catalog';
import type { Country, ModelBranch, ModelDef, ModelId, TraitId, UnitType } from '../types';
import { unitBuildDays, unitCost } from './recruit';

export const GEN_POWER: Record<1 | 2 | 3 | 4, number> = { 1: 0.7, 2: 1.0, 3: 1.35, 4: 1.8 };
export const GEN_COST: Record<1 | 2 | 3 | 4, number> = { 1: 0.6, 2: 1.0, 3: 1.6, 4: 2.6 };
export const GEN_DAYS: Record<1 | 2 | 3 | 4, number> = { 1: 0.85, 2: 1.0, 3: 1.15, 4: 1.3 };

export const TRAIT_LABELS: Record<TraitId, string> = {
  armored: 'Ağır zırh',
  mobile: 'Hareketli',
  defensive: 'Savunmacı',
  antiArmor: 'Tanksavar',
  antiAir: 'Hava savunma',
  antiShip: 'Gemisavar',
  stealth: 'Hayalet',
  carrier: 'Uçak/SİHA gemisi',
  cheap: 'Ekonomik',
};

export function modelDef(id: ModelId): ModelDef | undefined {
  return MODELS[id];
}

export function branchOf(id: ModelId | UnitType): UnitType {
  return MODELS[id]?.branch ?? (id as UnitType);
}

export function modelPowerFactor(def: ModelDef): number {
  return GEN_POWER[def.generation] * (def.traits.includes('cheap') ? 0.9 : 1);
}

export function canBuildModel(c: Country, id: ModelId): { ok: boolean; reason?: string } {
  const def = MODELS[id];
  if (!def) return { ok: false, reason: 'Bilinmeyen model' };
  if (def.branch === 'navy' && !c.coastal) return { ok: false, reason: 'Kıyı gerekli' };
  if (!def.generic && !def.origins.includes(c.id)) {
    return { ok: false, reason: `Yalnızca ${def.origins.join(', ')} üretir — satın alınabilir` };
  }
  if (def.requires && !c.techs.includes(def.requires)) {
    return { ok: false, reason: `${TECHS[def.requires].name} gerekir` };
  }
  return { ok: true };
}

export function buildableModels(c: Country, branch: ModelBranch): ModelDef[] {
  return Object.values(MODELS)
    .filter((m) => m.branch === branch && canBuildModel(c, m.id).ok)
    .sort((a, b) => b.generation - a.generation);
}

export function bestBuildableModel(c: Country, branch: ModelBranch): ModelId {
  return buildableModels(c, branch)[0]?.id ?? GENERIC_MODEL[branch];
}

export function modelUnitCost(c: Country, id: ModelId): number {
  const def = MODELS[id];
  if (!def) return unitCost(c, id as UnitType);
  return unitCost(c, def.branch) * GEN_COST[def.generation] * (def.traits.includes('cheap') ? 0.75 : 1);
}

export function modelBuildDays(c: Country, id: ModelId): number {
  const def = MODELS[id];
  if (!def) return unitBuildDays(c, id as UnitType);
  return Math.max(20, Math.round(unitBuildDays(c, def.branch) * GEN_DAYS[def.generation]));
}

export { addToInventory, initialInventory, syncInventory } from './inventory';
