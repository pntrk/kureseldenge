import { recovering } from './recovery';
import { provinceFlow, vassalRate } from './province';
import { holders, partOf } from './joint';
import { WILL_GATE, willOf, willSide } from './will';
import { LOOT_REPARATION } from './aim';
import { sameSide } from '../diplomacy/consistency';
import { economicStrain } from '../output';
import { ceasefireCall, MONITORED_TRUCE_DAYS } from '../un/council';
import { zaman } from '../clock';
import { warDays } from './forces';
import { fuelShortfall } from '../trade/effects';
import { energyPactShield } from '../diplomacy/effects';
import { isEnergyExporter } from '../identity';
import { appendLog, logForPlayer, privateEntry } from '../log';
import { disarmed, isArmed, RED_LINES } from '../nuclear/shield';
import { adjustRelation, getRelation, hasTreaty, isSanctioning, pairKey, RELATION_LIMITS, treatyKey } from '../diplomacy/relations';
import { imposeSanction } from '../diplomacy/treaties';
import { aggregateTechEffects } from '../tech/engine';
import {
  clamp,
  LIMITS,
  UNIT_TYPES,
  type ArmsContract,
  type Coalition,
  type Country,
  type Forces,
  type GameState,
  type OccupationPolicy,
  type OccupiedTerritory,
  type PeaceOptionId,
  type Spoils,
  type Reason,
  type TerrainKind,
  type War,
} from '../types';
import { isAtWar } from './war';
import { manpowerTotal, UNITS } from './units';
import { syncInventory } from './models';
import { siteDamage } from '../sru/facilities';
import { copyTable } from '../table';
import { isHuman } from '../seats';
import { num, tx } from '../../i18n';

export interface TerrainDef {
  id: TerrainKind;
  label: string;
  defenseBonus: number; // savunan taraf için ek savunma bonusu (0.08..0.34)
  advanceResistance: number; // ilerleme hızı çarpanı (0.72..1.0)
  supplyDrag: number; // saldıran lojistik baskısı (0..0.12)
  summary: string;
}

export const TERRAIN_DEFS: Record<TerrainKind, TerrainDef> = {
  mountain: {
    id: 'mountain',
    label: tx('Dağlık ve Engebeli'),
    defenseBonus: 0.26,
    advanceResistance: 0.76,
    supplyDrag: 0.07,
    summary: tx('Savunma +%26 · taarruz ilerlemesi −%24 · lojistik zor'),
  },
  island: {
    id: 'island',
    label: tx('Ada ve Kıyı Tahkimatı'),
    defenseBonus: 0.24,
    advanceResistance: 0.8,
    supplyDrag: 0.06,
    summary: tx('Kıyı savunması +%24 · çıkarma ilerlemesi −%20'),
  },
  urban: {
    id: 'urban',
    label: tx('Yoğun Şehirleşmiş'),
    defenseBonus: 0.18,
    advanceResistance: 0.84,
    supplyDrag: 0.04,
    summary: tx('Meskûn mahal savunması +%18 · ilerleme −%16'),
  },
  vast: {
    id: 'vast',
    label: tx('Geniş Stratejik Derinlik'),
    defenseBonus: 0.16,
    advanceResistance: 0.76,
    supplyDrag: 0.08,
    summary: tx('Derinlik savunması +%16 · ilerleme −%24 · ikmal hattı uzun'),
  },
  plains: {
    id: 'plains',
    label: tx('Açık Ova ve Geçiş'),
    defenseBonus: 0,
    advanceResistance: 1.0,
    supplyDrag: 0,
    summary: tx('Standart savunma · zırhlı manevraya elverişli'),
  },
};

const MOUNTAIN_COUNTRIES = new Set([
  'TUR', 'IRN', 'AFG', 'CHE', 'AUT', 'NOR', 'GRC', 'ARM', 'GEO', 'AZE', 'NPL', 'BTN',
  'PER', 'CHL', 'BOL', 'COL', 'ECU', 'MEX', 'ETH', 'MAR', 'PAK', 'TJK', 'KGZ', 'ALB',
  'BIH', 'MNE', 'MKD', 'SRB', 'ROU', 'BGR', 'SVK', 'SVN', 'ESP', 'ITA', 'LBN', 'YEM',
]);

const ISLAND_COUNTRIES = new Set([
  'JPN', 'GBR', 'IDN', 'PHL', 'AUS', 'NZL', 'CUB', 'ISL', 'TWN', 'LKA', 'MDG', 'IRL',
  'CYP', 'MLT', 'SGP', 'JAM', 'DOM', 'HTI', 'BHS', 'FJI', 'PNG', 'BHR', 'MDV',
]);

const VAST_COUNTRIES = new Set([
  'RUS', 'CAN', 'USA', 'CHN', 'BRA', 'IND', 'ARG', 'KAZ', 'DZA', 'SAU', 'COD', 'SDN',
  'LBY', 'MNG', 'UKR', 'FRA', 'ZAF', 'EGY', 'NGA', 'TZA',
]);

const URBAN_COUNTRIES = new Set([
  'KOR', 'DEU', 'NLD', 'BEL', 'ISR', 'QAT', 'ARE', 'KWT', 'BGD', 'VNM', 'THA', 'POL',
  'CZE', 'PRT', 'DNK', 'SWE', 'FIN',
]);

/** Ülkenin gerçek coğrafi profilini belirler (eski kayıtlarda ve başlangıçta deterministik). */
export function terrainForCountry(id: string, coastal: boolean, neighborCount: number, _population = 0): TerrainKind {
  if (ISLAND_COUNTRIES.has(id) || (coastal && neighborCount === 0)) return 'island';
  if (MOUNTAIN_COUNTRIES.has(id)) return 'mountain';
  if (VAST_COUNTRIES.has(id)) return 'vast';
  if (URBAN_COUNTRIES.has(id)) return 'urban';
  return 'plains';
}

export interface OccupationPolicyDef {
  id: OccupationPolicy;
  label: string;
  garrisonMult: number;
  resistanceDelta: number; // günlük direniş değişimi (yeterli garnizon varken)
  complianceDelta: number; // günlük uyum artışı
  yieldMult: number; // ekonomik katkı çarpanı
  stabilityHit: number; // günlük istikrar yükü
  summary: string;
}

export const OCCUPATION_POLICIES: Record<OccupationPolicy, OccupationPolicyDef> = {
  lenient: {
    id: 'lenient',
    label: tx('Yumuşak Yönetim'),
    garrisonMult: 0.65,
    resistanceDelta: -0.04,
    complianceDelta: 0.11,
    yieldMult: 0.9,
    stabilityHit: 0,
    summary: tx('Az garnizon · hızlı entegrasyon · yavaş direniş bastırma'),
  },
  balanced: {
    id: 'balanced',
    label: tx('Sivil İdare'),
    garrisonMult: 1.0,
    resistanceDelta: -0.1,
    complianceDelta: 0.08,
    yieldMult: 1.0,
    stabilityHit: -0.004,
    summary: tx('Dengeli garnizon · düzenli uyum ve direniş kontrolü'),
  },
  harsh: {
    id: 'harsh',
    label: tx('Sıkıyönetim'),
    garrisonMult: 1.55,
    resistanceDelta: -0.22,
    complianceDelta: 0.03,
    yieldMult: 0.72,
    stabilityHit: -0.015,
    summary: tx('Yüksek garnizon · hızlı bastırma · düşük vergi ve istikrar maliyeti'),
  },
};

export const OCCUPATION_POLICY_IDS: readonly OccupationPolicy[] = ['lenient', 'balanced', 'harsh'];

export function computeGarrisonNeeded(basePopulation: number, resistance: number, compliance: number, policy: OccupationPolicy): number {
  if (compliance >= 92 && resistance <= 5) return 0;
  const pol = OCCUPATION_POLICIES[policy];
  // Milyon nüfus başına taban garnizon + direniş yoğunluğu
  const popFactor = Math.max(8_000, Math.min(280_000, basePopulation * 0.0022));
  const resFactor = 0.2 + (resistance / 100) * 1.15;
  const compRelief = 1 - (compliance / 100) * 0.65;
  return Math.round(popFactor * resFactor * compRelief * pol.garrisonMult);
}

export function createOccupation(regionId: string, originalName: string, ownerId: string, day: number, baseGdp: number, basePopulation: number): OccupiedTerritory {
  const resistance = 66;
  const compliance = 12;
  const policy: OccupationPolicy = 'balanced';
  return {
    regionId,
    originalName,
    ownerId,
    annexedDay: day,
    resistance,
    compliance,
    policy,
    baseGdp,
    basePopulation,
    garrisonNeeded: computeGarrisonNeeded(basePopulation, resistance, compliance, policy),
  };
}

/** Tek günlük stratejik özet indeksi: tick() içinde O(N²) döngüleri engeller. */
export interface StrategicIndex {
  warsByCountry: Map<string, War[]>;
  occByOwner: Map<string, OccupiedTerritory[]>;
  garrisonNeedByOwner: Map<string, number>;
  overextensionByOwner: Map<string, number>;
  repShareByPayer: Map<string, number>;
}

export function buildStrategicIndex(state: GameState): StrategicIndex {
  const warsByCountry = new Map<string, War[]>();
  for (const k in state.wars) {
    const w = state.wars[k];
    let a = warsByCountry.get(w.attacker);
    if (!a) {
      a = [];
      warsByCountry.set(w.attacker, a);
    }
    a.push(w);
    let d = warsByCountry.get(w.defender);
    if (!d) {
      d = [];
      warsByCountry.set(w.defender, d);
    }
    d.push(w);
  }

  const occByOwner = new Map<string, OccupiedTerritory[]>();
  const garrisonNeedByOwner = new Map<string, number>();
  const overextRaw = new Map<string, number>();
  const occs = state.occupations;
  if (occs) {
    for (const k in occs) {
      const o = occs[k];
      let list = occByOwner.get(o.ownerId);
      if (!list) {
        list = [];
        occByOwner.set(o.ownerId, list);
      }
      list.push(o);
      garrisonNeedByOwner.set(o.ownerId, (garrisonNeedByOwner.get(o.ownerId) ?? 0) + o.garrisonNeeded);
      overextRaw.set(o.ownerId, (overextRaw.get(o.ownerId) ?? 0) + ((100 - o.compliance) * 0.2 + o.resistance * 0.26));
    }
  }
  const overextensionByOwner = new Map<string, number>();
  for (const [ownerId, raw] of overextRaw) {
    overextensionByOwner.set(ownerId, clamp(Math.round(raw), 0, 100));
  }

  const repShareByPayer = new Map<string, number>();
  const reps = state.reparations;
  if (reps && reps.length > 0) {
    for (let i = 0; i < reps.length; i++) {
      const r = reps[i];
      if (r.untilDay > state.day) {
        repShareByPayer.set(r.payer, (repShareByPayer.get(r.payer) ?? 0) + r.share);
      }
    }
  }

  return { warsByCountry, occByOwner, garrisonNeedByOwner, overextensionByOwner, repShareByPayer };
}

export function occupationsOf(state: GameState, ownerId: string): OccupiedTerritory[] {
  const occs = state.occupations;
  if (!occs) return [];
  const list: OccupiedTerritory[] = [];
  for (const k in occs) {
    if (occs[k].ownerId === ownerId) list.push(occs[k]);
  }
  return list;
}

/** Bir ülkenin tüm işgal bölgelerini tutmak için gereken toplam garnizon personeli. */
export function totalGarrisonNeeded(state: GameState, ownerId: string): number {
  const occs = state.occupations;
  if (!occs) return 0;
  let sum = 0;
  for (const k in occs) {
    if (occs[k].ownerId === ownerId) sum += occs[k].garrisonNeeded;
  }
  return sum;
}

/** Garnizon karşılama oranı (0..1): aktif ordunun garnizon ihtiyacını ne kadar karşıladığı. */
export function garrisonCoverage(state: GameState, ownerId: string, neededOverride?: number): number {
  const needed = neededOverride ?? totalGarrisonNeeded(state, ownerId);
  if (needed <= 0) return 1;
  const c = state.countries[ownerId];
  if (!c) return 0;
  // İşgal garnizonu ülke asker havuzunun en fazla %70'i ile karşılanabilir sayılır (cephe + iç güvenlik)
  return clamp((c.troops * 0.7) / needed, 0, 1);
}

/** Aşırı yayılma (overextension) endeksi (0..100). */
export function overextensionOf(state: GameState, ownerId: string, idx?: StrategicIndex): number {
  if (idx) return idx.overextensionByOwner.get(ownerId) ?? 0;
  const occs = state.occupations;
  if (!occs) return 0;
  let raw = 0;
  for (const k in occs) {
    const o = occs[k];
    if (o.ownerId === ownerId) raw += (100 - o.compliance) * 0.2 + o.resistance * 0.26;
  }
  return raw === 0 ? 0 : clamp(Math.round(raw), 0, 100);
}

export function setOccupationPolicy(state: GameState, ownerId: string, regionId: string, policy: OccupationPolicy): GameState {
  const occ = state.occupations?.[regionId];
  if (!occ || occ.ownerId !== ownerId || occ.policy === policy) return state;
  const updated: OccupiedTerritory = {
    ...occ,
    policy,
    garrisonNeeded: computeGarrisonNeeded(occ.basePopulation, occ.resistance, occ.compliance, policy),
  };
  return {
    ...state,
    occupations: { ...state.occupations, [regionId]: updated },
  };
}

/**
 * Cephe yakıt ve enerji ikmal yeterliliği (0.45..1.0):
 * Mekanize kuvvet ağırlığı × dünya enerji fiyatı × yaptırım baskısı karşısında enerji ihracatçısı/altyapı gücü.
 */
const yaptiranlar = new WeakMap<object, Record<string, string[]>>(); // yaptırım tablosu değişmedikçe hedefe göre dizin
function sanctionersOf(state: GameState, id: string): string[] {
  let t = yaptiranlar.get(state.sanctions);
  if (!t) { t = {}; for (const k in state.sanctions) { const s = state.sanctions[k]; (t[s.target] ??= []).push(s.by); } yaptiranlar.set(state.sanctions, t); }
  return t[id] ?? [];
}
export function fuelSupplyFactor(state: GameState, countryId: string, forces?: Forces): number {
  const c = state.countries[countryId];
  if (!c) return 0.7;
  const f = forces ?? c.forces;
  const mechMp =
    (f.armor ?? 0) * UNITS.armor.manpowerPerUnit +
    (f.air ?? 0) * UNITS.air.manpowerPerUnit +
    (f.navy ?? 0) * UNITS.navy.manpowerPerUnit +
    (f.drones ?? 0) * UNITS.drones.manpowerPerUnit;
  const totalMp = Math.max(1, manpowerTotal(f));
  const mechRatio = clamp(mechMp / totalMp, 0, 1);

  const exporter = isEnergyExporter(c);
  const tech = aggregateTechEffects(c.techs);
  let sanctionsOnMe = 0;
  for (const by of sanctionersOf(state, countryId)) if (state.countries[by]) sanctionsOnMe++;

  let fuel = 1.0;
  // Enerji fiyatı yüksekse ithalatçılar cephede yakıt sıkıntısı çeker
  if (!exporter) {
    const shield = energyPactShield(state, countryId);
    const priceGap = Math.max(0, state.energyPrice - 1.0);
    fuel -= priceGap * (0.14 + mechRatio * 0.28) * (1 - shield);
    // Toplu yaptırımlar enerji tedarikini daraltır
    fuel -= Math.min(0.28, sanctionsOnMe * 0.045 * (0.5 + mechRatio));
    if (shield > 0) fuel += shield * 0.22; // enerji tedarik paktı doğrudan yakıt güvencesi sağlar
  } else {
    fuel += 0.06;
    fuel -= Math.min(0.12, sanctionsOnMe * 0.02);
  }

  // Çok cepheli savaş lojistik/yakıt dağılımını zorlar
  let activeWars = 0;
  for (const k in state.wars) {
    const w = state.wars[k];
    if (w.attacker === countryId || w.defender === countryId) activeWars++;
  }
  if (activeWars > 1) {
    fuel -= Math.min(0.2, (activeWars - 1) * 0.065);
  }

  // Altyapı + sanayi teknolojisi ikmal esnekliği sağlar
  fuel += c.spending.infrastructure * 1.4 + tech.supplyBonus * 0.6;
  // Karşılanamayan enerji ithalatı, öteki etkenler ne kadar iyi olursa olsun depoyu boşaltır
  return clamp(Math.min(1, fuel) - fuelShortfall(state, countryId), 0.45, 1.0);
}

/** Savaş yorgunluğunun muharebe gücüne çarpanı (0.65..1.0). */
export function warExhaustionCombatMult(c: Country): number {
  const we = clamp(c.warExhaustion ?? 0, 0, 100);
  return 1 - 0.35 * (we / 100);
}

/** Tehdit seviyesi etiketi (renk + metin birlikte). */
export function threatLevelInfo(threat: number): { label: string; tone: 'pos' | '' | 'neg' } {
  if (threat >= 75) return { label: tx('Kritik (Koalisyon Riski)'), tone: 'neg' };
  if (threat >= 45) return { label: tx('Yüksek (Yaptırım/Koalisyon)'), tone: 'neg' };
  if (threat >= 20) return { label: tx('Tırmanıyor'), tone: '' };
  return { label: tx('Düşük'), tone: 'pos' };
}

/** Hedef ülkeye savaş açmanın veya ilhak etmenin üreteceği tahmini tehdit artışı. */
export function estimateWarThreat(state: GameState, attackerId: string, defenderId: string): {
  declareThreat: number;
  annexThreat: number;
  vassalThreat: number;
  reparationsThreat: number;
  demilitarizeThreat: number;
} {
  const def = state.countries[defenderId];
  const worldGdp = Math.max(1, Object.values(state.countries).reduce((s, c) => s + c.gdp, 0));
  const sizeWeight = def ? clamp(Math.sqrt((def.gdp / worldGdp) * 140), 0.7, 2.1) : 1;
  const pactPenalty = treatyKey('nonAggression', attackerId, defenderId) in state.treaties ? 10 : 0;
  return {
    declareThreat: Math.round(14 + pactPenalty),
    annexThreat: Math.round(clamp(24 + 14 * sizeWeight, 26, 48)),
    vassalThreat: Math.round(clamp(12 + 7 * sizeWeight, 14, 24)),
    reparationsThreat: 4,
    demilitarizeThreat: 6,
  };
}

/** Saldırgana karşı koalisyon bu tehditte kurulur, bunun altına inince dağılır; yeni savaşa en çok bu kadar üyesi girer. */
export const COALITION_FORMS = 50, COALITION_BREAKS = 28, COALITION_JOINERS = 4;
/** Barışta günlük yatışma. Sezon 720 adım: iki fetihten sonra dünya sezon bitmeden sakinleşebilmeli. */
export const THREAT_DECAY = 0.5;
const THREAT_DECAY_HOT = 0.1; // işgal ettiği yerde direniş sürüyorsa
const EXHAUSTION_RECOVERY = 0.25;

/** Ülkeye saldırganlık/tehdit ekler ve yüksek tehditte uluslararası tepki ilişkilerini düşürür. */
export function addThreat(state: GameState, actorId: string, amount: number, applyRelationBacklash = true): GameState {
  const actor = state.countries[actorId];
  if (!actor || amount <= 0) return state;
  const nextThreat = clamp((actor.threat ?? 0) + amount, 0, 100);
  let next: GameState = {
    ...state,
    countries: {
      ...state.countries,
      [actorId]: { ...actor, threat: nextThreat },
    },
  };
  if (!applyRelationBacklash) return next;

  const relations = copyTable(next.relations);
  const neighbors = new Set(next.neighbors[actorId] ?? []);
  const topPowers = new Set(
    Object.values(next.countries)
      .filter((c) => c.id !== actorId)
      .sort((a, b) => b.gdp - a.gdp)
      .slice(0, 14)
      .map((c) => c.id),
  );
  const twoHop = new Set<string>();
  if (nextThreat >= 35) {
    for (const nb of neighbors) {
      const nbList = next.neighbors[nb];
      if (nbList) for (let i = 0; i < nbList.length; i++) twoHop.add(nbList[i]);
    }
  }
  for (const otherId of Object.keys(next.countries)) {
    if (otherId === actorId) continue;
    if (next.countries[otherId].overlordId === actorId) continue;
    let penalty = 0;
    if (neighbors.has(otherId)) penalty = amount * 0.95;
    else if (topPowers.has(otherId)) penalty = amount * 0.6;
    else if (
      nextThreat >= 35 &&
      (isHuman(next, actorId) || isHuman(next, otherId) || twoHop.has(otherId) || pairKey(actorId, otherId) in relations)
    ) {
      penalty = amount * 0.25;
    }
    if (penalty > 0) {
      const k = pairKey(actorId, otherId);
      relations[k] = clamp(getRelation(next, actorId, otherId) - penalty, ...RELATION_LIMITS);
    }
  }
  return { ...next, relations };
}

export function vassalsOf(state: GameState, overlordId: string): Country[] {
  return Object.values(state.countries).filter((c) => c.overlordId === overlordId);
}

/** Savaş zafer puanı (0..100): cephe kontrolü + düşman yorgunluğu + kayıp oranı dengesi. */
export function warScoreFor(state: GameState, war: War, actorId: string): number {
  const isAtt = war.attacker === actorId;
  const adv = isAtt ? war.control : -war.control;
  if (adv <= 0) return 0;
  const enemyId = isAtt ? war.defender : war.attacker;
  const enemy = state.countries[enemyId];
  const enemyWe = enemy?.warExhaustion ?? 0;
  const myCas = isAtt ? war.attackerCasualties ?? 0 : war.defenderCasualties ?? 0;
  const enCas = isAtt ? war.defenderCasualties ?? 0 : war.attackerCasualties ?? 0;
  const casBonus = enCas > myCas * 1.15 ? Math.min(8, ((enCas / Math.max(myCas, 1)) - 1) * 3) : 0;
  const weBonus = Math.min(10, enemyWe * 0.12);
  return clamp(Math.round(adv * 0.92 + casBonus + weBonus), 0, 100);
}

export interface PeaceOptionSpec {
  id: PeaceOptionId;
  label: string;
  minScore: number;
  truceDays: number;
  summary: string;
}

export const PEACE_OPTIONS: Record<PeaceOptionId, PeaceOptionSpec> = {
  whitePeace: {
    id: 'whitePeace',
    label: tx('Beyaz Barış'),
    minScore: 0,
    truceDays: 1095,
    summary: tx('Sınırlar korunur, çatışma durur, sezon sonuna kadar ateşkes · tehdit artmaz'),
  },
  reparations: {
    id: 'reparations',
    label: tx('Savaş Tazminatı'),
    minScore: 25,
    truceDays: 1460,
    summary: tx('Rakibin hazinesinin %25’i + 10 gün boyunca ekonomisinin %8’i sana aktarılır'),
  },
  demilitarize: {
    id: 'demilitarize',
    label: tx('Silahsızlandırma'),
    minScore: 40,
    truceDays: 1825,
    summary: tx('Rakibin ağır silahlarının %60’ı tasfiye edilir, 7 gün savaş açamaz ve ağır silah üretemez'),
  },
  vassal: {
    id: 'vassal',
    label: tx('Uydu Devlet Kur'),
    minScore: 65,
    truceDays: 1825,
    summary: tx('Rakip bağımlı müttefikin olur, GSYİH’sinin %5’i gelir aktarır · işgal direnişi yok'),
  },
  annex: {
    id: 'annex',
    label: tx('Tam İlhak'),
    minScore: 95,
    truceDays: 0,
    summary: tx('Ülke tamamen bağlanır · yüksek tehdit puanı, işgal direnişi ve garnizon yükü doğurur'),
  },
};

// Bir adım bir saattir: süreler sezonun içinde biter, yenilen ülke toparlanabilsin
export const REPARATION_DAYS = 240; // on gün
export const DEMILITARIZED_DAYS = 168; // yedi gün

export const PEACE_OPTION_IDS: readonly PeaceOptionId[] = ['whitePeace', 'reparations', 'demilitarize', 'vassal']; // ilhak savaşın sonucu değildir

export interface PeaceOptionEval {
  barred?: boolean; // puan ne olursa olsun kapalı
  option: PeaceOptionId;
  available: boolean;
  score: number;
  required: number;
  threatGain: number;
  reason: string;
}

/** Silahlı ülke ilhak edilemez, uydu olmaz; silahından ancak son kırmızı çizgi aşılınca vazgeçer. */
function nuclearBar(state: GameState, war: War, enemy: string, option: PeaceOptionId): string | null {
  if (!isArmed(state, enemy)) return null;
  if (option === 'annex') return tx('Nükleer güç ilhak edilemez');
  if (option === 'vassal') return tx('Nükleer güç uydu olmaz');
  return option === 'demilitarize' && (war.redLine ?? 0) < RED_LINES.length ? tx('Önce son kırmızı çizgi aşılmalı') : null;
}

const ATTACKER_HOLD = 72; // oyuncuya yeni saldıran ülke üç sezon günü dolmadan
const ATTACKER_TIRED = 0.1; // ya da ordusunun onda birini yitirmeden
const ATTACKER_PUSHED = 15; // ya da cephede bu kadar gerilemeden beyaz barışa razı olmaz
/** Oyuncuya saldıran ülke savaşı ilk saatte bedelsiz bırakmaz: günü, yitirdiği asker ve cephe önceden yazar. Barışa açıksa null. */
export function attackerHold(state: GameState, war: War, player: string, enemy: string): string | null {
  if (war.attacker !== enemy || !isHuman(state, player) || ceasefireCall(state, player, enemy) > 0) return null;
  const lost = war.attackerCasualties ?? 0, share = lost / Math.max(1, lost + (state.countries[enemy]?.troops ?? 0)), left = ATTACKER_HOLD - warDays(state, war);
  if (left <= 0 || share >= ATTACKER_TIRED || -war.control >= ATTACKER_PUSHED + Math.round(25 * siteDamage(state, enemy, 'facility')) - economicStrain(state.countries[enemy])) return null;
  return tx`Yeni saldırdı, hemen vazgeçmez. ${zaman(left)} sonra, ordusunun %${Math.round(ATTACKER_TIRED * 100)} kadarını yitirince (şimdi %${Math.floor(share * 100)}) ya da cephede ${ATTACKER_PUSHED} öne geçersen kabul eder.`;
}
const CALLED_ATTACKER_PEACE = -30; // çağrı saldıranı daha az korur
const CALLED_WHITE_PEACE = -50; // BM ateşkes çağrısı varken rakip bu kadar öndeyken bile beyaz barışa razı olur

export const SURRENDER_FRONT = 50; // ülkenin yarısı işgal altındaysa teslim şartı kendi iradesine bakmadan geçer
/** `offered`: şartı yenilen tarafın kendisi sunuyor. */
export function evaluatePeaceOption(state: GameState, winnerId: string, enemyId: string, option: PeaceOptionId, offered = false): PeaceOptionEval {
  const key = pairKey(winnerId, enemyId);
  const war = state.wars[key];
  const est = estimateWarThreat(state, winnerId, enemyId);
  const threatGain =
    option === 'annex'
      ? est.annexThreat
      : option === 'vassal'
        ? est.vassalThreat
        : option === 'demilitarize'
          ? est.demilitarizeThreat
          : option === 'reparations'
            ? est.reparationsThreat
            : 0;
  if (!war) {
    return { option, available: false, score: 0, required: PEACE_OPTIONS[option].minScore, threatGain, reason: tx('Aktif savaş yok') };
  }
  if (option === 'annex') return { option, available: false, score: 0, required: PEACE_OPTIONS[option].minScore, threatGain, reason: tx('Bir ülke haritadan silinemez') };
  const score = warScoreFor(state, war, winnerId);
  const adv = war.attacker === winnerId ? war.control : -war.control;
  const spec = PEACE_OPTIONS[option];
  if (option === 'whitePeace') {
    const need = ceasefireCall(state, winnerId, enemyId) <= 0 ? -15 : war.attacker === winnerId ? CALLED_ATTACKER_PEACE : CALLED_WHITE_PEACE;
    const anger = Math.round(25 * siteDamage(state, enemyId, 'facility')); // sanayisi vurulan ülke dengedeyken masaya oturmaz
    const strain = economicStrain(state.countries[enemyId]); // çarkları duran ülke öndeyken bile durmayı seçer
    const hold = attackerHold(state, war, winnerId, enemyId);
    if (hold) return { option, available: false, score, required: 0, threatGain: 0, reason: hold };
    const canWhite = adv >= need + anger - strain || warDays(state, war) >= 96;
    return {
      option,
      available: canWhite,
      score,
      required: 0,
      threatGain: 0,
      reason: canWhite ? tx('Kabul edilebilir') : adv >= need ? tx('Sanayisini vurduğun için öfkeli. Cephede öne geç ya da onarılmasını bekle.') : tx('Rakip açık üstünlükte, beyaz barışı reddediyor'),
    };
  }
  const barred = nuclearBar(state, war, enemyId, option);
  if (barred) return { option, available: false, score, required: spec.minScore, threatGain, reason: barred, barred: true };
  if (offered && option !== 'vassal' && adv >= SURRENDER_FRONT) return { option, available: true, score, required: spec.minScore, threatGain, reason: tx('Teslim şartı') };
  const will = willOf(war, willSide(war, enemyId)), gate = WILL_GATE[option];
  if (will > gate) return { option, available: false, score, required: spec.minScore, threatGain, reason: tx`Savaş iradesi ${Math.round(will)}. Bu şart için ${gate} altına inmeli` };
  if (adv >= 99.5) {
    return { option, available: true, score: 100, required: spec.minScore, threatGain, reason: tx('Cephe tamamen çökertildi') };
  }
  const available = score >= spec.minScore;
  return {
    option,
    available,
    score,
    required: spec.minScore,
    threatGain,
    reason: available ? tx('Zafer puanı yeterli') : tx`En az ${spec.minScore} zafer puanı gerekir (mevcut: ${score})`,
  };
}

/** Günlük stratejik ekonomi etkileri: savaş yorgunluğu enflasyonu, işgal direnişi/uyum, tazminat ve uydu gelirleri. */
export function strategicGrowthReasons(state: GameState, id: string, idx?: StrategicIndex): Reason[] {
  const c = state.countries[id];
  if (!c) return [];
  const we = c.warExhaustion ?? 0;
  const occs = idx ? idx.occByOwner.get(id) : occupationsOf(state, id);
  const repShare = idx
    ? (idx.repShareByPayer.get(id) ?? 0)
    : (state.reparations ?? []).reduce((s, r) => (r.payer === id && r.untilDay > state.day ? s + r.share : s), 0);
  const hasOverlord = Boolean(c.overlordId && state.countries[c.overlordId]);
  if (we < 10 && (!occs || occs.length === 0) && repShare <= 0 && !hasOverlord) return [];

  const reasons: Reason[] = [];
  if (we >= 10) {
    reasons.push({ label: tx('Savaş yorgunluğu (ekonomi)'), amount: -(we / 100) * 0.048 });
  }
  if (occs && occs.length > 0) {
    const coverage = garrisonCoverage(state, id, idx ? idx.garrisonNeedByOwner.get(id) : undefined);
    let netOcc = 0;
    for (let i = 0; i < occs.length; i++) {
      const o = occs[i];
      const pol = OCCUPATION_POLICIES[o.policy];
      const weight = Math.min(0.45, o.baseGdp / Math.max(c.gdp, 1));
      const drag = (o.resistance / 100) * 0.045 * (1.35 - 0.5 * coverage);
      const gain = (o.compliance / 100) * 0.024 * pol.yieldMult;
      netOcc += (gain - drag) * weight;
    }
    if (Math.abs(netOcc) > 1e-5) {
      reasons.push({ label: netOcc >= 0 ? tx('İşgal entegrasyonu') : tx('İşgal sabotajı'), amount: clamp(netOcc, -0.055, 0.03) });
    }
  }
  if (repShare > 0) {
    reasons.push({ label: tx('Savaş tazminatı'), amount: -Math.min(0.18, repShare) * 0.25 });
  }
  if (hasOverlord) {
    reasons.push({ label: tx('Uydu haraç yükü'), amount: -0.008 });
  }
  return reasons;
}

/** Günlük stratejik istikrar etkileri: birikimli savaş yorgunluğu ve işgal aşırı yayılması. */
export function strategicStabilityReasons(state: GameState, id: string, idx?: StrategicIndex): Reason[] {
  const c = state.countries[id];
  if (!c) return [];
  const we = c.warExhaustion ?? 0;
  const occs = idx ? idx.occByOwner.get(id) : occupationsOf(state, id);
  if (we < 15 && (!occs || occs.length === 0)) return [];

  const reasons: Reason[] = [];
  if (we >= 15) {
    reasons.push({ label: tx('Ağır savaş yıpranması'), amount: -0.0022 * (we - 10) });
  }
  if (occs && occs.length > 0) {
    const coverage = garrisonCoverage(state, id, idx ? idx.garrisonNeedByOwner.get(id) : undefined);
    let occStab = 0;
    for (let i = 0; i < occs.length; i++) {
      const o = occs[i];
      const pol = OCCUPATION_POLICIES[o.policy];
      occStab += pol.stabilityHit;
      if (o.resistance > 30) {
        occStab -= ((o.resistance - 30) / 100) * (0.018 + (1 - coverage) * 0.03);
      }
    }
    if (occStab < -1e-5) {
      reasons.push({ label: tx('İşgal direnişi'), amount: Math.max(-0.22, occStab) });
    }
  }
  return reasons;
}

/** Destek ödemesi sürer mi: savaş ya da yaptırım sözleşmeyi bitirir. */
export const contractRuns = (state: GameState, r: ArmsContract): boolean => r.untilDay > state.day && !!state.countries[r.payer] && !!state.countries[r.receiver] && !isAtWar(state, r.payer, r.receiver) && !isSanctioning(state, r.payer, r.receiver) && !isSanctioning(state, r.receiver, r.payer);

/** Ülkenin bir günde aldığı ve ödediği tazminat ile uydu haracı; stepReparationsAndTribute ile aynı hesap. */
export function tributeFlow(state: GameState, id: string): { gain: number; loss: number } {
  let { gain, loss } = provinceFlow(state, id);
  for (const r of state.reparations ?? []) {
    if (r.untilDay <= state.day || !state.countries[r.payer] || !state.countries[r.receiver] || recovering(state.countries[r.payer])) continue;
    const daily = (state.countries[r.payer].gdp * r.share) / 365;
    if (r.receiver === id) gain += daily;
    if (r.payer === id) loss += daily;
  }
  for (const r of state.contracts ?? []) {
    if (!contractRuns(state, r) || recovering(state.countries[r.payer])) continue;
    if (r.receiver === id) gain += r.daily;
    if (r.payer === id) loss += r.daily;
  }
  for (const k in state.countries) {
    const c = state.countries[k], ov = c.overlordId;
    if (!ov || !state.countries[ov] || (k !== id && !partOf(state, k, id))) continue;
    const daily = Math.min(c.treasury, (c.gdp * vassalRate(state, c)) / 365);
    if (k === id) loss += daily; else gain += (daily * partOf(state, k, id)) / 100;
  }
  return { gain, loss };
}

/** Günlük tazminat ve uydu haraç transferlerini hazinelere uygular. */
export function stepReparationsAndTribute(state: GameState): GameState {
  const reps = state.reparations;
  const hasReps = Boolean(reps && reps.length > 0);
  const vassals: string[] = [];
  for (const id in state.countries) {
    const ov = state.countries[id].overlordId;
    if (ov && state.countries[ov]) vassals.push(id);
  }
  // Toparlanan ülkenin ödemesi durur, vadesi durduğu kadar uzar
  const wait = <T extends { payer: string; untilDay: number }>(r: T): T => (recovering(state.countries[r.payer]) ? { ...r, untilDay: r.untilDay + 1 } : r);
  const contracts = (state.contracts ?? []).filter((r) => contractRuns(state, r)).map(wait);
  if (contracts.length !== (state.contracts?.length ?? 0) || contracts.some((r, i) => r !== state.contracts![i])) state = { ...state, contracts };
  if (!hasReps && vassals.length === 0 && contracts.length === 0) return state;

  const activeReps = hasReps
    ? reps.filter((r) => r.untilDay > state.day && state.countries[r.payer] && state.countries[r.receiver]).map(wait)
    : [];
  if (activeReps.length === 0 && vassals.length === 0 && contracts.length === 0) {
    return { ...state, reparations: [] };
  }

  const countries = copyTable(state.countries);
  for (let i = 0; i < activeReps.length; i++) {
    const r = activeReps[i];
    const payer = countries[r.payer];
    const receiver = countries[r.receiver];
    if (!payer || !receiver || recovering(payer)) continue;
    const daily = (payer.gdp * r.share) / 365;
    const paid = Math.min(payer.treasury, daily);
    const short = daily - paid;
    countries[r.payer] = { ...payer, treasury: payer.treasury - paid, debt: payer.debt + short };
    countries[r.receiver] = { ...receiver, treasury: receiver.treasury + daily };
  }
  for (const r of contracts) {
    const payer = countries[r.payer], paid = Math.min(payer.treasury, r.daily);
    if (recovering(payer)) continue;
    countries[r.payer] = { ...payer, treasury: payer.treasury - paid, debt: payer.debt + r.daily - paid };
    countries[r.receiver] = { ...countries[r.receiver], treasury: countries[r.receiver].treasury + r.daily };
  }
  for (let i = 0; i < vassals.length; i++) {
    const c = countries[vassals[i]];
    const ovId = c?.overlordId;
    if (!c || !ovId || !countries[ovId]) continue;
    const daily = (c.gdp * vassalRate(state, c)) / 365;
    const paid = Math.min(c.treasury, daily);
    countries[c.id] = { ...c, treasury: c.treasury - paid };
    for (const [id, n] of holders(state, c.id)) if (countries[id]) countries[id] = { ...countries[id], treasury: countries[id].treasury + (paid * n) / 100 };
  }
  return { ...state, countries, reparations: activeReps };
}

/** Günlük savaş yorgunluğu, tehdit sönümü ve işgal direniş/uyum/sabotaj döngüsü. */
export function stepStrategicDynamics(state: GameState): GameState {
  // Hızlı ön-eleme: savaş, işgal, yüksek yorgunluk/tehdit yoksa hemen dön
  const warsByCountry = new Map<string, War[]>();
  for (const k in state.wars) {
    const w = state.wars[k];
    let a = warsByCountry.get(w.attacker);
    if (!a) {
      a = [];
      warsByCountry.set(w.attacker, a);
    }
    a.push(w);
    let d = warsByCountry.get(w.defender);
    if (!d) {
      d = [];
      warsByCountry.set(w.defender, d);
    }
    d.push(w);
  }

  const ownerOccs = new Map<string, OccupiedTerritory[]>();
  const hotOccOwners = new Set<string>();
  let occupations: Record<string, OccupiedTerritory> | null = null;
  const srcOccs = state.occupations;
  if (srcOccs) {
    for (const regId in srcOccs) {
      const o = srcOccs[regId];
      if (!state.countries[o.ownerId]) {
        if (!occupations) occupations = { ...srcOccs };
        delete occupations[regId];
        continue;
      }
      let list = ownerOccs.get(o.ownerId);
      if (!list) {
        list = [];
        ownerOccs.set(o.ownerId, list);
      }
      list.push(o);
      if (o.resistance > 45) hotOccOwners.add(o.ownerId);
    }
  }

  let countries: Record<string, Country> | null = null;
  const logs: { day: number; countryId: string; text: string }[] = [];

  for (const id in state.countries) {
    const c = state.countries[id];
    const myWars = warsByCountry.get(id);
    let we = c.warExhaustion ?? 0;
    let threat = c.threat ?? 0;
    if (!myWars && we === 0 && threat === 0) continue;

    if (myWars && myWars.length > 0) {
      let dailyWe = 0.045 * myWars.length;
      for (let i = 0; i < myWars.length; i++) {
        const w = myWars[i];
        const isAtt = w.attacker === id;
        const stance = isAtt ? w.attackerStance : w.defenderStance;
        if (stance === 'assault') dailyWe += 0.035;
        const bd = w.lastBreakdown;
        if (bd) {
          const loss = isAtt ? bd.attackerLoss : bd.defenderLoss;
          const relLoss = loss / Math.max(c.population * 0.0004, 150);
          const mySup = isAtt ? bd.attackerSupply : bd.defenderSupply;
          const supplyStress = mySup < 0.68 ? (0.68 - mySup) * 0.14 : 0;
          dailyWe += Math.min(0.16, relLoss * 0.05 + supplyStress);
        }
      }
      const regimeMult = c.regime === 'democracy' ? 1.18 : c.regime === 'hybrid' ? 1.05 : 0.92;
      we = clamp(we + dailyWe * regimeMult, 0, 100);
    } else if (we > 0) {
      const recovery = EXHAUSTION_RECOVERY + (c.stability >= 72 ? 0.14 : c.stability >= 55 ? 0.07 : 0);
      we = Math.max(0, we - recovery);
    }

    if (threat > 0 && (!myWars || myWars.length === 0)) {
      const decay = hotOccOwners.has(id) ? THREAT_DECAY_HOT : THREAT_DECAY;
      threat = Math.max(0, threat - decay);
    }

    if (we !== (c.warExhaustion ?? 0) || threat !== (c.threat ?? 0)) {
      if (!countries) countries = copyTable(state.countries);
      countries[id] = { ...c, warExhaustion: we, threat };
    }
  }

  if (ownerOccs.size > 0) {
    if (!countries) countries = copyTable(state.countries);
    if (!occupations) occupations = { ...(srcOccs ?? {}) };
    for (const [ownerId, list] of ownerOccs.entries()) {
      let owner = countries[ownerId];
      if (!owner) continue;
      let totalNeed = 0;
      for (let i = 0; i < list.length; i++) totalNeed += list[i].garrisonNeeded;
      const coverage = totalNeed > 0 ? clamp((owner.troops * 0.7) / totalNeed, 0, 1) : 1;

      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        const pol = OCCUPATION_POLICIES[o.policy];
        const deficit = 1 - coverage;
        const resChange =
          deficit > 0.1
            ? deficit * 0.32 + (owner.stability < 45 ? 0.08 : 0)
            : pol.resistanceDelta * (0.7 + 0.3 * coverage) - (o.compliance / 100) * 0.04;
        const compChange = deficit > 0.25 ? -0.05 : pol.complianceDelta * (1 - (o.resistance / 100) * 0.65);

        const nextRes = clamp(o.resistance + resChange, 0, 100);
        const nextComp = clamp(o.compliance + compChange, 0, 100);
        const nextNeed = computeGarrisonNeeded(o.basePopulation, nextRes, nextComp, o.policy);

        const compGain = Math.max(0, nextComp - o.compliance);
        if (compGain > 0) {
          owner = { ...owner, gdp: owner.gdp + o.baseGdp * 0.55 * (compGain / 100) };
        }

        if (nextRes >= 55 && state.day % 30 === 0) {
          const partisanLoss = Math.min(owner.forces.infantry * 0.03, Math.round(o.garrisonNeeded * (nextRes / 100) * 0.045));
          if (partisanLoss >= 50) {
            const nextForces: Forces = { ...owner.forces, infantry: Math.max(0, owner.forces.infantry - partisanLoss) };
            owner = syncInventory({ ...owner, forces: nextForces, troops: manpowerTotal(nextForces) }, state.customModels);
            if (isHuman(state, ownerId)) {
              logs.push(privateEntry(state, ownerId, tx`${o.originalName} işgal bölgesinde direniş sabotajı: −${num(Math.round(partisanLoss))} piyade (direniş %${Math.round(nextRes)})`));
            }
          }
        }

        if (nextRes >= 90 && state.day % 45 === 0) {
          owner = {
            ...owner,
            stability: clamp(owner.stability - 6, ...LIMITS.stability),
            support: clamp(owner.support - 5, ...LIMITS.support),
          };
          if (isHuman(state, ownerId)) {
            logs.push(privateEntry(state, ownerId, tx`${o.originalName} bölgesinde geniş çaplı ayaklanma! Garnizon yetersiz: istikrar −6, destek −5`));
          }
        }

        occupations[o.regionId] = {
          ...o,
          resistance: nextRes,
          compliance: nextComp,
          garrisonNeeded: nextNeed,
        };
      }
      countries[ownerId] = owner;
    }
  }

  let next = countries || occupations ? { ...state, countries: countries ?? state.countries, occupations: occupations ?? state.occupations } : state;
  if (logs.length > 0) next = appendLog(next, logs);
  return stepReparationsAndTribute(next);
}

/**
 * 15 günlük uluslararası koalisyon, toplu ambargo ve mağdura vekalet silah yardımı motoru.
 * Saldırgan yayılan herhangi bir güce (oyuncu veya YZ) karşı küresel dengeyi kurar.
 */
export function stepCoalitionsAndProxyAid(state: GameState): GameState {
  if (state.day === 0 || state.day % 15 !== 0) return state;

  // Hızlı ön-eleme: yüksek tehditli ülke ve aktif koalisyon yoksa sıfır işlemle dön
  let anyThreat = false;
  for (const id in state.countries) {
    if ((state.countries[id].threat ?? 0) >= 25) {
      anyThreat = true;
      break;
    }
  }
  let hasCoalitions = false;
  if (state.coalitions) {
    for (const _ in state.coalitions) {
      hasCoalitions = true;
      break;
    }
  }
  if (!anyThreat && !hasCoalitions) return state;

  let next = state;
  const coalitions: Record<string, Coalition> = { ...(next.coalitions ?? {}) };
  const allCountries = Object.values(next.countries);
  if (allCountries.length < 3) return next;

  const topPowers = [...allCountries].sort((a, b) => b.gdp - a.gdp).slice(0, 12).map((c) => c.id);
  const topSet = new Set(topPowers);

  for (const target of allCountries) {
    const threat = target.threat ?? 0;
    const existing = coalitions[target.id];

    // Tehdit düştüyse koalisyon dağılır
    if (threat < COALITION_BREAKS) {
      if (existing) {
        delete coalitions[target.id];
        if (isHuman(next, target.id)) {
          next = logForPlayer(next, [target.id], tx('Uluslararası tehdit düştüğü için sana karşı kurulan koalisyon dağıldı'));
        }
      }
      continue;
    }

    // 1) Tehdit ≥ 25 ve aktif savaşta: Büyük güçler saldırganın mağdurlarına acil silah ve mali yardım (Lend-Lease) yollar
    if (threat >= 25) {
      const targetWars = Object.values(next.wars).filter((w) => w.attacker === target.id);
      for (const w of targetWars) {
        const victim = next.countries[w.defender];
        if (!victim) continue;
        const cdKey = `proxy:${target.id}>${victim.id}`;
        if ((next.cooldowns[cdKey] ?? -1) > next.day) continue;

        const sponsorId = topPowers.find(
          (pid) =>
            pid !== target.id &&
            pid !== victim.id &&
            next.countries[pid] &&
            !isHuman(next, pid) && // oyuncunun kasası ve ordusu sorulmadan harcanmaz
            next.countries[pid].overlordId !== target.id &&
            getRelation(next, pid, target.id) < -10 &&
            getRelation(next, pid, victim.id) > -35,
        );
        if (sponsorId) {
          const sponsor = next.countries[sponsorId];
          const stock = (u: 'armor' | 'air' | 'drones', n: number) => Math.min(n, Math.floor(sponsor.forces[u] * 0.2)); // gönderenin kendi deposundan
          const addArmor = stock('armor', Math.max(15, Math.round(25 + threat * 0.6)));
          const addDrones = stock('drones', Math.max(30, Math.round(40 + threat * 1.1)));
          const addAir = threat >= 45 ? stock('air', 8) : 0;
          const cash = Math.min(sponsor.treasury * 0.04, Math.max(2e8, victim.gdp * 0.015));
          const nextForces: Forces = {
            ...victim.forces,
            armor: victim.forces.armor + addArmor,
            drones: victim.forces.drones + addDrones,
            air: victim.forces.air + addAir,
          };
          const updatedVictim = syncInventory(
            {
              ...victim,
              forces: nextForces,
              troops: manpowerTotal(nextForces),
              treasury: victim.treasury + cash,
            },
            next.customModels,
          );
          const sentForces: Forces = { ...sponsor.forces, armor: sponsor.forces.armor - addArmor, drones: sponsor.forces.drones - addDrones, air: sponsor.forces.air - addAir };
          const updatedSponsor = syncInventory({ ...sponsor, forces: sentForces, troops: manpowerTotal(sentForces), treasury: sponsor.treasury - cash }, next.customModels);
          next = {
            ...next,
            countries: { ...next.countries, [sponsorId]: updatedSponsor, [victim.id]: updatedVictim },
            cooldowns: { ...next.cooldowns, [cdKey]: next.day + 90 },
          };
          next = logForPlayer(
            next,
            [target.id, victim.id],
            tx`${sponsor.name}, ${victim.name} ülkesine acil savunma paketi (+${addArmor} zırhlı, +${addDrones} SİHA${addAir > 0 ? tx`, +${addAir} uçak` : ''}) gönderdi`,
          );
        }
      }
    }

    // 2) Tehdit ≥ 50: Komşular ve büyük güçler Savunma Koalisyonu kurar ve ortak yaptırım uygular
    if (threat >= COALITION_FORMS) {
      const neighbors = new Set(next.neighbors[target.id] ?? []);
      const eligible = allCountries
        .filter((c) => {
          // Oyuncu sorulmadan koalisyona yazılmaz (üyelik savaş ve yaptırım doğurur)
          if (c.id === target.id || isHuman(next, c.id) || sameSide(next, c.id, target.id)) return false;
          if ((c.demilitarizedUntil ?? 0) > next.day) return false;
          const isNear = neighbors.has(c.id);
          const isBig = topSet.has(c.id);
          if (!isNear && !isBig) return false;
          const rel = getRelation(next, c.id, target.id);
          return rel < (threat >= 70 ? 5 : -15);
        })
        .sort((a, b) => b.gdp - a.gdp)
        .slice(0, 6)
        .map((c) => c.id);

      if (eligible.length >= 2) {
        const wasFormed = Boolean(existing);
        const members = [...new Set([...(existing?.members.filter((m) => !isHuman(next, m) && next.countries[m]) ?? []), ...eligible])].slice(0, 6);
        coalitions[target.id] = {
          targetId: target.id,
          members,
          formedDay: existing?.formedDay ?? next.day,
          lastInterventionDay: existing?.lastInterventionDay ?? -1000,
        };
        if (!wasFormed && isHuman(next, target.id)) {
          const sampleNames = members
            .slice(0, 3)
            .map((m) => next.countries[m]?.name ?? m)
            .join(', ');
          next = logForPlayer(
            next,
            [target.id],
            tx`Saldırgan büyümen nedeniyle ${sampleNames}${members.length > 3 ? tx` ve ${members.length - 3} ülke` : ''} sana karşı Savunma Koalisyonu kurdu!`,
          );
        }

        // Ortak ekonomik ambargo (en güçlü 3 koalisyon üyesi)
        for (const m of members.slice(0, 3)) {
          next = imposeSanction(next, m, target.id);
        }
      }
    }
  }

  return { ...next, coalitions };
}

/** Koalisyon aktifse belirli bir ülkeye karşı olan koalisyonu döndürür. */
export function coalitionAgainst(state: GameState, targetId: string): Coalition | null {
  const col = state.coalitions?.[targetId];
  if (!col) return null;
  const live = col.members.filter((m) => !isHuman(state, m) && Boolean(state.countries[m])); // eski kayıtlarda oyuncu üye olabilir
  return live.length >= 2 ? { ...col, members: live } : null;
}

/** Ateşkes bitiş gününü (veya 0) döndürür. */
export function truceUntil(state: GameState, a: string, b: string): number {
  return state.truces?.[pairKey(a, b)] ?? 0;
}

/** Barış Masasından seçilen barış seçeneğini uygular (Tam İlhak dahil). */
export function applyPeaceSettlement(
  state: GameState,
  winnerId: string,
  enemyId: string,
  option: PeaceOptionId,
  annexFn: (s: GameState, conqueror: string, victim: string) => GameState,
  endAllyWarsFn: (s: GameState, attacker: string, mainDefender: string) => GameState,
  recallGroupsFn: (s: GameState) => GameState,
  offered = false,
  split?: Spoils & { manager: string },
): { state: GameState; ok: boolean; message: string } {
  const ev = evaluatePeaceOption(state, winnerId, enemyId, option, offered);
  if (!ev.available) return { state, ok: false, message: ev.reason };
  const key = pairKey(winnerId, enemyId);
  const war = state.wars[key];
  const winner = state.countries[winnerId];
  const enemy = state.countries[enemyId];
  if (!war || !winner || !enemy) return { state, ok: false, message: tx('Geçersiz savaş') };

  if (option === 'annex') {
    const annexedState = annexFn(state, winnerId, enemyId);
    return { state: annexedState, ok: true, message: tx`${enemy.name} tamamen ilhak edildi` };
  }

  // Savaşı kapat + ateşkes yaz + denizaşırı konuşlandırmaları temizle
  const wars = { ...state.wars };
  delete wars[key];
  const deployments = { ...state.deployments };
  delete deployments[`${winnerId}>${enemyId}`];
  delete deployments[`${enemyId}>${winnerId}`];
  const truces = { ...(state.truces ?? {}), [key]: state.day + Math.max(PEACE_OPTIONS[option].truceDays, ceasefireCall(state, winnerId, enemyId) > 0 ? MONITORED_TRUCE_DAYS : 0) };

  let next: GameState = { ...state, wars, deployments, truces };
  next = endAllyWarsFn(next, war.attacker, war.defender);
  next = recallGroupsFn(next);

  const curWinner = next.countries[winnerId];
  const curEnemy = next.countries[enemyId];
  if (!curWinner || !curEnemy) return { state: next, ok: true, message: tx('Barış imzalandı') };

  if (option === 'whitePeace') {
    next = adjustRelation(next, winnerId, enemyId, 12);
    next = logForPlayer(next, [winnerId, enemyId], tx`${curEnemy.name} ile beyaz barış imzalandı (sezon sonuna kadar ateşkes)`);
    return { state: next, ok: true, message: tx`${curEnemy.name} ile beyaz barış imzalandı` };
  }

  if (option === 'reparations') {
    const held = state.wars[pairKey(winnerId, enemyId)], kat = held?.aim?.[held.attacker === winnerId ? 'a' : 'd']?.held.includes('facility') ? LOOT_REPARATION : 1; // sanayi bölgesini elinde tutan daha çok alır
    const lump = curEnemy.treasury * 0.25 * kat;
    next = {
      ...next,
      countries: {
        ...next.countries,
        [winnerId]: { ...curWinner, treasury: curWinner.treasury + lump },
        [enemyId]: { ...curEnemy, treasury: curEnemy.treasury - lump },
      },
      reparations: [
        ...(next.reparations ?? []),
        {
          id: `rep:${winnerId}:${enemyId}:${next.day}`,
          payer: enemyId,
          receiver: winnerId,
          share: 0.08 * kat,
          untilDay: next.day + REPARATION_DAYS,
        },
      ],
    };
    next = addThreat(next, winnerId, ev.threatGain, true);
    next = logForPlayer(
      next,
      [winnerId, enemyId],
      tx`${curEnemy.name} savaş tazminatını kabul etti (10 gün boyunca ekonomisinin %8’i + acil nakit)`,
    );
    return { state: next, ok: true, message: tx`${curEnemy.name} savaş tazminatı ödeyecek` };
  }

  if (option === 'demilitarize') {
    const reducedForces: Forces = {
      infantry: Math.floor(curEnemy.forces.infantry * 0.6),
      armor: Math.floor(curEnemy.forces.armor * 0.4),
      air: Math.floor(curEnemy.forces.air * 0.4),
      navy: Math.floor(curEnemy.forces.navy * 0.5),
      drones: Math.floor(curEnemy.forces.drones * 0.35),
    };
    const updatedEnemy = syncInventory(
      {
        ...curEnemy,
        forces: reducedForces,
        troops: manpowerTotal(reducedForces),
        demilitarizedUntil: next.day + DEMILITARIZED_DAYS,
      },
      next.customModels,
    );
    next = {
      ...next,
      countries: { ...next.countries, [enemyId]: updatedEnemy },
      ...(next.nuclear ? { nuclear: disarmed(next.nuclear, enemyId) } : {}),
    };
    next = addThreat(next, winnerId, ev.threatGain, true);
    next = logForPlayer(
      next,
      [winnerId, enemyId],
      tx`${curEnemy.name} silahsızlandırma antlaşmasını imzaladı (ağır silahların çoğu gitti, 7 gün kısıt)`,
    );
    return { state: next, ok: true, message: tx`${curEnemy.name} silahsızlandırıldı` };
  }

  // option === 'vassal'. Birlikte kazanıldıysa ülke paylaşılır; dünyanın tepkisi de paylara bölünür
  if (split) for (const id of Object.keys(split.shares).sort()) next = addThreat(next, id, Math.round((ev.threatGain * split.shares[id]) / 100), true);
  if (split?.mode === 'zones') {
    next = logForPlayer(next, [...Object.keys(split.shares).sort(), enemyId], tx`${curEnemy.name} bölgelere ayrıldı: her ortak kendi bölgesini yönetir`);
    return { state: next, ok: true, message: tx`${curEnemy.name} bölgelere ayrıldı` };
  }
  const up = split?.manager ?? winnerId;
  const [a, b] = up < enemyId ? [up, enemyId] : [enemyId, up];
  const treaties = {
    ...next.treaties,
    [treatyKey('alliance', a, b)]: { type: 'alliance' as const, a, b, since: next.day },
    [treatyKey('trade', a, b)]: { type: 'trade' as const, a, b, since: next.day },
  };
  next = {
    ...next,
    treaties,
    countries: {
      ...next.countries,
      [enemyId]: { ...next.countries[enemyId], overlordId: up, threat: Math.min(curEnemy.threat ?? 0, 10) },
    },
  };
  next = adjustRelation(next, up, enemyId, 45);
  if (split) {
    next = logForPlayer(next, [...Object.keys(split.shares).sort(), enemyId], tx`${curEnemy.name} ortak yönetime geçti: haracı ve gideri paylara bölünür`);
    return { state: next, ok: true, message: tx`${curEnemy.name} ortak yönetime geçti` };
  }
  next = addThreat(next, winnerId, ev.threatGain, true);
  next = logForPlayer(
    next,
    [winnerId, enemyId],
    tx`${curEnemy.name} uydu devletin oldu: üretiminin %5’ini aktarır ve ittifakına bağlandı`,
  );
  return { state: next, ok: true, message: tx`${curEnemy.name} uydu devlet kuruldu` };
}
