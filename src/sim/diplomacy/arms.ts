import { logForPlayer } from '../log';
import { GENERIC_MODEL } from '../../data/models';
import { modelPowerFactor, modelsOfOrigin, modelUnitCost, type CustomModels } from '../military/models';
import { UNITS } from '../military/units';
import { isAtWar } from '../military/war';
import { techScore } from '../tech/engine';
import type { Country, GameState, ModelBranch, ModelId, Reason, UnitType } from '../types';
import { adjustRelation, getRelation, hasTreaty, isSanctioning } from './relations';
import { applyDiplomaticRipples, canAffordCapital, spendCapital } from './geopolitics';
import type { ProposalResult } from './treaties';

export type TradableUnit = Exclude<UnitType, 'infantry'>;
export const TRADABLE_UNITS: readonly TradableUnit[] = ['armor', 'air', 'navy', 'drones'];

export const ARMS_DELIVERY_DAYS = 30;
export const ARMS_COOLDOWN_DAYS = 120;
const RELATION_ON_ARMS_DEAL = 6;

export interface ArmsPackage {
  unitType: TradableUnit;
  count: number;
  label: string;
}

export const ARMS_PACKAGES: Record<TradableUnit, ArmsPackage> = {
  armor: { unitType: 'armor', count: 80, label: '80 Zırhlı Araç' },
  air: { unitType: 'air', count: 16, label: '16 Savaş Uçağı' },
  navy: { unitType: 'navy', count: 3, label: '3 Savaş Gemisi' },
  drones: { unitType: 'drones', count: 80, label: '80 SİHA / Füze Sistemi' },
};

export function armsCooldownKey(buyer: string, seller: string): string {
  return `arms:${buyer}>${seller}`;
}

/**
 * Aşama 1 geçici kuralı: satıcı, kendi ürettiği (origins), ihraç edilebilir ve teknolojisi yeten modeller arasından
 * en yüksek nesli teslim eder; yoksa kolun genel modeli.
 */
export function armsDeliveryModel(seller: Country, unitType: TradableUnit, custom?: CustomModels): ModelId {
  let best: ModelId | undefined;
  let bestGen = 0;
  let bestPwr = 0;
  for (const m of modelsOfOrigin(seller.id, custom)) {
    if (m.branch !== unitType || m.generic || !m.exportable) continue;
    if (m.requires && !seller.techs.includes(m.requires)) continue;
    const pwr = modelPowerFactor(m);
    if (m.generation > bestGen || (m.generation === bestGen && pwr > bestPwr)) {
      best = m.id;
      bestGen = m.generation;
      bestPwr = pwr;
    }
  }
  return best ?? GENERIC_MODEL[unitType as ModelBranch];
}

/** Silah paketi fiyatı: satıcının teslim edeceği modelin üretim maliyeti + %18 ihracat kâr marjı (alıcı için hızlı teslimat avantajı). */
export function armsPackagePrice(seller: Country, unitType: TradableUnit, custom?: CustomModels): number {
  const pkg = ARMS_PACKAGES[unitType];
  return pkg.count * modelUnitCost(seller, armsDeliveryModel(seller, unitType, custom), custom) * 1.18;
}

function commonArmsCheck(state: GameState, buyerId: string, sellerId: string, unitType: TradableUnit): string | null {
  if (buyerId === sellerId) return 'Kendinle ticaret yapılamaz';
  const buyer = state.countries[buyerId];
  const seller = state.countries[sellerId];
  if (!buyer || !seller) return 'Bilinmeyen ülke';
  if (isAtWar(state, buyerId, sellerId)) return 'Savaştasınız';
  if (isSanctioning(state, buyerId, sellerId) || isSanctioning(state, sellerId, buyerId)) return 'Yaptırım varken silah ticareti yapılamaz';
  if ((buyer.demilitarizedUntil ?? 0) > state.day) return `Silahsızlandırma antlaşması yürürlükte (${buyer.demilitarizedUntil - state.day} gün kaldı)`;
  if (unitType === 'navy' && (!buyer.coastal || !seller.coastal)) return 'Deniz paketi için iki ülkenin de kıyısı olmalı';
  const cd = state.cooldowns[armsCooldownKey(buyerId, sellerId)] ?? -1;
  if (cd > state.day) return `Silah ticareti bekleme süresi (${cd - state.day} gün kaldı)`;
  return null;
}

/** Alıcı (`buyerId`), satıcıdan (`sellerId`) silah paketi satın alma talebini değerlendirir. */
export function evaluateArmsBuy(state: GameState, buyerId: string, sellerId: string, unitType: TradableUnit): ProposalResult {
  const blockedReason = commonArmsCheck(state, buyerId, sellerId, unitType);
  if (blockedReason) return { accepted: false, score: 0, threshold: 0, reasons: [{ label: blockedReason, amount: 0 }], blocked: true };

  const buyer = state.countries[buyerId];
  const seller = state.countries[sellerId];
  const price = armsPackagePrice(seller, unitType, state.customModels);
  const pkg = ARMS_PACKAGES[unitType];

  if (buyer.treasury < price) {
    return { accepted: false, score: 0, threshold: 0, reasons: [{ label: 'Hazine yetersiz', amount: 0 }], blocked: true };
  }
  const cap = canAffordCapital(state, buyerId, 'armsBuy');
  if (!cap.ok) {
    return { accepted: false, score: 0, threshold: 0, reasons: [{ label: `Yetersiz diplomatik sermaye (${cap.have}/${cap.cost})`, amount: 0 }], blocked: true };
  }
  const sellerCapable = seller.forces[unitType] >= Math.max(2, Math.floor(pkg.count * 0.4)) || seller.techs.includes('ind_modular') || seller.gdp >= 2e11;
  if (!sellerCapable) {
    return { accepted: false, score: 0, threshold: 0, reasons: [{ label: 'Satıcının savunma sanayii kapasitesi yetersiz', amount: 0 }], blocked: true };
  }

  const rel = getRelation(state, buyerId, sellerId);
  const reasons: Reason[] = [{ label: 'İlişki', amount: rel }];
  if (hasTreaty(state, buyerId, sellerId, 'alliance')) reasons.push({ label: 'Müttefik', amount: 25 });
  if (hasTreaty(state, buyerId, sellerId, 'trade')) reasons.push({ label: 'Ticaret ortağı', amount: 12 });
  if (techScore(seller) > techScore(buyer)) reasons.push({ label: 'İhracat pazarı avantajı', amount: 10 });
  const score = reasons.reduce((s, r) => s + r.amount, 0);
  const threshold = 5;
  return { accepted: score >= threshold, score, threshold, reasons };
}

/** Satıcı (`sellerId`), alıcıya (`buyerId`) silah ihraç etme teklifini değerlendirir. */
export function evaluateArmsExport(state: GameState, sellerId: string, buyerId: string, unitType: TradableUnit): ProposalResult {
  const blockedReason = commonArmsCheck(state, buyerId, sellerId, unitType);
  if (blockedReason) return { accepted: false, score: 0, threshold: 0, reasons: [{ label: blockedReason, amount: 0 }], blocked: true };

  const seller = state.countries[sellerId];
  const buyer = state.countries[buyerId];
  const pkg = ARMS_PACKAGES[unitType];
  const price = armsPackagePrice(seller, unitType, state.customModels);

  const canSupply = seller.forces[unitType] >= Math.max(2, Math.floor(pkg.count * 0.35)) || seller.techs.includes('ind_modular');
  if (!canSupply) {
    return { accepted: false, score: 0, threshold: 0, reasons: [{ label: 'İhracat için envanter veya Modüler Savunma Sanayii gerekir', amount: 0 }], blocked: true };
  }
  if (buyer.treasury < price) {
    return { accepted: false, score: 0, threshold: 0, reasons: [{ label: 'Alıcının hazinesi bu paketi karşılamıyor', amount: 0 }], blocked: true };
  }
  const cap = canAffordCapital(state, sellerId, 'armsExport');
  if (!cap.ok) {
    return { accepted: false, score: 0, threshold: 0, reasons: [{ label: `Yetersiz diplomatik sermaye (${cap.have}/${cap.cost})`, amount: 0 }], blocked: true };
  }

  const rel = getRelation(state, sellerId, buyerId);
  const techEdge = techScore(seller) - techScore(buyer);
  const reasons: Reason[] = [{ label: 'İlişki', amount: rel }];
  if (hasTreaty(state, sellerId, buyerId, 'alliance')) reasons.push({ label: 'Müttefik', amount: 20 });
  if (hasTreaty(state, sellerId, buyerId, 'trade')) reasons.push({ label: 'Ticaret ortağı', amount: 10 });
  if (techEdge > 0) reasons.push({ label: 'Teknoloji üstünlüğün', amount: Math.min(25, techEdge * 0.8) });
  else reasons.push({ label: 'Alıcının teknolojisi zaten yüksek', amount: -15 });
  const buyerAtWar = Object.values(state.wars).some((w) => w.attacker === buyerId || w.defender === buyerId);
  if (buyerAtWar) reasons.push({ label: 'Alıcı savaşta (acil ihtiyaç)', amount: 25 });
  const score = reasons.reduce((s, r) => s + r.amount, 0);
  const threshold = 15;
  return { accepted: score >= threshold, score, threshold, reasons };
}

function executeArmsDeal(state: GameState, buyerId: string, sellerId: string, unitType: TradableUnit): GameState {
  const buyer = state.countries[buyerId];
  const seller = state.countries[sellerId];
  const pkg = ARMS_PACKAGES[unitType];
  const price = armsPackagePrice(seller, unitType, state.customModels);

  let next: GameState = {
    ...state,
    countries: {
      ...state.countries,
      [buyerId]: { ...buyer, treasury: Math.max(0, buyer.treasury - price) },
      [sellerId]: { ...seller, treasury: seller.treasury + price },
    },
    recruitment: [
      ...state.recruitment,
      {
        countryId: buyerId,
        unitType,
        modelId: armsDeliveryModel(seller, unitType, state.customModels),
        count: pkg.count,
        arrives: state.day + ARMS_DELIVERY_DAYS,
        source: 'import',
      },
    ],
    cooldowns: {
      ...state.cooldowns,
      [armsCooldownKey(buyerId, sellerId)]: state.day + ARMS_COOLDOWN_DAYS,
    },
  };
  next = adjustRelation(next, buyerId, sellerId, RELATION_ON_ARMS_DEAL);
  const label = `${pkg.count} ${UNITS[unitType].unitLabel} (${UNITS[unitType].short})`;
  const text =
    buyerId === state.playerId
      ? `${seller.name} ülkesinden ${label} satın alındı (30 günde teslim)`
      : sellerId === state.playerId
        ? `${buyer.name} ülkesine ${label} ihraç edildi`
        : `${buyer.name}, ${seller.name} ülkesinden ${label} satın aldı`;
  return logForPlayer(next, [buyerId, sellerId], text);
}

export function buyArms(state: GameState, buyerId: string, sellerId: string, unitType: TradableUnit): { state: GameState; result: ProposalResult } {
  const result = evaluateArmsBuy(state, buyerId, sellerId, unitType);
  if (!result.accepted) return { state, result };
  let next = executeArmsDeal(state, buyerId, sellerId, unitType);
  next = spendCapital(next, buyerId, 'armsBuy');
  next = applyDiplomaticRipples(next, buyerId, sellerId, 'armsBuy');
  return { state: next, result };
}

export function exportArms(state: GameState, sellerId: string, buyerId: string, unitType: TradableUnit): { state: GameState; result: ProposalResult } {
  const result = evaluateArmsExport(state, sellerId, buyerId, unitType);
  if (!result.accepted) return { state, result };
  let next = executeArmsDeal(state, buyerId, sellerId, unitType);
  next = spendCapital(next, sellerId, 'armsExport');
  next = applyDiplomaticRipples(next, sellerId, buyerId, 'armsExport');
  return { state: next, result };
}
