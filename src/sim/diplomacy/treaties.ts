import { economicPull, TREATY_OUTPUT } from '../output';
import { PERSONALITIES, personalityOf, treatyAttitude } from '../personality';
import { hasResource, isEnergyExporter } from '../identity';
import { logForPlayer } from '../log';
import type { GameState, Reason, TreatyCategory, TreatyType } from '../types';
import { mayPass } from '../military/route';
import { buildDiplomacyIndex, MAX_TRADE_PARTNERS, propagateTreatyIndexAdd } from './effects';
import {
  adjustCredibility,
  applyDiplomaticRipples,
  canAffordCapital,
  difficultyOf,
  interestCompatibilityReasons,
  spendCapital,
} from './geopolitics';
import { adjustRelation, getRelation, hasTreaty, isSanctioning, pairKey, sanctionKey, treatyKey } from './relations';
import { copyTable } from '../table';
import { isHuman, needsConsent } from '../seats';
import { tx } from '../../i18n';

export interface ProposalResult {
  accepted: boolean;
  score: number; // reasons toplamı
  threshold: number;
  reasons: Reason[];
  blocked?: boolean; // yapısal engel (yaptırım, ortak sınırı, önkoşul): ilişkiyle ilgisi yok, ret cezası verilmez
}

export interface TreatySpec {
  id: TreatyType;
  name: string; // küçük harf (günlük cümleleri için)
  label: string; // başlık/düğme etiketi
  category: TreatyCategory;
  threshold: number;
  maxPartners: number; // 0 = sınırsız
  summary: string;
}

export const TREATY_SPECS: Record<TreatyType, TreatySpec> = {
  trade: {
    id: 'trade',
    name: tx('ticaret anlaşması'),
    label: tx('Ticaret anlaşması'),
    category: 'economy',
    threshold: 0,
    maxPartners: MAX_TRADE_PARTNERS,
    summary: tx('Ortağın GSYİH payına göre sezonda büyüme (+%3’e kadar; sanayi ülkelerinde ×1,5)'),
  },
  customsUnion: {
    id: 'customsUnion',
    name: tx('gümrük birliği'),
    label: tx('Gümrük birliği'),
    category: 'economy',
    threshold: 30,
    maxPartners: 3,
    summary: tx('Ticaret büyümesini ve vergi verimliliğini artırır (+%6 vergi) · bedel: yerli sanayide işsizlik baskısı'),
  },
  energyPact: {
    id: 'energyPact',
    name: tx('enerji tedarik anlaşması'),
    label: tx('Enerji anlaşması'),
    category: 'economy',
    threshold: 15,
    maxPartners: 3,
    summary: tx('Enerji şokundan %45 koruma ve +%12 cephe yakıtı · bedel: tedarikçiyle gerilimde enerji satışının kısıtlanması riski'),
  },
  investment: {
    id: 'investment',
    name: tx('ortak yatırım paktı'),
    label: tx('Ortak yatırım paktı'),
    category: 'economy',
    threshold: 20,
    maxPartners: 4,
    summary: tx('Sanayi, teknoloji ve turizm odaklı karşılıklı büyüme ve istihdam desteği'),
  },
  creditLine: {
    id: 'creditLine',
    name: tx('kredi ve swap hattı'),
    label: tx('Kredi & swap hattı'),
    category: 'economy',
    threshold: 15,
    maxPartners: 3,
    summary: tx('Borç faiz yükünü düşürür · bedel: büyük alacaklıya mali kaldıraç ve iç kamuoyu baskısı'),
  },
  nonAggression: {
    id: 'nonAggression',
    name: tx('saldırmazlık paktı'),
    label: tx('Saldırmazlık paktı'),
    category: 'defense',
    threshold: 10,
    maxPartners: 0,
    summary: tx('Sürpriz saldırı riskini düşürür; bozan taraf −10 istikrar, itibar ve küresel ilişki cezası alır'),
  },
  alliance: {
    id: 'alliance',
    name: tx('ittifak'),
    label: tx('İttifak'),
    category: 'defense',
    threshold: 40,
    maxPartners: 6,
    summary: tx('Karşılıklı savunma yükümlülüğü · bedel: müttefik çağrısını reddetmek itibarı çökertir'),
  },
  militaryAccess: {
    id: 'militaryAccess',
    name: tx('askeri geçiş hakkı'),
    label: tx('Askeri geçiş hakkı'),
    category: 'defense',
    threshold: 15,
    maxPartners: 0,
    summary: tx('Kara birliklerin topraklarından geçer, uzaktaki cepheye kara yolu açılır'),
  },
  militaryBase: {
    id: 'militaryBase',
    name: tx('askeri üs anlaşması'),
    label: tx('Askeri üs anlaşması'),
    category: 'defense',
    threshold: 35,
    maxPartners: 3,
    summary: tx('Cephe lojistiğini +%10 artırır · bedel: iç kamuoyu/egemenlik tepkisi ve nüfuz sürtüşmesi'),
  },
  intelSharing: {
    id: 'intelSharing',
    name: tx('istihbarat paylaşımı'),
    label: tx('İstihbarat paylaşımı'),
    category: 'defense',
    threshold: 25,
    maxPartners: 4,
    summary: tx('Ordu komuta/keşif kalitesini +%6 artırır · bedel: zıt eksende blok sadakati kaybı'),
  },
  researchPact: {
    id: 'researchPact',
    name: tx('Ar-Ge ortaklığı'),
    label: tx('Ar-Ge ortaklığı'),
    category: 'science',
    threshold: 20,
    maxPartners: 3,
    summary: tx('Ortak başına +%12 Ar-Ge hızı; daha ileri ortaktan teknoloji yakalama bonusu'),
  },
};

export const ALL_TREATY_TYPES: readonly TreatyType[] = [
  'trade',
  'customsUnion',
  'energyPact',
  'investment',
  'creditLine',
  'nonAggression',
  'alliance',
  'militaryAccess',
  'militaryBase',
  'intelSharing',
  'researchPact',
];

export const ECONOMY_TREATIES: readonly TreatyType[] = ['trade', 'customsUnion', 'energyPact', 'investment', 'creditLine'];
export const DEFENSE_TREATIES: readonly TreatyType[] = ['nonAggression', 'alliance', 'militaryAccess', 'militaryBase', 'intelSharing'];
export const SCIENCE_TREATIES: readonly TreatyType[] = ['researchPact'];

export const THRESHOLDS: Record<TreatyType, number> = Object.fromEntries(
  ALL_TREATY_TYPES.map((t) => [t, TREATY_SPECS[t].threshold]),
) as Record<TreatyType, number>;

export const TREATY_NAMES: Record<TreatyType, string> = Object.fromEntries(
  ALL_TREATY_TYPES.map((t) => [t, TREATY_SPECS[t].name]),
) as Record<TreatyType, string>;

const RELATION_ON_ACCEPT = 10;
const RELATION_ON_REJECT = -2;
const RELATION_ON_CANCEL = -20;
const RELATION_ON_SANCTION = -30;
const RELATION_ON_LIFT = 10;
const MAX_AID_RELATION = 30;
const AID_RELATION_FACTOR = 1000; // ilişki artışı = 1000 × yardım / alıcı GSYİH

function invalidReason(state: GameState, from: string, to: string, type: TreatyType): string | null {
  if (from === to) return tx('Kendine teklif yapılamaz');
  if (!state.countries[from] || !state.countries[to]) return tx('Bilinmeyen ülke');
  if (pairKey(from, to) in state.wars) return tx('Savaştasınız');
  if (hasTreaty(state, from, to, type)) return tx('Bu anlaşma zaten var');
  return null;
}

const blocMembersCache = new WeakMap<object, Record<string, string[]>>();

function sharesAnyBloc(state: GameState, a: string, b: string): boolean {
  const blocs = state.blocs;
  if (!blocs) return false;
  let byMember = blocMembersCache.get(blocs);
  if (!byMember) {
    byMember = {};
    for (const id in blocs) {
      const m = blocs[id].members;
      for (let i = 0; i < m.length; i++) (byMember[m[i]] ??= []).push(id);
    }
    blocMembersCache.set(blocs, byMember);
  }
  const aBlocs = byMember[a];
  if (!aBlocs) return false;
  const bBlocs = byMember[b];
  if (!bBlocs) return false;
  for (let i = 0; i < aBlocs.length; i++) {
    if (bBlocs.includes(aBlocs[i])) return true;
  }
  return false;
}

export function evaluateProposal(
  state: GameState,
  from: string,
  to: string,
  type: TreatyType,
  tradeCount?: Record<string, number>,
): ProposalResult {
  const spec = TREATY_SPECS[type];
  const threshold = spec.threshold;
  const invalid = invalidReason(state, from, to, type);
  if (invalid) return { accepted: false, score: 0, threshold, reasons: [{ label: invalid, amount: 0 }] };

  const cFrom = state.countries[from];
  const cTo = state.countries[to];
  const reasons: Reason[] = [{ label: tx('İlişki'), amount: getRelation(state, from, to) }];
  if (isSanctioning(state, from, to)) reasons.push({ label: tx('Yaptırım uyguluyorsun'), amount: -100 });
  if (isSanctioning(state, to, from)) reasons.push({ label: tx('Sana yaptırım uyguluyor'), amount: -100 });
  if (type === 'alliance' && hasTreaty(state, from, to, 'nonAggression')) reasons.push({ label: tx('Saldırmazlık paktı var'), amount: 10 });
  if (type !== 'trade' && hasTreaty(state, from, to, 'trade')) reasons.push({ label: tx('Ticaret ortağı'), amount: 5 });
  if (type === 'militaryBase' && hasTreaty(state, from, to, 'alliance')) reasons.push({ label: tx('Savunma müttefiki'), amount: 15 });
  if (type === 'intelSharing' && hasTreaty(state, from, to, 'alliance')) reasons.push({ label: tx('Savunma müttefiki'), amount: 15 });
  if (type === 'customsUnion' && (state.neighbors[from] ?? []).includes(to)) reasons.push({ label: tx('Sınır komşusu'), amount: 8 });
  if (sharesAnyBloc(state, from, to)) reasons.push({ label: tx('Aynı bölgesel blok üyesi'), amount: 12 });
  const attitude = treatyAttitude(state, to, type);
  if (attitude !== 0) reasons.push({ label: tx`Tutum: ${PERSONALITIES[personalityOf(state, to)].name}`, amount: attitude });

  // Çok boyutlu ulusal çıkar uyumu / çatışması (eksen, rejim, ortak rakip, itibar, nüfuz)
  const interestReasons = interestCompatibilityReasons(state, from, to, type);
  for (let i = 0; i < interestReasons.length; i++) reasons.push(interestReasons[i]);

  // Kaynak & sektör uyumu bonusları (yeni ekonomi ve bilim anlaşmalarında)
  if (type === 'energyPact') {
    const fromExp = isEnergyExporter(cFrom);
    const toExp = isEnergyExporter(cTo);
    if (fromExp !== toExp) reasons.push({ label: tx('Enerji ihracatçı–ithalatçı uyumu'), amount: 12 });
    else if (fromExp && toExp) reasons.push({ label: tx('Ortak boru hattı / transit sinerjisi'), amount: 4 });
  }
  if (type === 'investment') {
    const synergy =
      (hasResource(cFrom, 'industry') || hasResource(cFrom, 'tech')) &&
      (hasResource(cTo, 'industry') || hasResource(cTo, 'tech') || hasResource(cTo, 'tourism') || hasResource(cTo, 'agriculture'));
    if (synergy) reasons.push({ label: tx('Sektörel yatırım uyumu'), amount: 10 });
  }
  if (type === 'creditLine') {
    const strongCreditor = cFrom.gdp >= cTo.gdp * 1.15 || cTo.gdp >= cFrom.gdp * 1.15;
    if (strongCreditor) reasons.push({ label: tx('Finansal ölçek tamamlayıcılığı'), amount: 8 });
  }
  if (type === 'researchPact') {
    if (hasResource(cFrom, 'tech') || hasResource(cTo, 'tech')) {
      reasons.push({ label: tx('Teknoloji ekosistemi sinerjisi'), amount: 8 });
    }
  }

  // Ticari ve kaynak bağımlılığı kaldıracı: hedef ülke kritik malda teklif edene bağımlıysa anlaşmaya daha yatkın olur
  const toSupply = state.trade?.supply[to];
  if (toSupply) {
    let depShare = 0;
    for (const good of Object.keys(toSupply) as (keyof typeof toSupply)[]) {
      const slot = toSupply[good];
      if (!slot) continue;
      const share = slot.shares[from] ?? 0;
      if (share > 0) depShare += (1 - slot.self) * share;
    }
    if (depShare >= 0.12) {
      const leverage = Math.min(10, Math.round(depShare * 20));
      reasons.push({ label: tx('Ticari tedarik bağımlılığı'), amount: leverage });
    }
  }

  // Parlayan ekonomiyle anlaşmak cazip, batan ekonomiyle risklidir
  if (TREATY_OUTPUT[type] !== undefined || type === 'researchPact') {
    const pull = economicPull(cFrom);
    if (pull !== 0) reasons.push({ label: tx('Ekonominin cazibesi'), amount: pull });
  }

  // Yüksek saldırganlık tehdidi yeni anlaşmaları zorlaştırır (30+ tehditte devreye girer)
  const threat = cFrom.threat ?? 0;
  if (threat >= 30 && type !== 'nonAggression') {
    reasons.push({ label: tx('Yüksek uluslararası tehdit'), amount: -Math.round((threat - 25) * 0.6) });
  }

  // Yapısal engeller
  let blocked = false;
  const cap = canAffordCapital(state, from, type);
  if (!cap.ok) {
    blocked = true;
    reasons.push({ label: tx`Yetersiz diplomatik sermaye (${cap.have}/${cap.cost})`, amount: 0 });
  }
  if (type !== 'nonAggression' && (isSanctioning(state, from, to) || isSanctioning(state, to, from))) {
    blocked = true;
    reasons.push({ label: tx('Yaptırım varken anlaşma yapılamaz'), amount: 0 });
  }
  if (type === 'customsUnion' && !hasTreaty(state, from, to, 'trade')) {
    blocked = true;
    reasons.push({ label: tx('Önce ticaret anlaşması gerekir'), amount: 0 });
  }
  if (type === 'energyPact' && !isEnergyExporter(cFrom) && !isEnergyExporter(cTo)) {
    blocked = true;
    reasons.push({ label: tx('Taraflardan en az biri enerji ihracatçısı olmalı'), amount: 0 });
  }
  if (type === 'militaryAccess' && !hasTreaty(state, from, to, 'militaryAccess') && mayPass(state, from, to)) {
    blocked = true;
    reasons.push({ label: tx('Bağınız geçiş iznini zaten veriyor'), amount: 0 });
  }
  if (type === 'militaryBase' && !hasTreaty(state, from, to, 'alliance') && !hasTreaty(state, from, to, 'militaryAccess')) {
    blocked = true;
    reasons.push({ label: tx('Önce ittifak veya askeri geçiş hakkı gerekir'), amount: 0 });
  }

  // Ortak üst sınırları
  if (type === 'trade') {
    const counts = tradeCount ?? buildDiplomacyIndex(state).tradeCount;
    for (const id of [to, from]) {
      if ((counts[id] ?? 0) < MAX_TRADE_PARTNERS) continue;
      blocked = true;
      reasons.push({ label: tx`Ticaret ortağı sınırı: ${state.countries[id].name} (${MAX_TRADE_PARTNERS}/${MAX_TRADE_PARTNERS})`, amount: 0 });
    }
  } else if (spec.maxPartners > 0) {
    const idx = buildDiplomacyIndex(state);
    const counts = idx.countsByType[type];
    for (const id of [to, from]) {
      if ((counts?.[id] ?? 0) < spec.maxPartners) continue;
      blocked = true;
      reasons.push({
        label: tx`${spec.label} sınırı: ${state.countries[id].name} (${spec.maxPartners}/${spec.maxPartners})`,
        amount: 0,
      });
    }
  }

  const score = reasons.reduce((s, r) => s + r.amount, 0);
  return { accepted: !blocked && score >= threshold, score, threshold, reasons, ...(blocked ? { blocked } : {}) };
}

const nameOf = (state: GameState, id: string) => state.countries[id]?.name ?? id;

export function proposeTreaty(state: GameState, from: string, to: string, type: TreatyType): { state: GameState; result: ProposalResult } {
  const result = evaluateProposal(state, from, to, type);
  if (invalidReason(state, from, to, type) || result.blocked) return { state, result };

  if (needsConsent(state, from, to)) return { state, result }; // öteki oyuncu kendi koltuğundan yanıtlar

  const otherOf = (me: string | null) => nameOf(state, from === me ? to : from);
  if (!result.accepted) {
    let next = spendCapital(state, from, type);
    next = adjustRelation(next, from, to, RELATION_ON_REJECT);
    next = logForPlayer(next, [from, to], (me) => tx`${otherOf(me)}: ${TREATY_NAMES[type]} teklifi reddedildi`);
    return { state: next, result };
  }
  const [a, b] = from < to ? [from, to] : [to, from];
  const treaty = { type, a, b, since: state.day };
  const treaties = copyTable(state.treaties);
  treaties[treatyKey(type, a, b)] = treaty;
  propagateTreatyIndexAdd(state.treaties, treaties, treaty);
  let next: GameState = { ...state, treaties };
  next = spendCapital(next, from, type);
  next = adjustRelation(next, from, to, RELATION_ON_ACCEPT);
  next = logForPlayer(next, [from, to], (me) => tx`${otherOf(me)} ile ${TREATY_NAMES[type]} imzalandı`);
  next = applyDiplomaticRipples(next, from, to, type);
  return { state: next, result };
}

/** Teklif kontrolü yapmadan doğrudan anlaşma ekler (kabul edilen gelen teklifler / ültimatom için). */
export function grantTreatyDirect(state: GameState, from: string, to: string, type: TreatyType): GameState {
  if (from === to || !state.countries[from] || !state.countries[to] || hasTreaty(state, from, to, type)) return state;
  const [a, b] = from < to ? [from, to] : [to, from];
  const treaty = { type, a, b, since: state.day };
  const treaties = { ...state.treaties, [treatyKey(type, a, b)]: treaty };
  propagateTreatyIndexAdd(state.treaties, treaties, treaty);
  return { ...state, treaties };
}

export function cancelTreaty(state: GameState, by: string, other: string, type: TreatyType): GameState {
  if (!hasTreaty(state, by, other, type)) return state;
  const treaty = state.treaties[treatyKey(type, by, other)];
  const treaties = copyTable(state.treaties);
  delete treaties[treatyKey(type, by, other)];
  // Ticaret iptal edilirse gümrük birliği de düşer; ittifak ve geçiş yoksa askeri üs düşer
  const extraDropped: TreatyType[] = [];
  if (type === 'trade' && treatyKey('customsUnion', by, other) in treaties) {
    delete treaties[treatyKey('customsUnion', by, other)];
    extraDropped.push('customsUnion');
  }
  if (
    (type === 'alliance' || type === 'militaryAccess') &&
    treatyKey('militaryBase', by, other) in treaties &&
    !(treatyKey('alliance', by, other) in treaties) &&
    !(treatyKey('militaryAccess', by, other) in treaties)
  ) {
    delete treaties[treatyKey('militaryBase', by, other)];
    extraDropped.push('militaryBase');
  }
  let next = adjustRelation({ ...state, treaties }, by, other, RELATION_ON_CANCEL);
  // İttifak veya stratejik paktı erken feshetmek uluslararası itibarı zedeler
  const age = state.day - (treaty?.since ?? 0);
  if (isHuman(state, by) && (type === 'alliance' || type === 'nonAggression' || age < 180)) {
    const credLoss = Math.round((type === 'alliance' ? -8 : type === 'nonAggression' ? -6 : -3) * difficultyOf(state).credibilityPenaltyMult);
    next = adjustCredibility(next, by, credLoss);
  }
  const partner = (me: string | null) => nameOf(state, by === me ? other : by);
  next = logForPlayer(next, [by, other], (me) => tx`${partner(me)} ile ${TREATY_NAMES[type]} sona erdi`);
  for (const d of extraDropped) {
    next = logForPlayer(next, [by, other], (me) => tx`${partner(me)} ile ${TREATY_NAMES[d]} önkoşul kalktığı için sona erdi`);
  }
  return next;
}

const SANCTION_DROPPED_TREATIES: readonly TreatyType[] = [
  'trade',
  'customsUnion',
  'energyPact',
  'investment',
  'creditLine',
  'alliance',
  'militaryAccess',
  'militaryBase',
  'intelSharing',
  'researchPact',
];

export function imposeSanction(state: GameState, by: string, target: string): GameState {
  if (by === target || !state.countries[by] || !state.countries[target] || isSanctioning(state, by, target)) return state;
  const treaties = copyTable(state.treaties);
  const dropped = SANCTION_DROPPED_TREATIES.filter((type) => treatyKey(type, by, target) in treaties);
  for (const type of dropped) delete treaties[treatyKey(type, by, target)];
  const sanctions = { ...state.sanctions, [sanctionKey(by, target)]: { by, target, since: state.day } };
  let next = adjustRelation({ ...state, treaties, sanctions }, by, target, RELATION_ON_SANCTION);
  const text = (me: string | null) => by === me ? tx`${nameOf(state, target)} ülkesine yaptırım uygulandı` : tx`${nameOf(state, by)} sana yaptırım uyguladı`;
  next = logForPlayer(next, [by, target], text);
  for (const type of dropped) next = logForPlayer(next, [by, target], (me) => tx`${nameOf(state, by === me ? target : by)} ile ${TREATY_NAMES[type]} yaptırım nedeniyle sona erdi`);
  return next;
}

export function liftSanction(state: GameState, by: string, target: string): GameState {
  if (!isSanctioning(state, by, target)) return state;
  const sanctions = { ...state.sanctions };
  delete sanctions[sanctionKey(by, target)];
  const next = adjustRelation({ ...state, sanctions }, by, target, RELATION_ON_LIFT);
  const text = (me: string | null) => by === me ? tx`${nameOf(state, target)} ülkesine yaptırım kaldırıldı` : tx`${nameOf(state, by)} sana uyguladığı yaptırımı kaldırdı`;
  return logForPlayer(next, [by, target], text);
}

export function sendAid(state: GameState, from: string, to: string, amount: number): GameState {
  const giver = state.countries[from];
  const receiver = state.countries[to];
  if (from === to || !giver || !receiver || !Number.isFinite(amount) || amount <= 0) return state;
  const sent = Math.min(amount, giver.treasury);
  if (sent <= 0) return state;
  const countries = {
    ...state.countries,
    [from]: { ...giver, treasury: giver.treasury - sent },
    [to]: { ...receiver, treasury: receiver.treasury + sent },
  };
  const gain = Math.min(MAX_AID_RELATION, (AID_RELATION_FACTOR * sent) / receiver.gdp);
  const next = adjustRelation({ ...state, countries }, from, to, gain);
  const text = (me: string | null) => from === me ? tx`${receiver.name} ülkesine yardım gönderildi` : tx`${giver.name} sana yardım gönderdi`;
  return logForPlayer(next, [from, to], text);
}
