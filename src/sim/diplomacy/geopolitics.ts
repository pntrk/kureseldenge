import { hasResource, isEnergyExporter, REGIME_LABELS } from '../identity';
import { logForPlayer } from '../log';
import {
  clamp,
  type Country,
  type DifficultyId,
  type DiplomaticBloc,
  type GameState,
  type GeopoliticalAxis,
  type Reason,
  type SecondarySanction,
  type TreatyType,
} from '../types';
import { buildDiplomacyIndex, type DiplomacyIndex } from './effects';
import { adjustRelation, getRelation, hasTreaty, isSanctioning, pairKey } from './relations';

// ---------------------------------------------------------------------------
// 1. Küresel Zorluk Profilleri
// ---------------------------------------------------------------------------

export interface DifficultyProfile {
  id: DifficultyId;
  label: string;
  short: string;
  summary: string;
  startingCapital: number;
  capitalCostMult: number;
  capitalRegenMult: number;
  rippleMult: number;
  backlashMult: number;
  tradeOffMult: number;
  interestWeight: number;
  aiBalanceAggro: number;
  credibilityPenaltyMult: number;
}

export const DIFFICULTY_PROFILES: Record<DifficultyId, DifficultyProfile> = {
  standard: {
    id: 'standard',
    label: 'Standart',
    short: 'Standart',
    summary: 'Rahat diplomatik sermaye, ılımlı üçüncü taraf tepkisi ve hafif ekonomik ödünler.',
    startingCapital: 100,
    capitalCostMult: 0.7,
    capitalRegenMult: 1.25,
    rippleMult: 0.65,
    backlashMult: 0.6,
    tradeOffMult: 0.6,
    interestWeight: 0.7,
    aiBalanceAggro: 0.7,
    credibilityPenaltyMult: 0.75,
  },
  realistic: {
    id: 'realistic',
    label: 'Gerçekçi',
    short: 'Gerçekçi',
    summary: 'Kısıtlı sermaye, aktif ikincil yaptırımlar, blok sadakat krizleri ve çıkar odaklı yapay zekâ.',
    startingCapital: 68,
    capitalCostMult: 1.0,
    capitalRegenMult: 1.0,
    rippleMult: 1.0,
    backlashMult: 1.0,
    tradeOffMult: 1.0,
    interestWeight: 1.0,
    aiBalanceAggro: 1.0,
    credibilityPenaltyMult: 1.0,
  },
  brutal: {
    id: 'brutal',
    label: 'Acımasız',
    short: 'Acımasız',
    summary: 'Sıkı diplomatik sermaye, sert ikincil yaptırımlar, hızlı blok ihracı ve acımasız karşı dengeleme.',
    startingCapital: 48,
    capitalCostMult: 1.35,
    capitalRegenMult: 0.75,
    rippleMult: 1.45,
    backlashMult: 1.45,
    tradeOffMult: 1.4,
    interestWeight: 1.35,
    aiBalanceAggro: 1.45,
    credibilityPenaltyMult: 1.35,
  },
};

export const DIFFICULTY_IDS: readonly DifficultyId[] = ['standard', 'realistic', 'brutal'];

export function difficultyOf(state: GameState): DifficultyProfile {
  return DIFFICULTY_PROFILES[state.difficulty ?? 'standard'] ?? DIFFICULTY_PROFILES.standard;
}

// ---------------------------------------------------------------------------
// 2. Çok Boyutlu Ulusal Çıkarlar (Eksen, Rejim, Enerji, Güvenlik)
// ---------------------------------------------------------------------------

export const AXIS_LABELS: Record<GeopoliticalAxis, string> = {
  west: 'Batı Ekseni',
  east: 'Doğu / Avrasya Ekseni',
  regional: 'Özerk Bölgesel Güç',
  nonAligned: 'Bağlantısız',
};

const WEST_ANCHORS = new Set([
  'USA', 'GBR', 'FRA', 'DEU', 'CAN', 'AUS', 'JPN', 'KOR', 'ITA', 'ESP', 'POL',
  'NLD', 'BEL', 'NOR', 'DNK', 'SWE', 'FIN', 'GRC', 'CZE', 'PRT', 'ISR', 'NZL', 'AUT', 'IRL', 'ROU', 'BGR', 'HRV', 'SVK',
]);

const EAST_ANCHORS = new Set(['RUS', 'CHN', 'IRN', 'PRK', 'BLR', 'SYR', 'VEN', 'CUB']);

const REGIONAL_ANCHORS = new Set(['TUR', 'IND', 'BRA', 'SAU', 'ARE', 'EGY', 'IDN', 'ZAF', 'MEX', 'PAK', 'ARG', 'NGA', 'QAT', 'KAZ', 'AZE']);

interface GeoBlocCache {
  axisByMember: Record<string, GeopoliticalAxis>;
  leaders: Set<string>;
  blocsByMember: Record<string, DiplomaticBloc[]>;
}

const geoBlocCache = new WeakMap<object, GeoBlocCache>();

function getGeoBlocCache(blocs: GameState['blocs']): GeoBlocCache | null {
  if (!blocs) return null;
  let cached = geoBlocCache.get(blocs);
  if (cached) return cached;
  const axisByMember: Record<string, GeopoliticalAxis> = {};
  const leaders = new Set<string>();
  const blocsByMember: Record<string, DiplomaticBloc[]> = {};
  for (const id in blocs) {
    const b = blocs[id];
    leaders.add(b.leaderId);
    const bAxis: GeopoliticalAxis = b.id === 'bloc_nato' || b.id === 'bloc_eu' ? 'west' : b.id === 'bloc_sco' ? 'east' : 'regional';
    for (let i = 0; i < b.members.length; i++) {
      const m = b.members[i];
      if (!axisByMember[m]) axisByMember[m] = bAxis;
      (blocsByMember[m] ??= []).push(b);
    }
  }
  cached = { axisByMember, leaders, blocsByMember };
  geoBlocCache.set(blocs, cached);
  return cached;
}

export function axisOf(state: GameState, countryId: string): GeopoliticalAxis {
  if (WEST_ANCHORS.has(countryId)) return 'west';
  if (EAST_ANCHORS.has(countryId)) return 'east';
  if (REGIONAL_ANCHORS.has(countryId)) return 'regional';
  return getGeoBlocCache(state.blocs)?.axisByMember[countryId] ?? 'nonAligned';
}

export function areAxesOpposing(a: GeopoliticalAxis, b: GeopoliticalAxis): boolean {
  return (a === 'west' && b === 'east') || (a === 'east' && b === 'west');
}

export interface NationalInterestProfile {
  axis: GeopoliticalAxis;
  axisLabel: string;
  regimeLabel: string;
  energyRole: 'exporter' | 'importer';
  energyLabel: string;
  rivals: string[];
  blocLoyalty: number;
  credibility: number;
}

export function nationalInterestProfile(state: GameState, countryId: string): NationalInterestProfile {
  const c = state.countries[countryId];
  const axis = axisOf(state, countryId);
  const energyRole = c && isEnergyExporter(c) ? 'exporter' : 'importer';
  const rivals: string[] = [];
  if (c) {
    for (const otherId in state.countries) {
      if (otherId === countryId) continue;
      if (getRelation(state, countryId, otherId) <= -30 || isSanctioning(state, countryId, otherId) || isSanctioning(state, otherId, countryId)) {
        rivals.push(otherId);
      }
    }
    rivals.sort((a, b) => getRelation(state, countryId, a) - getRelation(state, countryId, b));
  }
  return {
    axis,
    axisLabel: AXIS_LABELS[axis],
    regimeLabel: c ? REGIME_LABELS[c.regime] : '—',
    energyRole,
    energyLabel: energyRole === 'exporter' ? 'Enerji İhracatçısı' : 'Enerji İthalatçısı',
    rivals: rivals.slice(0, 4),
    blocLoyalty: c?.blocLoyalty ?? 85,
    credibility: c?.credibility ?? 75,
  };
}

const DEFENSE_SENSITIVE: ReadonlySet<TreatyType> = new Set(['alliance', 'militaryBase', 'intelSharing', 'militaryAccess']);
const ECON_SANCTION_SENSITIVE: ReadonlySet<TreatyType> = new Set(['trade', 'customsUnion', 'energyPact', 'investment', 'creditLine']);

/** Ulusal çıkar uyumu/çatışması nedenleri (evaluateProposal içine doğrudan eklenir). */
export function interestCompatibilityReasons(
  state: GameState,
  from: string,
  to: string,
  type: TreatyType,
): Reason[] {
  const cFrom = state.countries[from];
  const cTo = state.countries[to];
  if (!cFrom || !cTo) return [];

  const diff = difficultyOf(state);
  const w = diff.interestWeight;
  const reasons: Reason[] = [];
  const axisFrom = axisOf(state, from);
  const axisTo = axisOf(state, to);
  const isDefense = DEFENSE_SENSITIVE.has(type);

  // 1) Stratejik eksen uyumu veya çatışması
  if (areAxesOpposing(axisFrom, axisTo)) {
    const pen = Math.round((isDefense ? -22 : -10) * w);
    reasons.push({ label: 'Zıt jeopolitik eksen çatışması', amount: pen });
  } else if (axisFrom !== 'nonAligned' && axisFrom === axisTo && axisFrom !== 'regional') {
    reasons.push({ label: 'Ortak stratejik eksen', amount: Math.round((isDefense ? 8 : 4) * w) });
  } else if (isDefense && ((axisFrom === 'regional' && (axisTo === 'west' || axisTo === 'east')) || (axisTo === 'regional' && (axisFrom === 'west' || axisFrom === 'east')))) {
    reasons.push({ label: 'Özerk dış politika temkini', amount: Math.round(-5 * w) });
  }

  // 2) Rejim uyumu
  if ((cFrom.regime === 'democracy' && cTo.regime === 'authoritarian') || (cFrom.regime === 'authoritarian' && cTo.regime === 'democracy')) {
    const pen = Math.round((isDefense ? -13 : -7) * w);
    reasons.push({ label: 'Rejim ve değerler çatışması', amount: pen });
  }

  // 3) Ortak güvenlik rakibi (en büyük 12 ekonomi veya komşular içinde ikisinin de <= -25 olduğu güç)
  const neighbors = state.neighbors[to] ?? [];
  let sharedRival: string | null = null;
  for (let i = 0; i < neighbors.length; i++) {
    const nb = neighbors[i];
    if (nb === from || nb === to || !state.countries[nb]) continue;
    if (getRelation(state, from, nb) <= -25 && getRelation(state, to, nb) <= -25) {
      sharedRival = nb;
      break;
    }
  }
  if (sharedRival && isDefense) {
    reasons.push({ label: `Ortak güvenlik rakibi (${state.countries[sharedRival].name})`, amount: Math.round(10 * w) });
  }

  // 4) Uluslararası itibar (düşük itibar tüm anlaşmaları zorlaştırır)
  const cred = cFrom.credibility ?? 75;
  if (cred < 65) {
    reasons.push({ label: 'Zedelenmiş uluslararası itibar', amount: Math.round((cred - 65) * 0.55 * w) });
  } else if (cred >= 88) {
    reasons.push({ label: 'Yüksek uluslararası güvenilirlik', amount: 4 });
  }

  // 5) Bölgesel güçler arası nüfuz rekabeti
  if (
    isDefense &&
    cFrom.gdp >= 3.5e11 &&
    cTo.gdp >= 3.5e11 &&
    (state.neighbors[from]?.includes(to) || (axisFrom === 'regional' && axisTo === 'regional'))
  ) {
    reasons.push({ label: 'Bölgesel nüfuz rekabeti', amount: Math.round(-8 * w) });
  }

  // 6) Blok lideriyle çatışma (hedef, teklif edenin üye olmadığı rakip bloğun lideriyse veya rakibiyse)
  if (isDefense && state.blocs) {
    const toBlocs = getGeoBlocCache(state.blocs)?.blocsByMember[to];
    if (toBlocs) {
      const fromBlocs = getGeoBlocCache(state.blocs)?.blocsByMember[from];
      for (let i = 0; i < toBlocs.length; i++) {
        const b = toBlocs[i];
        if (fromBlocs && fromBlocs.includes(b)) continue;
        if (getRelation(state, from, b.leaderId) <= -25) {
          reasons.push({ label: `${b.short} lideri ile gerilim`, amount: Math.round(-10 * w) });
          break;
        }
      }
    }
  }

  return reasons;
}

// ---------------------------------------------------------------------------
// 3. Diplomatik Sermaye (Sınırlı Etki Puanı)
// ---------------------------------------------------------------------------

export type DiplomaticActionKind =
  | TreatyType
  | 'envoy'
  | 'guarantee'
  | 'note'
  | 'ultimatum'
  | 'techTransfer'
  | 'joinBloc'
  | 'createBloc'
  | 'inviteBloc'
  | 'armsBuy'
  | 'armsExport';

const BASE_CAPITAL_COSTS: Record<DiplomaticActionKind, number> = {
  trade: 8,
  nonAggression: 8,
  militaryAccess: 10,
  investment: 12,
  creditLine: 12,
  energyPact: 14,
  researchPact: 14,
  intelSharing: 16,
  customsUnion: 18,
  alliance: 22,
  militaryBase: 22,
  envoy: 10,
  guarantee: 16,
  note: 10,
  ultimatum: 24,
  techTransfer: 14,
  joinBloc: 24,
  createBloc: 34,
  inviteBloc: 16,
  armsBuy: 8,
  armsExport: 8,
};

export function capitalCostFor(state: GameState, action: DiplomaticActionKind): number {
  const base = BASE_CAPITAL_COSTS[action] ?? 10;
  return Math.max(4, Math.round(base * difficultyOf(state).capitalCostMult));
}

export function canAffordCapital(state: GameState, actorId: string, action: DiplomaticActionKind): { ok: boolean; cost: number; have: number } {
  const cost = capitalCostFor(state, action);
  const have = Math.floor(state.countries[actorId]?.diplomaticCapital ?? 100);
  // Sermaye kısıtı oyuncu hamlelerinde sıkı uygulanır; YZ kendi 30 günlük döngüsüyle sınırlıdır
  if (actorId !== state.playerId) return { ok: true, cost, have };
  return { ok: have >= cost, cost, have };
}

export function spendCapital(state: GameState, actorId: string, action: DiplomaticActionKind): GameState {
  if (actorId !== state.playerId) return state;
  const c = state.countries[actorId];
  if (!c) return state;
  const cost = capitalCostFor(state, action);
  return {
    ...state,
    countries: {
      ...state.countries,
      [actorId]: { ...c, diplomaticCapital: clamp((c.diplomaticCapital ?? 100) - cost, 0, 100) },
    },
  };
}

export function adjustCredibility(state: GameState, countryId: string, delta: number): GameState {
  const c = state.countries[countryId];
  if (!c || delta === 0) return state;
  return {
    ...state,
    countries: {
      ...state.countries,
      [countryId]: { ...c, credibility: clamp((c.credibility ?? 75) + delta, 0, 100) },
    },
  };
}

export function adjustBlocLoyalty(state: GameState, countryId: string, delta: number): GameState {
  const c = state.countries[countryId];
  if (!c || delta === 0) return state;
  return {
    ...state,
    countries: {
      ...state.countries,
      [countryId]: { ...c, blocLoyalty: clamp((c.blocLoyalty ?? 85) + delta, 0, 100) },
    },
  };
}

// ---------------------------------------------------------------------------
// 4. Teklif Öncesi Yan Etki ve Zincirleme Tepki Analizi
// ---------------------------------------------------------------------------

export interface ThirdPartyReaction {
  countryId: string;
  countryName: string;
  relationDelta: number;
  kind: 'secondarySanction' | 'blocCrisis' | 'sphereFriction';
  label: string;
}

export interface ActionSideEffects {
  capitalCost: number;
  canAfford: boolean;
  secondarySanctioners: { id: string; name: string }[];
  blocConflicts: { blocId: string; blocShort: string; loyaltyDelta: number; leaderId: string; leaderName: string }[];
  sphereRivals: { id: string; name: string; relationDelta: number }[];
  reactions: ThirdPartyReaction[];
  domesticSupportDelta: number;
  domesticStabilityDelta: number;
  domesticReason: string | null;
  economicTradeOff: string | null;
  riskLevel: 'low' | 'medium' | 'high';
}

const MAJOR_GDP_THRESHOLD = 4.5e11;

function isMajorPower(state: GameState, id: string): boolean {
  const c = state.countries[id];
  if (!c) return false;
  if (c.gdp >= MAJOR_GDP_THRESHOLD) return true;
  return Boolean(getGeoBlocCache(state.blocs)?.leaders.has(id));
}

function isTargetAdversaryOfBloc(state: GameState, bloc: DiplomaticBloc, targetId: string): boolean {
  if (bloc.members.includes(targetId)) return false;
  const leaderAxis = axisOf(state, bloc.leaderId);
  const targetAxis = axisOf(state, targetId);
  if (areAxesOpposing(leaderAxis, targetAxis)) return true;
  if (isSanctioning(state, bloc.leaderId, targetId)) return true;
  if (pairKey(bloc.leaderId, targetId) in state.wars) return true;
  if (getRelation(state, bloc.leaderId, targetId) <= -40) return true;
  return false;
}

const sanctionedByCache = new WeakMap<object, Record<string, string[]>>();

function sanctionedByList(state: GameState, targetId: string, dipIndex?: DiplomacyIndex): string[] | undefined {
  if (dipIndex) return dipIndex.sanctionedBy[targetId];
  let map = sanctionedByCache.get(state.sanctions);
  if (!map) {
    map = {};
    for (const k in state.sanctions) {
      const s = state.sanctions[k];
      (map[s.target] ??= []).push(s.by);
    }
    sanctionedByCache.set(state.sanctions, map);
  }
  return map[targetId];
}

/**
 * Bir diplomatik hamle yapılmadan önce tüm üçüncü taraf tepkilerini, iç kamuoyu bedelini,
 * blok sadakati kaybını ve ekonomik ödünleri hesaplar. Hem önizleme UI'ı hem gerçek uygulama bunu kullanır.
 */
export function analyzeDiplomaticAction(
  state: GameState,
  actorId: string,
  targetId: string,
  action: DiplomaticActionKind,
  dipIndex?: DiplomacyIndex,
): ActionSideEffects {
  const diff = difficultyOf(state);
  const cap = canAffordCapital(state, actorId, action);
  const actor = state.countries[actorId];
  const target = state.countries[targetId];

  const empty: ActionSideEffects = {
    capitalCost: cap.cost,
    canAfford: cap.ok,
    secondarySanctioners: [],
    blocConflicts: [],
    sphereRivals: [],
    reactions: [],
    domesticSupportDelta: 0,
    domesticStabilityDelta: 0,
    domesticReason: null,
    economicTradeOff: null,
    riskLevel: 'low',
  };
  if (!actor || !target || actorId === targetId) return empty;

  const reactions: ThirdPartyReaction[] = [];
  const secondarySanctioners: { id: string; name: string }[] = [];
  const blocConflicts: { blocId: string; blocShort: string; loyaltyDelta: number; leaderId: string; leaderName: string }[] = [];
  const sphereRivals: { id: string; name: string; relationDelta: number }[] = [];

  const isEconOrArms =
    ECON_SANCTION_SENSITIVE.has(action as TreatyType) || action === 'armsBuy' || action === 'armsExport';
  const isDefenseOrStrategic =
    DEFENSE_SENSITIVE.has(action as TreatyType) ||
    action === 'armsBuy' ||
    action === 'armsExport' ||
    action === 'guarantee' ||
    action === 'inviteBloc';

  // A) İkincil Yaptırım Riski (yaptırımlı ülkeyle ekonomi / enerji / silah anlaşması)
  if (isEconOrArms) {
    const sanctioners = sanctionedByList(state, targetId, dipIndex) ?? [];
    for (let i = 0; i < sanctioners.length; i++) {
      const sid = sanctioners[i];
      if (sid === actorId || !isMajorPower(state, sid)) continue;
      const sc = state.countries[sid];
      if (!sc) continue;
      secondarySanctioners.push({ id: sid, name: sc.name });
      const baseDrop = action === 'energyPact' || action === 'armsBuy' || action === 'armsExport' || action === 'customsUnion' ? -18 : -11;
      const relDelta = Math.round(baseDrop * diff.rippleMult);
      reactions.push({
        countryId: sid,
        countryName: sc.name,
        relationDelta: relDelta,
        kind: 'secondarySanction',
        label: `${sc.name}: İkincil yaptırım riski (ilişki ${relDelta})`,
      });
    }
  }

  // B) Blok İçi Sadakat Krizi
  if (state.blocs && (isDefenseOrStrategic || action === 'energyPact')) {
    for (const bid in state.blocs) {
      const b = state.blocs[bid];
      if (!b.members.includes(actorId) || b.members.includes(targetId)) continue;
      if (!isTargetAdversaryOfBloc(state, b, targetId)) continue;
      const rawLoyaltyHit =
        action === 'alliance' || action === 'militaryBase'
          ? -24
          : action === 'intelSharing' || action === 'armsBuy'
            ? -18
            : action === 'militaryAccess' || action === 'armsExport'
              ? -14
              : -10;
      const loyaltyDelta = Math.round(rawLoyaltyHit * diff.rippleMult);
      const leaderName = state.countries[b.leaderId]?.name ?? b.leaderId;
      blocConflicts.push({ blocId: b.id, blocShort: b.short, loyaltyDelta, leaderId: b.leaderId, leaderName });
      if (b.leaderId !== actorId && !reactions.some((r) => r.countryId === b.leaderId && r.kind === 'secondarySanction')) {
        const relDelta = Math.round(loyaltyDelta * 0.75);
        reactions.push({
          countryId: b.leaderId,
          countryName: leaderName,
          relationDelta: relDelta,
          kind: 'blocCrisis',
          label: `${b.short} (${leaderName}): Sadakat ${loyaltyDelta}, ilişki ${relDelta}`,
        });
      }
    }
  }

  // C) Bölgesel Nüfuz Yarışı & Etki Alanı Sürtüşmesi
  if (action === 'alliance' || action === 'militaryBase' || action === 'guarantee' || action === 'inviteBloc' || action === 'ultimatum') {
    const targetNeighbors = state.neighbors[targetId] ?? [];
    for (let i = 0; i < targetNeighbors.length; i++) {
      const nbId = targetNeighbors[i];
      if (nbId === actorId || nbId === targetId || !isMajorPower(state, nbId)) continue;
      const relWithActor = getRelation(state, actorId, nbId);
      const nb = state.countries[nbId];
      if (!nb) continue;
      // Büyük güç komşusuyla zaten yakın müttefik değilse kendi sınırındaki hamleye tepki verir
      if (hasTreaty(state, actorId, nbId, 'alliance') || relWithActor >= 35) continue;
      const baseDrop = action === 'militaryBase' || action === 'ultimatum' ? -15 : -10;
      const relDelta = Math.round(baseDrop * diff.rippleMult);
      sphereRivals.push({ id: nbId, name: nb.name, relationDelta: relDelta });
      if (!reactions.some((r) => r.countryId === nbId)) {
        reactions.push({
          countryId: nbId,
          countryName: nb.name,
          relationDelta: relDelta,
          kind: 'sphereFriction',
          label: `${nb.name}: Bölgesel nüfuz sürtüşmesi (ilişki ${relDelta})`,
        });
      }
    }
  }

  // D) İç Kamuoyu ve İstikrar Bedeli
  let domesticSupportDelta = 0;
  let domesticStabilityDelta = 0;
  const domReasons: string[] = [];
  const rel = getRelation(state, actorId, targetId);
  const oppositeRegime =
    (actor.regime === 'democracy' && target.regime === 'authoritarian') ||
    (actor.regime === 'authoritarian' && target.regime === 'democracy');

  if (oppositeRegime && (isDefenseOrStrategic || action === 'customsUnion')) {
    const sHit = isDefenseOrStrategic ? -6 : -3;
    domesticSupportDelta += sHit;
    domesticStabilityDelta += sHit * 0.35;
    domReasons.push('zıt rejim tepkisi');
  }
  if ((rel < -5 || (target.threat ?? 0) >= 35) && action !== 'note' && action !== 'ultimatum' && action !== 'nonAggression') {
    domesticSupportDelta += -5;
    domesticStabilityDelta += -2;
    domReasons.push((target.threat ?? 0) >= 35 ? 'saldırgan ülkeyle işbirliği tepkisi' : 'rakip ülkeyle yakınlaşma tepkisi');
  }
  if (action === 'militaryBase') {
    domesticSupportDelta += -4;
    domesticStabilityDelta += -1.5;
    domReasons.push('yabancı askeri üs / egemenlik hassasiyeti');
  }
  if (action === 'creditLine' && target.gdp > actor.gdp * 1.15) {
    domesticSupportDelta += -2.5;
    domReasons.push('dış kredi bağımlılığı eleştirisi');
  }

  domesticSupportDelta = Math.round(domesticSupportDelta * diff.backlashMult * 10) / 10;
  domesticStabilityDelta = Math.round(domesticStabilityDelta * diff.backlashMult * 10) / 10;
  const domesticReason = domReasons.length > 0 ? domReasons.join(', ') : null;

  // E) Ekonomik / Stratejik Ödün Açıklaması
  let economicTradeOff: string | null = null;
  if (action === 'customsUnion') {
    if (target.gdp > actor.gdp * 1.1 || hasResource(target, 'industry')) {
      const unemp = (1.5 * diff.tradeOffMult).toFixed(1);
      economicTradeOff = `Yerli sanayi rekabet baskısı: işsizlik hedefi +${unemp} puan yükselir`;
    } else {
      economicTradeOff = 'Gümrük uyumu nedeniyle sektörel rekabet baskısı (+0,6 işsizlik)';
    }
  } else if (action === 'energyPact') {
    if (!isEnergyExporter(actor) && isEnergyExporter(target)) {
      economicTradeOff = `${target.name} enerji bağımlılığı: ilişkiler gerilirse tedarik kesintisi şoku riski doğar`;
    }
  } else if (action === 'creditLine') {
    if (target.gdp > actor.gdp * 1.1) {
      economicTradeOff = `Mali kaldıraç: ${target.name} kredi şartlarıyla iç kamuoyu ve dış politika baskısı kurabilir`;
    }
  } else if (action === 'alliance' || action === 'guarantee') {
    economicTradeOff = `Savaş çağrısı yükümlülüğü: ${target.name} saldırıya uğrarsa savaşa girmek veya itibar çöküşü (−35) yaşamak zorunda kalırsın`;
  } else if (action === 'militaryBase') {
    economicTradeOff = 'Sürekli egemenlik/halk desteği baskısı (−2 hedef destek) ve rakip eksen nezdinde tehdit artışı';
  }

  const highRisk =
    secondarySanctioners.length > 0 ||
    blocConflicts.some((b) => (actor.blocLoyalty ?? 85) + b.loyaltyDelta < 45) ||
    domesticSupportDelta <= -6;
  const mediumRisk = !highRisk && (blocConflicts.length > 0 || sphereRivals.length > 0 || domesticSupportDelta < 0 || Boolean(economicTradeOff));

  return {
    capitalCost: cap.cost,
    canAfford: cap.ok,
    secondarySanctioners,
    blocConflicts,
    sphereRivals,
    reactions: reactions.slice(0, 5),
    domesticSupportDelta,
    domesticStabilityDelta,
    domesticReason,
    economicTradeOff,
    riskLevel: highRisk ? 'high' : mediumRisk ? 'medium' : 'low',
  };
}

/** Kabul edilen bir diplomatik hamlenin tüm üçüncü taraf tepkilerini ve iç bedellerini uygular. */
export function applyDiplomaticRipples(
  state: GameState,
  actorId: string,
  targetId: string,
  action: DiplomaticActionKind,
): GameState {
  const fx = analyzeDiplomaticAction(state, actorId, targetId, action);
  let next = state;

  // 1) İç kamuoyu & istikrar bedeli
  if (fx.domesticSupportDelta !== 0 || fx.domesticStabilityDelta !== 0) {
    const actor = next.countries[actorId];
    if (actor) {
      next = {
        ...next,
        countries: {
          ...next.countries,
          [actorId]: {
            ...actor,
            support: clamp(actor.support + fx.domesticSupportDelta, 0, 100),
            stability: clamp(actor.stability + fx.domesticStabilityDelta, 0, 100),
          },
        },
      };
      if (actorId === next.playerId && fx.domesticReason) {
        next = logForPlayer(
          next,
          [actorId],
          `İç kamuoyu tepkisi (${fx.domesticReason}): halk desteği ${fx.domesticSupportDelta.toFixed(1)}, istikrar ${fx.domesticStabilityDelta.toFixed(1)}`,
        );
      }
    }
  }

  // Tüm ilişki değişikliklerini tek kopyada birleştir (relations sözlüğü 1000+ anahtarlı olabilir)
  let relCopy: Record<string, number> | null = null;
  const bumpRel = (a: string, b: string, delta: number) => {
    if (a === b || !delta || !next.countries[a] || !next.countries[b]) return;
    if (!relCopy) relCopy = { ...next.relations };
    const k = pairKey(a, b);
    const cur = relCopy[k] ?? next.history[k] ?? 0;
    relCopy[k] = clamp(cur + delta, -100, 100);
  };

  // 2) İkincil yaptırımlar
  if (fx.secondarySanctioners.length > 0) {
    const secMap = { ...(next.secondarySanctions ?? {}) };
    for (const sc of fx.secondarySanctioners) {
      const key = `${sc.id}>${actorId}`;
      const prev = secMap[key];
      const strikes = (prev?.strikes ?? 0) + 1;
      secMap[key] = {
        by: sc.id,
        target: actorId,
        partnerId: targetId,
        since: next.day,
        untilDay: next.day + 365,
        strikes,
      };
      const relEntry = fx.reactions.find((r) => r.countryId === sc.id);
      if (relEntry) bumpRel(sc.id, actorId, relEntry.relationDelta);
      next = logForPlayer(
        next,
        [actorId],
        `İkincil yaptırım uyarısı: ${sc.name}, yaptırım uyguladığı ${next.countries[targetId]?.name ?? targetId} ile anlaşmanı cezalandırdı`,
      );
    }
    next = { ...next, secondarySanctions: secMap };
  }

  // 3) Blok içi sadakat krizi
  if (fx.blocConflicts.length > 0) {
    let totalLoyalty = 0;
    for (const bc of fx.blocConflicts) {
      totalLoyalty += bc.loyaltyDelta;
      if (bc.leaderId !== actorId) {
        bumpRel(actorId, bc.leaderId, Math.round(bc.loyaltyDelta * 0.7));
      }
    }
    next = adjustBlocLoyalty(next, actorId, totalLoyalty);
    const updatedLoyalty = Math.round(next.countries[actorId]?.blocLoyalty ?? 85);
    const shorts = fx.blocConflicts.map((b) => b.blocShort).join(', ');
    next = logForPlayer(
      next,
      [actorId],
      `${shorts} içi sadakat gerilimi: blok sadakati ${updatedLoyalty}/100 (${totalLoyalty})`,
    );
  }

  // 4) Bölgesel nüfuz sürtüşmesi
  for (const sr of fx.sphereRivals) {
    bumpRel(actorId, sr.id, sr.relationDelta);
    next = logForPlayer(
      next,
      [actorId],
      `Bölgesel nüfuz sürtüşmesi: ${sr.name}, sınır komşusundaki hamlenize tepki gösterdi (ilişki ${sr.relationDelta})`,
    );
  }

  if (relCopy) next = { ...next, relations: relCopy };
  return next;
}

// ---------------------------------------------------------------------------
// 5. Sürekli Ekonomik Ödünler, İkincil Yaptırımlar ve Enerji Bağımlılığı
// ---------------------------------------------------------------------------

/** Gümrük birliği kaynaklı yerli sanayi rekabet baskısı (işsizlik hedefi artışı). */
export function customsUnemploymentPressure(
  state: GameState,
  countryId: string,
  index = buildDiplomacyIndex(state),
): number {
  const customs = index.partnersByType.customsUnion?.[countryId];
  if (!customs || customs.length === 0) return 0;
  const me = state.countries[countryId];
  if (!me) return 0;
  const mult = difficultyOf(state).tradeOffMult;
  let pressure = 0;
  for (let i = 0; i < customs.length; i++) {
    const p = state.countries[customs[i]];
    if (!p) continue;
    if (p.gdp > me.gdp * 1.15 || (hasResource(p, 'industry') && !hasResource(me, 'industry'))) {
      pressure += 1.6 * mult;
    } else {
      pressure += 0.55 * mult;
    }
  }
  return Math.min(4.8, pressure);
}

/** Ülkenin iç kamuoyu hedefini etkileyen dış politika sürüklenmesi (egemenlik / kredi / düşük itibar). */
export function diplomaticSupportDrag(
  state: GameState,
  countryId: string,
  index = buildDiplomacyIndex(state),
): number {
  const me = state.countries[countryId];
  if (!me) return 0;
  const mult = difficultyOf(state).backlashMult;
  let drag = 0;
  const bases = index.partnersByType.militaryBase?.[countryId];
  if (bases && bases.length > 0) drag -= Math.min(5, bases.length * 1.8) * mult;

  const credits = index.partnersByType.creditLine?.[countryId];
  if (credits && credits.length > 0) {
    let largerCreditors = 0;
    for (let i = 0; i < credits.length; i++) {
      const p = state.countries[credits[i]];
      if (p && p.gdp > me.gdp * 1.1) largerCreditors++;
    }
    if (largerCreditors > 0) drag -= Math.min(4, largerCreditors * 1.5) * mult;
  }

  const cred = me.credibility ?? 75;
  if (cred < 45) drag -= (45 - cred) * 0.14 * mult;

  return drag;
}

const EMPTY_REASONS: Reason[] = [];
const secByTargetCache = new WeakMap<object, Record<string, SecondarySanction[]>>();
const levByTargetCache = new WeakMap<object, Record<string, { untilDay: number; severity: number }[]>>();

function secondarySanctionsFor(state: GameState, countryId: string): SecondarySanction[] | undefined {
  const secMap = state.secondarySanctions;
  if (!secMap) return undefined;
  let byTarget = secByTargetCache.get(secMap);
  if (!byTarget) {
    byTarget = {};
    for (const k in secMap) {
      const s = secMap[k];
      (byTarget[s.target] ??= []).push(s);
    }
    secByTargetCache.set(secMap, byTarget);
  }
  return byTarget[countryId];
}

function energyLeverageFor(state: GameState, countryId: string): { untilDay: number; severity: number }[] | undefined {
  const levMap = state.energyLeverage;
  if (!levMap) return undefined;
  let byTarget = levByTargetCache.get(levMap);
  if (!byTarget) {
    byTarget = {};
    for (const k in levMap) {
      const l = levMap[k];
      (byTarget[l.target] ??= []).push(l);
    }
    levByTargetCache.set(levMap, byTarget);
  }
  return byTarget[countryId];
}

/** İkincil yaptırım ve enerji şantajından gelen yıllık büyüme cezaları (diplomaticGrowth içine eklenir). */
export function geopoliticalGrowthPenalties(state: GameState, countryId: string): Reason[] {
  const secList = secondarySanctionsFor(state, countryId);
  const levList = energyLeverageFor(state, countryId);
  if (!secList && !levList) return EMPTY_REASONS;

  const out: Reason[] = [];
  const diff = difficultyOf(state);

  if (secList) {
    let secCount = 0;
    for (let i = 0; i < secList.length; i++) {
      const s = secList[i];
      if (s.untilDay > state.day && state.countries[s.by]) secCount++;
    }
    if (secCount > 0) {
      out.push({
        label: `İkincil yaptırım cezası (${secCount} büyük güç)`,
        amount: -Math.min(0.028, secCount * 0.0085 * diff.rippleMult),
      });
    }
  }

  if (levList) {
    let levPenalty = 0;
    for (let i = 0; i < levList.length; i++) {
      const l = levList[i];
      if (l.untilDay > state.day) levPenalty += l.severity;
    }
    if (levPenalty > 0) {
      out.push({
        label: 'Enerji tedarik şantajı / akış kısıtlaması',
        amount: -Math.min(0.025, levPenalty),
      });
    }
  }

  return out;
}

/** Enerji ithalatçısının tedarikçilerine olan bağımlılık özeti (UI için). */
export function energyDependencySummary(
  state: GameState,
  countryId: string,
  index = buildDiplomacyIndex(state),
): { suppliers: { id: string; name: string; relation: number; risky: boolean }[]; activeShock: boolean } {
  const me = state.countries[countryId];
  if (!me || isEnergyExporter(me)) return { suppliers: [], activeShock: false };
  const partners = index.partnersByType.energyPact?.[countryId] ?? [];
  const suppliers: { id: string; name: string; relation: number; risky: boolean }[] = [];
  for (const pid of partners) {
    const p = state.countries[pid];
    if (!p || !isEnergyExporter(p)) continue;
    const rel = getRelation(state, countryId, pid);
    suppliers.push({ id: pid, name: p.name, relation: rel, risky: rel < 15 });
  }
  const activeShock = Object.values(state.energyLeverage ?? {}).some((l) => l.target === countryId && l.untilDay > state.day);
  return { suppliers, activeShock };
}

// ---------------------------------------------------------------------------
// 6. Günlük / Aylık Jeopolitik Denge Bakımı
// ---------------------------------------------------------------------------

const CONFLICTING_TREATY_TYPES: readonly TreatyType[] = ['alliance', 'militaryBase', 'intelSharing', 'militaryAccess'];

function hasConflictingBlocPartner(state: GameState, countryId: string, index: DiplomacyIndex): DiplomaticBloc | null {
  const blocs = state.blocs;
  if (!blocs) return null;
  for (const bid in blocs) {
    const b = blocs[bid];
    if (!b.members.includes(countryId) || b.leaderId === countryId) continue;
    for (let t = 0; t < CONFLICTING_TREATY_TYPES.length; t++) {
      const partners = index.partnersByType[CONFLICTING_TREATY_TYPES[t]]?.[countryId];
      if (!partners) continue;
      for (let i = 0; i < partners.length; i++) {
        if (isTargetAdversaryOfBloc(state, b, partners[i])) return b;
      }
    }
  }
  return null;
}

/**
 * Günlük sermaye yenilenmesi, itibar/sadakat dengelemesi ve 30 günlük periyodik kriz denetimleri
 * (blok ihracı, ikincil yaptırım tırmanışı, enerji şantajı).
 */
export function stepGeopoliticalBalance(state: GameState, index = buildDiplomacyIndex(state)): GameState {
  const diff = difficultyOf(state);
  let next = state;

  // 1) Oyuncunun diplomatik sermaye yenilenmesi ve itibar/sadakat kayması (hızlı tek geçiş)
  const playerId = next.playerId;
  if (playerId && next.countries[playerId]) {
    const p = next.countries[playerId];
    const cred = p.credibility ?? 75;
    const stabFactor = 0.65 + 0.35 * (p.stability / 100);
    const credFactor = 0.65 + 0.35 * (cred / 100);
    const dailyRegen = 0.42 * diff.capitalRegenMult * stabFactor * credFactor;
    const nextCap = clamp((p.diplomaticCapital ?? 100) + dailyRegen, 0, 100);
    const nextCred = cred < 70 ? clamp(cred + 0.015, 0, 100) : cred;

    const conflictingBloc = hasConflictingBlocPartner(next, playerId, index);
    const curLoyalty = p.blocLoyalty ?? 85;
    const loyaltyStep = conflictingBloc ? -0.1 * diff.rippleMult : curLoyalty < 85 ? 0.04 : 0;
    const nextLoyalty = clamp(curLoyalty + loyaltyStep, 0, 100);

    if (nextCap !== p.diplomaticCapital || nextCred !== p.credibility || nextLoyalty !== p.blocLoyalty) {
      next = {
        ...next,
        countries: {
          ...next.countries,
          [playerId]: {
            ...p,
            diplomaticCapital: nextCap,
            credibility: nextCred,
            blocLoyalty: nextLoyalty,
          },
        },
      };
    }
  }

  // Süresi dolan ikincil yaptırımları ve enerji şoklarını temizle (her 15 günde bir)
  if (next.day > 0 && next.day % 15 === 0) {
    if (next.secondarySanctions) {
      let changed = false;
      const kept: Record<string, SecondarySanction> = {};
      for (const k in next.secondarySanctions) {
        const s = next.secondarySanctions[k];
        if (s.untilDay > next.day && next.countries[s.by] && next.countries[s.target]) kept[k] = s;
        else changed = true;
      }
      if (changed) next = { ...next, secondarySanctions: kept };
    }
    if (next.energyLeverage) {
      let changed = false;
      const kept: typeof next.energyLeverage = {};
      for (const k in next.energyLeverage) {
        const l = next.energyLeverage[k];
        if (l.untilDay > next.day && next.countries[l.supplier] && next.countries[l.target]) kept[k] = l;
        else changed = true;
      }
      if (changed) next = { ...next, energyLeverage: kept };
    }
  }

  // Aylık periyodik jeopolitik kriz denetimleri
  if (next.day === 0 || next.day % 30 !== 0) return next;

  // A) Oyuncu blok içi sadakat krizi / bloktan ihraç
  if (playerId && next.countries[playerId]) {
    const p = next.countries[playerId];
    const loyalty = p.blocLoyalty ?? 85;
    const conflictingBloc = hasConflictingBlocPartner(next, playerId, index);
    if (conflictingBloc && loyalty < 22) {
      const remaining = conflictingBloc.members.filter((m) => m !== playerId && Boolean(next.countries[m]));
      const blocs = { ...next.blocs };
      if (remaining.length < 2) delete blocs[conflictingBloc.id];
      else blocs[conflictingBloc.id] = { ...conflictingBloc, members: remaining };
      next = {
        ...next,
        blocs,
        countries: {
          ...next.countries,
          [playerId]: {
            ...p,
            blocLoyalty: 65,
            credibility: clamp((p.credibility ?? 75) - Math.round(12 * diff.credibilityPenaltyMult), 0, 100),
          },
        },
      };
      next = adjustRelation(next, playerId, conflictingBloc.leaderId, -18);
      next = logForPlayer(
        next,
        [playerId],
        `KRİZ: Çelişkili stratejik paktların nedeniyle ${conflictingBloc.name} üyeliğinden ihraç edildin!`,
      );
    } else if (conflictingBloc && loyalty < 40) {
      next = logForPlayer(
        next,
        [playerId],
        `Blok uyarısı: ${conflictingBloc.short} sadakatin kritik (${Math.round(loyalty)}/100); rakip eksen anlaşmalarını kesmezsen ihraç riski var`,
      );
    }

    // B) İkincil yaptırım tırmanışı (oyuncu yaptırımlı ortakla ekonomik bağı hâlâ sürdürüyorsa)
    if (next.secondarySanctions && diff.id !== 'standard') {
      for (const s of Object.values(next.secondarySanctions)) {
        if (s.target !== playerId || !next.countries[s.by] || !next.countries[s.partnerId]) continue;
        const stillTrading =
          hasTreaty(next, playerId, s.partnerId, 'trade') ||
          hasTreaty(next, playerId, s.partnerId, 'energyPact') ||
          hasTreaty(next, playerId, s.partnerId, 'customsUnion') ||
          hasTreaty(next, playerId, s.partnerId, 'investment');
        if (!stillTrading) continue;
        const stillSanctioned = isSanctioning(next, s.by, s.partnerId);
        if (!stillSanctioned) continue;
        // Süreyi uzat ve gerilimi artır
        next = adjustRelation(next, s.by, playerId, Math.round(-4 * diff.rippleMult));
        next = {
          ...next,
          secondarySanctions: {
            ...next.secondarySanctions,
            [`${s.by}>${playerId}`]: { ...s, untilDay: next.day + 365, strikes: s.strikes + 1 },
          },
        };
      }
    }

    // C) Enerji Bağımlılığı Şantajı (enerji tedarikçisiyle ilişki < 5'e düştüyse)
    const energyPartners = index.partnersByType.energyPact?.[playerId];
    if (energyPartners && energyPartners.length > 0 && !isEnergyExporter(p)) {
      for (const supId of energyPartners) {
        const sup = next.countries[supId];
        if (!sup || !isEnergyExporter(sup)) continue;
        const rel = getRelation(next, playerId, supId);
        const key = `${supId}>${playerId}`;
        if (rel < 5 && !next.energyLeverage?.[key]) {
          const severity = Number((0.014 * diff.tradeOffMult).toFixed(4));
          const updatedPlayer = next.countries[playerId];
          next = {
            ...next,
            countries: {
              ...next.countries,
              [playerId]: {
                ...updatedPlayer,
                stability: clamp(updatedPlayer.stability - 2.5 * diff.tradeOffMult, 0, 100),
              },
            },
            energyLeverage: {
              ...(next.energyLeverage ?? {}),
              [key]: { supplier: supId, target: playerId, untilDay: next.day + 180, severity },
            },
          };
          next = logForPlayer(
            next,
            [playerId],
            `ENERJİ ŞANTAJI: ${sup.name} gerilen ilişkiler nedeniyle enerji akışını kıstı! (6 ay büyüme ve istikrar darbesi)`,
          );
        }
      }
    }
  }

  return next;
}
