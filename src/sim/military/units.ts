import { isCoastalCountry } from '../../data/coastal';
import { initialInventory, syncInventory } from './inventory';
import { terrainForCountry } from './strategy';
import { initialTechsFor } from '../tech/engine';
import { electionPeriod, exportsFor, firstElectionDay, INITIAL_SUPPORT, initialGovSince, regimeFor } from '../identity';
import { clamp, LIMITS, type Country, type DoctrineId, type Forces, type FrontStance, type ModelDef, type ModelId, type RegimeId, type UnitType } from '../types';
import { tx } from '../../i18n';

export interface UnitSpec {
  id: UnitType;
  label: string;
  short: string;
  unitLabel: string; // ör. 'asker', 'araç', 'uçak', 'gemi', 'sistem'
  manpowerPerUnit: number; // personel eşdeğeri (nüfus/troops senkronu için)
  powerPerUnit: number; // temel muharebe gücü ağırlığı
  costMultiplier: number; // kişi başı GSYİH × bu katsayı (minimum tabanla)
  minUnitCostUsd: number; // düşük GSYİH'li ülkelerde donanma/uçağın aşırı ucuzlamasını önler
  buildDays: number;
  orderSizes: readonly [number, number, number];
  coastalOnly?: boolean;
  role: string;
}

export const UNITS: Record<UnitType, UnitSpec> = {
  infantry: {
    id: 'infantry',
    label: tx('Piyade'),
    short: tx('Piyade'),
    unitLabel: tx('asker'),
    manpowerPerUnit: 1,
    powerPerUnit: 0.6,
    costMultiplier: 0.65,
    minUnitCostUsd: 20_000,
    buildDays: 60,
    orderSizes: [10_000, 50_000, 100_000],
    role: 'Cephe ve toprak tutma, şehir savunması',
  },
  armor: {
    id: 'armor',
    label: tx('Zırhlı Birlikler'),
    short: tx('Zırhlı'),
    unitLabel: tx('araç'),
    manpowerPerUnit: 25,
    powerPerUnit: 55,
    costMultiplier: 120,
    minUnitCostUsd: 1_800_000,
    buildDays: 90,
    orderSizes: [50, 200, 500],
    role: 'Piyadeye karşı yarma gücü ve hızlı ilerleme',
  },
  air: {
    id: 'air',
    label: tx('Hava Kuvvetleri'),
    short: tx('Hava'),
    unitLabel: tx('uçak'),
    manpowerPerUnit: 120,
    powerPerUnit: 340,
    costMultiplier: 1_100,
    minUnitCostUsd: 18_000_000,
    buildDays: 120,
    orderSizes: [10, 30, 80],
    role: 'Hava üstünlüğü, zırhlı ve lojistik imha',
  },
  navy: {
    id: 'navy',
    label: tx('Deniz Kuvvetleri'),
    short: tx('Deniz'),
    unitLabel: tx('gemi'),
    manpowerPerUnit: 350,
    powerPerUnit: 950,
    costMultiplier: 3_600,
    minUnitCostUsd: 65_000_000,
    buildDays: 150,
    orderSizes: [2, 5, 12],
    coastalOnly: true,
    role: 'Deniz hakimiyeti, kıyı desteği ve denizaşırı çıkarma',
  },
  drones: {
    id: 'drones',
    label: tx('SİHA ve Füze Savunma'),
    short: tx('SİHA/Füze'),
    unitLabel: tx('sistem'),
    manpowerPerUnit: 30,
    powerPerUnit: 90,
    costMultiplier: 240,
    minUnitCostUsd: 2_800_000,
    buildDays: 75,
    orderSizes: [40, 150, 400],
    role: 'Hava savunma, hassas vuruş ve zırhlı avcısı',
  },
};

export interface DoctrineDef {
  id: DoctrineId;
  label: string;
  short: string;
  summary: string;
  attackBonus: number;
  defenseBonus: number;
  advanceSpeed: number;
  casualtyFactor: number;
  supplyFactor: number;
  navalBonus?: number; // denizaşırı savaşta güce eklenen pay
  unitBonus: Partial<Record<UnitType, number>>;
}

export const DOCTRINES: Record<DoctrineId, DoctrineDef> = {
  maneuver: {
    id: 'maneuver',
    label: tx('Yıldırım Harekâtı'),
    short: tx('Yıldırım'),
    summary: tx('Saldırıda en güçlüsü, ilerleme +%18 · savunması zayıf, kaybı ağır'),
    attackBonus: 0.26,
    defenseBonus: -0.04,
    advanceSpeed: 1.18,
    casualtyFactor: 1.1,
    supplyFactor: 0.95,
    unitBonus: { armor: 0.2, air: 0.15 },
  },
  defense: {
    id: 'defense',
    label: tx('Derin Savunma'),
    short: tx('Derin Savunma'),
    summary: tx('Kendi toprağında en güçlüsü, kaybı −%20 · saldırısı zayıf, ilerlemesi yavaş'),
    attackBonus: -0.12,
    defenseBonus: 0.24,
    advanceSpeed: 0.88,
    casualtyFactor: 0.8,
    supplyFactor: 1.05,
    unitBonus: { infantry: 0.15, drones: 0.1 },
  },
  asymmetric: {
    id: 'asymmetric',
    label: tx('Asimetrik ve İnsansız Harp'),
    short: tx('Asimetrik'),
    summary: tx('En az kayıp: −%30 · saldırıda da savunmada da orta güçte'),
    attackBonus: 0,
    defenseBonus: 0.04,
    advanceSpeed: 1.0,
    casualtyFactor: 0.7,
    supplyFactor: 1.08,
    unitBonus: { drones: 0.3, infantry: 0.05 },
  },
  maritime: {
    id: 'maritime',
    label: tx('Deniz ve Küresel İntikal'),
    short: tx('Deniz İntikali'),
    summary: tx('Denizaşırı savaşta en güçlüsü: +%30 · kara sınırında bonusu yok'),
    attackBonus: -0.02,
    defenseBonus: -0.02,
    navalBonus: 0.3,
    advanceSpeed: 1.08,
    casualtyFactor: 0.96,
    supplyFactor: 1.05,
    unitBonus: { navy: 0.3, air: 0.1 },
  },
};

export const DOCTRINE_IDS: readonly DoctrineId[] = ['maneuver', 'defense', 'asymmetric', 'maritime'];
export const DOCTRINE_COOLDOWN_DAYS = 180;

export const STANCE_DEFS: Record<
  FrontStance,
  { label: string; supplyMult: number }
> = {
  assault: { label: tx('Taarruz'), supplyMult: 0.85 },
  balanced: { label: tx('Dengeli'), supplyMult: 1.0 },
  defense: { label: tx('Savunma'), supplyMult: 1.1 },
};

/** Mürettebat kuralı: tank, uçak, gemi ve İHA toplamı piyadenin bu payını geçemez; aracı kullanacak insan gerekir. */
export const CREW_SHARE = 0.1;
export const vehiclesOf = (f: Forces): number => f.armor + f.air + f.navy + f.drones;
export const crewLimit = (f: Forces): number => f.infantry * CREW_SHARE;
/** Mürettebatı olan araçların payı, 0–1. Piyade erirse fazla araç savaşmaz. */
export const crewed = (f: Forces): number => { const n = vehiclesOf(f); return n > 0 ? Math.min(1, crewLimit(f) / n) : 1; };

/** 5 birlik kolunun toplam personel eşdeğerini hesaplar (country.troops ile senkron). */
export function manpowerTotal(forces: Forces): number {
  return Math.round(
    forces.infantry * UNITS.infantry.manpowerPerUnit +
      forces.armor * UNITS.armor.manpowerPerUnit +
      forces.air * UNITS.air.manpowerPerUnit +
      forces.navy * UNITS.navy.manpowerPerUnit +
      forces.drones * UNITS.drones.manpowerPerUnit,
  );
}

/**
 * Mevcut Dünya Bankası toplam asker ve savunma bütçesi verisinden
 * her ülke için gerçekçi 5 kollu başlangıç kuvvet bileşimi türetir.
 */
export function initialForces(troops: number, gdp: number, militarySpending: number, coastal: boolean): Forces {
  const safeTroops = Math.max(0, Math.round(troops));
  if (safeTroops === 0) {
    return { infantry: 0, armor: 0, air: 0, navy: 0, drones: 0 };
  }
  const budget = gdp * Math.max(militarySpending, 0.005);
  const perSoldier = budget / Math.max(safeTroops, 1);
  // Zengin/yüksek bütçeli ordular daha mekanize ve hava/deniz/SİHA ağırlıklı başlar
  const techFactor = Math.min(1.6, Math.max(0.2, Math.sqrt(perSoldier / 90_000)));

  const armorShare = Math.min(0.22, 0.07 + 0.08 * techFactor);
  const airShare = Math.min(0.16, 0.04 + 0.065 * techFactor);
  const navyShare = coastal ? Math.min(0.14, 0.03 + 0.055 * techFactor) : 0;
  const droneShare = Math.min(0.1, 0.02 + 0.045 * techFactor);

  const armor = Math.floor((safeTroops * armorShare) / UNITS.armor.manpowerPerUnit);
  const air = Math.floor((safeTroops * airShare) / UNITS.air.manpowerPerUnit);
  const navy = coastal ? Math.floor((safeTroops * navyShare) / UNITS.navy.manpowerPerUnit) : 0;
  const drones = Math.floor((safeTroops * droneShare) / UNITS.drones.manpowerPerUnit);

  const used =
    armor * UNITS.armor.manpowerPerUnit +
    air * UNITS.air.manpowerPerUnit +
    navy * UNITS.navy.manpowerPerUnit +
    drones * UNITS.drones.manpowerPerUnit;
  const infantry = Math.max(Math.round(safeTroops * 0.35), safeTroops - used);

  return { infantry, armor, air, navy, drones };
}

/** Ülkenin coğrafyasına ve bütçesine uygun başlangıç doktrinini seçer. */
export function initialDoctrine(coastal: boolean, gdp: number, neighborsCount: number): DoctrineId {
  if (coastal && neighborsCount === 0) return 'maritime';
  if (gdp >= 1.5e12) return 'maneuver';
  if (gdp >= 2e11) return 'asymmetric';
  return 'defense';
}

const TERRAIN_SET = new Set(['mountain', 'urban', 'island', 'vast', 'plains']);

export function ensureCountryFields<T extends Partial<Country> & Pick<Country, 'id' | 'name' | 'population' | 'gdp' | 'unemployment' | 'stability' | 'taxRate' | 'spending' | 'treasury' | 'debt' | 'troops'>>(
  raw: T,
  neighborCount = 2,
  customModels?: Record<ModelId, ModelDef>,
): Country {
  const coastal = typeof raw.coastal === 'boolean' ? raw.coastal : isCoastalCountry(raw.id);
  const forces: Forces = raw.forces
    ? {
        infantry: Math.max(0, Number(raw.forces.infantry) || 0),
        armor: Math.max(0, Number(raw.forces.armor) || 0),
        air: Math.max(0, Number(raw.forces.air) || 0),
        navy: coastal ? Math.max(0, Number(raw.forces.navy) || 0) : 0,
        drones: Math.max(0, Number(raw.forces.drones) || 0),
      }
    : initialForces(raw.troops, raw.gdp, raw.spending.military, coastal);
  const troops = raw.forces ? manpowerTotal(forces) : Math.max(0, Math.round(raw.troops));
  const techs = Array.isArray(raw.techs) ? raw.techs : initialTechsFor(raw.gdp, raw.population, raw.spending.military);
  const research = Array.isArray(raw.research) ? raw.research : [];
  const programs = Array.isArray(raw.programs) ? raw.programs : [];
  const doctrine: DoctrineId = raw.doctrine && raw.doctrine in DOCTRINES ? raw.doctrine : initialDoctrine(coastal, raw.gdp, neighborCount);
  const doctrineChangedDay = typeof raw.doctrineChangedDay === 'number' ? raw.doctrineChangedDay : -1000;
  const exports = Array.isArray(raw.exports) && raw.exports.length > 0 ? raw.exports : exportsFor(raw.id, raw.gdp, raw.population, coastal);
  const regime: RegimeId = raw.regime === 'democracy' || raw.regime === 'hybrid' || raw.regime === 'authoritarian' ? raw.regime : regimeFor(raw.id);
  const support = typeof raw.support === 'number' && Number.isFinite(raw.support) ? clamp(raw.support, ...LIMITS.support) : INITIAL_SUPPORT;
  const nextElection = electionPeriod(regime) === null ? null : typeof raw.nextElection === 'number' ? raw.nextElection : firstElectionDay(raw.id, regime);
  const threat = typeof raw.threat === 'number' && Number.isFinite(raw.threat) ? clamp(raw.threat, 0, 100) : 0;
  const warExhaustion = typeof raw.warExhaustion === 'number' && Number.isFinite(raw.warExhaustion) ? clamp(raw.warExhaustion, 0, 100) : 0;
  const terrain = raw.terrain && TERRAIN_SET.has(raw.terrain) ? raw.terrain : terrainForCountry(raw.id, coastal, neighborCount, raw.population);
  const overlordId = typeof raw.overlordId === 'string' && raw.overlordId.length > 0 ? raw.overlordId : null;
  const demilitarizedUntil = typeof raw.demilitarizedUntil === 'number' && Number.isFinite(raw.demilitarizedUntil) ? raw.demilitarizedUntil : 0;
  const diplomaticCapital =
    typeof raw.diplomaticCapital === 'number' && Number.isFinite(raw.diplomaticCapital) ? clamp(raw.diplomaticCapital, 0, 100) : 100;
  const credibility = typeof raw.credibility === 'number' && Number.isFinite(raw.credibility) ? clamp(raw.credibility, 0, 100) : 75;
  const blocLoyalty = typeof raw.blocLoyalty === 'number' && Number.isFinite(raw.blocLoyalty) ? clamp(raw.blocLoyalty, 0, 100) : 85;

  const finalTroops = Math.max(troops, manpowerTotal(forces));
  const base = {
    ...raw,
    coastal,
    forces,
    inventory: raw.inventory ?? {},
    troops: finalTroops,
    drill: raw.drill ?? raw.spending.military,
    armyBase: raw.armyBase ?? finalTroops,
    techs,
    research,
    programs,
    doctrine,
    doctrineChangedDay,
    exports,
    regime,
    support,
    nextElection,
    govSince: typeof raw.govSince === 'number' && Number.isFinite(raw.govSince) ? raw.govSince : initialGovSince(raw.id),
    threat,
    warExhaustion,
    terrain,
    overlordId,
    demilitarizedUntil,
    diplomaticCapital,
    credibility,
    blocLoyalty,
    // Sonradan dolan alanlar baştan yer tutar: bütün ülkeler aynı biçimde kalır, günlük adım yavaşlamaz
    defenseStock: raw.defenseStock,
    wear: raw.wear,
    idle: raw.idle,
    fighting: raw.fighting,
    partBase: raw.partBase,
    partSuppliers: raw.partSuppliers,
    readiness: raw.readiness,
    licenses: raw.licenses,
    modernized: raw.modernized,
    modernizing: raw.modernizing,
    repairing: raw.repairing,
    army: raw.army,
    elite: raw.elite,
    kit: raw.kit,
  };
  if (!raw.inventory) return { ...base, inventory: initialInventory(base) };
  return syncInventory(base, customModels);
}
