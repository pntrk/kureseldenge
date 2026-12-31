// 17 dünya bölgesi hâkimiyeti, 1,5x karakter puan çarpanı, 40 ülkeye özgü imza hedefleri ve Yeni Dünya Düzeni finali.
import { STRAITS } from '../data/trade';
import { blocsOf } from '../sim/diplomacy/actions';
import { canControl } from '../sim/trade/straits';
import { tx } from '../i18n';
import type { GameState, StraitId } from '../sim/types';
import type { Karakter } from './tepki';

export const DUZEN_SURE = 72; // 3 sezon günü (72 oyun günü) kesintisiz koruma
export const IMZA_PUAN = 200;
export const BOLGE_GUN_PERİYOT = 24; // 1 sezon günü = 24 oyun günü

export interface BolgeTanimi {
  id: string;
  ad: string;
  yildiz: 1 | 2 | 3;
  ulkeler: readonly string[];
}

export const BOLGELER: readonly BolgeTanimi[] = [
  { id: 'bati_avrupa', ad: tx('Batı Avrupa'), yildiz: 3, ulkeler: ['AUT', 'BEL', 'CHE', 'IRL', 'LUX', 'NLD', 'PRT', 'AND', 'LIE', 'MCO', 'SMR', 'MLT'] },
  { id: 'kuzey_avrupa', ad: tx('Kuzey Avrupa'), yildiz: 2, ulkeler: ['DNK', 'EST', 'FIN', 'ISL', 'LTU', 'LVA', 'NOR'] },
  { id: 'dogu_avrupa', ad: tx('Doğu Avrupa'), yildiz: 2, ulkeler: ['BLR', 'CZE', 'HUN', 'MDA', 'ROU', 'SVK'] },
  { id: 'balkanlar', ad: tx('Balkanlar'), yildiz: 2, ulkeler: ['ALB', 'BGR', 'BIH', 'HRV', 'MKD', 'MNE', 'SRB', 'SVN', 'XKX'] },
  { id: 'dogu_akdeniz', ad: tx('Doğu Akdeniz'), yildiz: 2, ulkeler: ['CYP', 'CYN', 'ISR', 'JOR', 'LBN', 'PSE', 'SYR'] },
  { id: 'korfez', ad: tx('Körfez'), yildiz: 3, ulkeler: ['ARE', 'BHR', 'KWT', 'OMN', 'QAT', 'YEM'] },
  { id: 'kafkas_orta_asya', ad: tx('Kafkasya ve Orta Asya'), yildiz: 2, ulkeler: ['ARM', 'GEO', 'KGZ', 'MNG', 'TJK', 'TKM', 'UZB'] },
  { id: 'guney_asya', ad: tx('Güney Asya'), yildiz: 1, ulkeler: ['BTN', 'LKA', 'MDV', 'NPL'] },
  { id: 'guneydogu_asya', ad: tx('Güneydoğu Asya'), yildiz: 3, ulkeler: ['BRN', 'KHM', 'LAO', 'MMR', 'MYS', 'SGP', 'TLS'] },
  { id: 'okyanusya', ad: tx('Okyanusya'), yildiz: 2, ulkeler: ['FJI', 'FSM', 'KIR', 'MHL', 'NRU', 'NZL', 'PLW', 'PNG', 'SLB', 'TON', 'VUT', 'WSM'] },
  { id: 'kuzey_afrika', ad: tx('Kuzey Afrika'), yildiz: 1, ulkeler: ['LBY', 'MRT', 'SDN', 'TUN'] },
  { id: 'bati_afrika', ad: tx('Batı Afrika'), yildiz: 2, ulkeler: ['BEN', 'BFA', 'CIV', 'CPV', 'GHA', 'GIN', 'GMB', 'GNB', 'LBR', 'MLI', 'NER', 'NGA', 'SEN', 'SLE', 'TGO'] },
  { id: 'orta_afrika', ad: tx('Orta Afrika'), yildiz: 2, ulkeler: ['AGO', 'CAF', 'CMR', 'COD', 'COG', 'GAB', 'GNQ', 'STP', 'TCD', 'SSD'] },
  { id: 'dogu_afrika', ad: tx('Doğu Afrika'), yildiz: 2, ulkeler: ['BDI', 'DJI', 'ERI', 'RWA', 'SOM', 'TZA', 'UGA'] },
  { id: 'guney_afrika', ad: tx('Güney Afrika'), yildiz: 2, ulkeler: ['BWA', 'COM', 'LSO', 'MDG', 'MOZ', 'MUS', 'MWI', 'NAM', 'SWZ', 'SYC', 'ZMB', 'ZWE'] },
  { id: 'orta_amerika', ad: tx('Orta Amerika ve Karayipler'), yildiz: 2, ulkeler: ['ATG', 'BHS', 'BLZ', 'BRB', 'CRI', 'CUB', 'DMA', 'DOM', 'GRD', 'GTM', 'HND', 'HTI', 'JAM', 'KNA', 'LCA', 'NIC', 'PAN', 'SLV', 'TTO', 'VCT'] },
  { id: 'guney_amerika', ad: tx('Güney Amerika'), yildiz: 2, ulkeler: ['BOL', 'CHL', 'ECU', 'GUY', 'PER', 'PRY', 'SUR', 'URY', 'VEN'] },
];

export const BOLGE_RENK: Record<string, string> = {
  bati_avrupa: '#4f86e8',
  kuzey_avrupa: '#5ec2d8',
  dogu_avrupa: '#8c72d9',
  balkanlar: '#d97b54',
  dogu_akdeniz: '#e0a93b',
  korfez: '#2da67b',
  kafkas_orta_asya: '#4db8b0',
  guney_asya: '#e38d42',
  guneydogu_asya: '#c95c68',
  okyanusya: '#56a8c4',
  kuzey_afrika: '#d4b359',
  bati_afrika: '#6fb359',
  orta_afrika: '#3e8c6e',
  dogu_afrika: '#a8b846',
  guney_afrika: '#489e8e',
  orta_amerika: '#d66f98',
  guney_amerika: '#4da852',
};

const ULKE_BOLGE: Record<string, BolgeTanimi> = Object.fromEntries(
  BOLGELER.flatMap((b) => b.ulkeler.map((id) => [id, b] as const)),
);

export function ulkeBolgesi(id: string): BolgeTanimi | null {
  return ULKE_BOLGE[id] ?? null;
}

export const KARAKTER_CARPAN_AD: Record<Karakter, string> = {
  fatih: tx('Savaş zaferi, cephe emirleri, toprak ve bölge hâkimiyeti 1,5x puan verir.'),
  kale: tx('Savaş zaferi, caydırma ve alınan toprak 1,5x puan verir.'),
  tuccar: tx('Anlaşmalar, ortak tesisler, silah ticareti ve bölge hâkimiyeti 1,5x puan verir.'),
  sanayici: tx('Yerli silah modelleri, yükseltme, ortak tesis ve silah ihracatı 1,5x puan verir.'),
  mucit: tx('Teknoloji geliştirme, model yükseltme ve teknoloji paylaşımı 1,5x puan verir.'),
  diplomat: tx('Anlaşmalar, BM kararları, birlik, uydular ve istekler 1,5x puan verir.'),
  enerji: tx('Anlaşmalar, ortak tesis, istekler ve bölge hâkimiyeti 1,5x puan verir.'),
  kurtarici: tx('Koruma garantisi, BM kararları, birlik, istekler ve teknoloji paylaşımı 1,5x puan verir.'),
};

const CARPAN_ALANLAR: Record<Karakter, ReadonlySet<string>> = {
  fatih: new Set(['savas', 'emir', 'ilhak', 'toprakAl', 'bolge']),
  kale: new Set(['savas', 'caydir', 'toprakAl']),
  tuccar: new Set(['anlasma', 'silah', 'bolge', 'tesis']),
  sanayici: new Set(['model', 'silah', 'tesis', 'yukselt']),
  mucit: new Set(['teknoloji', 'tekPaylas', 'yukselt']),
  diplomat: new Set(['anlasma', 'birlik', 'uydu', 'istek', 'bm']),
  enerji: new Set(['anlasma', 'istek', 'bolge', 'tesis']),
  kurtarici: new Set(['garanti', 'istek', 'birlik', 'tekPaylas', 'bm']),
};

/** Pozitif puan kazanımında karakterin 1,5x çarpanını döndürür. */
export function karakterCarpan(karakter: Karakter, alan: string, hamPuan: number): number {
  if (hamPuan <= 0) return 1;
  return CARPAN_ALANLAR[karakter].has(alan) ? 1.5 : 1;
}

export interface BolgeDurum {
  id: string;
  ad: string;
  yildiz: 1 | 2 | 3;
  elinde: number;
  gereken: number;
  toplam: number;
  hakim: boolean;
  lider: string; // en çok nüfuzu olan ülke
  liderN: number;
  hakimId: string; // eşiği geçip önde olan ülke; yoksa boş
}

function paktUyeleri(s: GameState, ben: string): Set<string> {
  const kume = new Set<string>([ben]);
  for (const b of blocsOf(s, ben)) {
    for (const m of b.members) if (s.countries[m]) kume.add(m);
  }
  return kume;
}

export function denetlenenGecitler(s: GameState, ben: string): StraitId[] {
  const uyeler = paktUyeleri(s, ben);
  return (Object.keys(STRAITS) as StraitId[]).filter((st) => {
    for (const u of uyeler) if (canControl(s, st, u)) return true;
    return false;
  });
}

export function ekonomiPayiYuzde(s: GameState, ben: string): number {
  const uyeler = paktUyeleri(s, ben);
  let dunya = 0;
  let benim = 0;
  for (const c of Object.values(s.countries)) {
    dunya += c.gdp;
    if (uyeler.has(c.id) || (c.overlordId && uyeler.has(c.overlordId))) benim += c.gdp;
  }
  return dunya > 0 ? Math.round((benim / dunya) * 1000) / 10 : 0;
}

export interface DuzenDurum {
  bolge: { simdi: number; hedef: number; tamam: boolean };
  ekonomi: { simdi: number; hedef: number; tamam: boolean };
  gecit: { simdi: number; hedef: number; tamam: boolean; adlar: StraitId[] };
  hazir: boolean;
  ilanGunu: number | null;
  kalanGun: number;
  sure: number;
  zafer: boolean;
}

export function duzenDurum(
  s: GameState,
  ben: string,
  hakimBolgeSayisi: number,
  ilanGunu: number | null,
  zafer: boolean,
): DuzenDurum {
  const gecitler = denetlenenGecitler(s, ben);
  const eko = ekonomiPayiYuzde(s, ben);
  const bolgeTamam = hakimBolgeSayisi >= 3;
  const ekoTamam = eko >= 20;
  const gecitTamam = gecitler.length >= 3;
  const hazir = bolgeTamam && ekoTamam && gecitTamam;
  const kalanGun = ilanGunu !== null ? Math.max(0, DUZEN_SURE - (s.day - ilanGunu)) : DUZEN_SURE;
  return {
    bolge: { simdi: hakimBolgeSayisi, hedef: 3, tamam: bolgeTamam },
    ekonomi: { simdi: eko, hedef: 20, tamam: ekoTamam },
    gecit: { simdi: gecitler.length, hedef: 3, tamam: gecitTamam, adlar: gecitler },
    hazir,
    ilanGunu,
    kalanGun,
    sure: DUZEN_SURE,
    zafer,
  };
}

// ---------- 40 Ülkeye Özgü İmza Hedefleri (+200 puan) ----------

export interface ImzaBaglam {
  s: GameState;
  ben: string;
  guc: number;
  ekonomi: number;
  teknoloji: number;
  hakimBolge: number;
  gecitSayisi: number;
  tavizSayisi: number;
  uyduSayisi: number;
  ittifakSayisi: number;
  ticaretSayisi: number;
  garantiSayisi: number;
  yerliModelSayisi: number;
  enerjiOrtak: number;
  birlikUyeSayisi: number;
  istikrar: number;
  savunmaZaferi: number;
}

export interface ImzaHedefTanimi {
  ad: string;
  hedef: string;
  kac: number;
  olc: (b: ImzaBaglam) => number;
}

const H = (ad: string, hedef: string, kac: number, olc: (b: ImzaBaglam) => number): ImzaHedefTanimi => ({ ad, hedef, kac, olc });

export const IMZA_HEDEFLER: Record<string, ImzaHedefTanimi> = {
  TUR: H(tx('Boğazların Efendisi'), tx('2 stratejik geçidi aynı anda denetle'), 2, (b) => b.gecitSayisi),
  RUS: H(tx('Avrasya Ağırlığı'), tx('2 dünya bölgesine hâkim ol'), 2, (b) => b.hakimBolge),
  PAK: H(tx('Güney Kalkanı'), tx('Ordu gücünü 180 puana çıkar'), 180, (b) => b.guc),
  ETH: H(tx('Afrika Boynuzu'), tx('2 savaşta rakibine toprak, tazminat ya da silahsızlanma kabul ettir'), 2, (b) => b.tavizSayisi),
  ESP: H(tx('Akdeniz Köprüsü'), tx('2 geçit denetle ya da 2 bölge kazan'), 2, (b) => Math.max(b.gecitSayisi, b.hakimBolge)),
  VNM: H(tx('Yılmaz Savunma'), tx('İstikrarı 80 üstünde tutup 1 savunma zaferi kazan'), 1, (b) => (b.istikrar >= 80 ? b.savunmaZaferi : 0)),
  UKR: H(tx('Tahıl ve Kale'), tx('İstikrarı 75 üstünde tutup 140 ordu gücüne ulaş'), 140, (b) => (b.istikrar >= 75 ? b.guc : Math.min(139, b.guc))),
  IRN: H(tx('Hürmüz Kilidi'), tx('2 stratejik geçit denetle'), 2, (b) => b.gecitSayisi),
  AFG: H(tx('Dağların Kilidi'), tx('İstikrarı 78 puanın üzerine çıkar'), 78, (b) => b.istikrar),
  DZA: H(tx('Mağrip Kalesi'), tx('1 dünya bölgesine hâkim ol'), 1, (b) => b.hakimBolge),
  GBR: H(tx('Deniz Ticaret Ağı'), tx('8 ülkeyle ticaret anlaşması kur'), 8, (b) => b.ticaretSayisi),
  IDN: H(tx('Takımada Ticareti'), tx('Malakka dahil 2 geçit denetle'), 2, (b) => b.gecitSayisi),
  EGY: H(tx('Süveyş Kavşağı'), tx('2 stratejik geçit denetle'), 2, (b) => b.gecitSayisi),
  KEN: H(tx('Doğu Afrika Pazarı'), tx('6 ticaret anlaşması ve 120 ekonomi puanı'), 6, (b) => (b.ekonomi >= 120 ? b.ticaretSayisi : Math.min(5, b.ticaretSayisi))),
  BGD: H(tx('Bengal Atılımı'), tx('Ekonomini 130 puana çıkar'), 130, (b) => b.ekonomi),
  CHN: H(tx('Dünya Fabrikası'), tx('Ekonomini 140 puana çıkar'), 140, (b) => b.ekonomi),
  DEU: H(tx('Avrupa Atölyesi'), tx('2 yerli silah modeli geliştir'), 2, (b) => b.yerliModelSayisi),
  MEX: H(tx('Kuzey Sanayii'), tx('Ordu gücünü 170 puana çıkar'), 170, (b) => b.guc),
  THA: H(tx('Asya Üretim Üssü'), tx('1 yerli silah modeli geliştir ve 125 ekonomiye ulaş'), 125, (b) => (b.yerliModelSayisi >= 1 ? b.ekonomi : Math.min(124, b.ekonomi))),
  ZAF: H(tx('Güneyin Motoru'), tx('1 bölgeye hâkim ol'), 1, (b) => b.hakimBolge),
  USA: H(tx('Teknoloji Öncüsü'), tx('8 teknoloji geliştir'), 8, (b) => b.teknoloji),
  JPN: H(tx('Ada Dehası'), tx('Teknoloji puanını 180 seviyesine çıkar'), 180, (b) => 100 + b.teknoloji * 10),
  KOR: H(tx('Çip ve Savunma'), tx('6 teknoloji ve 1 yerli silah modeli geliştir'), 6, (b) => (b.yerliModelSayisi >= 1 ? b.teknoloji : Math.min(5, b.teknoloji))),
  IND: H(tx('Bilim Kıtası'), tx('7 teknoloji geliştir'), 7, (b) => b.teknoloji),
  CAN: H(tx('Kuzey Laboratuvarı'), tx('6 teknoloji geliştirip 80 istikrarı koru'), 6, (b) => (b.istikrar >= 80 ? b.teknoloji : Math.min(5, b.teknoloji))),
  FRA: H(tx('Avrupa Paktı'), tx('En az 3 üyeli bir birlik kur'), 3, (b) => b.birlikUyeSayisi),
  ITA: H(tx('Akdeniz Diplomasisi'), tx('3 ülkeyle ittifak kur'), 3, (b) => b.ittifakSayisi),
  BRA: H(tx('Güney Birliği'), tx('En az 3 üyeli bir birlik kur'), 3, (b) => b.birlikUyeSayisi),
  SWE: H(tx('Kuzey Uzlaşısı'), tx('3 ittifak ve 82 istikrar puanına ulaş'), 3, (b) => (b.istikrar >= 82 ? b.ittifakSayisi : Math.min(2, b.ittifakSayisi))),
  PHL: H(tx('Pasifik Köprüsü'), tx('3 ittifak kur'), 3, (b) => b.ittifakSayisi),
  IRQ: H(tx('Mezopotamya Enerjisi'), tx('3 ülkeyle enerji anlaşması ya da ortak tesis kur'), 3, (b) => b.enerjiOrtak),
  SAU: H(tx('Körfez Enerji Ağı'), tx('6 ülkeyle enerji anlaşması ya da ortak tesis kur'), 6, (b) => b.enerjiOrtak),
  AZE: H(tx('Hazar Hattı'), tx('3 ülkeyle enerji anlaşması ya da ortak tesis kur'), 3, (b) => b.enerjiOrtak),
  AUS: H(tx('Güney Kaynakları'), tx('4 ülkeyle enerji anlaşması ya da ortak tesis kur'), 4, (b) => b.enerjiOrtak),
  ARG: H(tx('Güney Koni Gücü'), tx('Ekonomini 130 puana çıkar'), 130, (b) => b.ekonomi),
  COL: H(tx('And Koruyucusu'), tx('3 ülkeyi koruman altına al'), 3, (b) => b.garantiSayisi),
  POL: H(tx('Orta Avrupa Kalkanı'), tx('3 ülkeyi koruman altına al'), 3, (b) => b.garantiSayisi),
  GRC: H(tx('Ege Güvencesi'), tx('3 ülkeyi koruman altına al'), 3, (b) => b.garantiSayisi),
  KAZ: H(tx('Bozkır Dengesi'), tx('İstikrarı 80 üstünde tutup 2 ülkeyi koru'), 2, (b) => (b.istikrar >= 80 ? b.garantiSayisi : Math.min(1, b.garantiSayisi))),
  MAR: H(tx('Cebelitarık Muhafızı'), tx('2 geçit denetle ya da 3 ülkeyi koru'), 3, (b) => Math.max(b.gecitSayisi >= 2 ? 3 : b.gecitSayisi, b.garantiSayisi)),
};

export function imzaHedefAl(id: string): ImzaHedefTanimi {
  return IMZA_HEDEFLER[id] ?? H(tx('Bölgesel Güç'), tx('1 dünya bölgesine hâkim ol'), 1, (b) => b.hakimBolge);
}

/** Enerji ağı: oyuncunun enerji anlaşması ya da ortak tesisi olan yaşayan ülkeler (ülke başına bir kez). */
export function enerjiOrtakSayisi(s: GameState, ben: string): number {
  const L = new Set<string>();
  for (const t of Object.values(s.treaties)) if (t.type === 'energyPact' && (t.a === ben || t.b === ben)) L.add(t.a === ben ? t.b : t.a);
  for (const v of s.finance?.ventures ?? []) if ((v.by ?? ben) === ben) L.add(v.to);
  return [...L].filter((id) => s.countries[id]).length;
}
