// Ulusal tesis inşası ve bakım motoru (Supreme Ruler Ultimate dinamikleri).
import { PLANT_ENERGY, PLANT_GDP, plantsOf } from '../course';
import { hasResource } from '../identity';
import { clamp, type Country, type CountryFacilities, type FacilitiesState, type FacilityBuild, type FacilityId, type GameState, type GoodId, type MissileTargetKind } from '../types';
import { tx } from '../../i18n';

export const FACILITY_IDS: readonly FacilityId[] = [
  'energyPlant',
  'agriComplex',
  'heavyIndustry',
  'chipFab',
  'armsFactory',
  'supplyDepot',
  'missileSilo',
];

export interface FacilitySpec {
  id: FacilityId;
  label: string;
  short: string;
  summary: string;
  good?: GoodId;
  baseCostRatio: number; // başlangıç GSYİH tabanına göre bedel
  buildDays: number;
  maxCount: number;
  upkeepRatio: number; // günlük bakım / GSYİH oranı
  inflationHeat: number; // inşaat sırasında enflasyon baskısı
}

export const FACILITIES: Record<FacilityId, FacilitySpec> = {
  energyPlant: {
    id: 'energyPlant',
    label: tx('Enerji Santrali'),
    short: tx('Enerji'),
    summary: tx('Her gün hazineye gelir getirir, yakıt üretimini ve yerli enerjiyi artırır.'),
    good: 'energy',
    baseCostRatio: 0.0042,
    buildDays: 42,
    maxCount: 12,
    upkeepRatio: 0.000018,
    inflationHeat: 0.35,
  },
  agriComplex: {
    id: 'agriComplex',
    label: tx('Tarım Kompleksi'),
    short: tx('Tarım'),
    summary: tx('İstikrarı sezon sonuna kadar yükseltir, gıda üretimini büyütür.'),
    good: 'food',
    baseCostRatio: 0.0032,
    buildDays: 34,
    maxCount: 12,
    upkeepRatio: 0.000012,
    inflationHeat: 0.2,
  },
  heavyIndustry: {
    id: 'heavyIndustry',
    label: tx('Ağır Sanayi Fabrikası'),
    short: tx('Sanayi'),
    summary: tx('Açıldığı gün ekonomiyi büyütür, cephane üretimini artırır.'),
    good: 'industry',
    baseCostRatio: 0.005,
    buildDays: 50,
    maxCount: 12,
    upkeepRatio: 0.000022,
    inflationHeat: 0.45,
  },
  chipFab: {
    id: 'chipFab',
    label: tx('Yarı İletken Tesisi'),
    short: tx('Çip'),
    summary: tx('Araştırmayı hızlandırır, çipte dışa bağımlılığı azaltır.'),
    good: 'chips',
    baseCostRatio: 0.0058,
    buildDays: 56,
    maxCount: 10,
    upkeepRatio: 0.000024,
    inflationHeat: 0.4,
  },
  armsFactory: {
    id: 'armsFactory',
    label: tx('Askerî Üretim Tesisi'),
    short: tx('Mühimmat'),
    summary: tx('Birlikleri ucuzlatır ve hızlandırır, cephane üretimini artırır.'),
    baseCostRatio: 0.0046,
    buildDays: 45,
    maxCount: 12,
    upkeepRatio: 0.000025,
    inflationHeat: 0.42,
  },
  supplyDepot: {
    id: 'supplyDepot',
    label: tx('İkmal Deposu'),
    short: tx('İkmal'),
    summary: tx('Cephede ikmali güçlendirir, cephane ve yakıt deposunu büyütür.'),
    baseCostRatio: 0.0036,
    buildDays: 32,
    maxCount: 10,
    upkeepRatio: 0.000016,
    inflationHeat: 0.22,
  },
  missileSilo: {
    id: 'missileSilo',
    label: tx('Füze Silosu ve Hava Savunma'),
    short: tx('Füze'),
    summary: tx('Stratejik füze üretir ve düşman füzelerine karşı savunma kalkanı sağlar.'),
    baseCostRatio: 0.0055,
    buildDays: 52,
    maxCount: 8,
    upkeepRatio: 0.000028,
    inflationHeat: 0.48,
  },
};

export const MAX_CONCURRENT_BUILDS = 2;

export function initialCountryFacilities(c: Country): CountryFacilities {
  const scale = clamp(c.gdp / 3e11, 0.25, 2.2);
  const base = Math.max(1, Math.round(scale * 1.4));
  const counts: Record<FacilityId, number> = {
    energyPlant: clamp(base + (hasResource(c, 'oil') || hasResource(c, 'gas') ? 2 : 0), 1, 8),
    agriComplex: clamp(base + (hasResource(c, 'agriculture') ? 2 : 0), 1, 8),
    heavyIndustry: clamp(base + (hasResource(c, 'industry') ? 2 : 0), 1, 8),
    chipFab: clamp(Math.max(1, Math.floor(base * 0.7)) + (hasResource(c, 'tech') ? 2 : 0), 0, 6),
    armsFactory: clamp(Math.max(1, Math.round(c.troops / 260_000)), 1, 6),
    supplyDepot: clamp(Math.max(1, Math.round(scale * 1.2)), 1, 6),
    missileSilo: clamp(c.gdp >= 2.2e11 ? 1 : 0, 0, 4),
  };
  return { counts, start: { ...counts }, building: [], inflationHeat: 0 };
}

export function createFacilities(state: GameState): FacilitiesState {
  const byCountry: Record<string, CountryFacilities> = {};
  for (const id in state.countries) {
    byCountry[id] = initialCountryFacilities(state.countries[id]);
  }
  return { byCountry };
}

export function ensureFacilities(state: GameState): GameState {
  if (state.facilities) {
    let missing = false;
    for (const id in state.countries) {
      if (!state.facilities.byCountry[id]) {
        missing = true;
        break;
      }
    }
    if (!missing) return state;
    const byCountry = { ...state.facilities.byCountry };
    for (const id in state.countries) {
      if (!byCountry[id]) byCountry[id] = initialCountryFacilities(state.countries[id]);
    }
    return { ...state, facilities: { byCountry } };
  }
  return { ...state, facilities: createFacilities(state) };
}

export function countryFacilities(state: GameState, countryId: string): CountryFacilities {
  const existing = state.facilities?.byCountry[countryId];
  if (existing) return existing;
  const c = state.countries[countryId];
  return c
    ? initialCountryFacilities(c)
    : {
        counts: { energyPlant: 1, agriComplex: 1, heavyIndustry: 1, chipFab: 0, armsFactory: 1, supplyDepot: 1, missileSilo: 0 },
        building: [],
        inflationHeat: 0,
      };
}

export function facilityCost(state: GameState, countryId: string, type: FacilityId): number {
  const c = state.countries[countryId];
  if (!c) return 0;
  const spec = FACILITIES[type];
  const cf = countryFacilities(state, countryId);
  const owned = (cf.counts[type] ?? 0) + cf.building.filter((b) => b.type === type).length;
  // Her yeni tesis hafif ölçek maliyeti ekler
  const scaleMult = 1 + owned * 0.14;
  return Math.round(costBase(c) * spec.baseCostRatio * scaleMult);
}

export function canBuildFacility(state: GameState, countryId: string, type: FacilityId): string | null {
  const c = state.countries[countryId];
  if (!c) return tx('Ülke bulunamadı');
  const spec = FACILITIES[type];
  const cf = countryFacilities(state, countryId);
  const pendingSame = cf.building.filter((b) => b.type === type).length;
  if (cf.counts[type] + pendingSame >= spec.maxCount) return tx('Azami tesis sayısına ulaşıldı');
  if (cf.building.length >= MAX_CONCURRENT_BUILDS) return tx('Aynı anda en çok 2 inşaat sürebilir');
  const cost = facilityCost(state, countryId, type);
  if (c.treasury < cost) return tx('Hazine yetersiz');
  return null;
}

export function startFacilityBuild(state: GameState, countryId: string, type: FacilityId): GameState {
  const withFac = ensureFacilities(state);
  if (canBuildFacility(withFac, countryId, type)) return state;
  const c = withFac.countries[countryId];
  const spec = FACILITIES[type];
  const cf = countryFacilities(withFac, countryId);
  const cost = facilityCost(withFac, countryId, type);
  const build: FacilityBuild = {
    type,
    startedDay: withFac.day,
    untilDay: withFac.day + spec.buildDays,
    totalDays: spec.buildDays,
  };
  const nextCf: CountryFacilities = {
    ...cf,
    building: [...cf.building, build],
    inflationHeat: clamp(cf.inflationHeat + spec.inflationHeat, 0, 3.2),
  };
  return {
    ...withFac,
    countries: {
      ...withFac.countries,
      [countryId]: { ...c, treasury: Math.max(0, c.treasury - cost) },
    },
    facilities: {
      byCountry: {
        ...withFac.facilities!.byCountry,
        [countryId]: nextCf,
      },
    },
  };
}

/** Bir hedefin füze hasarı (0 sağlam, 1 yıkık). */
export const siteDamage = (state: GameState, countryId: string, target: MissileTargetKind): number => (state.logistics?.byCountry[countryId]?.damage?.[target] ?? 0) / 100;

/** İkmal depolarının cephe ikmal uzamasını azaltma katsayısı (0..0.38). */
export function depotSupplyMitigation(state: GameState, countryId: string): number {
  const cf = countryFacilities(state, countryId);
  const damaged = 1 - 0.5 * siteDamage(state, countryId, 'supply');
  return clamp(cf.counts.supplyDepot * 0.045 * damaged, 0, 0.38);
}

/** Füze silolarının düşman füze önleme oranı (0.05..0.75). */
export function missileDefenseRate(state: GameState, countryId: string): number {
  const cf = countryFacilities(state, countryId);
  const c = state.countries[countryId];
  const techBonus = (c?.techs.length ?? 0) * 0.01;
  const damaged = 1 - 0.8 * siteDamage(state, countryId, 'defense');
  return clamp((0.12 + cf.counts.missileSilo * 0.14 + techBonus) * damaged, 0.05, 0.75);
}

/** Tesislerin yıllık GSYİH büyümesine katkısı (ağır sanayi ve çip tesisleri). */
export function facilityGrowthRate(state: GameState, countryId: string): number {
  const cf = countryFacilities(state, countryId);
  const damaged = 1 - 0.5 * siteDamage(state, countryId, 'facility');
  const prod = (cf.counts.heavyIndustry * 0.0022 + cf.counts.chipFab * 0.0018 + cf.counts.energyPlant * 0.001) * damaged;
  const heatDrag = cf.inflationHeat > 1.2 ? (cf.inflationHeat - 1.2) * 0.004 : 0;
  return clamp(prod - heatDrag, -0.012, 0.028);
}

/** Cephane ve yakıt deposunun üst sınırı (gün). */
export const reserveCap = (state: GameState, countryId: string): number => Math.min(100, 82 + countryFacilities(state, countryId).counts.supplyDepot * 4);

/** Bakım hazineyi eritmesin: eşit başlayan ülkede bütün tesislerin gideri bütçe açığının altında kalır. */
const UPKEEP_SCALE = 0.3;

/** Tesislerin günlük bakım gideri (para birimi cinsinden). */
/** Bir tesisin günlük bakım gideri. */
export const facilityUpkeep = (c: Country, id: FacilityId): number => c.gdp * FACILITIES[id].upkeepRatio * UPKEEP_SCALE;

export function facilityDailyUpkeep(state: GameState, countryId: string): number {
  const c = state.countries[countryId];
  if (!c) return 0;
  const cf = countryFacilities(state, countryId);
  let ratio = 0;
  for (const id of FACILITY_IDS) {
    ratio += (cf.counts[id] ?? 0) * FACILITIES[id].upkeepRatio;
  }
  return c.gdp * ratio * UPKEEP_SCALE;
}

/** Ülkenin bir emtiadaki günlük tesis bazlı üretim puanı (0..100 ölçeği). */
export function facilityGoodOutput(state: GameState, countryId: string, good: GoodId): number {
  const cf = countryFacilities(state, countryId);
  const damaged = 1 - 0.5 * siteDamage(state, countryId, 'facility');
  const map: Record<GoodId, FacilityId> = {
    energy: 'energyPlant',
    food: 'agriComplex',
    industry: 'heavyIndustry',
    chips: 'chipFab',
  };
  return Math.round((cf.counts[map[good]] ?? 0) * 12 * damaged);
}

const costBase = (c: Country): number => Math.max(1.2e11, Math.min(c.gdp, 6e11));
/** Sezon içinde kurulan bir enerji santralinin günlük geliri. */
export const energyIncome = (c: Country): number => (costBase(c) * PLANT_ENERGY) / 24;
/** Başlangıçtakilerin üstüne kurulan tesislerin verimli kısmı. */
function extraPlants(cf: CountryFacilities, intact: number): Partial<Record<FacilityId, number>> {
  const out: Partial<Record<FacilityId, number>> = {};
  for (const id of FACILITY_IDS) { const n = Math.max(0, cf.counts[id] - (cf.start?.[id] ?? cf.counts[id])) * intact; if (n > 0) out[id] = Math.round(n * 100) / 100; }
  return out;
}

/** Günlük tesis ilerlemesi: tamamlanan inşaatları ekler, öz yeterlilik ve enflasyonu besler. */
export function stepFacilities(state: GameState): GameState {
  const base = ensureFacilities(state);
  const byCountry = { ...base.facilities!.byCountry };
  const countries = { ...base.countries };
  let tradeSupply = base.trade?.supply;
  let financeBooks = base.finance?.books;
  let changedTrade = false;
  let changedFinance = false;

  for (const id in countries) {
    const c = countries[id];
    const cf = byCountry[id];
    if (!cf) continue;
    let nextCf = cf;
    let completed: FacilityId[] = [];
    if (cf.building.length > 0) {
      const still: FacilityBuild[] = [];
      const counts = { ...cf.counts };
      for (const b of cf.building) {
        if (base.day >= b.untilDay) {
          counts[b.type] = Math.min(FACILITIES[b.type].maxCount, (counts[b.type] ?? 0) + 1);
          completed.push(b.type);
        } else {
          still.push(b);
        }
      }
      if (completed.length > 0) {
        nextCf = { ...cf, counts, building: still };
      }
    }
    // Enflasyon ısısı yavaşça soğur; yüksekse maliye kitabındaki enflasyonu hafif artırır
    if (nextCf.inflationHeat > 0.001) {
      const heat = nextCf.inflationHeat;
      nextCf = { ...nextCf, inflationHeat: Math.max(0, heat - 0.015) };
      if (heat > 0.75 && financeBooks && financeBooks[id]) {
        if (!changedFinance) {
          financeBooks = { ...financeBooks };
          changedFinance = true;
        }
        const bk = financeBooks[id];
        financeBooks[id] = { ...bk, inflation: clamp(bk.inflation + (heat - 0.75) * 0.025, 0, 80) };
      }
    }
    // Tamamlanan emtia tesisleri yerli öz yeterliliği (+%4) doğrudan güçlendirir
    if (completed.length > 0 && tradeSupply && tradeSupply[id]) {
      for (const facId of completed) {
        const good = FACILITIES[facId].good;
        if (!good) continue;
        const sup = tradeSupply[id][good];
        if (!sup) continue;
        if (!changedTrade) {
          tradeSupply = { ...tradeSupply };
          changedTrade = true;
        }
        const row = { ...tradeSupply[id] };
        row[good] = { ...sup, self: clamp(sup.self + 0.045, 0, 0.98) };
        tradeSupply[id] = row;
      }
    }
    // Sezon içinde açılan her ağır sanayi tesisi ekonomiyi o gün bir defalık büyütür
    const opened = completed.filter((x) => x === 'heavyIndustry').length;
    if (opened > 0) countries[id] = { ...countries[id], gdp: countries[id].gdp * (1 + PLANT_GDP) ** opened };
    // Tesislerin sürekli kazancı: füze hasarı verimi düşürür
    const intact = 1 - 0.5 * siteDamage(base, id, 'facility');
    if (completed.length > 0 || intact < 1 || c.plants) {
      const plants = extraPlants(nextCf, intact);
      if (FACILITY_IDS.some((x) => (plants[x] ?? 0) !== (c.plants?.[x] ?? 0))) countries[id] = { ...countries[id], plants };
      const power = plantsOf({ plants }, 'energyPlant');
      if (power > 0) countries[id] = { ...countries[id], treasury: countries[id].treasury + energyIncome(c) * power };
    }
    // Hafif günlük tesis bakım maliyeti
    const upkeep = facilityDailyUpkeep(base, id);
    if (upkeep > 0 && c.treasury > upkeep) {
      countries[id] = { ...countries[id], treasury: Math.max(0, countries[id].treasury - upkeep) };
    }
    if (nextCf !== cf) byCountry[id] = nextCf;
  }

  return {
    ...base,
    countries,
    facilities: { byCountry },
    ...(changedTrade && base.trade ? { trade: { ...base.trade, supply: tradeSupply! } } : {}),
    ...(changedFinance && base.finance ? { finance: { ...base.finance, books: financeBooks! } } : {}),
  };
}
