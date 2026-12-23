import { logForPlayer } from '../log';
import { GENERIC_MODEL, MODELS } from '../../data/models';
import { modelDef, modelPowerFactor, modelsOfOrigin, modelUnitCost, type CustomModels } from '../military/models';
import { UNITS } from '../military/units';
import { isAtWar } from '../military/war';
import { TECHS } from '../tech/catalog';
import { techScore } from '../tech/engine';
import type { Country, GameState, ModelDef, ModelId, Reason, UnitType } from '../types';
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

const TOP_GENERATION = 4;
export const LICENSE_RELATION = 30;
const LICENSE_PACKAGES = 3; // lisansın bedeli, paket fiyatı cinsinden
const MARGIN = 1.18; // ihracat kârı

/** Satıcının ihraç edebildiği kendi modelleri, en yeni ve güçlüsü önde; yoksa kolun genel modeli. */
export function sellableModels(seller: Country, unitType: TradableUnit, custom?: CustomModels): ModelDef[] {
  const own = modelsOfOrigin(seller.id, custom).filter((m) => m.branch === unitType && !m.generic && m.exportable && (!m.requires || seller.techs.includes(m.requires)));
  return own.length > 0 ? own.sort((a, b) => b.generation - a.generation || modelPowerFactor(b) - modelPowerFactor(a)) : [MODELS[GENERIC_MODEL[unitType]]];
}

/** Model seçilmezse gelen: satılabilenin en iyisi; 4. nesil yalnız müttefike. */
export function armsDeliveryModel(seller: Country, unitType: TradableUnit, custom?: CustomModels, ally = false): ModelId {
  const list = sellableModels(seller, unitType, custom);
  return (list.find((m) => ally || m.generation < TOP_GENERATION) ?? list[0]).id;
}

const dealModel = (state: GameState, buyer: string, seller: string, unitType: TradableUnit): ModelId =>
  armsDeliveryModel(state.countries[seller], unitType, state.customModels, hasTreaty(state, buyer, seller, 'alliance'));

/** Silah paketi fiyatı: teslim edilecek modelin satıcıdaki üretim maliyeti + ihracat kârı. */
export function armsPackagePrice(seller: Country, unitType: TradableUnit, custom?: CustomModels, model: ModelId = armsDeliveryModel(seller, unitType, custom)): number {
  return ARMS_PACKAGES[unitType].count * modelUnitCost(seller, model, custom) * MARGIN;
}

/** Bu model bu alıcıya neden satılmaz; satılıyorsa `null`. */
function modelBlock(state: GameState, buyer: string, seller: string, unitType: TradableUnit, model: ModelId): string | null {
  const def = sellableModels(state.countries[seller], unitType, state.customModels).find((m) => m.id === model);
  if (!def) return 'Bu modeli satmıyor';
  return def.generation >= TOP_GENERATION && !hasTreaty(state, buyer, seller, 'alliance') ? '4. nesil yalnız müttefike satılır' : null;
}

function commonArmsCheck(state: GameState, buyerId: string, sellerId: string, unitType: TradableUnit, model?: ModelId): string | null {
  if (buyerId === sellerId) return 'Kendinle ticaret yapılamaz';
  const buyer = state.countries[buyerId];
  const seller = state.countries[sellerId];
  if (!buyer || !seller) return 'Bilinmeyen ülke';
  if (isAtWar(state, buyerId, sellerId)) return 'Savaştasınız';
  if (isSanctioning(state, buyerId, sellerId) || isSanctioning(state, sellerId, buyerId)) return 'Yaptırım varken silah ticareti yapılamaz';
  if ((buyer.demilitarizedUntil ?? 0) > state.day) return `Silahsızlandırma antlaşması yürürlükte (${buyer.demilitarizedUntil - state.day} gün kaldı)`;
  if (unitType === 'navy' && (!buyer.coastal || !seller.coastal)) return 'Deniz paketi için iki ülkenin de kıyısı olmalı';
  const refused = modelBlock(state, buyerId, sellerId, unitType, model ?? dealModel(state, buyerId, sellerId, unitType));
  if (refused) return refused;
  const cd = state.cooldowns[armsCooldownKey(buyerId, sellerId)] ?? -1;
  if (cd > state.day) return `Silah ticareti bekleme süresi (${cd - state.day} gün kaldı)`;
  return null;
}

/** Alıcı (`buyerId`), satıcıdan (`sellerId`) silah paketi satın alma talebini değerlendirir. */
export function evaluateArmsBuy(state: GameState, buyerId: string, sellerId: string, unitType: TradableUnit, model?: ModelId): ProposalResult {
  const blockedReason = commonArmsCheck(state, buyerId, sellerId, unitType, model);
  if (blockedReason) return { accepted: false, score: 0, threshold: 0, reasons: [{ label: blockedReason, amount: 0 }], blocked: true };

  const buyer = state.countries[buyerId];
  const seller = state.countries[sellerId];
  const price = armsPackagePrice(seller, unitType, state.customModels, model ?? dealModel(state, buyerId, sellerId, unitType));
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
export function evaluateArmsExport(state: GameState, sellerId: string, buyerId: string, unitType: TradableUnit, model?: ModelId): ProposalResult {
  const blockedReason = commonArmsCheck(state, buyerId, sellerId, unitType, model);
  if (blockedReason) return { accepted: false, score: 0, threshold: 0, reasons: [{ label: blockedReason, amount: 0 }], blocked: true };

  const seller = state.countries[sellerId];
  const buyer = state.countries[buyerId];
  const pkg = ARMS_PACKAGES[unitType];
  const price = armsPackagePrice(seller, unitType, state.customModels, model ?? dealModel(state, buyerId, sellerId, unitType));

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

function executeArmsDeal(state: GameState, buyerId: string, sellerId: string, unitType: TradableUnit, model: ModelId = dealModel(state, buyerId, sellerId, unitType)): GameState {
  const buyer = state.countries[buyerId];
  const seller = state.countries[sellerId];
  const pkg = ARMS_PACKAGES[unitType];
  const price = armsPackagePrice(seller, unitType, state.customModels, model);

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
        modelId: model,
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
  const def = modelDef(model, state.customModels);
  const label = def && !def.generic ? `${pkg.count} ${def.name}` : `${pkg.count} ${UNITS[unitType].unitLabel} (${UNITS[unitType].short})`;
  const text =
    buyerId === state.playerId
      ? `${seller.name} ülkesinden ${label} satın alındı (30 günde teslim)`
      : sellerId === state.playerId
        ? `${buyer.name} ülkesine ${label} ihraç edildi`
        : `${buyer.name}, ${seller.name} ülkesinden ${label} satın aldı`;
  return logForPlayer(next, [buyerId, sellerId], text);
}

export function buyArms(state: GameState, buyerId: string, sellerId: string, unitType: TradableUnit, model?: ModelId): { state: GameState; result: ProposalResult } {
  const result = evaluateArmsBuy(state, buyerId, sellerId, unitType, model);
  if (!result.accepted) return { state, result };
  let next = executeArmsDeal(state, buyerId, sellerId, unitType, model);
  next = spendCapital(next, buyerId, 'armsBuy');
  next = applyDiplomaticRipples(next, buyerId, sellerId, 'armsBuy');
  return { state: next, result };
}

export function exportArms(state: GameState, sellerId: string, buyerId: string, unitType: TradableUnit, model?: ModelId): { state: GameState; result: ProposalResult } {
  const result = evaluateArmsExport(state, sellerId, buyerId, unitType, model);
  if (!result.accepted) return { state, result };
  let next = executeArmsDeal(state, buyerId, sellerId, unitType, model);
  next = spendCapital(next, sellerId, 'armsExport');
  next = applyDiplomaticRipples(next, sellerId, buyerId, 'armsExport');
  return { state: next, result };
}

/** Lisans bedeli: o kolun silah paketinin 3 katı. */
export function licensePrice(seller: Country, model: ModelId, custom?: CustomModels): number {
  const unit = modelDef(model, custom)?.branch as TradableUnit;
  return LICENSE_PACKAGES * armsPackagePrice(seller, unit, custom, model);
}

/** Yabancı bir modeli kendi ülkende üretme hakkı. */
export function evaluateLicense(state: GameState, buyerId: string, sellerId: string, model: ModelId): ProposalResult {
  const refuse = (label: string): ProposalResult => ({ accepted: false, score: 0, threshold: 0, reasons: [{ label, amount: 0 }], blocked: true });
  const buyer = state.countries[buyerId];
  const seller = state.countries[sellerId];
  const def = modelDef(model, state.customModels);
  if (!buyer || !seller || buyerId === sellerId) return refuse('Bilinmeyen ülke');
  if (!def || def.generic) return refuse('Bu modeli satmıyor');
  if (buyer.licenses?.includes(model) || def.origins.includes(buyerId)) return refuse('Lisansın var');
  if (isAtWar(state, buyerId, sellerId)) return refuse('Savaştasınız');
  if (isSanctioning(state, buyerId, sellerId) || isSanctioning(state, sellerId, buyerId)) return refuse('Yaptırım varken lisans verilmez');
  if ((buyer.demilitarizedUntil ?? 0) > state.day) return refuse(`Silahsızlandırma antlaşması (${Math.ceil(buyer.demilitarizedUntil! - state.day)} gün)`);
  if (def.branch === 'navy' && !buyer.coastal) return refuse('Kıyı gerekli');
  if (def.requires && !buyer.techs.includes(def.requires)) return refuse(`${TECHS[def.requires].name} gerekir`);
  const refused = modelBlock(state, buyerId, sellerId, def.branch as TradableUnit, model);
  if (refused) return refuse(refused);
  const relation = getRelation(state, buyerId, sellerId);
  if (relation < LICENSE_RELATION && !hasTreaty(state, buyerId, sellerId, 'alliance')) return refuse(`İlişki en az ${LICENSE_RELATION} olmalı`);
  if (buyer.treasury < licensePrice(seller, model, state.customModels)) return refuse('Hazine yetersiz');
  const cap = canAffordCapital(state, buyerId, 'armsBuy');
  if (!cap.ok) return refuse(`Yetersiz diplomatik sermaye (${cap.have}/${cap.cost})`);
  return { accepted: true, score: relation, threshold: LICENSE_RELATION, reasons: [{ label: 'İlişki', amount: relation }] };
}

export function buyLicense(state: GameState, buyerId: string, sellerId: string, model: ModelId): { state: GameState; result: ProposalResult } {
  const result = evaluateLicense(state, buyerId, sellerId, model);
  if (!result.accepted) return { state, result };
  const buyer = state.countries[buyerId];
  const seller = state.countries[sellerId];
  const price = licensePrice(seller, model, state.customModels);
  const countries = { ...state.countries, [buyerId]: { ...buyer, treasury: buyer.treasury - price, licenses: [...(buyer.licenses ?? []), model] }, [sellerId]: { ...seller, treasury: seller.treasury + price } };
  const next = applyDiplomaticRipples(spendCapital(adjustRelation({ ...state, countries }, buyerId, sellerId, RELATION_ON_ARMS_DEAL), buyerId, 'armsBuy'), buyerId, sellerId, 'armsBuy');
  const name = modelDef(model, state.customModels)!.name;
  return { state: logForPlayer(next, [buyerId, sellerId], `${buyer.name}, ${seller.name} ülkesinden ${name} üretim lisansı aldı`), result };
}
