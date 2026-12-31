import { hasResource, isEnergyExporter } from '../identity';
import { clamp, type GameState, type Reason, type TreatyType } from '../types';
import { customsUnemploymentPressure, geopoliticalGrowthPenalties } from './geopolitics';
import { pairKey, RELATION_LIMITS } from './relations';
import { tx } from '../../i18n';

const TRADE_GROWTH_PER_WORLD_SHARE = 0.06; // ortakların dünya GSYİH payı × 0,06
const MAX_TRADE_GROWTH = 0.015;
export const MAX_TRADE_PARTNERS = 10;
const SANCTION_IMPACT = 0.1; // yaptırım uygulayanların dünya GSYİH payı başına büyüme kaybı; asıl zarar kesilen mallardan doğar
const MAX_SANCTION_LOSS = 0.015;
export const SANCTION_LOSS_LABEL = tx('Maruz kalınan yaptırımlar');
const INDUSTRY_TRADE_MULT = 1.5; // sanayi ülkesi ticaretten daha çok kazanır
const ENERGY_SANCTION_MULT = 1.5; // enerji ithalatçısına enerji ihracatçısının yaptırımı daha çok acıtır
const DRIFT_RATE = 0.01;
const DRIFT_EPSILON = 0.01;

const TARGETS: Record<TreatyType | 'sanction' | 'war' | 'guarantee' | 'bloc', number> = {
  trade: 20,
  customsUnion: 25,
  energyPact: 18,
  investment: 15,
  creditLine: 12,
  nonAggression: 15,
  alliance: 30,
  militaryAccess: 10,
  militaryBase: 22,
  intelSharing: 16,
  researchPact: 18,
  sanction: -40,
  war: -50,
  guarantee: 15,
  bloc: 18,
};

export interface DiplomacyIndex {
  tradeCount: Record<string, number>;
  tradePartners: Record<string, string[]>;
  countsByType: Partial<Record<TreatyType, Record<string, number>>>;
  partnersByType: Partial<Record<TreatyType, Record<string, string[]>>>;
  sanctionedBy: Record<string, string[]>;
  sanctionsImposed: Record<string, number>;
}

interface TreatySubIndex {
  tradeCount: Record<string, number>;
  tradePartners: Record<string, string[]>;
  countsByType: Partial<Record<TreatyType, Record<string, number>>>;
  partnersByType: Partial<Record<TreatyType, Record<string, string[]>>>;
}

interface SanctionSubIndex {
  sanctionedBy: Record<string, string[]>;
  sanctionsImposed: Record<string, number>;
}

// Durum değişmez (immutable) olduğu için, anlaşma ve yaptırım indeksleri ayrı WeakMap'lerde tutulur.
const treatySubCache = new WeakMap<object, TreatySubIndex>();
const sanctionSubCache = new WeakMap<object, SanctionSubIndex>();
const indexCache = new WeakMap<object, WeakMap<object, DiplomacyIndex>>();

function getTreatySubIndex(treaties: GameState['treaties']): TreatySubIndex {
  let sub = treatySubCache.get(treaties);
  if (sub) return sub;
  sub = { tradeCount: {}, tradePartners: {}, countsByType: {}, partnersByType: {} };
  for (const k in treaties) {
    const t = treaties[k];
    const cMap = (sub.countsByType[t.type] ??= {});
    cMap[t.a] = (cMap[t.a] ?? 0) + 1;
    cMap[t.b] = (cMap[t.b] ?? 0) + 1;
    const pMap = (sub.partnersByType[t.type] ??= {});
    (pMap[t.a] ??= []).push(t.b);
    (pMap[t.b] ??= []).push(t.a);
    if (t.type === 'trade') {
      sub.tradeCount = cMap;
      sub.tradePartners = pMap;
    }
  }
  treatySubCache.set(treaties, sub);
  return sub;
}

function getSanctionSubIndex(sanctions: GameState['sanctions']): SanctionSubIndex {
  let sub = sanctionSubCache.get(sanctions);
  if (sub) return sub;
  sub = { sanctionedBy: {}, sanctionsImposed: {} };
  for (const k in sanctions) {
    const s = sanctions[k];
    (sub.sanctionedBy[s.target] ??= []).push(s.by);
    sub.sanctionsImposed[s.by] = (sub.sanctionsImposed[s.by] ?? 0) + 1;
  }
  sanctionSubCache.set(sanctions, sub);
  return sub;
}

/** Tek bir yeni anlaşma eklendiğinde önbellekteki anlaşma indeksini O(1)'de yeni nesneye taşır (mutasyonsuz). */
export function propagateTreatyIndexAdd(
  prevTreaties: GameState['treaties'],
  nextTreaties: GameState['treaties'],
  t: { type: TreatyType; a: string; b: string },
): void {
  const prev = treatySubCache.get(prevTreaties);
  if (!prev) return;
  const cMap = { ...(prev.countsByType[t.type] ?? {}) };
  cMap[t.a] = (cMap[t.a] ?? 0) + 1;
  cMap[t.b] = (cMap[t.b] ?? 0) + 1;

  const prevPMap = prev.partnersByType[t.type];
  const pMap = { ...(prevPMap ?? {}) };
  const prevA = pMap[t.a];
  const prevB = pMap[t.b];
  pMap[t.a] = prevA ? [...prevA, t.b] : [t.b];
  pMap[t.b] = prevB ? [...prevB, t.a] : [t.a];

  treatySubCache.set(nextTreaties, {
    tradeCount: t.type === 'trade' ? cMap : prev.tradeCount,
    tradePartners: t.type === 'trade' ? pMap : prev.tradePartners,
    countsByType: { ...prev.countsByType, [t.type]: cMap },
    partnersByType: { ...prev.partnersByType, [t.type]: pMap },
  });
}

export function buildDiplomacyIndex(state: GameState): DiplomacyIndex {
  let byTreaties = indexCache.get(state.treaties);
  if (!byTreaties) {
    byTreaties = new WeakMap<object, DiplomacyIndex>();
    indexCache.set(state.treaties, byTreaties);
  }
  const cached = byTreaties.get(state.sanctions);
  if (cached) return cached;

  const tSub = getTreatySubIndex(state.treaties);
  const sSub = getSanctionSubIndex(state.sanctions);
  const index: DiplomacyIndex = {
    tradeCount: tSub.tradeCount,
    tradePartners: tSub.tradePartners,
    countsByType: tSub.countsByType,
    partnersByType: tSub.partnersByType,
    sanctionedBy: sSub.sanctionedBy,
    sanctionsImposed: sSub.sanctionsImposed,
  };
  byTreaties.set(state.sanctions, index);
  return index;
}

const allyCache = new WeakMap<object, Record<string, string[]>>();

/** Ülke → müttefikleri (anlaşmalar nesnesi değişmedikçe önbellekten). */
export function alliesIndex(state: GameState): Record<string, string[]> {
  const cached = allyCache.get(state.treaties);
  if (cached) return cached;
  const allies: Record<string, string[]> = {};
  for (const t of Object.values(state.treaties)) {
    if (t.type !== 'alliance') continue;
    (allies[t.a] ??= []).push(t.b);
    (allies[t.b] ??= []).push(t.a);
  }
  allyCache.set(state.treaties, allies);
  return allies;
}

const partnerCache = new WeakMap<object, Map<string, Set<string>>>();

/** Ülke → türü ne olursa olsun en az bir anlaşması olan ortakları (önbellekli). */
export function partnersIndex(state: GameState): ReadonlyMap<string, ReadonlySet<string>> {
  const cached = partnerCache.get(state.treaties);
  if (cached) return cached;
  const partners = new Map<string, Set<string>>();
  const add = (id: string, other: string) => {
    const set = partners.get(id);
    if (set) set.add(other);
    else partners.set(id, new Set([other]));
  };
  for (const key in state.treaties) {
    const { a, b } = state.treaties[key];
    add(a, b);
    add(b, a);
  }
  partnerCache.set(state.treaties, partners);
  return partners;
}

const ZERO_FISCAL = Object.freeze({ taxBonus: 0, interestCut: 0, unemploymentPressure: 0 });

/** Ülkenin ekonomik/bütçe diplomatik çarpanları (vergi verimliliği, kredi faiz indirimi ve gümrük sanayi baskısı). */
export function diplomaticFiscalMods(
  state: GameState,
  countryId: string,
  index = buildDiplomacyIndex(state),
): { taxBonus: number; interestCut: number; unemploymentPressure: number } {
  const customs = index.partnersByType.customsUnion?.[countryId];
  const credits = index.partnersByType.creditLine?.[countryId];
  if (!customs && !credits) return ZERO_FISCAL;
  let taxBonus = 0;
  let interestCut = 0;
  let unemploymentPressure = 0;

  if (customs && customs.length > 0) {
    taxBonus = Math.min(0.15, customs.length * 0.055);
    unemploymentPressure = customsUnemploymentPressure(state, countryId, index);
  }
  if (credits && credits.length > 0) {
    const me = state.countries[countryId];
    if (me) {
      let cuts = 0;
      for (let i = 0; i < credits.length; i++) {
        const other = state.countries[credits[i]];
        if (!other) continue;
        // Daha büyük veya düşük borçlu ortaktan gelen kredi hattı faiz yükünü indirir
        const weight = other.gdp >= me.gdp ? 0.005 : 0.0025;
        cuts += weight;
      }
      interestCut = Math.min(0.012, cuts);
    }
  }
  return { taxBonus, interestCut, unemploymentPressure };
}

/** Enerji anlaşması bulunan enerji ithalatçısının şok koruma katsayısı (0..0.55). */
export function energyPactShield(state: GameState, countryId: string, index = buildDiplomacyIndex(state)): number {
  const partners = index.partnersByType.energyPact?.[countryId];
  if (!partners || partners.length === 0) return 0;
  const me = state.countries[countryId];
  if (!me || isEnergyExporter(me)) return 0;
  let exporters = 0;
  for (let i = 0; i < partners.length; i++) {
    const p = state.countries[partners[i]];
    if (p && isEnergyExporter(p)) exporters++;
  }
  if (exporters === 0) return 0;
  return Math.min(0.55, 0.35 + (exporters - 1) * 0.1);
}

interface BlocLookup {
  econByMember: Record<string, { kind: 'economic' | 'strategic'; members: string[] }[]>;
  defenseMembers: Set<string>;
  researchBonusByMember: Record<string, number>;
}

const blocLookupCache = new WeakMap<object, BlocLookup>();

let gdpRows: { countries: GameState['countries']; byMembers: Map<string[], number[]> } | null = null;

/** Blok üyelerinin GSYİH'leri: aynı gün her üye için yeniden okunmasın diye son günün satırları elde tutulur. */
function memberGdps(countries: GameState['countries'], members: string[]): number[] {
  if (gdpRows?.countries !== countries) gdpRows = { countries, byMembers: new Map() };
  let row = gdpRows.byMembers.get(members);
  if (!row) gdpRows.byMembers.set(members, (row = members.map((m) => countries[m]?.gdp ?? 0)));
  return row;
}

function getBlocLookup(blocs: GameState['blocs']): BlocLookup | null {
  if (!blocs) return null;
  let lookup = blocLookupCache.get(blocs);
  if (lookup) return lookup;
  const econByMember: BlocLookup['econByMember'] = {};
  const defenseMembers = new Set<string>();
  const researchBonusByMember: Record<string, number> = {};
  for (const id in blocs) {
    const b = blocs[id];
    const m = b.members;
    if (b.kind === 'defense') {
      for (let i = 0; i < m.length; i++) defenseMembers.add(m[i]);
    } else {
      const entry = { kind: b.kind, members: m };
      const rBonus = b.kind === 'strategic' ? 0.08 : 0.04;
      for (let i = 0; i < m.length; i++) {
        const cid = m[i];
        (econByMember[cid] ??= []).push(entry);
        researchBonusByMember[cid] = (researchBonusByMember[cid] ?? 0) + rBonus;
      }
    }
  }
  lookup = { econByMember, defenseMembers, researchBonusByMember };
  blocLookupCache.set(blocs, lookup);
  return lookup;
}

/** Diplomasiden gelen Ar-Ge hız bonusu (0..0.38): Ar-Ge ortaklıkları + stratejik/ekonomik bloklar. */
export function diplomaticResearchBonus(state: GameState, countryId: string, index = buildDiplomacyIndex(state)): number {
  const me = state.countries[countryId];
  if (!me) return 0;
  let bonus = 0;
  const partners = index.partnersByType.researchPact?.[countryId];
  if (partners && partners.length > 0) {
    for (let i = 0; i < partners.length; i++) {
      const p = state.countries[partners[i]];
      if (!p) continue;
      let step = 0.12;
      if (p.techs.length > me.techs.length) step += 0.05; // yakalama bonusu
      if (hasResource(p, 'tech')) step += 0.03;
      bonus += step;
    }
  }
  const bLookup = getBlocLookup(state.blocs);
  if (bLookup) bonus += bLookup.researchBonusByMember[countryId] ?? 0;
  return Math.min(0.38, bonus);
}

/** İstihbarat paylaşımı ve savunma bloğu kaynaklı komuta/keşif kalite bonusu (0..0.16). */
export function diplomaticIntelBonus(state: GameState, countryId: string, index = buildDiplomacyIndex(state)): number {
  let bonus = 0;
  const partners = index.partnersByType.intelSharing?.[countryId];
  if (partners && partners.length > 0) {
    bonus += Math.min(0.12, partners.length * 0.05);
  }
  if (getBlocLookup(state.blocs)?.defenseMembers.has(countryId)) bonus += 0.04;
  return Math.min(0.16, bonus);
}

/** Askeri üs, askeri geçiş ve savunma bloğu kaynaklı cephe lojistiği bonusu (0..0.18). */
export function diplomaticSupplyBonus(state: GameState, countryId: string, index = buildDiplomacyIndex(state)): number {
  let bonus = 0;
  const bases = index.partnersByType.militaryBase?.[countryId];
  if (bases && bases.length > 0) bonus += Math.min(0.1, bases.length * 0.05);
  const access = index.partnersByType.militaryAccess?.[countryId];
  if (access && access.length > 0) bonus += Math.min(0.06, access.length * 0.03);
  if (getBlocLookup(state.blocs)?.defenseMembers.has(countryId)) bonus += 0.04;
  return Math.min(0.18, bonus);
}

/** Diplomasiden gelen yıllık büyüme oranı nedenleri (stepEconomy'ye verilir). */
export function diplomaticGrowth(state: GameState, countryId: string, worldGdp: number, index = buildDiplomacyIndex(state)): Reason[] {
  const partners = index.tradePartners[countryId];
  const customs = index.partnersByType.customsUnion?.[countryId];
  const energy = index.partnersByType.energyPact?.[countryId];
  const invest = index.partnersByType.investment?.[countryId];
  const credit = index.partnersByType.creditLine?.[countryId];
  const sanctioners = index.sanctionedBy[countryId];

  let blocEconomicBonus = 0;
  const memberBlocs = worldGdp > 0 ? getBlocLookup(state.blocs)?.econByMember[countryId] : undefined;
  if (memberBlocs) {
    for (let j = 0; j < memberBlocs.length; j++) {
      const b = memberBlocs[j];
      const gdps = memberGdps(state.countries, b.members);
      let blocGdp = 0;
      for (let i = 0; i < gdps.length; i++) if (b.members[i] !== countryId) blocGdp += gdps[i];
      const share = blocGdp / worldGdp;
      const mult = b.kind === 'economic' ? 0.03 : 0.015;
      blocEconomicBonus += Math.min(b.kind === 'economic' ? 0.008 : 0.004, share * mult);
    }
  }

  const geoPenalties = geopoliticalGrowthPenalties(state, countryId);
  if (!partners && !customs && !energy && !invest && !credit && !sanctioners && blocEconomicBonus === 0 && geoPenalties.length === 0) {
    return [];
  }

  const reasons: Reason[] = [];
  const me = state.countries[countryId];

  if (partners && partners.length > 0 && worldGdp > 0) {
    let shareSum = 0;
    for (let i = 0; i < partners.length; i++) shareSum += state.countries[partners[i]]?.gdp ?? 0;
    const share = shareSum / worldGdp;
    const mult = me && hasResource(me, 'industry') ? INDUSTRY_TRADE_MULT : 1;
    reasons.push({ label: tx('Ticaret anlaşmaları'), amount: mult * Math.min(MAX_TRADE_GROWTH, TRADE_GROWTH_PER_WORLD_SHARE * share) });
  }

  if (customs && customs.length > 0 && worldGdp > 0) {
    let shareSum = 0;
    for (let i = 0; i < customs.length; i++) shareSum += state.countries[customs[i]]?.gdp ?? 0;
    const share = shareSum / worldGdp;
    const sectorMult = me && (hasResource(me, 'industry') || hasResource(me, 'agriculture')) ? 1.25 : 1;
    reasons.push({ label: tx('Gümrük birliği'), amount: Math.min(0.014, (0.0025 * customs.length + share * 0.04) * sectorMult) });
  }

  if (energy && energy.length > 0 && me) {
    let bonus = 0;
    const meExp = isEnergyExporter(me);
    for (let i = 0; i < energy.length; i++) {
      const p = state.countries[energy[i]];
      if (!p) continue;
      if (meExp && !isEnergyExporter(p)) bonus += 0.0035;
      else if (!meExp && isEnergyExporter(p)) bonus += 0.0025;
      else bonus += 0.0012;
    }
    if (bonus > 0) reasons.push({ label: tx('Enerji anlaşmaları'), amount: Math.min(0.01, bonus) });
  }

  if (invest && invest.length > 0 && me) {
    let bonus = 0;
    for (let i = 0; i < invest.length; i++) {
      const p = state.countries[invest[i]];
      if (!p) continue;
      const synergy = hasResource(me, 'industry') || hasResource(me, 'tech') || hasResource(p, 'industry') || hasResource(p, 'tech') ? 1.3 : 1;
      bonus += 0.0022 * synergy;
    }
    if (bonus > 0) reasons.push({ label: tx('Ortak yatırımlar'), amount: Math.min(0.011, bonus) });
  }

  if (credit && credit.length > 0 && me) {
    let creditorGain = 0;
    for (let i = 0; i < credit.length; i++) {
      const p = state.countries[credit[i]];
      if (p && me.gdp > p.gdp) creditorGain += 0.0015;
    }
    if (creditorGain > 0) reasons.push({ label: tx('Kredi hattı getirisi'), amount: Math.min(0.0045, creditorGain) });
  }

  if (blocEconomicBonus > 0) {
    reasons.push({ label: tx('Bölgesel ekonomik blok'), amount: Math.min(0.01, blocEconomicBonus) });
  }

  if (sanctioners && sanctioners.length > 0 && worldGdp > 0) {
    let shareSum = 0;
    let energyHit = false;
    const checkEnergy = Boolean(me && !isEnergyExporter(me));
    for (let i = 0; i < sanctioners.length; i++) {
      const sc = state.countries[sanctioners[i]];
      if (!sc) continue;
      shareSum += sc.gdp;
      if (checkEnergy && !energyHit && isEnergyExporter(sc)) energyHit = true;
    }
    const share = shareSum / worldGdp;
    const mult = energyHit ? ENERGY_SANCTION_MULT : 1;
    reasons.push({ label: SANCTION_LOSS_LABEL, amount: -mult * Math.min(MAX_SANCTION_LOSS, SANCTION_IMPACT * share) });
  }

  for (let i = 0; i < geoPenalties.length; i++) reasons.push(geoPenalties[i]);
  return reasons;
}

/** İlişkileri hedeflerine doğru kaydırır; `days` gün tek seferde (günlük %1'in bileşiği). */
export function driftRelations(state: GameState, days = 1): GameState {
  const rate = 1 - (1 - DRIFT_RATE) ** days;
  const targets = new Map<string, number>();
  for (const t of Object.values(state.treaties)) {
    const key = pairKey(t.a, t.b);
    targets.set(key, (targets.get(key) ?? 0) + TARGETS[t.type]);
  }
  if (state.guarantees) {
    for (const g of Object.values(state.guarantees)) {
      const key = pairKey(g.guarantor, g.target);
      targets.set(key, (targets.get(key) ?? 0) + TARGETS.guarantee);
    }
  }
  // Aktif elçiler hedef ilişkiyi +45'e (geliştirme) veya -35'e (yıpratma) çeker
  const envoyDelta = new Map<string, number>();
  if (state.envoys && state.envoys.length > 0) {
    for (let i = 0; i < state.envoys.length; i++) {
      const ev = state.envoys[i];
      if (!state.countries[ev.from] || !state.countries[ev.to]) continue;
      const key = pairKey(ev.from, ev.to);
      const step = (ev.mission === 'improve' ? 0.35 : -0.3) * days;
      envoyDelta.set(key, (envoyDelta.get(key) ?? 0) + step);
    }
  }
  const sanctionedPairs = new Set(Object.values(state.sanctions).map((s) => pairKey(s.by, s.target)));
  for (const key of sanctionedPairs) targets.set(key, (targets.get(key) ?? 0) + TARGETS.sanction);
  for (const w of Object.values(state.wars)) {
    const key = pairKey(w.attacker, w.defender);
    targets.set(key, (targets.get(key) ?? 0) + TARGETS.war);
  }

  const relations: Record<string, number> = {};
  const drift = (key: string, stored: number | undefined) => {
    const base = key in state.history ? state.history[key] : 0;
    const value = stored ?? base;
    const extra = targets.get(key) ?? 0;
    const envoyShift = envoyDelta.get(key) ?? 0;
    const next = clamp(value + rate * (base + extra - value) + envoyShift, ...RELATION_LIMITS);
    if (extra === 0 && envoyShift === 0 && Math.abs(next - base) < DRIFT_EPSILON) return; // tarihsel değere döndü: kayda gerek yok
    relations[key] = next;
  };
  for (const key in state.relations) drift(key, state.relations[key]);
  for (const key of targets.keys()) if (!(key in state.relations)) drift(key, undefined);
  for (const key of envoyDelta.keys()) if (!(key in state.relations) && !targets.has(key)) drift(key, undefined);
  return { ...state, relations };
}
