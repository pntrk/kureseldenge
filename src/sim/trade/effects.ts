import { modelDef } from '../military/models';
import type { Country, GameState, GoodId, Reason } from '../types';
import { barriersOf } from './barriers';
import { closedOnWay, cutNote } from './cuts';
import { needCut, shortage, substitution, unsettledCountries } from './flow';
import { GOOD_IDS, GOODS, REROUTE_COST, sellerWeight, SHOCK_CAP, STRAIT_NAMES } from './goods';

// Eksikliğin (ihtiyacın karşılanamayan payı, 0–1) tam eksikteki etkileri
const ENERGY_GROWTH = 0.1; // yıllık büyüme
const INDUSTRY_GROWTH = 0.04; // yıllık büyüme
const FOOD_STABILITY = 0.02 * 60; // günlük istikrar
const FOOD_SUPPORT = 40; // halk desteği hedefi
const INDUSTRY_UNEMPLOYMENT = 10; // işsizlik hedefi, puan
const CHIP_SLOWDOWN = 0.6; // Ar-Ge ve ileri üretim hızı
const FUEL_LOSS = 0.5; // cephe yakıtı
export const ADVANCED_GENERATION = 3; // çip gerektiren ilk nesil

/** Çoğu ülkede kesinti yoktur; günlük adımın elindeki kümeden tek bakışta elenir. */
function shortageOf(state: GameState, id: string, good: GoodId): number {
  return state.trade && unsettledCountries(state.trade.supply).has(id) ? shortage(state, id, good) : 0;
}

/** Kesintinin adı: en büyük kesik satıcı ve neden (ör. "Enerji kesintisi: Rusya, savaş"). */
export function cutLabel(state: GameState, id: string, good: GoodId): string {
  const g = state.trade!.supply[id][good];
  let top: string | null = null;
  for (const seller of g.blocked) if (top === null || (g.shares[seller] ?? 0) > (g.shares[top] ?? 0)) top = seller;
  if (top === null) return `${GOODS[good].label} kesintisi`;
  const note = cutNote(state, top, id, good);
  return `${GOODS[good].label} kesintisi: ${state.countries[top]?.name ?? top}${note ? `, ${note}` : ''}`;
}

/** Kapalı geçit yüzünden yolu uzayan ihtiyaç (mallardaki payların toplamı). */
export function detourNeed(state: GameState, id: string): number {
  return state.trade?.detours?.needs[id] ?? 0;
}

/** Uzayan yolun adı: dolaşılan geçitler (ör. "Uzayan yol: Süveyş kapalı"). */
function detourLabel(state: GameState, id: string): string {
  const around = new Set<string>();
  for (const good of GOOD_IDS) {
    if (good === 'chips') continue;
    const { shares, blocked } = state.trade!.supply[id][good];
    for (const seller in shares) {
      const strait = blocked.includes(seller) ? null : closedOnWay(state, seller, id);
      if (strait) around.add(STRAIT_NAMES[strait]);
    }
  }
  if (around.size > 0) return `Uzayan yol: ${[...around].sort().join(', ')} kapalı`;
  return barriersOf(state)?.sealed.size ? 'Uzayan yol: abluka' : 'Uzayan yol';
}

const NONE: Reason[] = [];

/** Ülkede kesinti, eksik stok, uzayan yol ya da satıcı kaybı var mı; yoksa günlük adım ticaret etkilerini hiç sormaz. */
export function tradeHit(state: GameState, id: string): boolean {
  return state.trade !== undefined && (id in state.trade.losses || detourNeed(state, id) > 0 || unsettledCountries(state.trade.supply).has(id));
}

/** Bir maldaki kesintinin yıllık büyüme etkisi (≤ 0): yön değiştirme bedeli ve karşılanamayan ihtiyaç. */
export function cutGrowth(state: GameState, id: string, good: GoodId): number {
  const need = needCut(state, id, good);
  if (need <= 0) return 0;
  const missing = shortage(state, id, good);
  return -(REROUTE_COST * need + (good === 'energy' ? ENERGY_GROWTH * missing : good === 'industry' ? INDUSTRY_GROWTH * missing : 0));
}

/**
 * Kesintinin ve satıcı kaybının yıllık büyüme etkisi. `sanctionLoss` (≤ 0) maruz kalınan yaptırımların kaybıdır:
 * hepsinin toplamı SHOCK_CAP'i aşarsa ticaret nedenleri aynı oranda küçülür.
 */
export function tradeGrowth(state: GameState, id: string, sanctionLoss = 0): Reason[] {
  const { trade } = state;
  if (!trade) return NONE;
  const losses = trade.losses[id];
  const cut = unsettledCountries(trade.supply).has(id);
  const longer = detourNeed(state, id);
  if (!cut && !losses && longer === 0) return NONE;
  const full = id === state.playerId;
  const reasons: Reason[] = [];
  let total = 0;
  const add = (label: string, amount: number) => {
    reasons.push({ label, amount });
    total += amount;
  };
  for (const good of GOOD_IDS) {
    const growth = cut ? cutGrowth(state, id, good) : 0;
    if (growth < 0) add(full ? cutLabel(state, id, good) : GOODS[good].label, growth);
    const loss = losses?.[good];
    if (loss) {
      add(full ? `${GOODS[good].label} ihracat kaybı` : GOODS[good].label, -sellerWeight(state.countries[id], good) * loss.lost * (1 - substitution({ cut: loss.lost, adapt: loss.adapt })));
    }
  }
  if (longer > 0) add(full ? detourLabel(state, id) : 'Uzayan yol', -REROUTE_COST * longer);
  const room = Math.max(0, SHOCK_CAP + sanctionLoss);
  if (-total <= room) return reasons;
  const scale = room / -total;
  return reasons.map((r) => ({ ...r, amount: r.amount * scale })).filter((r) => r.amount < 0);
}

/** Gıda eksiğinin günlük istikrar etkisi. */
export function tradeStability(state: GameState, id: string): Reason[] {
  const missing = shortageOf(state, id, 'food');
  return missing > 0 ? [{ label: id === state.playerId ? cutLabel(state, id, 'food') : GOODS.food.label, amount: -FOOD_STABILITY * missing }] : NONE;
}

/** Gıda eksiğinin halk desteği hedefine etkisi (≤ 0). */
export function foodSupportDrag(state: GameState, id: string): number {
  const missing = shortageOf(state, id, 'food');
  return missing > 0 ? -FOOD_SUPPORT * missing : 0;
}

/** Sanayi girdisi eksiğinin işsizlik hedefine eklediği puan. */
export function importUnemployment(state: GameState, id: string): number {
  return INDUSTRY_UNEMPLOYMENT * shortageOf(state, id, 'industry');
}

/** Çip eksiğinde araştırma ve 3–4. nesil üretimin hızı (0,4–1). */
export function chipSpeed(state: GameState, id: string): number {
  return 1 - CHIP_SLOWDOWN * shortageOf(state, id, 'chips');
}

/** Enerji eksiğinin cephe yakıtından götürdüğü pay. */
export function fuelShortfall(state: GameState, id: string): number {
  return FUEL_LOSS * shortageOf(state, id, 'energy');
}

/** Çip eksiği olan ülkelerin 3–4. nesil yerli siparişleri her gün yavaşladıkları kadar ertelenir. */
export function delayAdvancedOrders(state: GameState): GameState {
  if (!state.trade || state.recruitment.length === 0) return state;
  let changed = false;
  const recruitment = state.recruitment.map((r) => {
    if (r.source === 'import' || !r.modelId || r.waiting) return r; // bekleyen sipariş zaten ilerlemiyor
    const speed = chipSpeed(state, r.countryId);
    if (speed >= 1 || (modelDef(r.modelId, state.customModels)?.generation ?? 1) < ADVANCED_GENERATION) return r;
    changed = true;
    return { ...r, arrives: r.arrives + 1 - speed };
  });
  return changed ? { ...state, recruitment } : state;
}
