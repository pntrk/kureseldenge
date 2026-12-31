import { clamp, type Country, type CourseId, type PersonalityId } from './types';

/**
 * Devletin yönü: her yön bir alanda belirgin kazanç, başka bir alanda bedel getirir. Oyuncu kabinesinin tonuyla seçer;
 * öteki ülkelerinki mizaçlarından gelir. Kurallar herkes için aynıdır.
 */
export interface CourseSpec {
  growth: number; // yıllık büyümeye eklenen
  tax: number; // vergi verimliliğine eklenen
  stability: number; // istikrar hedefine eklenen puan
  unitCost: number; // birlik bedelinin çarpanı
  unitDays: number; // üretim süresinin çarpanı
  attack: number; // başkasının toprağında savaşan ordunun çarpanı
  defense: number; // kendi toprağında savaşan ordunun çarpanı
  capital: number; // günlük diplomasi kazancının çarpanı
}
const NONE: CourseSpec = { growth: 0, tax: 0, stability: 0, unitCost: 1, unitDays: 1, attack: 1, defense: 1, capital: 1 };
export const COURSES: Record<CourseId, CourseSpec> = {
  steady: { ...NONE, stability: 2, capital: 1.15 },
  growth: { ...NONE, growth: 0.02, unitCost: 1.2, unitDays: 1.15 },
  war: { ...NONE, growth: -0.008, stability: -4, unitCost: 0.85, unitDays: 0.75 },
  trade: { ...NONE, tax: 0.08, attack: 0.94, defense: 0.94 },
  fortress: { ...NONE, attack: 0.9, defense: 1.12 },
};
export const COURSE_DAYS = 120; // yön beş sezon gününden önce yeniden değişmez
export const courseOf = (c: Pick<Country, 'course'>): CourseSpec => (c.course ? COURSES[c.course] : NONE);
export const courseWait = (c: Country, day: number): number => Math.max(0, (c.courseDay ?? -COURSE_DAYS) + COURSE_DAYS - day);
export const courseFor = (temper: PersonalityId | undefined): CourseId => (temper === 'expansionist' ? 'war' : temper === 'mercantile' ? 'trade' : temper === 'pacifist' ? 'growth' : 'steady');

/** Koruduğun her ülkenin bir sezon gününde kazandırdığı diplomasi; en çok beş ülke sayılır. */
export const WARD_CAPITAL = 0.5;
export const MAX_WARDS = 5;

// ---- Sezon içinde kurulan tesislerin kazancı: `plants`, başlangıçtakilerin üstüne kurulan ve sağlam kalan tesislerdir.
export const PLANT_STABILITY = 1.5; // tarım kompleksi: istikrar hedefi
export const PLANT_GDP = 0.012; // ağır sanayi: açıldığı gün ekonomiye bir defalık
export const PLANT_RESEARCH = 0.06; // çip tesisi: araştırma hızı
export const PLANT_UNIT_COST = 0.04; // askerî üretim tesisi: birlik bedeli
export const PLANT_ARMY = 0.03; // ... ve ordunun gücü
export const PLANT_UNIT_DAYS = 0.07; // ... ve üretim süresi
export const PLANT_SUPPLY = 0.05; // ikmal deposu: cephe ikmali
export const PLANT_ENERGY = 0.00048; // enerji santrali: günlük gelir, tesis taban bedelinin ölçeğiyle
const FULL = 6; // bir türde bundan fazlası ek kazanç vermez
export const plantsOf = (c: Pick<Country, 'plants'>, id: 'agriComplex' | 'chipFab' | 'armsFactory' | 'supplyDepot' | 'energyPlant' | 'heavyIndustry'): number => clamp(c.plants?.[id] ?? 0, 0, FULL);

/** Birlik bedelinin ve üretim süresinin devletin yönünden ve askerî tesislerden gelen çarpanı. */
export const unitCostMult = (c: Country): number => courseOf(c).unitCost * (1 - PLANT_UNIT_COST * plantsOf(c, 'armsFactory'));
export const unitDaysMult = (c: Country): number => courseOf(c).unitDays * (1 - PLANT_UNIT_DAYS * plantsOf(c, 'armsFactory'));
