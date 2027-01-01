import { zaman } from '../clock';
import { logForPlayer } from '../log';
import { GENERIC_MODEL, MODELS } from '../../data/models';
import { modelDef, modelPowerFactor, modelsOfOrigin, modelUnitCost, type CustomModels } from '../military/models';
import { syncInventory } from '../military/inventory';
import { manpowerTotal, UNITS } from '../military/units';
import { crewRoom } from '../military/recruit';
import { isAtWar } from '../military/war';
import { TECHS } from '../tech/catalog';
import { canStartResearch, techScore } from '../tech/engine';
import { techCost } from '../tech/catalog';
import { LEVEL_TECHS } from '../military/levels';
import type { ArmsTrade, Country, GameState, ModelDef, ModelId, Reason, TechId, UnitType } from '../types';
import { adjustRelation, getRelation, hasTreaty, isSanctioning } from './relations';
import { applyDiplomaticRipples, canAffordCapital, capitalCostFor, spendCapital } from './geopolitics';
import type { ProposalResult } from './treaties';
import { isHuman } from '../seats';
import { tx } from '../../i18n';

export type TradableUnit = Exclude<UnitType, 'infantry'>;
export const TRADABLE_UNITS: readonly TradableUnit[] = ['armor', 'air', 'navy', 'drones'];

export const ARMS_DELIVERY_DAYS = 30;
export const ARMS_COOLDOWN_DAYS = 120;
const RELATION_ON_ARMS_DEAL = 6;
const TRADES_KEPT = 240;
/** Alışverişi kayda geçirir. Liste dolunca en eskisi düşer. */
export const recordTrade = (state: GameState, t: Omit<ArmsTrade, 'day'>): GameState => ({ ...state, armsTrades: [...(state.armsTrades ?? []), { day: state.day, ...t }].slice(-TRADES_KEPT) });
const STOCK_KEPT = 2; // satıcının elinde en az bu kadar paket olmalı
export const ARMS_SHARE = 0.2; // yapay zekâ satıcı, bir sezonda bir koldaki silahının en çok bu kadarını satar
/** Bu paketi de satarsa satıcı, elindekinin güvenli payını aşar mı? */
function oversells(state: GameState, sellerId: string, unitType: TradableUnit): boolean {
  const sold = state.armsSold?.[sellerId]?.[unitType] ?? 0, left = state.countries[sellerId].forces[unitType];
  return sold + ARMS_PACKAGES[unitType].count > ARMS_SHARE * (left + sold);
}

// Dışarıdan alımın bedeli üç yerden çıkar: peşin para, alım büyüdükçe artan diplomasi ve sonraki yirmi günün destek ödemesi.
// Satıcının düşmanları da alıcıya soğur. Para, destek ödemesi ve soğuyan ülkeler herkes içindir; diplomasi puanını yalnız oyuncu harcar.
const HAZINE = 9e7;
const CAPITAL_PER_HAZINE = 0.3, CAPITAL_MAX = 30;
const SERVICE_SHARE = 0.015; // bedelin her sezon günü destek için ödenen payı
export const SERVICE_DAYS = 20 * 24;
const FOE_LINE = -35, FOE_ANGER = -4, FOE_MAX = 4;
export interface DealTerms { capital: number; daily: number; foes: string[]; anger: number }
/** Alımın peşin bedeli dışında kalan karşılığı; düğmede yazan ile uygulanan budur. */
export function dealTerms(state: GameState, buyerId: string, sellerId: string, price: number): DealTerms {
  const ally = hasTreaty(state, buyerId, sellerId, 'alliance'), rel = getRelation(state, buyerId, sellerId);
  const capital = Math.min(CAPITAL_MAX, Math.round((capitalCostFor(state, 'armsBuy') + (CAPITAL_PER_HAZINE * price) / HAZINE) * (ally ? 0.6 : rel < 25 ? 1.3 : 1)));
  const foes = Object.values(state.countries).filter((c) => c.id !== buyerId && c.id !== sellerId && (isAtWar(state, c.id, sellerId) || getRelation(state, c.id, sellerId) <= FOE_LINE))
    .sort((a, b) => b.gdp - a.gdp || (a.id < b.id ? -1 : 1)).slice(0, FOE_MAX).map((c) => c.id);
  return { capital, daily: price * SERVICE_SHARE, foes, anger: FOE_ANGER };
}
function capitalBlock(state: GameState, buyerId: string, sellerId: string, price: number): string | null {
  if (!isHuman(state, buyerId)) return null;
  const need = dealTerms(state, buyerId, sellerId, price).capital, have = Math.floor(state.countries[buyerId].diplomaticCapital ?? 100);
  return have >= need ? null : tx`Yetersiz diplomatik sermaye (${have}/${need})`;
}
/** Diplomasi bedelini keser, destek ödemesini başlatır, satıcının düşmanlarını soğutur. */
function sealDeal(state: GameState, buyerId: string, sellerId: string, price: number, terms: DealTerms): GameState {
  const c = state.countries[buyerId];
  let next: GameState = { ...state, contracts: [...(state.contracts ?? []), { payer: buyerId, receiver: sellerId, daily: terms.daily / 24, untilDay: state.day + SERVICE_DAYS }] };
  if (isHuman(state, buyerId)) next = { ...next, countries: { ...next.countries, [buyerId]: { ...c, diplomaticCapital: Math.max(0, (c.diplomaticCapital ?? 100) - terms.capital) } } };
  for (const f of terms.foes) next = adjustRelation(next, buyerId, f, terms.anger);
  return applyDiplomaticRipples(next, buyerId, sellerId, 'armsBuy');
}

export interface ArmsPackage {
  unitType: TradableUnit;
  count: number;
  label: string;
}

export const ARMS_PACKAGES: Record<TradableUnit, ArmsPackage> = {
  armor: { unitType: 'armor', count: 240, label: tx('240 zırhlı araç') },
  air: { unitType: 'air', count: 40, label: tx('40 savaş uçağı') },
  navy: { unitType: 'navy', count: 5, label: tx('5 savaş gemisi') },
  drones: { unitType: 'drones', count: 80, label: tx('80 İHA') },
};

export function armsCooldownKey(buyer: string, seller: string): string {
  return `arms:${buyer}>${seller}`;
}

const TOP_GENERATION = 4;
export const LICENSE_RELATION = 30;
const LICENSE_PACKAGES = 1.5; // lisansın bedeli, paket fiyatı cinsinden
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
  if (!def) return tx('Bu modeli satmıyor');
  return def.generation >= TOP_GENERATION && !hasTreaty(state, buyer, seller, 'alliance') ? tx('4. nesil yalnız müttefike satılır') : null;
}

function commonArmsCheck(state: GameState, buyerId: string, sellerId: string, unitType: TradableUnit, model?: ModelId): string | null {
  if (buyerId === sellerId) return tx('Kendinle ticaret yapılamaz');
  const buyer = state.countries[buyerId];
  const seller = state.countries[sellerId];
  if (!buyer || !seller) return tx('Bilinmeyen ülke');
  if (isAtWar(state, buyerId, sellerId)) return tx('Savaştasınız');
  if (isSanctioning(state, buyerId, sellerId) || isSanctioning(state, sellerId, buyerId)) return tx('Yaptırım varken silah ticareti yapılamaz');
  if ((buyer.demilitarizedUntil ?? 0) > state.day) return tx`Silahsızlandırma antlaşması yürürlükte (${zaman(buyer.demilitarizedUntil - state.day)} kaldı)`;
  if (unitType === 'navy' && (!buyer.coastal || !seller.coastal)) return tx('Deniz paketi için iki ülkenin de kıyısı olmalı');
  const crew = crewRoom(state, buyerId);
  if (crew < ARMS_PACKAGES[unitType].count) return tx`Alıcının piyadesi bu kadar araca mürettebat veremiyor (boş yer: ${crew} araç)`;
  const refused = modelBlock(state, buyerId, sellerId, unitType, model ?? dealModel(state, buyerId, sellerId, unitType));
  if (refused) return refused;
  const cd = state.cooldowns[armsCooldownKey(buyerId, sellerId)] ?? -1;
  if (cd > state.day) return tx`Silah ticareti bekleme süresi (${zaman(cd - state.day)} kaldı)`;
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

  if (isHuman(state, sellerId)) return { accepted: false, score: 0, threshold: 0, reasons: [{ label: tx('Satıcıya sorulmalı'), amount: 0 }], blocked: true }; // oyuncunun silahı sorulmadan alınmaz
  if (buyer.treasury < price) {
    return { accepted: false, score: 0, threshold: 0, reasons: [{ label: tx('Hazine yetersiz'), amount: 0 }], blocked: true };
  }
  const cap = capitalBlock(state, buyerId, sellerId, price);
  if (cap) return { accepted: false, score: 0, threshold: 0, reasons: [{ label: cap, amount: 0 }], blocked: true };
  if (seller.forces[unitType] < STOCK_KEPT * pkg.count || oversells(state, sellerId, unitType)) {
    return { accepted: false, score: 0, threshold: 0, reasons: [{ label: tx('Satıcının elinde satacak kadar yok'), amount: 0 }], blocked: true };
  }

  const rel = getRelation(state, buyerId, sellerId);
  const reasons: Reason[] = [{ label: tx('İlişki'), amount: rel }];
  if (hasTreaty(state, buyerId, sellerId, 'alliance')) reasons.push({ label: tx('Müttefik'), amount: 25 });
  if (hasTreaty(state, buyerId, sellerId, 'trade')) reasons.push({ label: tx('Ticaret ortağı'), amount: 12 });
  if (techScore(seller) > techScore(buyer)) reasons.push({ label: tx('İhracat pazarı avantajı'), amount: 10 });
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

  if (seller.forces[unitType] < STOCK_KEPT * pkg.count) {
    return { accepted: false, score: 0, threshold: 0, reasons: [{ label: tx('Elinde satacak kadar yok'), amount: 0 }], blocked: true };
  }
  if (buyer.treasury < price) {
    return { accepted: false, score: 0, threshold: 0, reasons: [{ label: tx('Alıcının hazinesi bu paketi karşılamıyor'), amount: 0 }], blocked: true };
  }
  const cap = canAffordCapital(state, sellerId, 'armsExport');
  if (!cap.ok) {
    return { accepted: false, score: 0, threshold: 0, reasons: [{ label: tx`Yetersiz diplomatik sermaye (${cap.have}/${cap.cost})`, amount: 0 }], blocked: true };
  }

  const rel = getRelation(state, sellerId, buyerId);
  const techEdge = techScore(seller) - techScore(buyer);
  const reasons: Reason[] = [{ label: tx('İlişki'), amount: rel }];
  if (hasTreaty(state, sellerId, buyerId, 'alliance')) reasons.push({ label: tx('Müttefik'), amount: 20 });
  if (hasTreaty(state, sellerId, buyerId, 'trade')) reasons.push({ label: tx('Ticaret ortağı'), amount: 10 });
  if (techEdge > 0) reasons.push({ label: tx('Teknoloji üstünlüğün'), amount: Math.min(25, techEdge * 0.8) });
  else reasons.push({ label: tx('Alıcının teknolojisi zaten yüksek'), amount: -15 });
  const buyerAtWar = Object.values(state.wars).some((w) => w.attacker === buyerId || w.defender === buyerId);
  if (buyerAtWar) reasons.push({ label: tx('Alıcı savaşta (acil ihtiyaç)'), amount: 25 });
  const score = reasons.reduce((s, r) => s + r.amount, 0);
  const threshold = 15;
  return { accepted: score >= threshold, score, threshold, reasons };
}

/** Satılan silah satıcının ordusundan çıkar. */
function handOver(seller: Country, unitType: TradableUnit, count: number, custom?: CustomModels): Country {
  const forces = { ...seller.forces, [unitType]: Math.max(0, seller.forces[unitType] - count) };
  return syncInventory({ ...seller, forces, troops: manpowerTotal(forces) }, custom);
}

function executeArmsDeal(state: GameState, buyerId: string, sellerId: string, unitType: TradableUnit, model: ModelId = dealModel(state, buyerId, sellerId, unitType)): GameState {
  const buyer = state.countries[buyerId];
  const seller = state.countries[sellerId];
  const pkg = ARMS_PACKAGES[unitType];
  const price = armsPackagePrice(seller, unitType, state.customModels, model);

  let next: GameState = {
    ...state,
    armsSold: { ...state.armsSold, [sellerId]: { ...state.armsSold?.[sellerId], [unitType]: (state.armsSold?.[sellerId]?.[unitType] ?? 0) + pkg.count } },
    countries: {
      ...state.countries,
      [buyerId]: { ...buyer, treasury: Math.max(0, buyer.treasury - price) },
      [sellerId]: handOver({ ...seller, treasury: seller.treasury + price }, unitType, pkg.count, state.customModels),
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
  next = recordTrade(adjustRelation(next, buyerId, sellerId, RELATION_ON_ARMS_DEAL), { buyer: buyerId, seller: sellerId, kind: 'arms', price, unit: unitType, item: model, count: pkg.count });
  const def = modelDef(model, state.customModels);
  const label = def && !def.generic ? `${pkg.count} ${def.name}` : `${pkg.count} ${UNITS[unitType].unitLabel} (${UNITS[unitType].short})`;
  const text = (me: string | null) =>
    buyerId === me
      ? tx`${seller.name} ülkesinden ${label} satın aldın, ${zaman(ARMS_DELIVERY_DAYS)} sonra gelir`
      : sellerId === me
        ? tx`${buyer.name} ülkesine ${label} sattın`
        : tx`${buyer.name}, ${seller.name} ülkesinden ${label} satın aldı`;
  return logForPlayer(next, [buyerId, sellerId], text);
}

export function buyArms(state: GameState, buyerId: string, sellerId: string, unitType: TradableUnit, model?: ModelId): { state: GameState; result: ProposalResult } {
  const result = evaluateArmsBuy(state, buyerId, sellerId, unitType, model);
  if (!result.accepted) return { state, result };
  const price = armsPackagePrice(state.countries[sellerId], unitType, state.customModels, model ?? dealModel(state, buyerId, sellerId, unitType)), terms = dealTerms(state, buyerId, sellerId, price);
  return { state: sealDeal(executeArmsDeal(state, buyerId, sellerId, unitType, model), buyerId, sellerId, price, terms), result };
}

export function exportArms(state: GameState, sellerId: string, buyerId: string, unitType: TradableUnit, model?: ModelId): { state: GameState; result: ProposalResult } {
  const result = evaluateArmsExport(state, sellerId, buyerId, unitType, model);
  if (!result.accepted) return { state, result };
  let next = executeArmsDeal(state, buyerId, sellerId, unitType, model);
  next = spendCapital(next, sellerId, 'armsExport');
  next = applyDiplomaticRipples(next, sellerId, buyerId, 'armsExport');
  return { state: next, result };
}

/** Lisans bedeli: o kolun silah paketinin bir buçuk katı. */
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
  if (!buyer || !seller || buyerId === sellerId) return refuse(tx('Bilinmeyen ülke'));
  if (!def || def.generic) return refuse(tx('Bu modeli satmıyor'));
  if (buyer.licenses?.includes(model) || def.origins.includes(buyerId)) return refuse(tx('Lisansın var'));
  if (isAtWar(state, buyerId, sellerId)) return refuse(tx('Savaştasınız'));
  if (isSanctioning(state, buyerId, sellerId) || isSanctioning(state, sellerId, buyerId)) return refuse(tx('Yaptırım varken lisans verilmez'));
  if ((buyer.demilitarizedUntil ?? 0) > state.day) return refuse(tx`Silahsızlandırma antlaşması (${zaman(Math.ceil(buyer.demilitarizedUntil! - state.day))})`);
  if (def.branch === 'navy' && !buyer.coastal) return refuse(tx('Kıyı gerekli'));
  if (def.requires && !buyer.techs.includes(def.requires)) return refuse(tx`${TECHS[def.requires].name} gerekir`);
  const refused = modelBlock(state, buyerId, sellerId, def.branch as TradableUnit, model);
  if (refused) return refuse(refused);
  const relation = getRelation(state, buyerId, sellerId);
  if (relation < LICENSE_RELATION && !hasTreaty(state, buyerId, sellerId, 'alliance')) return refuse(tx`İlişki en az ${LICENSE_RELATION} olmalı`);
  if (buyer.treasury < licensePrice(seller, model, state.customModels)) return refuse(tx('Hazine yetersiz'));
  const cap = capitalBlock(state, buyerId, sellerId, licensePrice(seller, model, state.customModels));
  if (cap) return refuse(cap);
  return { accepted: true, score: relation, threshold: LICENSE_RELATION, reasons: [{ label: tx('İlişki'), amount: relation }] };
}

export function buyLicense(state: GameState, buyerId: string, sellerId: string, model: ModelId): { state: GameState; result: ProposalResult } {
  const result = evaluateLicense(state, buyerId, sellerId, model);
  if (!result.accepted) return { state, result };
  const buyer = state.countries[buyerId];
  const seller = state.countries[sellerId];
  const price = licensePrice(seller, model, state.customModels);
  const countries = { ...state.countries, [buyerId]: { ...buyer, treasury: buyer.treasury - price, licenses: [...(buyer.licenses ?? []), model] }, [sellerId]: { ...seller, treasury: seller.treasury + price } };
  const next = sealDeal(adjustRelation({ ...state, countries }, buyerId, sellerId, RELATION_ON_ARMS_DEAL), buyerId, sellerId, price, dealTerms(state, buyerId, sellerId, price));
  const name = modelDef(model, state.customModels)!.name;
  return { state: logForPlayer(recordTrade(next, { buyer: buyerId, seller: sellerId, kind: 'license', price, unit: modelDef(model, state.customModels)!.branch, item: model }), [buyerId, sellerId], tx`${buyer.name}, ${seller.name} ülkesinden ${name} üretim lisansı aldı`), result };
}

export const TECH_RELATION = 25;
const TECH_PRICE = 1.6e7; // araştırma puanı başına dolar: kendin araştırmak ucuz ve yavaş, almak hızlı ve pahalı
const TECH_WAIT = 72; // aynı ülkeden iki teknoloji alımı arasındaki süre
export const techPrice = (buyer: Country, tech: TechId): number => techCost(buyer, tech) * TECH_PRICE;
const techKey = (buyer: string, seller: string) => `tech:${buyer}>${seller}`;

/** Satıcıda olup alıcının hemen kullanabileceği teknolojiler; askerî güce katkısı olanlar önde. */
export function techsForSale(state: GameState, buyerId: string, sellerId: string): TechId[] {
  const buyer = state.countries[buyerId], seller = state.countries[sellerId];
  if (!buyer || !seller) return [];
  const idle = { ...buyer, research: [] };
  const weight = (t: TechId) => Object.values(LEVEL_TECHS).reduce((n, l) => n + l.reduce((k, [id, v]) => k + (id === t ? v : 0), 0), 0);
  return seller.techs.filter((t) => TECHS[t] && !canStartResearch(idle, t)).sort((a, b) => weight(b) - weight(a) || (a < b ? -1 : 1));
}

/** Bu teknoloji neden satılmaz; satılıyorsa `null`. */
export function techBuyBlock(state: GameState, buyerId: string, sellerId: string, tech: TechId): string | null {
  const buyer = state.countries[buyerId], seller = state.countries[sellerId];
  if (!buyer || !seller || buyerId === sellerId) return tx('Bilinmeyen ülke');
  if (isHuman(state, sellerId)) return tx('Satıcıya sorulmalı');
  if (isAtWar(state, buyerId, sellerId)) return tx('Savaştasınız');
  if (isSanctioning(state, buyerId, sellerId) || isSanctioning(state, sellerId, buyerId)) return tx('Yaptırım varken teknoloji satılmaz');
  if (!techsForSale(state, buyerId, sellerId).includes(tech)) return tx('Bu teknolojiyi satamaz');
  if (getRelation(state, buyerId, sellerId) < TECH_RELATION && !hasTreaty(state, buyerId, sellerId, 'alliance')) return tx`İlişki en az ${TECH_RELATION} olmalı`;
  const wait = (state.cooldowns[techKey(buyerId, sellerId)] ?? -1) - state.day;
  if (wait > 0) return tx`${zaman(wait)} bekleme süresi var`;
  if (buyer.treasury < techPrice(buyer, tech)) return tx('Hazine yetersiz');
  return capitalBlock(state, buyerId, sellerId, techPrice(buyer, tech));
}

export function buyTech(state: GameState, buyerId: string, sellerId: string, tech: TechId): GameState {
  if (techBuyBlock(state, buyerId, sellerId, tech)) return state;
  const buyer = state.countries[buyerId], seller = state.countries[sellerId], price = techPrice(buyer, tech);
  const countries = {
    ...state.countries,
    [buyerId]: { ...buyer, treasury: buyer.treasury - price, techs: [...buyer.techs, tech], research: buyer.research.filter((r) => r.techId !== tech) },
    [sellerId]: { ...seller, treasury: seller.treasury + price },
  };
  const paid = { ...state, countries, cooldowns: { ...state.cooldowns, [techKey(buyerId, sellerId)]: state.day + TECH_WAIT } };
  const next = sealDeal(adjustRelation(paid, buyerId, sellerId, RELATION_ON_ARMS_DEAL), buyerId, sellerId, price, dealTerms(state, buyerId, sellerId, price));
  return logForPlayer(recordTrade(next, { buyer: buyerId, seller: sellerId, kind: 'tech', price, item: tech }), [buyerId, sellerId], tx`${buyer.name}, ${seller.name} ülkesinden ${TECHS[tech].name} teknolojisini satın aldı`);
}
