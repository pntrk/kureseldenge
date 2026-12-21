export type SpendingKey = 'health' | 'education' | 'infrastructure' | 'military';

export type UnitType = 'infantry' | 'armor' | 'air' | 'navy' | 'drones';

export const UNIT_TYPES: readonly UnitType[] = ['infantry', 'armor', 'air', 'navy', 'drones'];

export type Forces = Record<UnitType, number>;

export type ModelBranch = Exclude<UnitType, 'infantry'>;

export type TraitId =
  | 'armored'
  | 'mobile'
  | 'defensive'
  | 'antiArmor'
  | 'antiAir'
  | 'antiShip'
  | 'stealth'
  | 'carrier'
  | 'cheap';

export type ModelId = string;

export interface ModelDef {
  id: ModelId;
  name: string;
  branch: ModelBranch;
  generation: 1 | 2 | 3 | 4;
  origins: string[];
  traits: TraitId[];
  requires: TechId | null;
  exportable: boolean;
  generic?: boolean;
  /** Yerli model başlangıç gücü ×0,9, geliştirme sonrası ×1,0 (tanımsızsa 1). */
  powerScale?: number;
  /** Oyun içi savunma sanayii programıyla üretilmiş yerli model mi? */
  custom?: boolean;
}

export type ProgramGeneration = 2 | 3 | 4;

export type ProgramKind = 'new' | 'upgrade';

export interface DefenseProgram {
  id: string;
  kind: ProgramKind;
  branch: ModelBranch;
  generation: ProgramGeneration;
  trait: TraitId;
  name: string;
  progress: number; // tamamlanan gün
  totalDays: number;
  dailyCost: number;
  totalCost: number;
  /** Geliştirme programında yükseltilecek mevcut yerli modelin kimliği. */
  targetModelId?: ModelId;
}

export type DoctrineId = 'maneuver' | 'defense' | 'asymmetric' | 'maritime';

export type FrontStance = 'assault' | 'balanced' | 'defense';

export type ArmyRole = 'assault' | 'defense' | 'airWing' | 'fleet' | 'mixed';

export interface ArmyGroup {
  id: string;
  ownerId: string;
  name: string;
  role: ArmyRole;
  forces: Forces;
  assignedTo: string | null; // hedef ülke ID veya null (merkez yedek)
  stance: FrontStance;
}

export type TechBranch = 'military' | 'economy' | 'industry' | 'cyber';

export type TechId =
  | 'mil_infantry'
  | 'mil_armor'
  | 'mil_air'
  | 'mil_hypersonic'
  | 'eco_digital'
  | 'eco_finance'
  | 'eco_green'
  | 'eco_ai'
  | 'ind_ports'
  | 'ind_modular'
  | 'ind_automation'
  | 'ind_logistics'
  | 'cyb_shield'
  | 'cyb_satellites'
  | 'cyb_ew'
  | 'cyb_quantum';

export type ResourceId = 'oil' | 'gas' | 'agriculture' | 'industry' | 'tech' | 'tourism';

export const RESOURCE_IDS: readonly ResourceId[] = ['oil', 'gas', 'agriculture', 'industry', 'tech', 'tourism'];

export type RegimeId = 'democracy' | 'hybrid' | 'authoritarian';

export interface ActiveResearch {
  techId: TechId;
  progress: number;
  cost: number;
}

export interface Country {
  id: string; // ISO3, ör. 'TUR'
  name: string; // Türkçe ad
  population: number;
  gdp: number; // USD, yıllık
  unemployment: number; // yüzde, 0–50
  stability: number; // 0–100
  taxRate: number; // GSYİH oranı, 0–0.6
  spending: Record<SpendingKey, number>; // her biri GSYİH oranı, 0–0.3
  treasury: number; // USD, ≥ 0
  debt: number; // USD, ≥ 0
  troops: number; // tüm birlik kollarının personel eşdeğeri toplamı
  forces: Forces; // 5 askeri birlik kolu
  inventory: Record<ModelId, number>; // model adetleri; her kolda Σ = forces[kol]
  doctrine: DoctrineId;
  doctrineChangedDay: number;
  coastal: boolean; // denize açık kıyı var mı (donanma & denizaşırı harekât)
  techs: TechId[];
  research: ActiveResearch[]; // 1 veya 2 eşzamanlı Ar-Ge yuvası
  programs: DefenseProgram[]; // yürüyen yerli savunma sanayii programları (en fazla 2)
  exports: ResourceId[]; // 1–3 ana ihracat kalemi
  regime: RegimeId;
  support: number; // halk desteği, 0–100
  nextElection: number | null; // sonraki seçim günü; otoriterde null
  govSince: number; // mevcut hükümetin iktidara geldiği gün (yıpranma için; başlangıçta ≤ 0)
}

export type StatKey = 'gdp' | 'unemployment' | 'stability' | 'treasury' | 'debt';

export interface Reason {
  label: string;
  amount: number;
}

export interface Change {
  stat: StatKey;
  delta: number;
  reasons: Reason[];
}

export interface LogEntry {
  day: number;
  countryId: string;
  text: string;
}

export type TreatyType = 'trade' | 'nonAggression' | 'alliance';

export interface Treaty {
  type: TreatyType;
  a: string; // a < b (alfabetik)
  b: string;
  since: number;
}

export interface Sanction {
  by: string;
  target: string;
  since: number;
}

export interface Recruitment {
  countryId: string;
  unitType: UnitType;
  modelId?: ModelId;
  count: number;
  arrives: number; // gün
  startedDay?: number;
  source?: 'domestic' | 'import';
}

export interface CombatBreakdown {
  attackerPower: number;
  defenderPower: number;
  airAdvantage: number; // -1..+1 (saldıran lehine pozitif)
  counterBonus: number; // saldıran birlik karşılaştırma çarpanı farkı
  synergyBonus: number; // saldıran müşterek harekât sinerji farkı
  navalSupport: number; // -1..+1 (saldıran lehine deniz üstünlüğü)
  attackerSupply: number; // 0.4..1.0
  defenderSupply: number; // 0.4..1.0
  dailyDelta: number; // cephe günlük kontrol değişimi
  attackerLoss: number; // günlük saldıran kaybı (personel eşd.)
  defenderLoss: number; // günlük savunan kaybı (personel eşd.)
  attackerBranches: Forces; // cephede aktif saldıran 5 kol dağılımı
  defenderBranches: Forces; // cephede aktif savunan 5 kol dağılımı
}

export interface War {
  attacker: string;
  defender: string;
  since: number;
  control: number; // −100…100; artı = saldıran ilerliyor
  kind: 'land' | 'naval';
  /** Müttefik olarak savaşa çekilen tarafın savaşıysa asıl savunanın kimliği; asıl savaş bitince bu savaş da biter. */
  allyOf?: string;
  attackerStance: FrontStance;
  defenderStance: FrontStance;
  attackerCasualties: number;
  defenderCasualties: number;
  lastBreakdown?: CombatBreakdown;
}

export type EventKind =
  | 'earthquake' | 'crisis' | 'boom' | 'govCrisis' | 'coup' | 'border' | 'discovery' | 'refugees' | 'pandemic' | 'tech' | 'rapprochement'
  // ülke kimliğine bağlı olaylar
  | 'opecCut' | 'shaleBoom' | 'pipelineDeal' | 'energyCrisis' | 'drought' | 'goodHarvest' | 'tourismBoom' | 'touristFlight'
  | 'factoryStrike' | 'techGiant' | 'cyberAttack' | 'investmentWave' | 'scandal' | 'protests' | 'electionPromises'
  | 'corruptionRing' | 'reformMovement' | 'nationalPride' | 'brainDrain'
  // zincir olayları (yalnızca bir kararın sonucu olarak gelir)
  | 'opecRetaliation' | 'subsidyBill' | 'strikeWave' | 'scandalGrows' | 'unrestReturns' | 'billsArrive';

export interface ActiveEvent {
  kind: EventKind;
  countryId: string;
  start: number;
  end: number;
  growth: number; // yıllık büyüme etkisi
  stability: number; // günlük istikrar etkisi
}

/** Bir kararın sonucu olarak ileride gelecek zincir olayı. */
export interface ScheduledEvent {
  kind: EventKind;
  countryId: string;
  otherId: string | null;
  day: number;
  chance: number; // 0–1; günü gelince bu olasılıkla olur
}

export interface PendingDecision {
  kind: EventKind;
  countryId: string;
  otherId: string | null;
  day: number;
}

export interface GameState {
  day: number; // 0 = START_DATE
  countries: Record<string, Country>;
  playerId: string | null;
  lastChanges: Change[]; // oyuncu ülkesinin son günkü değişimleri
  log: LogEntry[]; // en yeni sonda, en fazla 200
  relations: Record<string, number>; // anahtar pairKey(a,b); yoksa 0
  treaties: Record<string, Treaty>; // anahtar treatyKey(type,a,b)
  sanctions: Record<string, Sanction>; // anahtar sanctionKey(by,target)
  neighbors: Record<string, string[]>; // değişmez, haritadan
  history: Record<string, number>; // değişmez; pairKey → tarihsel ilişki (kayıt yoksa ilişki budur)
  recruitment: Recruitment[];
  deployments: Record<string, number>; // anahtar frontKey(from, to): from'un to sınırındaki toplam konuşlandırılmış eşdeğer gücü
  armyGroups: ArmyGroup[]; // oyuncunun kurduğu bağımsız ordu/filo grupları
  wars: Record<string, War>; // anahtar warKey(a, b)
  annexed: Record<string, string>; // ilhak edilen → ilhak eden
  cooldowns: Record<string, number>; // yaptırım / silah ticareti soğuma günleri
  rng: number; // tohumlu rastgelelik durumu
  activeEvents: ActiveEvent[];
  pendingDecision: PendingDecision | null; // oyuncunun karar vermesi beklenen olay
  lastDecisionDay: number;
  recentEvents: { kind: EventKind; countryId: string; day: number }[]; // son 30 günün olayları (harita işareti)
  energyPrice: number; // dünya enerji fiyatı endeksi, 1 = normal
  energyShock: number; // olaylardan gelen geçici fiyat sapması (sönümlenir)
  scheduledEvents: ScheduledEvent[];
  customModels: Record<ModelId, ModelDef>; // yerli savunma sanayii programlarıyla üretilen modeller
}

export const START_DATE = '2025-01-01';

export const LIMITS = {
  taxRate: [0, 0.6],
  spending: [0, 0.3],
  stability: [0, 100],
  unemployment: [0, 50],
  support: [0, 100],
} as const;

export const SPENDING_KEYS: readonly SpendingKey[] = ['health', 'education', 'infrastructure', 'military'];

export function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}
