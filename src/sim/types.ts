export type SpendingKey = 'health' | 'education' | 'infrastructure' | 'military';

export type UnitType = 'infantry' | 'armor' | 'air' | 'navy' | 'drones';

export const UNIT_TYPES: readonly UnitType[] = ['infantry', 'armor', 'air', 'navy', 'drones'];

export type Forces = Record<UnitType, number>;

/** Kolların içindeki araç sınıfları; üstünlükleri `arsenal.ts` tablosundadır. */
export type ClassId = 'infantry' | 'tank' | 'artillery' | 'airDefense' | 'fighter' | 'helicopter' | 'drone' | 'warship' | 'submarine';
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
  wear?: number; // savaş yorgunluğu: ordunun o an kullanamadığı güç payı
  from?: number; // cepheye çıktığı andaki gücü
  dawn?: number; // günün başındaki gücü
}

export type TechBranch = 'military' | 'economy' | 'industry' | 'cyber' | 'energy' | 'society' | 'defense';

export type TechId =
  | 'mil_airdefense'
  | 'mil_fleet'
  | 'eco_platform'
  | 'eco_currency'
  | 'ind_chips'
  | 'cyb_space'
  | 'nrg_grid'
  | 'nrg_storage'
  | 'nrg_nuclear'
  | 'nrg_renewable'
  | 'nrg_fusion'
  | 'soc_health'
  | 'soc_farming'
  | 'soc_talent'
  | 'soc_biotech'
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
  | 'cyb_quantum'
  | 'def_munitions'
  | 'def_engine'
  | 'def_aesa'
  | 'def_composite'
  | 'def_guidance'
  | 'def_turbofan';

export type ResourceId = 'oil' | 'gas' | 'agriculture' | 'industry' | 'tech' | 'tourism';

export const RESOURCE_IDS: readonly ResourceId[] = ['oil', 'gas', 'agriculture', 'industry', 'tech', 'tourism'];

export type RegimeId = 'democracy' | 'hybrid' | 'authoritarian';

export type TerrainKind = 'mountain' | 'urban' | 'island' | 'vast' | 'plains';

export type DifficultyId = 'standard' | 'realistic' | 'brutal';

export type GeopoliticalAxis = 'west' | 'east' | 'regional' | 'nonAligned';

export type OccupationPolicy = 'lenient' | 'balanced' | 'harsh';

export type PeaceOptionId = 'whitePeace' | 'reparations' | 'demilitarize' | 'vassal' | 'annex';

export interface OccupiedTerritory {
  regionId: string;
  originalName: string;
  ownerId: string;
  annexedDay: number;
  resistance: number; // 0–100
  compliance: number; // 0–100
  policy: OccupationPolicy;
  baseGdp: number;
  basePopulation: number;
  garrisonNeeded: number;
}

/** Silah, lisans ya da teknoloji alımının süren bakım ve destek ödemesi. */
/** Yapılmış bir silah ya da teknoloji alışverişi: kim aldı, kim verdi, karşılığında ne ödendi. Yalnız gösterim içindir, kuralı etkilemez. */
export interface ArmsTrade {
  day: number;
  buyer: string;
  seller: string;
  kind: 'arms' | 'license' | 'tech' | 'gift' | 'supply'; // gift: bedelsiz teknoloji paylaşımı, supply: istek üzerine verilen savunma paketi
  price: number;
  unit?: UnitType;
  item?: string; // model ya da teknoloji
  count?: number;
}
export interface ArmsContract { payer: string; receiver: string; daily: number; untilDay: number }
/** Barışta alınan toprağın ya da uydunun yönetimi (military/province.ts). */
export interface Province {
  from: string; // eski sahibi ya da uydunun kendisi
  to: string; // bugünkü sahibi
  vassal: boolean;
  share: number; // eski sahibinin toprağının yüzdesi; uyduda 0
  gdp: number;
  population: number;
  since: number;
  resist: number; // 0–100
  consent: number; // 0–100
  garrison: number; // sahibinin piyadesinden ayrılan asker
  guard: 0 | 50 | 100 | 150;
  tax: 'low' | 'mid' | 'high';
  draft: 'none' | 'open' | 'forced';
  autonomy: boolean;
  revolt: number; // isyanın çözüleceği gün; 0 = yok
  used: Partial<Record<'arms' | 'rally' | 'raid' | 'world', number>>; // eski sahibin hamleleri
  rally?: number; // vergi bu güne kadar yarım toplanır
  pressed?: number; // dünya baskısı bu güne kadar sürer
  backing?: number; // baskıya katılanların payı
  offer?: { price: number; until: number };
  last?: { day: number; held: boolean; share: number }; // son isyanın sonucu
}

export interface Reparation {
  id: string;
  payer: string;
  receiver: string;
  share: number; // yıllık GSYİH payı (ör. 0.08)
  untilDay: number;
}

export interface Coalition {
  targetId: string;
  members: string[];
  formedDay: number;
  lastInterventionDay: number;
}

export interface ActiveResearch {
  techId: TechId;
  progress: number;
  cost: number;
}

/** Ordunun gider defteri; para birimi yıllık dolardır. */
export interface ArmyBooks {
  rate: number; // ülkenin gider düzeyi; başlangıç ordusu savunma bütçesinin payına denk gelecek biçimde ayarlanır
  share: number; // başlangıçta silah altındaki nüfus payı
  pay: number; // maaş
  upkeep: number; // araç bakımı
  fund: number; // üretim ödeneği, dolar
  output: number; // süren yerli araç üretiminin değeri
  lean: boolean; // kısık bakım
  fullSince: number; // tam bakıma dönülen gün
  base: number; // bütçe payı yetmeyen ülkede başlangıçtan beri karşılanmış sayılan gider, GSYİH payı
}

export type EliteId = 'commando' | 'special';

export interface Country {
  id: string; // ISO3, ör. 'TUR'
  name: string; // Türkçe ad
  population: number;
  gdp: number; // USD, yıllık
  unemployment: number; // yüzde, 0–50
  stability: number; // 0–100
  baseStability?: number; // istikrarın çekildiği düzey; yoksa 60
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
  techGoal?: TechId; // oyuncunun araştırma hedefi; önkoşullarıyla sırayla araştırılır
  programs: DefenseProgram[]; // yürüyen yerli savunma sanayii programları (en fazla 2)
  defenseStock?: DefenseStock; // ileri üretimin çip ve mineral stoku
  partBase?: number[]; // ilhakla gelen parça düzeyleri (gövde, motor, elektronik, mühimmat); yoksa başlangıç tablosu geçerlidir
  partSuppliers?: Partial<Record<PartId, string>>; // oyuncunun seçtiği tedarikçiler
  readiness?: Record<ModelId, number>; // yedek parçası aksayan modellerin hazırlığı (0,6–1); yazılmayan tam hazırdır
  licenses?: ModelId[]; // lisansla üretilen yabancı modeller
  modernized?: Record<ModelId, number>; // modernize edilmiş adet
  modernizing?: Modernization[];
  repairing?: Modernization[]; // paralı onarımdaki yıpranmış araçlar
  army?: ArmyBooks;
  drill?: number; // savunma bütçesinin orduya yansımış payı; bütçe değişince günler içinde ona yaklaşır
  kit?: Partial<Record<ClassId, number>>; // araç sınıflarının kendi kolundaki payı, 0–1
  elite?: Partial<Record<EliteId, number>>; // piyade içinde komando ve özel kuvvet payı, 0–1
  xp?: Partial<Record<UnitType, number>>; // kolların cephe deneyimi, 0–1
  squeeze?: { v: number; kinds: PressureKind[] }; // üstündeki kuşatma: gösterge ve süren hamleler
  course?: CourseId; // devletin yönü (kurallar course.ts içinde)
  courseDay?: number; // yönün son değiştiği gün
  plants?: Partial<Record<FacilityId, number>>; // sezon içinde kurulan, sağlam tesisler
  wear?: number; // ordunun tamamının savaş yorgunluğu (0–0,4)
  idle?: number; // ordulara verilmemiş yedeğin yorgunluğu
  fighting?: boolean; // savaşta: savunma bütçesi orduyu büyütmez, ayakta tutar
  armyBase?: number; // sezon başındaki personel: ordunun kalitesi bu sayıya düşen bütçeyle ölçülür
  exports: ResourceId[]; // 1–3 ana ihracat kalemi
  regime: RegimeId;
  support: number; // halk desteği, 0–100
  nextElection: number | null; // sonraki seçim günü; otoriterde null
  govSince: number; // mevcut hükümetin iktidara geldiği gün (yıpranma için; başlangıçta ≤ 0)
  threat: number; // uluslararası tehdit / saldırgan genişleme puanı, 0–100
  warExhaustion: number; // birikimli savaş yorgunluğu, 0–100
  terrain: TerrainKind; // coğrafi savunma profili
  overlordId: string | null; // uydu/kukla devlet ise bağlı olduğu güç
  demilitarizedUntil: number; // silahsızlandırma bitiş günü (0 = yok)
  diplomaticCapital: number; // harcanabilir diplomatik etki puanı, 0–100
  credibility: number; // uluslararası güvenilirlik / itibar, 0–100
  blocLoyalty: number; // üyesi olunan bloklara sadakat endeksi, 0–100
  output?: number; // üretim düzeyi (1 = olağan); kuralları output.ts içinde
  unpaid?: number; // geciken maaş ve ödemeler, 0–1
  recovery?: { on: boolean; until: number; used: number; callup: number }; // toparlanma planı (military/recovery.ts)
}

/** Savaşmadan köşeye sıkıştırma hamleleri (siege.ts). */
export type PressureKind = 'blockade' | 'energy' | 'cyber' | 'airspace' | 'hoard';
export interface Pressure { kind: PressureKind; by: string; target: string; since: number; start: number }
export interface SiegeState { moves: Record<string, Pressure>; gauge: Record<string, { v: number; by: string | null; yielded?: number; rest?: number }> }

export type CourseId = 'steady' | 'growth' | 'war' | 'trade' | 'fortress';

/** Merkez bankasının tutumu ve vergi yükünün kime bindiği. */
export type MoneyStance = 'loose' | 'neutral' | 'tight';
export type TaxMix = 'balanced' | 'consumption' | 'wealth' | 'business';

/** Bir devletin mali defteri. */
export interface Book {
  inflation: number; // yıllık, yüzde
  usual: number; // halkın alıştığı enflasyon
  rate?: number; // son hesaplanan faiz
  social: number; // sosyal harcama ve devletin sabit gideri, GSYİH payı
  socialUsual: number; // halkın alıştığı pay
  stance: MoneyStance;
  stanceDay?: number;
  mix: TaxMix;
  mixDay?: number;
  program?: { since: number; until: number }; // IMF programı
  defaulted?: number; // borcun yapılandırıldığı gün
  bondDay?: number;
  printDay?: number;
  prints?: number; // art arda para basma sayısı
  programWait?: number; // yeni IMF programına dek beklenecek gün
}

export interface Loan {
  id: number;
  from: string;
  to: string;
  amount: number;
  left: number; // ödenmemiş anapara
  rate: number; // yıllık
  since: number;
  due: number;
}

/** Oyuncunun başka ülkedeki ortak tesisi. */
export interface Venture {
  by?: string; // kuran ülke (yoksa oyuncu)
  to: string;
  good: GoodId;
  cost: number;
  since: number;
}

export interface FinanceState {
  books: Record<string, Book>;
  loans: Loan[];
  ventures: Venture[];
  gdp: Record<string, number>; // son ay başındaki GSYİH
  pulse: Record<string, number>; // son ayın yıllık büyümesi
  spill: Record<string, number>; // ortaklardan yansıyan yıllık büyüme
  nextLoan: number;
  crises: { id: string; day: number; kind: 'default' | 'program' | 'broken' }[]; // yeniden eskiye, en çok 12
}

/** Oyuncunun bir hamlesi: ne yaptığı ve hemen öncesindeki değerler. */
export type AutoTask = 'research' | 'offers';

export interface PlayerMove {
  key: string; // aynı işin üst üste yinelenmesi tek satırdır
  day: number;
  icon: string;
  label: string;
  target?: string;
  name?: string; // hedefin o günkü adı: ülke silinirse kalır
  from?: number; // sürgünün ilk yeri
  before: { gdp: number; stability: number; support: number; credibility: number; threat: number; inflation?: number; relation?: number; theirs?: number };
  told?: true; // sonucu bildirildi
}

export type StatKey = 'gdp' | 'unemployment' | 'stability' | 'treasury' | 'debt';

export type PriorityKind =
  | 'endWar' | 'sanctions' | 'mend' | 'befriend' | 'partners' | 'council'
  | 'debt' | 'diversify' | 'science' | 'rank'
  | 'army' | 'shield' | 'ally' | 'reserve'
  | 'stability' | 'support';

/** Oyuncunun ulusal önceliği: ölçü `from`dan `goal`a varınca tamamlanır. */
export interface Priority {
  kind: PriorityKind;
  target?: string; // ilgili ülke
  good?: GoodId; // tek satıcıya bağımlı olunan ya da stoklanacak mal
  from: number;
  goal: number;
  since: number;
}

/** Oyuncunun seçim vaadi: `measure` değeri `from`dan `goal`a varmış olmalı. */
export type PromiseKind = 'tax' | 'health' | 'works' | 'debt' | 'peace';
export interface ElectionPromise {
  kind: PromiseKind;
  from: number;
  goal: number;
  day: number;
  due: number | null; // hesabın sorulacağı gün; seçim kazanılınca belli olur
  met?: number; // sözün kesintisiz tutulduğu ilk gün
}

export interface ElectionResult {
  id: string;
  day: number;
  share: number; // iktidarın oyu
  needed: number;
  won: boolean; // iktidar kaldı
  temper?: PersonalityId; // yeni hükümetin tutumu
  backed?: 1 | -1; // oyuncunun tuttuğu taraf: iktidar ya da muhalefet
}

export interface ElectionsState {
  promise?: ElectionPromise;
  kept?: { kind: PromiseKind; day: number; ok: boolean }; // son vaadin sonucu
  last?: number; // oyuncunun son seçim günü
  backed: Record<string, { side: 1 | -1; day: number }>; // seçimi beklenen ülkede tutulan taraf
  past: ElectionResult[]; // oyuncuyu ilgilendirenler, yeniden eskiye, en çok 12
}

export interface PrioritiesState {
  active: Priority[]; // en çok üç
  closed: Record<string, number>; // tür|ülke → yeniden seçilebileceği gün
  won: { kind: PriorityKind; target?: string; day: number }[]; // yeniden eskiye, en çok 8
  total: number; // şimdiye dek tamamlanan
  swappedAt?: number;
}

export type YearGrade = 'A' | 'B' | 'C' | 'D' | 'E';

/** Yılbaşında çekilen fotoğraf: raporun başlangıç değerleri. */
export interface YearBase {
  day: number;
  gdp: Record<string, number>;
  armed: string[];
  me: { stability: number; support: number; debt: number; treaties: number; priorities: number; overlord: string | null } | null;
}

export type YearEvent =
  | { kind: 'rise'; id: string; by: number } // ekonomide atlanan sıra
  | { kind: 'warBegan' | 'warEnded' | 'warFought'; id: string; other: string } // saldıran ve savunan; `warFought` aynı yıl başlayıp bitti
  | { kind: 'annexed'; id: string; other: string; name?: string } // ilhak eden, silinen ve adı
  | { kind: 'nuclear'; id: string }
  | { kind: 'government'; id: string }; // seçimle iktidar değişti

export interface YearReport {
  year: number;
  partial: boolean; // yılın yalnız bir bölümü
  grade: YearGrade;
  score: number; // 0–100
  me: {
    growth: number;
    worldGrowth: number;
    rank: [number, number];
    stability: [number, number];
    support: [number, number];
    debt: [number, number]; // GSYİH oranı
    treaties: [number, number];
    priorities: number; // yıl içinde tamamlanan
    atWar: boolean;
    lost: boolean; // yıl içinde savaş kaybetti ya da bağlandı
    won: number; // yıl içinde kazandığı savaşlar
    victory: boolean; // oyunu bu yıl kazandı
  };
  world: YearEvent[];
}

/** Yıl içinde görülen savaş. */
export interface YearWar {
  id: string; // saldıran
  other: string;
  before: boolean; // yılbaşında sürüyordu
  ended: boolean;
  side?: true; // müttefikin savaşına girildi: raporda satır kaplamaz
  result?: 'won' | 'lost'; // oyuncunun savaşında
}

export interface Yearbook {
  base: YearBase;
  wars: YearWar[];
  read?: number; // oyuncunun okuduğu son raporun yılı
  reports: YearReport[]; // yeniden eskiye, en çok 10
}

/** Güvenlik Konseyi karar türleri: kınama, ambargo, ateşkes çağrısı. */
export type UnKind = 'condemn' | 'embargo' | 'ceasefire';
export type UnVote = 'yes' | 'no' | 'abstain';

export interface UnDraft {
  kind: UnKind;
  target: string;
  victim: string | null; // saldırıya uğrayan ülke; nükleer programda yok
  by: string;
  day: number;
  voteDay: number;
  lobbied: Record<string, 1 | -1>; // oyuncunun kulis yaptığı üyeler
  myVote?: UnVote;
  votes?: Record<string, UnVote>; // koltuk → seçtiği oy (çok oyunculu dünyada)
}

export interface UnResult {
  kind: UnKind;
  target: string;
  victim: string | null;
  by: string;
  day: number;
  yes: number;
  no: number;
  abstain: number;
  outcome: 'passed' | 'vetoed' | 'failed';
  vetoes: string[];
  assembly?: { yes: number; no: number; abstain: number; passed: boolean; repeat?: true }; // veto edilen tasarının Genel Kurul oylaması; `repeat`: iki yıl içinde yinelendiği için etkisiz
}

export interface UnitedNations {
  elected: Record<string, number>; // seçilmiş üye → görevinin bittiği yılbaşı
  draft: UnDraft | null;
  past: UnResult[]; // yeniden eskiye, en çok 12
  nextDay: number; // dünyanın yeni tasarı getirebileceği en erken gün
  raised: Record<string, number>; // konu → gündeme geldiği gün
  calls: Record<string, number>; // savaş → ateşkes çağrısının bittiği gün
  candidate?: true; // oyuncu bir sonraki seçime aday
  candidates?: string[]; // aday koltuklar (çok oyunculu dünyada)
}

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
  to?: string; // yalnız bu koltuğun göreceği kayıt (çok oyunculu dünyada)
}

export type TreatyType =
  | 'trade'
  | 'customsUnion'
  | 'energyPact'
  | 'investment'
  | 'creditLine'
  | 'nonAggression'
  | 'alliance'
  | 'militaryAccess'
  | 'militaryBase'
  | 'intelSharing'
  | 'researchPact';

export type TreatyCategory = 'economy' | 'defense' | 'science';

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

export interface Guarantee {
  guarantor: string;
  target: string;
  since: number;
}

export type EnvoyMission = 'improve' | 'undermine';

export interface Envoy {
  from: string;
  to: string;
  mission: EnvoyMission;
  since: number;
}

export type BlocKind = 'defense' | 'economic' | 'strategic';

export interface DiplomaticBloc {
  id: string;
  name: string;
  short: string;
  kind: BlocKind;
  leaderId: string;
  members: string[];
  formedDay: number;
}

export type UltimatumDemand = 'liftSanctions' | 'openTrade' | 'reparations' | 'vassalize' | 'endProgram';

export type IncomingProposalKind = 'treaty' | 'blocInvite' | 'guarantee' | 'protect' | 'peace'; // peace: savaştaki öteki oyuncunun barış teklifi; protect: gönderen, oyuncunun garantisini ister

export interface IncomingProposal {
  id: string;
  from: string;
  kind: IncomingProposalKind;
  treatyType?: TreatyType;
  blocId?: string;
  against?: string; // teklifin nedeni olarak adı verilen ortak rakip
  createdDay: number;
  expiresDay: number;
  summary: string;
}

/** Kaç günlük çip ve mineral stoku var, hedefi kaç gün. */
export interface Modernization {
  model: ModelId;
  count: number;
  until: number;
}

export interface DefenseStock {
  days: number;
  target: 90 | 180;
}

/** Üretimin kritik parçaları. */
export type PartId = 'hull' | 'engine' | 'electronics' | 'munitions';

export interface Recruitment {
  elite?: EliteId; // erlerden yetişen seçkin birlik: asker sayısı değişmez
  countryId: string;
  unitType: UnitType;
  modelId?: ModelId;
  cls?: ClassId; // sipariş edilen araç sınıfı
  count: number;
  arrives: number; // gün
  startedDay?: number;
  source?: 'domestic' | 'import';
  parts?: Partial<Record<PartId, string>>; // dışarıdan gelen parça → satıcı
  waiting?: PartId; // satıcısı kesilen parça: sipariş ilerlemez
}

export interface CombatBreakdown {
  attackerPower: number;
  defenderPower: number;
  airAdvantage: number; // -1..+1 (saldıran lehine pozitif)
  counterBonus: number; // saldıran birlik karşılaştırma çarpanı farkı
  synergyBonus: number; // saldıran müşterek harekât sinerji farkı
  navalSupport: number; // -1..+1 (saldıran lehine deniz üstünlüğü)
  attackerSupply: number; // 0.35..1.0
  defenderSupply: number; // 0.35..1.0
  attackerFuel?: number; // 0.45..1.0 yakıt/enerji ikmal yeterliliği
  defenderFuel?: number; // 0.45..1.0
  attackerAmmo?: number; // 0.35..1.0 cephane yeterliliği
  defenderAmmo?: number; // 0.35..1.0
  terrainBonus?: number; // savunan tarafın arazi savunma çarpanı (ör. 0.25 = +%25)
  supplyStretch?: number; // derin ilerleyişte uzayan ikmal hattı baskısı (0..0.18)
  entrenchmentBonus?: number; // cephede kazılan mevzi/tahkimat savunma bonusu (0..0.22)
  attackerExhaustion?: number; // 0..100
  defenderExhaustion?: number; // 0..100
  attackerPincer?: boolean; // iki cephede birden sıkışan taraf
  defenderPincer?: boolean;
  dailyDelta: number; // cephe günlük kontrol değişimi
  attackerLoss: number; // günlük saldıran kaybı (personel eşd.)
  defenderLoss: number; // günlük savunan kaybı (personel eşd.)
  attackerBranches: Forces; // cephede aktif saldıran 5 kol dağılımı
  attackerHits?: Partial<Record<ClassId, number>>; // o adımda yitirilen araç, sınıf sınıf
  defenderHits?: Partial<Record<ClassId, number>>;
  defenderBranches: Forces; // cephede aktif savunan 5 kol dağılımı
}

/** Cephede yürünen hedef: ikmal merkezi, hava üssü ya da sanayi bölgesi. */
export type AimGoal = 'supply' | 'airbase' | 'facility';
export interface AimSide {
  goal: AimGoal; // karşı toprakta yürüdüğü yer
  since: number;
  held: AimGoal[]; // karşı toprakta elinde tuttukları
  forts: AimGoal[]; // kendi toprağında tahkim ettikleri
}

/** Bir tarafın savaş boyunca verdiği kayıp: çatışma, hava bombardımanı, füze. */
export interface WarToll { fight: number; air: number; missile: number }
export interface War {
  aim?: { a?: AimSide; d?: AimSide };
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
  trenches?: number; // oyundan önce kazılmış siperler: cephenin hız çarpanı (0–1); yoksa 1
  entrenchment?: number; // savaş boyunca savunmada biriken mevzi tahkimatı (0..0.22)
  redLine?: number; // atlatılan nükleer kriz sayısı (kırmızı çizgi sırası)
  round?: WarRound; // bugünün açılmış emirleri
  next?: { a?: FrontOrder; d?: FrontOrder }; // sonraki sezon gününün gizli emirleri
  past?: [FrontOrder, FrontOrder][]; // son emirler: saldıran, savunan
  spied?: { by: string; order: FrontOrder }; // öğrenilen emir
  spies?: Record<string, number>; // bu savaşta kaç kez casusluk yapıldı
  pact?: Pact; // ortak harekâtın parçası
  focus?: { a?: ClassId; d?: ClassId }; // oyuncunun seçtiği öncelikli hedef; yoksa kurmay seçer
  aid?: { a?: Record<string, number>; d?: Record<string, number> }; // yardım eden ülke ve yardımın biteceği gün
  will?: { a: number; d: number }; // iki tarafın savaş iradesi, 0–100
  rescue?: string[]; // savunan işgal altındayken yardıma giren ya da çağrılanlar
  world?: true; // işgale karşı dünya devreye girdi
  toll?: { a: WarToll; d: WarToll }; // kaybın dökümü
  stake?: { a: number; d: number }; // savaş açılırken iki tarafın gücü; puanı bu belirler
}

/** Savaş ilanına verilen tepkinin basamağı: savaşa girer, boğazı kapatır, silah gönderir, yaptırım uygular, ticareti keser, kınar. */
export type WarReactionLevel = 'join' | 'strait' | 'arms' | 'sanction' | 'trade' | 'condemn';
/** Bir ülkenin aldığı önlem; savaş bitince yalnız burada yazılanlar geri alınır. */
export interface WarReaction {
  level: WarReactionLevel;
  strait?: StraitId;
  sanction?: boolean;
  good?: GoodId;
  late?: boolean; // cephe yarıyı geçerse savaşa girer
}
export interface WarReactions {
  attacker: string;
  defender: string;
  since: number;
  until?: number; // savunan düştüyse önlemlerin kalkacağı gün
  by: Record<string, WarReaction>;
}

export type FrontOrder = 'breach' | 'flank' | 'hold' | 'counter' | 'raid';
export interface WarRound {
  a: FrontOrder;
  d: FrontOrder;
  win: -1 | 0 | 1; // 1 = saldıranın emri üstün
  edge: number; // log2 güç oranına eklenen toplam; artı = saldıran
  run?: number; // aynı taraf kaç gündür üst üste yeniyor, bugün dahil
  day: number;
}

export type MoodId = 'calm' | 'energy' | 'arms' | 'trade' | 'coldWar' | 'famine' | 'debt';
/** Sezonun talihi: tohum, dünyanın hali ve oyuncuya son sorulan konular. */
export interface Fortune {
  seed: number;
  mood: MoodId;
  since: number;
  until: number;
  feuds?: { by: string; target: string; day: number }[]; // oyuncunun rakiplerinin husumet krizi günleri
  asked: Record<string, EventKind[]>; // ülke → son sorular (tekrar etmesin)
  last?: { countryId: string; kind: EventKind; won: boolean; day: number; text: string }; // son riskli seçimin sonucu
}

export type EventKind =
  | 'earthquake' | 'crisis' | 'boom' | 'govCrisis' | 'coup' | 'border' | 'discovery' | 'refugees' | 'pandemic' | 'tech' | 'rapprochement'
  // ülke kimliğine bağlı olaylar
  | 'opecCut' | 'shaleBoom' | 'pipelineDeal' | 'energyCrisis' | 'drought' | 'goodHarvest' | 'tourismBoom' | 'touristFlight'
  | 'factoryStrike' | 'techGiant' | 'cyberAttack' | 'investmentWave' | 'scandal' | 'protests' | 'electionPromises'
  | 'corruptionRing' | 'reformMovement' | 'nationalPride' | 'brainDrain'
  // dinamik ekonomi, cephe ve diplomasi olayları
  | 'costOfLiving' | 'warWeariness' | 'armsExportBoom' | 'diplomaticSummit'
  // duruma bağlı, riskli seçenekli kararlar (yalnız oyuncuya sorulur)
  | 'spyRing' | 'borderShow' | 'mediation' | 'defector' | 'oreTender' | 'officers' | 'frontRaid' | 'corridor' | 'worldFair' | 'offshoreDrill' | 'allyPlea' | 'smugglers' | 'debtDeal' | 'unity'
  // zincir olayları (yalnızca bir kararın sonucu olarak gelir)
  | 'opecRetaliation' | 'subsidyBill' | 'strikeWave' | 'scandalGrows' | 'unrestReturns' | 'billsArrive' | 'costOfLivingCrisis' | 'mineDisaster';

export interface ActiveEvent {
  kind: EventKind;
  countryId: string;
  start: number;
  end: number;
  growth: number; // yıllık büyüme etkisi
  stability: number; // günlük istikrar etkisi
  support?: number; // sürdüğü sürece halk desteği hedefine eklenen
  income?: number; // her adım hazineye giren (eksi: çıkan) para
  label?: string; // olay değil anlaşmaysa adı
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

export interface SecondarySanction {
  by: string; // yaptırımı uygulayan büyük güç
  target: string; // ikincil yaptırıma uğrayan ülke
  partnerId: string; // tepkiyi tetikleyen yaptırımlı ortak
  since: number;
  untilDay: number;
  strikes: number; // uyarı/ihlal sayısı (2+ tekrarda tam yaptırım riski)
}

export interface PendingWarCall {
  id: string;
  allyId: string;
  attackerId: string;
  reason: 'alliance' | 'guarantee' | 'bloc' | 'vassal';
  blocName?: string;
  day: number;
  offensive?: true; // `allyId` saldıran taraf: müttefikini açtığı savaşa çağırıyor
  pay?: Pact['pay'];
}

export interface NuclearArsenal {
  base: number; // silahlandığı günkü envanter
  since: number; // silahlandığı gün; 0: oyunun başından beri
}

export interface NuclearProgram {
  since: number;
  progress: number; // 0–1
  known?: true; // ortaya çıktı
}

/** Çok taraflı birliğin başlangıç tohumu. */
export interface InitialBlocSeed {
  id: string;
  name: string;
  short: string;
  kind: BlocKind;
  leaderId: string;
  members: string[];
}

/** Yeni oyunun başlangıç dünyası; verilmezse ülkeler birbirini tanımadan başlar. */
export interface StartWorld {
  relations: Record<string, number>; // `pairKey` → ilişkinin geri süzüldüğü taban değer
  treaties: [TreatyType, string, string][];
  sanctions: [string, string][]; // uygulayan, hedef
  guarantees: [string, string][]; // koruyan, korunan
  wars: { attacker: string; defender: string; control: number; since: number; trenches: number }[]; // `since` oyundan önceki gün: eksi
  mobilized: Record<string, number>; // savaş seferberliğindeki asker sayısı (veri kümesi barış mevcudunu verir)
  threats: Record<string, number>;
  stability: Record<string, number>;
  support: Record<string, number>;
  personalities: Record<string, PersonalityId>;
  elections: Record<string, number>; // sıradaki seçimin günü
  blocs: InitialBlocSeed[];
}

/** Oyuncunun yanıtını bekleyen kırmızı çizgi krizi. */
export interface Standoff {
  enemy: string;
  line: number; // aşılan çizginin sırası (0–2)
  day: number;
  since: number; // krizin çıktığı savaşın başlangıç günü: aynı ülkeyle sonraki savaşa taşınmaz
}

export interface NuclearState {
  arms: Record<string, NuclearArsenal>;
  programs: Record<string, NuclearProgram>;
  strikes: Record<string, number>; // tesisi vurulan ülke → vurulduğu gün
  fallout?: number; // dünya büyümesinin baskılandığı son gün
  standoff?: Standoff;
}

/** Çok oyunculu dünyada bir insan ülkesinin kendine ait alanları; adları `GameState`'tekilerle aynıdır. */
export interface Seat extends Pick<GameState, 'lastChanges' | 'pendingDecision' | 'pendingWarCall' | 'warCallQueue' | 'lastDecisionDay' | 'incomingProposals' | 'priorities' | 'auto' | 'moves' | 'elections' | 'yearbook' | 'victory'> {
  standoff?: Standoff;
  alerts?: TradeState['alerts'];
  away?: true; // oyuncu uzakta: ülkeyi danışman yürütür
}

/** Bir oyuncunun ötekine duyurduğu savaş; günü gelince başlar. */
export interface WarNotice {
  attacker: string;
  defender: string;
  day: number;
  calls?: { id: string; pay: Pact['pay'] }[]; // savaş başlayınca yanında girecek müttefikler
}

/** Koalisyonun ya da iddialı bir ülkenin duyurulan saldırısı; günü gelince güç yeterliyse savaşa döner. */
/** Ortak saldırının anlaşması: kuran, ortağı ve ona sözü verilen karşılık. */
export interface Pact {
  lead: string;
  ally: string;
  pay: 'land' | 'money' | 'none';
  since: number;
  split?: boolean; // hedef ortağı ayırdı
}

/** Birkaç ülkenin birlikte yönettiği uydu. Paylar yüzde, toplamı 100. */
export interface Joint {
  lead: string; // yöneten: uydunun bağlı olduğu ülke
  shares: Record<string, number>;
  since: number;
  votes?: Record<string, PolicyVote>; // ortakların yönetim oyu
  bids?: Record<string, { price: number; until: number }>; // oyuncu ortağa yapılan pay alım teklifi; para ayrılmıştır
}
/** Ortak yönetimde oylanan konular; garnizon yönetenin askeridir, oylanmaz. */
export interface PolicyVote { tax?: 'low' | 'mid' | 'high'; draft?: 'none' | 'open' | 'forced'; autonomy?: boolean }
/** Ortağın barış masası önerisi; `closed`: yanıtlandı, bu güne kadar yenisi gelmez. */
export interface PeaceTable { from: string; to: string; mode: 'ortak' | 'bolge'; until: number; human?: true; closed?: true }
export type SpoilsMode = 'zones' | 'joint' | 'single';
/** Birlikte kazanılan savaşın paylaşımı. */
export interface Spoils {
  day: number;
  mode: SpoilsMode;
  base: string; // ortaklığı kuran: toplam puan onun savaşından çıkar
  by: string; // barışı imzalayan
  shares: Record<string, number>;
  land: Record<string, number>; // bölgelere ayrıldıysa herkesin aldığı toprak
}

export interface PlannedAttack {
  pact?: Pact;
  target: string;
  by: string[];
  day: number;
  joint?: boolean; // koalisyonunki
}

export interface GameState {
  day: number; // 0 = START_DATE
  countries: Record<string, Country>;
  playerId: string | null; // tek kişilik oyunun oyuncusu; koltuklu dünyada yalnız `asSeat` içinde dolu
  seats?: Record<string, Seat>; // çok oyunculu dünya: insan ülkeleri
  warNotices?: WarNotice[];
  plannedAttacks?: PlannedAttack[]; // günü belli saldırılar: saldıranlar o güne kadar sınıra yığılır
  wonSince?: Record<string, number>; // savaş → tam zaferin barış masasını beklediği ilk gün
  difficulty: DifficultyId;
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
  armsTrades?: ArmsTrade[]; // son alışverişler, eskiden yeniye (diplomacy/arms.ts)
  armsSold?: Record<string, Partial<Record<UnitType, number>>>; // sezon başından beri satılan silah: ülke kendi ordusunu eritemez
  warReactions?: Record<string, WarReactions>; // savaş → dünyanın süren tepkileri (eski kayıtlarda yok)
  annexed: Record<string, string>; // ilhak edilen → ilhak eden
  cooldowns: Record<string, number>; // yaptırım / silah ticareti soğuma günleri
  rng: number; // tohumlu rastgelelik durumu
  fortune?: Fortune; // sezonun talihi (küçük test dünyalarında yok)
  activeEvents: ActiveEvent[];
  pendingDecision: PendingDecision | null; // oyuncunun karar vermesi beklenen olay
  pendingWarCall: PendingWarCall | null; // oyuncunun yanıtlaması gereken acil müttefik savaş çağrısı
  warCallQueue?: PendingWarCall[]; // aynı gün gelen, sırasını bekleyen öteki çağrılar
  lastDecisionDay: number;
  recentEvents: { kind: EventKind; countryId: string; day: number }[]; // son 30 günün olayları (harita işareti)
  energyPrice: number; // dünya enerji fiyatı endeksi, 1 = normal
  energyShock: number; // olaylardan gelen geçici fiyat sapması (sönümlenir)
  scheduledEvents: ScheduledEvent[];
  customModels: Record<ModelId, ModelDef>; // yerli savunma sanayii programlarıyla üretilen modeller
  occupations: Record<string, OccupiedTerritory>; // anahtar: ilhak edilen bölge ID
  contracts?: ArmsContract[]; // alımların günlük destek ödemeleri
  provinces?: Record<string, Province>;
  joint?: Record<string, Joint>; // birlikte yönetilen uydular
  tables?: Record<string, PeaceTable>; // anahtar: yenilen ülke
  spoils?: Record<string, Spoils>; // ülke başına son paylaşım
  landBack?: { from: string; to: string; share: number; how: 'freed' | 'sold' }[]; // haritada iade edilecek topraklar
  reparations: Reparation[]; // aktif savaş tazminatları
  truces: Record<string, number>; // anahtar: pairKey(a, b) → ateşkes bitiş günü
  coalitions: Record<string, Coalition>; // anahtar: tehdit hedef ülke ID
  guarantees: Record<string, Guarantee>; // anahtar: `${guarantor}>${target}`
  envoys: Envoy[]; // aktif diplomatik elçi görevlendirmeleri
  blocs: Record<string, DiplomaticBloc>; // çok taraflı bölgesel pakt ve birlikler
  incomingProposals: IncomingProposal[]; // YZ ülkelerinden oyuncuya gelen canlı teklifler
  secondarySanctions: Record<string, SecondarySanction>; // anahtar: `${by}>${target}`
  priorities?: PrioritiesState; // oyuncunun ulusal öncelikleri (eski kayıtlarda yok; ilk günde seçilir)
  auto?: Partial<Record<AutoTask, boolean>>; // danışmana bırakılan işler (yalnız oyuncunun komutlarını verir; simülasyon okumaz)
  moves?: PlayerMove[]; // oyuncunun son hamleleri ve o günkü değerler (yalnız ekran için; simülasyon okumaz)
  finance?: FinanceState; // maliye ve dış alacaklar (tutumsuz dünyada yok)
  elections?: ElectionsState; // oyuncunun seçim hamleleri ve son sonuçlar (ilk seçime dek yok)
  yearbook?: Yearbook; // yılbaşı fotoğrafı ve raporlar (eski kayıtlarda yok; ilk günde başlar)
  un?: UnitedNations; // Güvenlik Konseyi (eski kayıtlarda yok; ilk günde kurulur)
  victory?: VictoryState; // oyuncunun zafer yolları (eski kayıtlarda yok; ilk günde kurulur)
  personalities?: Record<string, PersonalityId>; // yapay zekâ tutumları (yoksa herkes dengeli)
  siege?: SiegeState; // savaşmadan sıkıştırma hamleleri ve göstergeleri
  trade?: TradeState; // ticaret ağı (eski kayıtlarda yok; yüklenirken kurulur)
  ambitions?: AmbitionState; // yapay zekâ ülkelerinin hedefleri (eski kayıtlarda yok; ilk ay içinde kurulur)
  nuclear?: NuclearState; // silahlar, programlar ve bekleyen kriz (küçük test dünyalarında yok)
  facilities?: FacilitiesState; // ulusal tesisler ve inşaat kuyruğu (Supreme Ruler dinamikleri)
  market?: WorldMarketState; // dinamik dünya pazarı fiyatları ve spot hacmi
  logistics?: LogisticsState; // cephane/yakıt stokları, ikmal sağlığı ve stratejik füzeler
}

export type FacilityId =
  | 'energyPlant'
  | 'agriComplex'
  | 'heavyIndustry'
  | 'chipFab'
  | 'armsFactory'
  | 'supplyDepot'
  | 'missileSilo';

export interface FacilityBuild {
  type: FacilityId;
  startedDay: number;
  untilDay: number;
  totalDays: number;
}

export interface CountryFacilities {
  counts: Record<FacilityId, number>;
  start?: Record<FacilityId, number>; // sezon başındaki tesisler
  building: FacilityBuild[];
  inflationHeat: number;
}

export interface FacilitiesState {
  byCountry: Record<string, CountryFacilities>;
}

export interface MarketGoodState {
  price: number;
  prevPrice: number;
  trend: number;
  history: number[];
  shock: number;
  globalBalance: number;
}

export interface WorldMarketState {
  goods: Record<GoodId, MarketGoodState>;
  lastSpotDay: Record<string, number>;
  dailyVolume: Record<string, number>;
}

export type MissileTargetKind = 'defense' | 'silo' | 'airbase' | 'supply' | 'facility' | 'front';

export interface MissileStrikeEvent {
  id: number;
  day: number;
  from: string;
  to: string;
  target: MissileTargetKind;
  intercepted: boolean; // hiçbiri isabet etmedi
  // Aşağıdakiler eski kayıtlardaki vuruşlarda yoktur
  fired?: number;
  hits?: number;
  before?: number; // hedefin vurulmadan önceki ve sonraki değeri (kalkan, hazır füze, cephane…)
  after?: number;
  days?: number; // onarımın kaç gün süreceği
}

export interface CountryLogistics {
  ammoDays: number; // 0..100
  fuelDays: number; // 0..100
  ammoNet: number; // günlük net değişim
  fuelNet: number; // günlük net değişim
  missiles: number; // hazır stratejik füze adedi
  missileProgress: number; // 0..1 yeni füze ilerlemesi
  lastStrikeDay: number;
  strikeCarry?: number; // önceki salvodan kalan isabet küsuratı (0–1)
  damage?: Partial<Record<MissileTargetKind, number>>; // füze hasarı (yüzde), her gün onarılır
}

export interface LogisticsState {
  byCountry: Record<string, CountryLogistics>;
  recentStrikes: MissileStrikeEvent[];
  nextStrikeId: number;
}

/** Bir ülkenin peşinde olduğu hedef: boyun eğdirmek, çevrelemek, korunmak, öne geçmek, kendine yetmek, dost çemberi. */
export type AmbitionKind = 'dominate' | 'contain' | 'shelter' | 'surpass' | 'selfRely' | 'circle';

export interface Ambition {
  kind: AmbitionKind;
  target: string | null; // hedefteki ülke; dost çemberinde null
  since: number;
  base: number; // seçildiği günkü ölçü: ilerlemenin sıfır noktası
  good?: GoodId; // yalnız kendine yetmekte
  known?: true; // oyuncu gizli niyeti öğrendi
  exposed?: number; // oyuncunun ifşa ettiği gün
  backed?: true; // oyuncu destekliyor
  knownTo?: string[]; // niyeti öğrenen koltuklar (çok oyunculu dünyada)
  backedBy?: string; // destekleyen koltuk
  hidden?: true; // çevrimiçi istemcide: hedefi olduğu bilinir, ne olduğu bilinmez
}

export interface AmbitionState {
  active: Record<string, Ambition>;
  rest: Record<string, number>; // ülke → yeniden hedef seçebileceği gün
}

/** Ticaret ağındaki mallar. */
export type GoodId = 'energy' | 'food' | 'industry' | 'chips';

/** Bir ülkenin bir maldaki dış tedariki. */
export interface GoodSupply {
  self: number; // öz yeterlilik: ihtiyacın yurt içinden karşılanan payı, 0–1
  shares: Record<string, number>; // tedarikçi → ithalattaki pay (toplam 1; öz yeterlilik 1 ise boş)
  stock: number; // kaç günlük ithalat
  target: number; // stok hedefi, gün
  blocked: string[]; // akışı kesik tedarikçiler
  cut: number; // ithalatın bugün kesik payı, 0–1
  adapt: number; // telafinin ilerlemesi, 0–1
  preferred?: readonly string[]; // oyuncunun yıldız verdiği tedarikçiler
  built?: number; // yerli üretim programlarının kazandırdığı öz yeterlilik, 0–1
  tech?: number; // teknolojilerden işlenen öz yeterlilik, 0–1
}

/** Bir malda bağımlılığı azaltan program; bedeli başlarken ödenmiştir. */
export interface DomesticProgram {
  good: GoodId;
  since: number;
  until: number;
}

/** Satıcının, akışı kesilen alıcılardan doğan kaybı. */
export interface SellerLoss {
  lost: number; // ihracatının kesilen payı, 0–1
  adapt: number; // yeni alıcı bulma ilerlemesi, 0–1
}

export interface ExportRestriction {
  by: string;
  target: string;
  good: GoodId;
  since: number;
  until: number | null; // null = kaldırılana dek
}

/** Kıyıdaş ülkenin kapattığı geçit; `targets` null ise herkese (tam), değilse yalnız adı geçenlere (seçici) kapalıdır. */
export interface StraitClosure {
  strait: StraitId;
  by: string;
  targets: Record<string, 'war' | 'peace'> | null; // 'war': savaş bitince kendiliğinden kalkar
  since: number;
  until?: number; // dünya krizi: bu güne dek savaşsız da kapalı tutulur, sonra kendiliğinden açılır
}

/** Savaşta düşmanın bütün deniz ticaretini kesen abluka. */
export interface Blockade {
  by: string;
  target: string;
  since: number;
  peace?: true; // savaş açmadan kurulan abluka (siege.ts yönetir)
}

/** Zorla açılan geçit: `until` gününe dek yeniden kapatılamaz. */
export interface ForcedPassage {
  by: string;
  against: string;
  until: number;
}

export interface TradeState {
  supply: Record<string, Record<GoodId, GoodSupply>>;
  exports: Record<GoodId, Record<string, number>>; // satıcının yıllık ihracatı (dolar), 30 günde bir yenilenir
  losses: Record<string, Partial<Record<GoodId, SellerLoss>>>; // yalnız kaybı olanlar
  restrictions: Record<string, ExportRestriction>; // anahtar restrictionKey(by, target, good)
  alerts: Record<string, { day: number; shown: number }>; // oyuncu uyarıları: son oluş ve son pencere günü
  closures?: Record<string, StraitClosure>; // anahtar `geçit:kapatan`
  blockades?: Record<string, Blockade>; // anahtar `kuran>hedef`
  forced?: Partial<Record<StraitId, ForcedPassage>>;
  programs?: Record<string, DomesticProgram>; // ülke → süren yerli üretim programı
  detours?: { key: string; needs: Record<string, number> }; // kapalı geçit yüzünden yolu uzayan ihtiyaç (0–1 payların toplamı)
}

/** Deniz ticaretinin geçtiği dar geçitler. */
export type StraitId = 'bosphorus' | 'hormuz' | 'suez' | 'mandeb' | 'malacca' | 'gibraltar' | 'panama';

export type PersonalityId = 'balanced' | 'expansionist' | 'pacifist' | 'mercantile';

export type VictoryPath = 'economic' | 'hegemony' | 'peace';

export interface VictoryState {
  baseShare: number; // oyuncunun başlangıçtaki dünya GSYİH payı
  baseAnnexed: string[]; // başlangıçta kime bağlı olursa olsun tüm bağlı topraklar (hegemonyaya sayılmaz)
  baseVassals?: string[]; // başlangıçta oyuncunun uyduları (eski kayıtlar için; hegemonyaya sayılmaz)
  basePartners?: string[]; // oyuna hazır gelen anlaşma ortakları (karışık dünyada yok)
  streaks: { economic: number; peace: number }; // koşulun kesintisiz sağlandığı gün sayısı
  achieved: { path: VictoryPath; day: number } | null;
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
