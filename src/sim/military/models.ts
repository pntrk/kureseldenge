import { GENERIC_MODEL, MODELS } from '../../data/models';
import { TECHS } from '../tech/catalog';
import type { Country, Forces, ModelBranch, ModelDef, ModelId, TraitId, UnitType } from '../types';
import { unitBuildDays, unitCost } from './recruit';
import { UNITS } from './units';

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

/** Bir kolda en çok tutulan modeller (adet azalan, en az 1 adet); boş envanterde boş liste. */
export function topModels(c: Country, branch: ModelBranch, n = 2): { id: ModelId; name: string; count: number }[] {
  return Object.entries(c.inventory ?? {})
    .filter(([id, count]) => MODELS[id]?.branch === branch && count >= 1)
    .map(([id, count]) => ({ id, name: MODELS[id].name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, n);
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

export interface BranchProfile {
  powerMult: number;
  traitShare: Record<TraitId, number>;
}

const TRAIT_IDS = Object.keys(TRAIT_LABELS) as TraitId[];
const PROFILE_BRANCHES: readonly ModelBranch[] = ['armor', 'air', 'navy', 'drones'];

function emptyShares(): Record<TraitId, number> {
  const r = {} as Record<TraitId, number>;
  for (const t of TRAIT_IDS) r[t] = 0;
  return r;
}

const NEUTRAL: BranchProfile = Object.freeze({ powerMult: 1, traitShare: Object.freeze(emptyShares()) as Record<TraitId, number> }) as BranchProfile;

// Envanter nesnesi değişmez (her değişiklikte yeni nesne üretilir); bu yüzden nesne anahtarlı bellekleme güvenli.
const profileMemo = new WeakMap<Record<ModelId, number>, Partial<Record<UnitType, BranchProfile>>>();

function computeProfile(inv: Record<ModelId, number>, branch: ModelBranch): BranchProfile {
  let n = 0;
  let w = 0;
  const traitW = emptyShares();
  for (const [id, count] of Object.entries(inv)) {
    const def = MODELS[id];
    if (!def || def.branch !== branch || !(count > 0)) continue;
    const wt = count * modelPowerFactor(def);
    n += count;
    w += wt;
    for (const t of def.traits) traitW[t] += wt;
  }
  if (!(n > 0) || !(w > 0)) return NEUTRAL;
  for (const t of TRAIT_IDS) traitW[t] /= w;
  return { powerMult: w / n, traitShare: traitW };
}

/** Kolun envanter karışımından güç çarpanı ve özellik payları. Piyade ve boş/bozuk envanter: çarpan 1, pay 0. */
export function branchProfile(c: Country, branch: UnitType): BranchProfile {
  const inv = c.inventory;
  if (branch === 'infantry' || !inv) return NEUTRAL;
  let perBranch = profileMemo.get(inv);
  if (!perBranch) {
    perBranch = {};
    profileMemo.set(inv, perBranch);
  }
  return (perBranch[branch] ??= computeProfile(inv, branch as ModelBranch));
}

/**
 * Verilen kollardaki güç payları × kol özellik payları toplamı (piyadede pay 0).
 * Varsayılan: cephedeki tüm kara/hava/deniz/SİHA kolları.
 */
export function frontTraitShares(
  c: Country,
  forces: Forces,
  branches: readonly UnitType[] = ['infantry', ...PROFILE_BRANCHES],
): Record<TraitId, number> {
  const out = emptyShares();
  const raw: Partial<Record<UnitType, number>> = {};
  let total = 0;
  for (const u of branches) {
    const p = Math.max(0, forces[u] ?? 0) * UNITS[u].powerPerUnit * branchProfile(c, u).powerMult;
    raw[u] = p;
    total += p;
  }
  if (total <= 0) return out;
  for (const u of branches) {
    const share = (raw[u] ?? 0) / total;
    if (share <= 0 || u === 'infantry') continue;
    const ts = branchProfile(c, u).traitShare;
    for (const t of TRAIT_IDS) out[t] += share * ts[t];
  }
  return out;
}

/**
 * Muharebede kullanılan özellik payları. Tanksavar, hava savunma ve savunmacı cephe genelidir;
 * hayalet hava+SİHA içinde, hareketli kara kollarında (piyade + zırhlı), gemisavar donanma kolunda ölçülür.
 */
export function combatTraitShares(c: Country, forces: Forces): Record<TraitId, number> {
  return {
    ...frontTraitShares(c, forces),
    stealth: frontTraitShares(c, forces, ['air', 'drones']).stealth,
    mobile: frontTraitShares(c, forces, ['infantry', 'armor']).mobile,
    antiShip: branchProfile(c, 'navy').traitShare.antiShip,
  };
}

/**
 * Bir kolun kaybını modellere dağıtır: ağırlık = adet × (ağır zırhlıysa 0,75). Hiçbir model adedinin altına düşmez.
 * Dönen kayıtlar yalnızca o kolun modellerini içerir; toplam, kolun envanter toplamıyla sınırlıdır.
 */
export function distributeBranchLoss(c: Country, branch: ModelBranch, loss: number): Record<ModelId, number> {
  const out: Record<ModelId, number> = {};
  const items = Object.entries(c.inventory ?? {})
    .filter(([id, n]) => MODELS[id]?.branch === branch && n > 0)
    .map(([id, n]) => ({ id, n, w: n * (MODELS[id].traits.includes('armored') ? 0.75 : 1) }));
  let left = Math.min(Math.max(0, loss), items.reduce((s, i) => s + i.n, 0));
  let open = items;
  // Sınıra takılan modeller tamamen düşer, kalan kayıp diğerlerine ağırlıkla dağılır.
  while (left > 1e-12 && open.length > 0) {
    const totalW = open.reduce((s, i) => s + i.w, 0);
    const capped = open.filter((i) => (left * i.w) / totalW >= i.n - (out[i.id] ?? 0));
    if (capped.length === 0) {
      for (const i of open) out[i.id] = (out[i.id] ?? 0) + (left * i.w) / totalW;
      break;
    }
    for (const i of capped) {
      const take = i.n - (out[i.id] ?? 0);
      out[i.id] = i.n;
      left -= take;
    }
    open = open.filter((i) => !capped.includes(i));
  }
  return out;
}

export { addToInventory, initialInventory, syncInventory } from './inventory';
