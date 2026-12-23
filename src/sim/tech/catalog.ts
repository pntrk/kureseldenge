import type { Country, GoodId, TechBranch, TechId } from '../types';

export interface TechEffects {
  infantryBonus?: number; // ör. +0.15 = %15
  armorBonus?: number;
  airBonus?: number;
  navyBonus?: number;
  dronesBonus?: number;
  gdpGrowth?: number; // yıllık ek büyüme
  taxEfficiency?: number; // vergi geliri çarpan artışı
  debtInterestCut?: number; // yıllık borç faizi indirimi
  stabilityBonus?: number; // hedef istikrar artışı
  productionCostCut?: number; // birlik üretim maliyet indirimi
  productionTimeCut?: number; // birlik üretim süresi indirimi
  supplyBonus?: number; // cephe lojistik kapasitesi artışı
  researchSpeed?: number; // Ar-Ge hızı çarpan artışı
  extraResearchSlot?: number; // ek eşzamanlı araştırma yuvası
  cyberDefense?: number; // düşman hava/SİHA ve yıpranma baskısı azaltımı
  electronicWarfare?: number; // düşman hava/SİHA etkinliğini kırar
  intelBonus?: number; // tüm cephelerde genel muharebe verimliliği
  jobsBonus?: number; // işsizlik hedefinden düşen puan
  inflationCut?: number; // enflasyon hedefinden düşen puan
  ventureYield?: number; // yurt dışı ortak yatırımın yıllık getirisine eklenen pay
  selfSupply?: Partial<Record<GoodId, number>>; // dışa bağımlılıktan düşen pay (0–1)
}

export interface TechDef {
  id: TechId;
  branch: TechBranch;
  tier: 1 | 2 | 3 | 4;
  name: string;
  short: string;
  description: string;
  cost: number; // gereken Ar-Ge puanı
  prereq: TechId | null;
  anyOf?: TechId[]; // bunlardan biri yeter
  rival?: TechId; // yol ayrımı: ikisinden yalnız biri
  summary: string;
  effects: TechEffects;
}

export const TECH_BRANCHES: readonly { id: TechBranch; label: string; color: string }[] = [
  { id: 'military', label: 'Askeri', color: '#df5b4f' },
  { id: 'defense', label: 'Kritik Parçalar', color: '#c9a27a' },
  { id: 'economy', label: 'Ekonomi', color: '#e5a93c' },
  { id: 'industry', label: 'Sanayi', color: '#4caf7d' },
  { id: 'cyber', label: 'Siber ve Uzay', color: '#4b94d6' },
  { id: 'energy', label: 'Enerji', color: '#e8854a' },
  { id: 'society', label: 'Toplum', color: '#b07fd8' },
];

export const TECHS: Record<TechId, TechDef> = {
  // ASKERİ DAL
  mil_infantry: {
    id: 'mil_infantry',
    branch: 'military',
    tier: 1,
    name: 'Modern Piyade Donanımı',
    short: 'Modern Piyade',
    description: 'Gece görüş, akıllı mühimmat ve modüler zırhlı yeleklerle piyade etkinliği artar.',
    cost: 120,
    prereq: null,
    summary: 'Piyade gücü +%18, lojistik +%5',
    effects: { infantryBonus: 0.18, supplyBonus: 0.05 },
  },
  mil_armor: {
    id: 'mil_armor',
    branch: 'military',
    tier: 2,
    name: 'Reaktif Zırh ve Aktif Koruma',
    short: 'Reaktif Zırh',
    description: 'Tanksavar tehditlerine karşı aktif koruma sistemleri zırhlı birliklerin yarma gücünü yükseltir.',
    cost: 250,
    prereq: 'mil_infantry',
    summary: 'Zırhlı gücü +%24, Piyade +%6',
    effects: { armorBonus: 0.24, infantryBonus: 0.06 },
  },
  mil_air: {
    id: 'mil_air',
    branch: 'military',
    tier: 3,
    name: '5. Nesil Hava Üstünlüğü',
    short: '5. Nesil Hava',
    description: 'Düşük radar görünürlüklü savaş uçakları ve uzun menzilli füzeler gökyüzünde hakimiyet kurar.',
    cost: 460,
    prereq: 'mil_armor',
    summary: 'Hava gücü +%28, Deniz +%12',
    effects: { airBonus: 0.28, navyBonus: 0.12 },
  },
  mil_hypersonic: {
    id: 'mil_hypersonic',
    branch: 'military',
    tier: 4,
    name: 'Otonom SİHA Sürüleri ve Hipersonik',
    short: 'Hipersonik & Sürü',
    description: 'Yapay zekâ güdümlü sürü SİHA ve hipersonik füze sistemleri savunma hatlarını aşar.',
    cost: 720,
    prereq: 'mil_air',
    rival: 'mil_fleet',
    summary: 'SİHA/Füze +%35, Hava +%10, Deniz +%10',
    effects: { dronesBonus: 0.35, airBonus: 0.1, navyBonus: 0.1 },
  },

  // KRİTİK PARÇALAR DALI: her teknoloji bir kritik parçayı yerlileştirir (src/sim/military/parts.ts)
  def_munitions: {
    id: 'def_munitions',
    branch: 'defense',
    tier: 2,
    name: 'Akıllı Mühimmat',
    short: 'Akıllı Mühimmat',
    description: 'Güdüm kitleri ve hassas füzeler artık kendi fabrikalarından çıkar.',
    cost: 250,
    prereq: 'mil_infantry',
    summary: '3. düzey mühimmat yerli olur, Piyade ve SİHA +%5',
    effects: { infantryBonus: 0.05, dronesBonus: 0.05 },
  },
  def_engine: {
    id: 'def_engine',
    branch: 'defense',
    tier: 3,
    name: 'Yerli Motor Ailesi',
    short: 'Yerli Motor',
    description: 'Tank, SİHA ve gemi motorları için ortak bir yerli güç grubu geliştirilir.',
    cost: 460,
    prereq: 'ind_modular',
    summary: '3. düzey motor yerli olur, Zırhlı +%5',
    effects: { armorBonus: 0.05 },
  },
  def_aesa: {
    id: 'def_aesa',
    branch: 'defense',
    tier: 3,
    name: 'AESA Radar ve Sensörler',
    short: 'AESA Radar',
    description: 'Elektronik taramalı radarlar uçaklara ve gemilere çok daha uzağı gösterir.',
    cost: 460,
    prereq: 'cyb_satellites',
    summary: '4. düzey elektronik yerli olur, Hava +%5',
    effects: { airBonus: 0.05 },
  },
  def_composite: {
    id: 'def_composite',
    branch: 'defense',
    tier: 3,
    name: 'Kompozit ve Düşük Görünürlük',
    short: 'Kompozit Gövde',
    description: 'Hafif kompozit gövdeler ve radar soğurucu kaplamalar yeni nesil platformların önünü açar.',
    cost: 460,
    prereq: 'mil_armor',
    summary: '4. düzey gövde yerli olur, Hava +%5',
    effects: { airBonus: 0.05 },
  },
  def_guidance: {
    id: 'def_guidance',
    branch: 'defense',
    tier: 4,
    name: 'Uzun Menzilli Güdüm',
    short: 'Uzun Menzil Güdüm',
    description: 'Seyir füzeleri ve görüş ötesi hava füzeleri uydu verisiyle hedefini bulur.',
    cost: 720,
    prereq: 'def_munitions',
    anyOf: ['cyb_satellites'],
    summary: '4. düzey mühimmat yerli olur, SİHA ve Deniz +%5',
    effects: { dronesBonus: 0.05, navyBonus: 0.05 },
  },
  def_turbofan: {
    id: 'def_turbofan',
    branch: 'defense',
    tier: 4,
    name: 'Turbofan ve Gemi Türbini',
    short: 'Turbofan',
    description: 'Dünyada bir avuç ülkenin yaptığı jet motorları ve gemi türbinleri yerli üretime geçer.',
    cost: 720,
    prereq: 'def_engine',
    summary: '4. düzey motor yerli olur, Hava ve Deniz +%5',
    effects: { airBonus: 0.05, navyBonus: 0.05 },
  },

  // EKONOMİ DALI
  eco_digital: {
    id: 'eco_digital',
    branch: 'economy',
    tier: 1,
    name: 'Dijital Maliye ve Vergi Reformu',
    short: 'Dijital Maliye',
    description: 'Kayıt dışı ekonomiyi azaltan dijital tahsilat sistemi hazine gelirlerini artırır.',
    cost: 120,
    prereq: null,
    summary: 'Vergi verimliliği +%8, yıllık büyüme +%0,4',
    effects: { taxEfficiency: 0.08, gdpGrowth: 0.004 },
  },
  eco_finance: {
    id: 'eco_finance',
    branch: 'economy',
    tier: 2,
    name: 'Küresel Sermaye Merkezi',
    short: 'Sermaye Merkezi',
    description: 'Derin finans piyasaları borçlanma maliyetini düşürür ve yatırım akışını hızlandırır.',
    cost: 250,
    prereq: 'eco_digital',
    summary: 'Borç faizi −%0,8, yıllık büyüme +%0,6',
    effects: { debtInterestCut: 0.008, gdpGrowth: 0.006 },
  },
  eco_green: {
    id: 'eco_green',
    branch: 'economy',
    tier: 3,
    name: 'Temiz Enerji Dönüşümü',
    short: 'Temiz Enerji',
    description: 'Enerji bağımsızlığı dış şoklara karşı dayanıklılığı ve toplumsal istikrarı güçlendirir.',
    cost: 460,
    prereq: 'eco_finance',
    summary: 'Yıllık büyüme +%0,8, istikrar hedefi +5, enerji bağımlılığı −10 puan',
    effects: { gdpGrowth: 0.008, stabilityBonus: 5, selfSupply: { energy: 0.1 } },
  },
  eco_ai: {
    id: 'eco_ai',
    branch: 'economy',
    tier: 4,
    name: 'Yapay Zekâ Verimlilik Ekonomisi',
    short: 'YZ Ekonomisi',
    description: 'Tüm sektörlerde üretkenlik sıçraması GSYİH büyümesini ve Ar-Ge hızını kalıcı olarak yükseltir.',
    cost: 720,
    prereq: 'eco_green',
    summary: 'Yıllık büyüme +%1,2, Ar-Ge hızı +%25',
    effects: { gdpGrowth: 0.012, researchSpeed: 0.25 },
  },

  // SANAYİ DALI
  ind_ports: {
    id: 'ind_ports',
    branch: 'industry',
    tier: 1,
    name: 'Akıllı Liman ve Ulaşım Ağı',
    short: 'Akıllı Limanlar',
    description: 'Modern demiryolu ve derin su limanları hem ticareti hem de deniz lojistiğini hızlandırır.',
    cost: 120,
    prereq: null,
    summary: 'Lojistik +%12, Deniz gücü +%12, büyüme +%0,3',
    effects: { supplyBonus: 0.12, navyBonus: 0.12, gdpGrowth: 0.003 },
  },
  ind_modular: {
    id: 'ind_modular',
    branch: 'industry',
    tier: 2,
    name: 'Modüler Savunma Sanayii',
    short: 'Savunma Sanayii',
    description: 'Yerli üretim hatları askeri teçhizat maliyetini ve teslimat süresini belirgin biçimde düşürür.',
    cost: 250,
    prereq: 'ind_ports',
    summary: 'Üretim maliyeti −%18, üretim süresi −%18',
    effects: { productionCostCut: 0.18, productionTimeCut: 0.18 },
  },
  ind_automation: {
    id: 'ind_automation',
    branch: 'industry',
    tier: 3,
    name: 'Endüstriyel Otomasyon',
    short: 'Otomasyon',
    description: 'Robotik üretim ve gelişmiş Ar-Ge laboratuvarları aynı anda iki teknoloji araştırmasına izin verir.',
    cost: 460,
    prereq: 'ind_modular',
    summary: '+1 eşzamanlı Ar-Ge yuvası, Ar-Ge hızı +%15, sanayi bağımlılığı −5 puan',
    effects: { extraResearchSlot: 1, researchSpeed: 0.15, selfSupply: { industry: 0.05 } },
  },
  ind_logistics: {
    id: 'ind_logistics',
    branch: 'industry',
    tier: 4,
    name: 'Stratejik Lojistik ve Seri Üretim',
    short: 'Stratejik Lojistik',
    description: 'Derin stratejik stoklar ve hızlı ikmal hatları uzun savaşlarda yıpranmayı minimuma indirir.',
    cost: 720,
    prereq: 'ind_automation',
    summary: 'Lojistik +%22, üretim süresi −%15, maliyet −%10',
    effects: { supplyBonus: 0.22, productionTimeCut: 0.15, productionCostCut: 0.1 },
  },

  // SİBER VE UZAY DALI
  cyb_shield: {
    id: 'cyb_shield',
    branch: 'cyber',
    tier: 1,
    name: 'Ulusal Siber Kalkan',
    short: 'Siber Kalkan',
    description: 'Kritik altyapı ve komuta ağları siber saldırılara ve karıştırmaya karşı güçlendirilir.',
    cost: 120,
    prereq: null,
    summary: 'Siber savunma +%15, istikrar hedefi +3',
    effects: { cyberDefense: 0.15, stabilityBonus: 3 },
  },
  cyb_satellites: {
    id: 'cyb_satellites',
    branch: 'cyber',
    tier: 2,
    name: 'Uydu Keşif ve Hedefleme Ağı',
    short: 'Uydu Keşif',
    description: 'Gerçek zamanlı uydu istihbaratı tüm birliklerin isabet ve cephe koordinasyonunu yükseltir.',
    cost: 250,
    prereq: 'cyb_shield',
    summary: 'Genel muharebe +%10, SİHA/Füze +%15',
    effects: { intelBonus: 0.1, dronesBonus: 0.15 },
  },
  cyb_ew: {
    id: 'cyb_ew',
    branch: 'cyber',
    tier: 3,
    name: 'Elektronik Harp ve Karıştırma',
    short: 'Elektronik Harp',
    description: 'Düşman radar, uydu ve İHA haberleşmesini bastırarak rakip hava/SİHA gücünü zayıflatır.',
    cost: 460,
    prereq: 'cyb_satellites',
    summary: 'Düşman Hava/SİHA etkinliği −%20, Ar-Ge +%10',
    effects: { electronicWarfare: 0.2, researchSpeed: 0.1 },
  },
  cyb_quantum: {
    id: 'cyb_quantum',
    branch: 'cyber',
    tier: 4,
    name: 'Kuantum Komuta ve Siber Harekât',
    short: 'Kuantum Komuta',
    description: 'Kırılamaz kuantum iletişim ve gerçek zamanlı komuta ağı tüm orduya belirleyici üstünlük sağlar.',
    cost: 720,
    prereq: 'cyb_ew',
    rival: 'cyb_space',
    summary: 'Genel muharebe +%15, Siber savunma +%20, Ar-Ge +%20',
    effects: { intelBonus: 0.15, cyberDefense: 0.2, researchSpeed: 0.2 },
  },

  // YAN DALLAR VE YOL AYRIMLARI
  mil_airdefense: {
    id: 'mil_airdefense',
    branch: 'military',
    tier: 2,
    name: 'Katmanlı Hava Savunması',
    short: 'Hava Savunması',
    description: 'Kısa, orta ve uzun menzilli bataryalar tek komuta ağında birleşir.',
    cost: 250,
    prereq: 'mil_infantry',
    summary: 'Düşman Hava/SİHA etkinliği −%12, istikrar hedefi +1',
    effects: { electronicWarfare: 0.12, stabilityBonus: 1 },
  },
  mil_fleet: {
    id: 'mil_fleet',
    branch: 'military',
    tier: 4,
    name: 'Açık Deniz Donanması',
    short: 'Açık Deniz Filosu',
    description: 'Uçak gemisi grupları ve denizaltılar gücü okyanusların ötesine taşır.',
    cost: 720,
    prereq: 'mil_air',
    rival: 'mil_hypersonic',
    summary: 'Deniz gücü +%35, lojistik +%12',
    effects: { navyBonus: 0.35, supplyBonus: 0.12 },
  },
  eco_platform: {
    id: 'eco_platform',
    branch: 'economy',
    tier: 2,
    name: 'Dijital Ticaret Platformları',
    short: 'Dijital Ticaret',
    description: 'Küçük işletmeler dünyaya satar; yurt dışındaki yatırımların getirisi artar.',
    cost: 250,
    prereq: 'eco_digital',
    summary: 'Büyüme +%0,3, ortak yatırım getirisi +3 puan',
    effects: { gdpGrowth: 0.003, ventureYield: 0.03 },
  },
  eco_currency: {
    id: 'eco_currency',
    branch: 'economy',
    tier: 3,
    name: 'Dijital Para ve Fiyat İstikrarı',
    short: 'Dijital Para',
    description: 'Merkez bankasının dijital parası ödemeleri izlenir, fiyatları öngörülür kılar.',
    cost: 460,
    prereq: 'eco_finance',
    summary: 'Enflasyon hedefi −2 puan, vergi verimliliği +%4',
    effects: { inflationCut: 2, taxEfficiency: 0.04 },
  },
  ind_chips: {
    id: 'ind_chips',
    branch: 'industry',
    tier: 3,
    name: 'Yerli Çip Sanayii',
    short: 'Çip Sanayii',
    description: 'Tasarımdan paketlemeye yerli yarı iletken zinciri kurulur.',
    cost: 460,
    prereq: 'ind_modular',
    summary: 'Çip bağımlılığı −15 puan, büyüme +%0,2',
    effects: { selfSupply: { chips: 0.15 }, gdpGrowth: 0.002 },
  },
  cyb_space: {
    id: 'cyb_space',
    branch: 'cyber',
    tier: 4,
    name: 'Uzay Ekonomisi',
    short: 'Uzay Ekonomisi',
    description: 'Yeniden kullanılabilir roketler ve uydu ağları yeni bir sanayi doğurur.',
    cost: 720,
    prereq: 'cyb_ew',
    rival: 'cyb_quantum',
    summary: 'Büyüme +%0,6, Ar-Ge hızı +%15',
    effects: { gdpGrowth: 0.006, researchSpeed: 0.15 },
  },

  // ENERJİ DALI
  nrg_grid: {
    id: 'nrg_grid',
    branch: 'energy',
    tier: 1,
    name: 'Akıllı Şebeke',
    short: 'Akıllı Şebeke',
    description: 'Kayıpları azaltan şebeke aynı enerjiyle daha çok iş gördürür.',
    cost: 120,
    prereq: null,
    summary: 'Enerji bağımlılığı −4 puan, büyüme +%0,1',
    effects: { selfSupply: { energy: 0.04 }, gdpGrowth: 0.001 },
  },
  nrg_storage: {
    id: 'nrg_storage',
    branch: 'energy',
    tier: 2,
    name: 'Enerji Depolama',
    short: 'Enerji Depolama',
    description: 'Dev bataryalar ve gaz depoları fiyat dalgalarını yumuşatır.',
    cost: 250,
    prereq: 'nrg_grid',
    summary: 'Enerji bağımlılığı −5 puan, enflasyon hedefi −0,7 puan',
    effects: { selfSupply: { energy: 0.05 }, inflationCut: 0.7 },
  },
  nrg_nuclear: {
    id: 'nrg_nuclear',
    branch: 'energy',
    tier: 3,
    name: 'Yeni Nesil Nükleer Santral',
    short: 'Nükleer Santral',
    description: 'Küçük modüler reaktörler sanayiye kesintisiz ve ucuz elektrik verir.',
    cost: 460,
    prereq: 'nrg_storage',
    rival: 'nrg_renewable',
    summary: 'Enerji bağımlılığı −14 puan, büyüme +%0,3',
    effects: { selfSupply: { energy: 0.14 }, gdpGrowth: 0.003 },
  },
  nrg_renewable: {
    id: 'nrg_renewable',
    branch: 'energy',
    tier: 3,
    name: 'Güneş ve Rüzgâr Seferberliği',
    short: 'Güneş ve Rüzgâr',
    description: 'Yerel üretim yaygınlaşır; yeni iş alanları açılır, hava temizlenir.',
    cost: 460,
    prereq: 'nrg_storage',
    rival: 'nrg_nuclear',
    summary: 'Enerji bağımlılığı −10 puan, istikrar hedefi +2, işsizlik −0,5 puan',
    effects: { selfSupply: { energy: 0.1 }, stabilityBonus: 2, jobsBonus: 0.5 },
  },
  nrg_fusion: {
    id: 'nrg_fusion',
    branch: 'energy',
    tier: 4,
    name: 'Füzyon Enerjisi',
    short: 'Füzyon',
    description: 'Neredeyse sınırsız enerji ekonominin tavanını yükseltir.',
    cost: 800,
    prereq: null,
    anyOf: ['nrg_nuclear', 'nrg_renewable'],
    summary: 'Enerji bağımlılığı −15 puan, büyüme +%0,6',
    effects: { selfSupply: { energy: 0.15 }, gdpGrowth: 0.006 },
  },

  // TOPLUM DALI
  soc_health: {
    id: 'soc_health',
    branch: 'society',
    tier: 1,
    name: 'Dijital Sağlık',
    short: 'Dijital Sağlık',
    description: 'Uzaktan tanı ve ortak sağlık kaydı hizmeti en uzak köye taşır.',
    cost: 120,
    prereq: null,
    summary: 'İstikrar hedefi +2',
    effects: { stabilityBonus: 2 },
  },
  soc_farming: {
    id: 'soc_farming',
    branch: 'society',
    tier: 2,
    name: 'Akıllı Tarım',
    short: 'Akıllı Tarım',
    description: 'Sensörler, damla sulama ve yeni tohumlar sofrayı içeriden kurar.',
    cost: 250,
    prereq: 'soc_health',
    summary: 'Gıda bağımlılığı −12 puan, enflasyon hedefi −0,8 puan',
    effects: { selfSupply: { food: 0.12 }, inflationCut: 0.8 },
  },
  soc_talent: {
    id: 'soc_talent',
    branch: 'society',
    tier: 3,
    name: 'Yetenek Seferberliği',
    short: 'Yetenek',
    description: 'Meslek okulları ve burslar gençleri yeni sektörlere hazırlar.',
    cost: 460,
    prereq: 'soc_farming',
    summary: 'İşsizlik −1 puan, Ar-Ge hızı +%12',
    effects: { jobsBonus: 1, researchSpeed: 0.12 },
  },
  soc_biotech: {
    id: 'soc_biotech',
    branch: 'society',
    tier: 4,
    name: 'Biyoteknoloji Devrimi',
    short: 'Biyoteknoloji',
    description: 'Gen tedavileri ve biyo-üretim hem ömrü hem ihracatı uzatır.',
    cost: 720,
    prereq: 'soc_talent',
    summary: 'Büyüme +%0,5, istikrar hedefi +2, gıda bağımlılığı −5 puan',
    effects: { gdpGrowth: 0.005, stabilityBonus: 2, selfSupply: { food: 0.05 } },
  },
};

export const TECH_IDS = Object.keys(TECHS) as TechId[];

/** Bir ülkenin varabileceği en çok teknoloji: her yol ayrımında biri seçilir. */
export const TECH_MAX = TECH_IDS.length - TECH_IDS.filter((id) => TECHS[id].rival).length / 2;

const COMMON_TECHS = 5; // buraya dek herkes aynı bedeli öder
const BREADTH_COST = 0.07;

/** Bugün başlarsa gereken Ar-Ge puanı: birikim genişledikçe yeni alan açmak pahalanır, seçim önemini korur. */
export const techCost = (c: Pick<Country, 'techs'>, id: TechId): number => Math.round(TECHS[id].cost * (1 + BREADTH_COST * Math.max(0, c.techs.length - COMMON_TECHS)));
