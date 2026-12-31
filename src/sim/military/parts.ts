import { START_PARTS } from '../../data/parts';
import { getRelation, hasTreaty, isSanctioning } from '../diplomacy/relations';
import { logForPlayer } from '../log';
import type { Country, GameState, ModelBranch, ModelDef, ModelId, PartId, Recruitment, TechId } from '../types';
import { TECHS } from '../tech/catalog';
import { buildableModels, canBuildModel, modelBuildDays, modelDef, modelUnitCost, type CustomModels } from './models';
import { isAtWar } from './war';
import { GENERIC_MODEL } from '../../data/models';
import { copyTable } from '../table';
import { isHuman } from '../seats';
import { lower, tx } from '../../i18n';

/** Her modelin istediği dört parça. Yerli düzey yetmiyorsa parça bir tedarikçi ülkeden gelir. */
export const PART_IDS: readonly PartId[] = ['hull', 'engine', 'electronics', 'munitions'];

export const PART_NAMES: Record<PartId, string> = { hull: tx('Gövde'), engine: tx('Motor'), electronics: tx('Elektronik'), munitions: tx('Mühimmat') };

export const PART_TECHS: Record<PartId, Record<3 | 4, TechId>> = {
  hull: { 3: 'mil_armor', 4: 'def_composite' },
  engine: { 3: 'def_engine', 4: 'def_turbofan' },
  electronics: { 3: 'cyb_satellites', 4: 'def_aesa' },
  munitions: { 3: 'def_munitions', 4: 'def_guidance' },
};

export const PART_COST = 0.08; // dış parça başına fiyat artışı
export const PART_DAYS = 0.1; // dış parça başına süre artışı
export const PART_SHARE = 0.2; // birim fiyatının satıcıya giden bölümü, parça başına
export const SWITCH_DAYS = 30; // süren siparişte tedarikçi değiştirmenin bedeli
const TOP_GENERATION = 4;
const BRANCHES: readonly ModelBranch[] = ['armor', 'air', 'navy', 'drones'];
const START_RELATION = 0;
const TOP_RELATION = 40; // 4. düzey parça yakın dosta satılır (ya da müttefike)
const CUT_RELATION = -25; // süren teslimat bunun altında kesilir

type PartMaker = Pick<Country, 'id' | 'techs' | 'exports' | 'partBase'>;
type PartLevels = Pick<PartMaker, 'id' | 'exports' | 'partBase'> & { levels: Partial<Record<PartId, number>> };
const levelMemo = new WeakMap<readonly TechId[], PartLevels>();

/** Ülkenin bu parçada kendi başına ulaştığı düzey (1–4). Satıcı ararken bütün ülkelere sorulur: teknolojisi değişmeyen ülkeninki saklanır. */
export function partLevel(c: PartMaker, part: PartId): number {
  let memo = levelMemo.get(c.techs);
  if (!memo || memo.id !== c.id || memo.exports !== c.exports || memo.partBase !== c.partBase) levelMemo.set(c.techs, (memo = { id: c.id, exports: c.exports, partBase: c.partBase, levels: {} }));
  return (memo.levels[part] ??= computeLevel(c, part));
}

function computeLevel(c: PartMaker, part: PartId): number {
  const techs = PART_TECHS[part];
  const start = (c.partBase ?? START_PARTS[c.id])?.[PART_IDS.indexOf(part)] ?? 1;
  if (start === 4 || c.techs.includes(techs[4])) return 4;
  return Math.max(start, c.techs.includes(techs[3]) ? 3 : c.techs.includes('ind_modular') || c.exports.includes('industry') || c.exports.includes('tech') ? 2 : 1);
}

/** Parçanın bu ülkeden neden alınamayacağı; alınabiliyorsa `null`. `running`: süren teslimat küçük dalgalanmadan etkilenmez. */
export function supplierBlock(state: GameState, buyer: string, seller: string, part: PartId, need: number, running = false): string | null {
  const s = state.countries[seller];
  if (!s) return tx('ülke artık yok');
  if (seller === buyer) return tx('kendi ülken');
  if (partLevel(s, part) < need) return tx('üretemiyor');
  if (isAtWar(state, buyer, seller)) return tx('savaş');
  if (isSanctioning(state, buyer, seller) || isSanctioning(state, seller, buyer)) return tx('yaptırım');
  const relation = getRelation(state, buyer, seller);
  if (running) return relation < CUT_RELATION ? tx('ilişki soğuk') : null;
  if (hasTreaty(state, buyer, seller, 'alliance')) return null;
  const wanted = need >= TOP_GENERATION ? TOP_RELATION : START_RELATION;
  return relation < wanted ? tx`ilişki en az ${wanted} olmalı` : null;
}

export interface SupplierChoice {
  id: string;
  relation: number;
}

/** Bugün parça satabilecek ülkeler, en yakın dosttan başlayarak. */
export function supplierChoices(state: GameState, buyer: string, part: PartId, need: number): SupplierChoice[] {
  const out: SupplierChoice[] = [];
  for (const id in state.countries) if (supplierBlock(state, buyer, id, part, need) === null) out.push({ id, relation: getRelation(state, buyer, id) });
  return out.sort((a, b) => b.relation - a.relation || a.id.localeCompare(b.id));
}

/** Parçayı bugün satacak bir ülke var mı? Sıralamadan ucuzdur. */
export function hasSupplier(state: GameState, buyer: string, part: PartId, need: number): boolean {
  for (const id in state.countries) if (supplierBlock(state, buyer, id, part, need) === null) return true;
  return false;
}

function supplierFor(state: GameState, buyer: string, part: PartId, need: number): string | null {
  const wanted = state.countries[buyer].partSuppliers?.[part];
  if (wanted && supplierBlock(state, buyer, wanted, part, need) === null) return wanted;
  let best: SupplierChoice | null = null;
  for (const id in state.countries) {
    if (partLevel(state.countries[id], part) < need || supplierBlock(state, buyer, id, part, need) !== null) continue;
    const relation = getRelation(state, buyer, id);
    if (!best || relation > best.relation || (relation === best.relation && id < best.id)) best = { id, relation };
  }
  return best?.id ?? null;
}

export interface PartStatus {
  part: PartId;
  need: number; // istenen düzey
  own: boolean;
  supplier: string | null; // yerliyse de `null`
}

/** Bu nesildeki bir modelin dört parçası bugün nereden gelir. */
export function partsAt(state: GameState, id: string, generation: number, parts: readonly PartId[] = PART_IDS): PartStatus[] {
  const c = state.countries[id];
  if (!c) return [];
  return parts.map((part) => {
    const own = partLevel(c, part) >= generation;
    return { part, need: generation, own, supplier: own ? null : supplierFor(state, id, part, generation) };
  });
}

/** Modelin parçaları. Genel model parça istemez. */
export function modelParts(state: GameState, id: string, modelId: ModelId): PartStatus[] {
  const def = modelDef(modelId, state.customModels);
  return !def || def.generic || def.generation < 2 ? [] : partsAt(state, id, def.generation);
}

const foreignParts = (c: Country, def: ModelDef): number => (def.generic || def.generation < 2 ? 0 : PART_IDS.reduce((n, p) => n + (partLevel(c, p) < def.generation ? 1 : 0), 0));

/** Yerli olmayan ve bugün satanı da bulunmayan ilk parça. */
export const lackingPart = (state: GameState, c: Country, def: ModelDef): PartId | undefined =>
  def.generic || def.generation < 2 ? undefined : PART_IDS.find((p) => partLevel(c, p) < def.generation && !hasSupplier(state, c.id, p, def.generation));

/** Üretim hakkı ve parçalar birlikte: bugün sipariş verilebilir mi? `missing`: yalnız parçası bulunamayan modelde dolu. */
export function canProduce(state: GameState, id: string, modelId: ModelId): { ok: boolean; reason?: string; missing?: PartId } {
  const c = state.countries[id];
  const right = canBuildModel(c, modelId, state.customModels);
  if (!right.ok) return right;
  const missing = lackingPart(state, c, modelDef(modelId, state.customModels)!);
  return missing ? { ok: false, reason: tx`${PART_NAMES[missing]} yok`, missing } : { ok: true };
}

/** Bu kolda bugün üretilebilen en iyi model; parça bulunamazsa bir alt nesle iner. */
export function bestProducible(state: GameState, id: string, branch: ModelBranch): ModelId {
  return buildableModels(state.countries[id], branch, state.customModels).find((m) => canProduce(state, id, m.id).ok)?.id ?? GENERIC_MODEL[branch];
}

export function productionCost(state: GameState, id: string, modelId: ModelId): number {
  const c = state.countries[id];
  const def = modelDef(modelId, state.customModels);
  return modelUnitCost(c, modelId, state.customModels) * (1 + PART_COST * (def ? foreignParts(c, def) : 0));
}

export function productionDays(state: GameState, id: string, modelId: ModelId): number {
  const c = state.countries[id];
  const def = modelDef(modelId, state.customModels);
  return Math.round(modelBuildDays(c, modelId, state.customModels) * (1 + PART_DAYS * (def ? foreignParts(c, def) : 0)));
}

/** Yeni siparişin dış parçaları ve satıcılarına ödenen pay. */
export function buyParts(state: GameState, id: string, modelId: ModelId, count: number): { state: GameState; parts?: Recruitment['parts'] } {
  const foreign = modelParts(state, id, modelId).filter((p) => p.supplier !== null);
  if (foreign.length === 0) return { state };
  const share = count * modelUnitCost(state.countries[id], modelId, state.customModels) * PART_SHARE;
  const countries = copyTable(state.countries);
  const parts: Recruitment['parts'] = {};
  for (const { part, supplier } of foreign) {
    countries[supplier!] = { ...countries[supplier!], treasury: countries[supplier!].treasury + share };
    parts[part] = supplier!;
  }
  return { state: { ...state, countries }, parts };
}

/** Ülkenin kendi modellerindeki dış parçaları yerlileştirecek teknolojiler; önkoşulu eksikse önkoşulu. */
export function partTechsFor(c: Country, custom?: CustomModels): Set<TechId> {
  const out = new Set<TechId>();
  const add = (id: TechId) => {
    if (c.techs.includes(id) || out.has(id)) return;
    out.add(id);
    const def = TECHS[id];
    for (const p of [...(def.prereq ? [def.prereq] : []), ...(def.anyOf ?? [])]) add(p);
  };
  for (const branch of BRANCHES) {
    const best = buildableModels(c, branch, custom)[0];
    if (!best || best.generic || best.generation < 3) continue;
    for (const part of PART_IDS) if (partLevel(c, part) < best.generation) add(PART_TECHS[part][best.generation as 3 | 4]);
  }
  return out;
}

const entries = (parts: Recruitment['parts']) => Object.entries(parts ?? {}) as [PartId, string][];

function withoutParts({ parts, waiting, ...order }: Recruitment, rest: Recruitment['parts'], cut?: PartId): Recruitment {
  return { ...order, ...(entries(rest).length > 0 ? { parts: rest } : {}), ...(cut ? { waiting: cut } : {}) };
}

/** Parçası kesilen yerli siparişler bekler; yerlileşen parça siparişten düşer. Yapay zekâ kesilen parçayı başka ülkeden bulur. */
export function stepPartOrders(state: GameState): GameState {
  let changed = false;
  const notes: [string, string][] = [];
  const recruitment = state.recruitment.map((r) => {
    const c = r.parts && state.countries[r.countryId];
    const def = r.parts && r.modelId ? modelDef(r.modelId, state.customModels) : undefined;
    if (!c || !def) return r;
    const parts = { ...r.parts };
    let { arrives } = r;
    let cut: PartId | undefined;
    for (const [part, seller] of entries(r.parts)) {
      if (partLevel(c, part) >= def.generation) {
        delete parts[part];
        continue;
      }
      const why = supplierBlock(state, c.id, seller, part, def.generation, true);
      if (why === null) continue;
      const other = isHuman(state, c.id) ? null : supplierChoices(state, c.id, part, def.generation)[0]?.id;
      if (other) {
        parts[part] = other;
        arrives += SWITCH_DAYS;
        continue;
      }
      cut ??= part;
      if (cut === part && r.waiting !== part && isHuman(state, c.id)) notes.push([c.id, tx`${def.name} üretimi bekliyor: ${lower(PART_NAMES[part])} gelmiyor (${state.countries[seller]?.name ?? seller}, ${why})`]);
    }
    if (cut) arrives += 1;
    if (arrives === r.arrives && cut === r.waiting && entries(parts).length === entries(r.parts).length) return r;
    changed = true;
    return { ...withoutParts(r, parts, cut), arrives };
  });
  if (!changed) return state;
  return notes.reduce((s, [id, text]) => logForPlayer(s, [id], text), { ...state, recruitment });
}

/** İlhakta fabrikalar da el değiştirir: ilhak eden iki ülkenin yüksek düzeyini alır. */
export const mergedParts = (winner: Country, loser: Country): number[] => PART_IDS.map((p) => Math.max(partLevel(winner, p), partLevel(loser, p)));

/** İlhak edilen satıcının süren teslimatını yeni sahibi üstlenir. */
export const handOverParts = (orders: Recruitment[], victim: string, owner: string): Recruitment[] =>
  orders.map((r) => (r.parts && Object.values(r.parts).includes(victim) ? { ...r, parts: Object.fromEntries(entries(r.parts).map(([p, s]) => [p, s === victim ? owner : s])) } : r));

/** Parçanın tedarikçisini seçer; bu parçayı bekleyen siparişler yeni satıcıya geçer. */
export function switchSupplier(state: GameState, id: string, part: PartId, seller: string): GameState {
  const c = state.countries[id];
  if (!c || supplierBlock(state, id, seller, part, 2) !== null) return state;
  const recruitment = state.recruitment.map((r) => {
    const need = r.modelId ? (modelDef(r.modelId, state.customModels)?.generation ?? 1) : 1;
    if (r.countryId !== id || r.waiting !== part || supplierBlock(state, id, seller, part, need) !== null) return r;
    return { ...withoutParts(r, { ...r.parts, [part]: seller }), arrives: r.arrives + SWITCH_DAYS };
  });
  return { ...state, countries: { ...state.countries, [id]: { ...c, partSuppliers: { ...c.partSuppliers, [part]: seller } } }, recruitment };
}
