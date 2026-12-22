import type { GoodId, TechBranch, TechId } from '../types';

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
  summary: string;
  effects: TechEffects;
}

export const TECH_BRANCHES: readonly { id: TechBranch; label: string; color: string }[] = [
  { id: 'military', label: 'Askeri', color: '#df5b4f' },
  { id: 'economy', label: 'Ekonomi', color: '#e5a93c' },
  { id: 'industry', label: 'Sanayi', color: '#4caf7d' },
  { id: 'cyber', label: 'Siber ve Uzay', color: '#4b94d6' },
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
    cost: 220,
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
    cost: 340,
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
    cost: 480,
    prereq: 'mil_air',
    summary: 'SİHA/Füze +%35, Hava +%10, Deniz +%10',
    effects: { dronesBonus: 0.35, airBonus: 0.1, navyBonus: 0.1 },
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
    cost: 220,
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
    cost: 340,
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
    cost: 480,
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
    cost: 220,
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
    cost: 340,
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
    cost: 480,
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
    cost: 220,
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
    cost: 340,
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
    cost: 480,
    prereq: 'cyb_ew',
    summary: 'Genel muharebe +%15, Siber savunma +%20, Ar-Ge +%20',
    effects: { intelBonus: 0.15, cyberDefense: 0.2, researchSpeed: 0.2 },
  },
};

export const TECH_IDS = Object.keys(TECHS) as TechId[];
