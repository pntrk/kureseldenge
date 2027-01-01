import { TEMPO, zaman } from '../clock';
import { getRelation, isSanctioning } from '../diplomacy/relations';
import { logForPlayer } from '../log';
import type { Country, GameState, ModelDef, ModelId, PartId, TechId } from '../types';
import { armsMoney, payForArms } from './fund';
import { modelDef, modelUnitCost } from './models';
import { hasSupplier, lackingPart, partLevel, PART_COST, PART_IDS, PART_NAMES, PART_SHARE, PART_TECHS, partsAt } from './parts';
import { isAtWar } from './war';
import { levelOf } from './levels';
import { partsLoss } from './links';
import { copyTable } from '../table';
import { humans, isHuman } from '../seats';
import { lower, tx } from '../../i18n';

/** Yedek parça ve modernizasyon: eldeki silahın durumu. */
export const READY_WAR = 0.6;
export const READY_SANCTION = 0.7;
export const READY_COLD = 0.85;
const COLD_RELATION = -25;
const READY_PART = 0.85; // kendi üretimin ama dış parçasını satan yok
const LEAN_READY = 0.15; // kısık bakımın hazırlıktan aldığı
const SPAN = 1 - READY_WAR;
export const UPKEEP_STEP = 10; // oyuncunun hazırlığı on günde, öteki ülkelerinki ayda bir yürür
const WORLD_STEP = 30;
export const FALL = (TEMPO * SPAN) / 540; // adımda; savaşta dibe yaklaşık üç günde iner
const RISE = (TEMPO * SPAN) / 90;
const WAR_FALL = 4; // savaşta parça harcanır: hazırlık bu kadar hızlı düşer
const WAR_STEP = 24;
/** Silah ne kadar ileriyse parçaya o kadar bağlıdır. */
const PART_NEED = [0.5, 0.5, 0.75, 1, 1, 1] as const;

export const MODERNIZE_DAYS = 60;
const MODERNIZE_COST = 0.35; // yeni birim fiyatının payı
const MODERN_PARTS: readonly PartId[] = ['electronics', 'munitions'];
/** Paralı onarım: parçayı piyasadan alır, aracı bir günde tam hazır eder. Bağ kopuksa hazırlık sonra yine düşer. */
export const REPAIR_DAYS = 24;
const REPAIR_COST = 0.25; // eksik hazırlığın, yeni birim fiyatındaki payı
const WORN = 0.99;
const MIN_COUNT = 1; // bu sayının altındaki kalan birim için iş açılmaz

export const readinessOf = (c: Country, model: ModelId): number => c.readiness?.[model] ?? 1;

/** Yedek parçayı bugün kim verir: üretici, ilhak edildiyse onu ilhak eden. */
const makerNow = (state: GameState, id: string): string | null => (state.countries[id] ? id : state.annexed[id] && state.countries[state.annexed[id]] ? state.annexed[id] : null);

export interface ReadyTarget {
  target: number;
  seller: string | null; // bağı kopuk satıcı
  lean?: boolean; // kısık bakım
  part?: PartId; // kendi modelinde bulunamayan dış parça
}
const FULL: ReadyTarget = { target: 1, seller: null };

function bondWith(state: GameState, id: string, seller: string): number {
  if (isAtWar(state, id, seller)) return READY_WAR;
  if (isSanctioning(state, id, seller) || isSanctioning(state, seller, id)) return READY_SANCTION;
  return getRelation(state, id, seller) < COLD_RELATION ? READY_COLD : 1;
}

/** Modelin bugünkü ilişkilerle varacağı hazırlık. Parça düzeyi yeten ülke yedek parçanın yarısını kendisi yapar. */
export function readyTarget(state: GameState, id: string, model: ModelId, bonds: Record<string, number> = {}): ReadyTarget {
  const plain = spareTarget(state, id, model, bonds);
  return state.countries[id]?.army?.lean ? { ...plain, target: plain.target - LEAN_READY, lean: true } : plain;
}

function spareTarget(state: GameState, id: string, model: ModelId, bonds: Record<string, number>): ReadyTarget {
  const c = state.countries[id];
  const def = modelDef(model, state.customModels);
  if (!c || !def || def.generic || c.licenses?.includes(model)) return FULL;
  const makers = def.origins.map((o) => makerNow(state, o));
  if (makers.includes(id)) {
    const lost = lackingPart(state, c, def);
    return lost ? { target: READY_PART, seller: null, part: lost } : FULL;
  }
  let best: ReadyTarget | null = null;
  for (const seller of makers) {
    if (seller === null) continue;
    const target = (bonds[seller] ??= bondWith(state, id, seller));
    if (target === 1) return FULL;
    if (!best || target > best.target) best = { target, seller };
  }
  if (!best) return FULL;
  return PART_IDS.every((p) => partLevel(c, p) >= def.generation) ? { ...best, target: (1 + best.target) / 2 } : best;
}

function partNeed(state: GameState, c: Country, model: ModelId): number {
  const def = modelDef(model, state.customModels);
  return !def ? 0 : PART_NEED[Math.min(5, Math.max(def.generation, levelOf(c, def.branch, state.customModels)))];
}

function stepReadiness(state: GameState, c: Country, days: number, war = false): Country {
  const lost = partsLoss(state, c.id);
  let next: Record<ModelId, number> | null = null;
  let changed = false;
  const bonds: Record<string, number> = {}; // aynı satıcının modelleri ilişkiyi bir kez sorar
  for (const model in c.inventory) {
    const now = readinessOf(c, model);
    const { target: bond } = c.inventory[model] > 0 ? readyTarget(state, c.id, model, bonds) : FULL;
    const target = lost > 0 ? Math.min(bond, Math.max(READY_WAR, bond - lost * partNeed(state, c, model))) : bond;
    const value = now > target ? Math.max(target, now - FALL * days * (war ? WAR_FALL : 1)) : Math.min(target, now + RISE * days);
    if (value !== now) changed = true;
    if (value < 1) (next ??= {})[model] = value;
  }
  if (!changed && Object.keys(c.readiness ?? {}).length === Object.keys(next ?? {}).length) return c;
  return { ...c, readiness: next ?? undefined };
}

/** Kaybedilen modernize birimin yerine gelen yenisi modernize sayılmaz. */
function trimModernized(c: Country): Country {
  if (!c.modernized || !Object.entries(c.modernized).some(([m, n]) => n > (c.inventory[m] ?? 0))) return c;
  return { ...c, modernized: Object.fromEntries(Object.entries(c.modernized).map(([m, n]) => [m, Math.min(n, c.inventory[m] ?? 0)] as const).filter(([, n]) => n > 0)) };
}

function finishModernizing(c: Country, day: number): Country {
  const jobs = c.modernizing;
  if (!jobs?.some((j) => j.until <= day)) return c;
  const modernized = { ...c.modernized };
  for (const j of jobs) if (j.until <= day) modernized[j.model] = Math.min(c.inventory[j.model] ?? 0, (modernized[j.model] ?? 0) + j.count);
  const left = jobs.filter((j) => j.until > day);
  return { ...c, modernized, modernizing: left.length > 0 ? left : undefined };
}

function finishRepair(c: Country, day: number): Country {
  const jobs = c.repairing;
  if (!jobs?.some((j) => j.until <= day)) return c;
  const readiness = { ...c.readiness };
  for (const j of jobs) if (j.until <= day) delete readiness[j.model];
  const left = jobs.filter((j) => j.until > day);
  return { ...c, readiness: Object.keys(readiness).length > 0 ? readiness : undefined, repairing: left.length > 0 ? left : undefined };
}

/** Oyuncunun biten modernizasyonu her gün işlenir. Derdi olmayan ülke aynı nesne kalır. */
export function stepUpkeep(state: GameState): GameState {
  const world = state.day % WORLD_STEP === 0;
  let countries: GameState['countries'] | null = null;
  const fighting = new Set(Object.values(state.wars).flatMap((w) => [w.attacker, w.defender])), warDay = state.day % WAR_STEP === 0;
  for (const id of world ? Object.keys(state.countries) : new Set([...humans(state), ...(warDay ? fighting : [])])) {
    const c = state.countries[id];
    if (!c) continue;
    let next = finishRepair(finishModernizing(c, state.day), state.day);
    if (fighting.has(id)) next = !warDay ? next : stepReadiness(state, trimModernized(next), WAR_STEP, true);
    else if (!isHuman(state, id)) next = stepReadiness(state, trimModernized(next), WORLD_STEP);
    else if (state.day % UPKEEP_STEP === 0) next = stepReadiness(state, trimModernized(next), UPKEEP_STEP);
    if (next !== c) (countries ??= copyTable(state.countries))[id] = next;
  }
  if (!countries) return state;
  let after: GameState = { ...state, countries };
  for (const me of humans(state)) if (countries[me] !== state.countries[me]) after = noteModernized(after, state, me);
  return after;
}

function noteModernized(after: GameState, state: GameState, me: string): GameState {
  const done = (state.countries[me].modernizing ?? []).filter((j) => j.until <= state.day).map((j) => modelDef(j.model, state.customModels)?.name ?? j.model);
  return done.length > 0 ? logForPlayer(after, [me], tx`Modernizasyon bitti: ${done.join(', ')}`) : after;
}

/** Oyunun ilk gününde yıllardır süren kopukluklar zaten etkisini göstermiştir. */
export function settleReadiness(state: GameState): GameState {
  const countries = copyTable(state.countries);
  for (const id in countries) {
    const c = countries[id];
    const readiness = Object.fromEntries(Object.keys(c.inventory).map((m) => [m, readyTarget(state, id, m).target] as const).filter(([, r]) => r < 1));
    if (Object.keys(readiness).length > 0) countries[id] = { ...c, readiness };
  }
  return { ...state, countries };
}

export function repairCost(state: GameState, id: string, model: ModelId): number {
  const c = state.countries[id];
  return (c.inventory[model] ?? 0) * modelUnitCost(c, model, state.customModels) * (1 - readinessOf(c, model)) * REPAIR_COST;
}

/** Onarımın engeli; yoksa `null`. */
export function repairBlock(state: GameState, id: string, model: ModelId): string | null {
  const c = state.countries[id];
  if (!c || !modelDef(model, state.customModels)) return tx('Bilinmeyen model');
  if (c.repairing?.some((j) => j.model === model)) return tx('Sürüyor');
  if ((c.inventory[model] ?? 0) < MIN_COUNT) return tx('Elde yok');
  if (readinessOf(c, model) > WORN) return tx('Onarım gerekmiyor');
  return armsMoney(c) < repairCost(state, id, model) ? tx('Hazine yetersiz') : null;
}

export function repair(state: GameState, id: string, model: ModelId): GameState {
  if (repairBlock(state, id, model) !== null) return state;
  const c = state.countries[id], job = { model, count: c.inventory[model], until: state.day + REPAIR_DAYS };
  return logForPlayer({ ...state, countries: { ...state.countries, [id]: { ...payForArms(c, repairCost(state, id, model)), repairing: [...(c.repairing ?? []), job] } } }, [id], tx`${modelDef(model, state.customModels)!.name} onarıma girdi (${zaman(REPAIR_DAYS)})`);
}

/** Modernize edilmemiş adet. */
export const plainCount = (c: Country, model: ModelId): number => Math.max(0, (c.inventory[model] ?? 0) - (c.modernized?.[model] ?? 0));

const modernParts = (state: GameState, id: string, def: ModelDef) => partsAt(state, id, def.generation + 1, MODERN_PARTS);

export function modernizeCost(state: GameState, id: string, model: ModelId): number {
  const c = state.countries[id];
  const def = modelDef(model, state.customModels);
  if (!def) return 0;
  const foreign = MODERN_PARTS.filter((p) => partLevel(c, p) <= def.generation).length;
  return plainCount(c, model) * modelUnitCost(c, model, state.customModels) * MODERNIZE_COST * (1 + PART_COST * foreign);
}

/** Modernizasyonun engeli; yoksa `null`. */
export function modernizeBlock(state: GameState, id: string, model: ModelId): string | null {
  const c = state.countries[id];
  const def = modelDef(model, state.customModels);
  if (!c || !def) return tx('Bilinmeyen model');
  if (c.modernizing?.some((j) => j.model === model)) return tx('Sürüyor');
  if ((c.demilitarizedUntil ?? 0) > state.day) return tx`Silahsızlandırma antlaşması (${zaman(Math.ceil(c.demilitarizedUntil! - state.day))})`;
  if (plainCount(c, model) < MIN_COUNT) return c.modernized?.[model] ? tx('Modernize edildi') : tx('Elde yok');
  if (def.generation > 3) return tx('4. nesil zaten en üst düzey');
  const need = def.generation + 1;
  const missing = MODERN_PARTS.find((p) => partLevel(c, p) < need && !hasSupplier(state, id, p, need));
  if (missing) return tx`${need}. düzey ${lower(PART_NAMES[missing])} yok`;
  return armsMoney(c) < modernizeCost(state, id, model) ? tx('Hazine yetersiz') : null;
}

/** Yenilemenin istediği ve ne ülkede ne satıcıda bulunan parçaları açan teknolojiler. */
export function modernizeTechs(state: GameState, id: string, model: ModelId): TechId[] {
  const c = state.countries[id], def = modelDef(model, state.customModels);
  if (!c || !def || def.generation > 3) return [];
  const need = def.generation + 1;
  return [...new Set(MODERN_PARTS.filter((p) => partLevel(c, p) < need && !hasSupplier(state, id, p, need)).map((p): TechId => (need <= 2 ? 'ind_modular' : PART_TECHS[p][need as 3 | 4])))];
}

/** Eldeki bütün eski birimleri yeni elektronik ve mühimmatla yeniler. Dış parçanın payı satıcısına gider. */
export function modernize(state: GameState, id: string, model: ModelId): GameState {
  if (modernizeBlock(state, id, model) !== null) return state;
  const c = state.countries[id];
  const def = modelDef(model, state.customModels)!;
  const cost = modernizeCost(state, id, model);
  const job = { model, count: plainCount(c, model), until: state.day + MODERNIZE_DAYS };
  const countries = { ...state.countries, [id]: { ...payForArms(c, cost), modernizing: [...(c.modernizing ?? []), job] } };
  for (const { supplier } of modernParts(state, id, def)) if (supplier) countries[supplier] = { ...countries[supplier], treasury: countries[supplier].treasury + cost * PART_SHARE };
  return logForPlayer({ ...state, countries }, [id], tx`${def.name} modernizasyonu başladı (${zaman(MODERNIZE_DAYS)})`);
}
