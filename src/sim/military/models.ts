import { GENERIC_MODEL, MODELS } from '../../data/models';
import { TECHS } from '../tech/catalog';
import type { Country, Forces, ModelBranch, ModelDef, ModelId, TraitId, UnitType } from '../types';
import { unitBuildDays, unitCost } from './recruit';
import { crewed, UNITS } from './units';
import { levelMult } from './levels';
import { eliteMult } from './elite';
import { tx } from '../../i18n';

export const GEN_POWER: Record<1 | 2 | 3 | 4, number> = { 1: 0.55, 2: 1.0, 3: 1.7, 4: 2.8 };
export const GEN_COST: Record<1 | 2 | 3 | 4, number> = { 1: 0.6, 2: 1.0, 3: 1.5, 4: 2.2 };
export const GEN_DAYS: Record<1 | 2 | 3 | 4, number> = { 1: 0.85, 2: 1.0, 3: 1.15, 4: 1.3 };

export const LICENSE_DAYS = 1.2; // lisanslı üretimin süre çarpanı
export const MODERN_POWER = 0.15; // modernize edilen birimin güç artışı

export const TRAIT_LABELS: Record<TraitId, string> = {
  armored: tx('Ağır zırh'),
  mobile: tx('Hareketli'),
  defensive: tx('Savunmacı'),
  antiArmor: tx('Tanksavar'),
  antiAir: tx('Hava savunma'),
  antiShip: tx('Gemisavar'),
  stealth: tx('Hayalet'),
  carrier: tx('Uçak/SİHA gemisi'),
  cheap: tx('Ekonomik'),
};

export type CustomModels = Record<ModelId, ModelDef>;

const STATIC_MODELS_LIST: ModelDef[] = Object.values(MODELS);
const allModelsMemo = new WeakMap<CustomModels, ModelDef[]>();
const customByOriginMemo = new WeakMap<CustomModels, Record<string, ModelDef[]>>();

// Statik modellerin üretici ülkeye göre hızlı dizini (211 ülke × günlük AI aramalarında tüm customModels taranmasın)
const STATIC_BY_ORIGIN: Record<string, ModelDef[]> = {};
for (const m of STATIC_MODELS_LIST) {
  for (const o of m.origins) (STATIC_BY_ORIGIN[o] ??= []).push(m);
}

export function modelDef(id: ModelId, custom?: CustomModels): ModelDef | undefined {
  return custom?.[id] ?? MODELS[id];
}

export function allModels(custom?: CustomModels): ModelDef[] {
  if (!custom) return STATIC_MODELS_LIST;
  let cached = allModelsMemo.get(custom);
  if (!cached) {
    const customList = Object.values(custom);
    cached = customList.length > 0 ? [...STATIC_MODELS_LIST, ...customList] : STATIC_MODELS_LIST;
    allModelsMemo.set(custom, cached);
  }
  return cached;
}

/** Belirli bir üretici ülkenin (origins içinde olan) statik + özel modelleri; O(1) dizinli. */
export function modelsOfOrigin(countryId: string, custom?: CustomModels): ModelDef[] {
  const stat = STATIC_BY_ORIGIN[countryId] ?? [];
  if (!custom) return stat;
  let byOrigin = customByOriginMemo.get(custom);
  if (!byOrigin) {
    byOrigin = {};
    for (const m of Object.values(custom)) {
      for (const o of m.origins) (byOrigin[o] ??= []).push(m);
    }
    customByOriginMemo.set(custom, byOrigin);
  }
  const extra = byOrigin[countryId];
  return extra && extra.length > 0 ? [...stat, ...extra] : stat;
}

export function branchOf(id: ModelId | UnitType, custom?: CustomModels): UnitType {
  return modelDef(id, custom)?.branch ?? (id as UnitType);
}

export function modelPowerFactor(def: ModelDef): number {
  return GEN_POWER[def.generation] * (def.traits.includes('cheap') ? 0.9 : 1) * (def.powerScale ?? 1);
}

export function canBuildModel(c: Country, id: ModelId, custom?: CustomModels): { ok: boolean; reason?: string } {
  const def = modelDef(id, custom);
  if (!def) return { ok: false, reason: tx('Bilinmeyen model') };
  if (def.branch === 'navy' && !c.coastal) return { ok: false, reason: tx('Kıyı gerekli') };
  if (!def.generic && !def.origins.includes(c.id) && !c.licenses?.includes(id)) {
    return { ok: false, reason: tx`Yalnızca ${def.origins.join(', ')} üretir — satın alınabilir` };
  }
  if (def.requires && !c.techs.includes(def.requires)) {
    return { ok: false, reason: tx`${TECHS[def.requires].name} gerekir` };
  }
  return { ok: true };
}

export function buildableModels(c: Country, branch: ModelBranch, custom?: CustomModels): ModelDef[] {
  if (branch === 'navy' && !c.coastal) return [];
  const licensed = (c.licenses ?? []).flatMap((id) => modelDef(id, custom) ?? []).filter((m) => !m.origins.includes(c.id));
  const candidates = [MODELS[GENERIC_MODEL[branch]], ...modelsOfOrigin(c.id, custom), ...licensed];
  return candidates
    .filter((m) => m.branch === branch && canBuildModel(c, m.id, custom).ok)
    .sort((a, b) => b.generation - a.generation || modelPowerFactor(b) - modelPowerFactor(a));
}

export function bestBuildableModel(c: Country, branch: ModelBranch, custom?: CustomModels): ModelId {
  return buildableModels(c, branch, custom)[0]?.id ?? GENERIC_MODEL[branch];
}

/** Bir kolda en çok tutulan modeller (adet azalan, en az 1 adet); boş envanterde boş liste. */
export function topModels(c: Country, branch: ModelBranch, n = 2, custom?: CustomModels): { id: ModelId; name: string; count: number }[] {
  return Object.entries(c.inventory ?? {})
    .filter(([id, count]) => modelDef(id, custom)?.branch === branch && count >= 1)
    .map(([id, count]) => ({ id, name: modelDef(id, custom)!.name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, n);
}

export function modelUnitCost(c: Country, id: ModelId, custom?: CustomModels): number {
  const def = modelDef(id, custom);
  if (!def) return unitCost(c, id as UnitType);
  return unitCost(c, def.branch) * GEN_COST[def.generation] * (def.traits.includes('cheap') ? 0.75 : 1);
}

export function modelBuildDays(c: Country, id: ModelId, custom?: CustomModels): number {
  const def = modelDef(id, custom);
  if (!def) return unitBuildDays(c, id as UnitType);
  const days = Math.max(20, Math.round(unitBuildDays(c, def.branch) * GEN_DAYS[def.generation]));
  return !def.origins.includes(c.id) && c.licenses?.includes(id) ? Math.round(days * LICENSE_DAYS) : days;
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

interface ProfileCacheEntry {
  profile: BranchProfile;
  customToken: string;
}

interface InvMemo {
  hasCustom: boolean;
  customIds: ModelId[];
  perBranch: Partial<Record<UnitType, ProfileCacheEntry>>;
}

// Envanter nesnesi değişmez (her değişiklikte yeni nesne üretilir). Envanterde yerli model yoksa (çoğu ülke)
// for..in döngüsü bile çalışmaz; yerli model varsa yalnız o birkaç kimliğin powerScale değeri kontrol edilir.
const profileMemo = new WeakMap<Record<ModelId, number>, InvMemo>();

function getInvMemo(inv: Record<ModelId, number>): InvMemo {
  let memo = profileMemo.get(inv);
  if (!memo) {
    const customIds: ModelId[] = [];
    for (const id in inv) {
      if (!MODELS[id]) customIds.push(id);
    }
    memo = { hasCustom: customIds.length > 0, customIds, perBranch: {} };
    profileMemo.set(inv, memo);
  }
  return memo;
}

function customScaleToken(memo: InvMemo, custom?: CustomModels): string {
  if (!memo.hasCustom || !custom) return '';
  let token = '';
  for (let i = 0; i < memo.customIds.length; i++) {
    const id = memo.customIds[i];
    const cm = custom[id];
    if (cm) token += `${id}:${cm.powerScale ?? 1};`;
  }
  return token;
}

function computeProfile(inv: Record<ModelId, number>, branch: ModelBranch, custom?: CustomModels): BranchProfile {
  let n = 0;
  let w = 0;
  const traitW = emptyShares();
  for (const id in inv) {
    const count = inv[id];
    if (!(count > 0)) continue;
    const def = modelDef(id, custom);
    if (!def || def.branch !== branch) continue;
    const wt = count * modelPowerFactor(def);
    n += count;
    w += wt;
    for (let i = 0; i < def.traits.length; i++) traitW[def.traits[i]] += wt;
  }
  if (!(n > 0) || !(w > 0)) return NEUTRAL;
  for (let i = 0; i < TRAIT_IDS.length; i++) traitW[TRAIT_IDS[i]] /= w;
  return { powerMult: w / n, traitShare: traitW };
}

/** Kolun envanter karışımından güç çarpanı ve özellik payları. Piyade ve boş/bozuk envanter: çarpan 1, pay 0. */
export function branchProfile(c: Country, branch: UnitType, custom?: CustomModels): BranchProfile {
  const inv = c.inventory;
  if (branch === 'infantry' || !inv) return NEUTRAL;
  const memo = getInvMemo(inv);
  const token = customScaleToken(memo, custom);
  const hit = memo.perBranch[branch];
  if (hit && hit.customToken === token) return hit.profile;
  const profile = computeProfile(inv, branch as ModelBranch, custom);
  memo.perBranch[branch] = { profile, customToken: token };
  return profile;
}

interface ConditionCache {
  readiness: Country['readiness'];
  modernized: Country['modernized'];
  customToken: string;
  perBranch: Partial<Record<UnitType, number>>;
}
const conditionMemo = new WeakMap<Record<ModelId, number>, ConditionCache>();

/** Kolun yedek parça hazırlığı ve modernizasyonundan gelen güç çarpanı; ikisi de yoksa 1. */
export function branchCondition(c: Country, branch: UnitType, custom?: CustomModels): number {
  const { inventory, readiness, modernized } = c;
  if ((!readiness && !modernized) || branch === 'infantry' || !inventory) return 1;
  const customToken = customScaleToken(getInvMemo(inventory), custom);
  let memo = conditionMemo.get(inventory);
  if (!memo || memo.customToken !== customToken || memo.readiness !== readiness || memo.modernized !== modernized) conditionMemo.set(inventory, (memo = { readiness, modernized, customToken, perBranch: {} }));
  const hit = memo.perBranch[branch];
  if (hit !== undefined) return hit;
  let raw = 0;
  let real = 0;
  for (const id in inventory) {
    const n = inventory[id];
    const def = n > 0 ? modelDef(id, custom) : undefined;
    if (!def || def.branch !== branch) continue;
    const w = n * modelPowerFactor(def);
    raw += w;
    real += w * (readiness?.[id] ?? 1) * (1 + MODERN_POWER * Math.min(1, (modernized?.[id] ?? 0) / n));
  }
  return (memo.perBranch[branch] = raw > 0 ? real / raw : 1);
}

/** Kolun birim başına güç çarpanı: modellerin karışımı × durumları. */
export const branchMult = (c: Country, branch: UnitType, custom?: CustomModels): number => (branch === 'infantry' ? eliteMult(c) : crewed(c.forces)) * levelMult(c, branch, custom) * branchProfile(c, branch, custom).powerMult * branchCondition(c, branch, custom);

const FRONT_BRANCHES: readonly UnitType[] = ['infantry', ...PROFILE_BRANCHES];

/**
 * Verilen kollardaki güç payları × kol özellik payları toplamı (piyadede pay 0).
 * Varsayılan: cephedeki tüm kara/hava/deniz/SİHA kolları.
 */
export function frontTraitShares(
  c: Country,
  forces: Forces,
  branches: readonly UnitType[] = FRONT_BRANCHES,
  custom?: CustomModels,
): Record<TraitId, number> {
  return sharesOf(c, frontPowers(c, forces, branches, custom), branches, custom);
}

function frontPowers(c: Country, forces: Forces, branches: readonly UnitType[], custom?: CustomModels): Partial<Record<UnitType, number>> {
  const raw: Partial<Record<UnitType, number>> = {};
  for (const u of branches) raw[u] = Math.max(0, forces[u] ?? 0) * UNITS[u].powerPerUnit * branchMult(c, u, custom);
  return raw;
}

function sharesOf(c: Country, raw: Partial<Record<UnitType, number>>, branches: readonly UnitType[], custom?: CustomModels): Record<TraitId, number> {
  const out = emptyShares();
  let total = 0;
  for (const u of branches) total += raw[u] ?? 0;
  if (total <= 0) return out;
  for (const u of branches) {
    const share = (raw[u] ?? 0) / total;
    if (share <= 0 || u === 'infantry') continue;
    const ts = branchProfile(c, u, custom).traitShare;
    for (const t of TRAIT_IDS) out[t] += share * ts[t];
  }
  return out;
}

/**
 * Muharebede kullanılan özellik payları. Tanksavar, hava savunma ve savunmacı cephe genelidir;
 * hayalet hava+SİHA içinde, hareketli kara kollarında (piyade + zırhlı), gemisavar donanma kolunda ölçülür.
 */
export function combatTraitShares(c: Country, forces: Forces, custom?: CustomModels): Record<TraitId, number> {
  const raw = frontPowers(c, forces, FRONT_BRANCHES, custom); // kolların gücü üç ölçü için bir kez hesaplanır
  const out = sharesOf(c, raw, FRONT_BRANCHES, custom);
  out.stealth = sharesOf(c, raw, ['air', 'drones'], custom).stealth;
  out.mobile = sharesOf(c, raw, ['infantry', 'armor'], custom).mobile;
  out.antiShip = branchProfile(c, 'navy', custom).traitShare.antiShip;
  return out;
}

/**
 * Bir kolun kaybını modellere dağıtır: ağırlık = adet × (ağır zırhlıysa 0,75). Hiçbir model adedinin altına düşmez.
 * Dönen kayıtlar yalnızca o kolun modellerini içerir; toplam, kolun envanter toplamıyla sınırlıdır.
 */
export function distributeBranchLoss(c: Country, branch: ModelBranch, loss: number, custom?: CustomModels): Record<ModelId, number> {
  const out: Record<ModelId, number> = {};
  const inv = c.inventory;
  if (!inv || !(loss > 0)) return out;
  const items: { id: ModelId; n: number; w: number }[] = [];
  let sumN = 0;
  for (const id in inv) {
    const n = inv[id];
    if (!(n > 0)) continue;
    const def = modelDef(id, custom);
    if (!def || def.branch !== branch) continue;
    items.push({ id, n, w: n * (def.traits.includes('armored') ? 0.75 : 1) });
    sumN += n;
  }
  let left = Math.min(loss, sumN);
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
