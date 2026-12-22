import type { Country, GoodId, ResourceId, StraitId } from '../types';

export interface GoodSpec {
  label: string;
  startStock: number; // başlangıç stoku: kaç günlük ithalat
  importShare: number; // bağımlılık 1 iken yıllık ithalatın GSYİH'ye oranı
  distanceScale: number; // büyüdükçe uzaklık önemsizleşir
  mainExports: readonly ResourceId[]; // bu mal, hangi ana ihracat kalemlerinin karşılığı
}

export const GOOD_IDS: readonly GoodId[] = ['energy', 'food', 'industry', 'chips'];

export const GOODS: Record<GoodId, GoodSpec> = {
  energy: { label: 'Enerji', startStock: 45, importShare: 0.06, distanceScale: 3, mainExports: ['oil', 'gas'] },
  food: { label: 'Gıda', startStock: 45, importShare: 0.03, distanceScale: 3, mainExports: ['agriculture'] },
  industry: { label: 'Sanayi ürünü', startStock: 30, importShare: 0.08, distanceScale: 7, mainExports: ['industry'] },
  chips: { label: 'Çip', startStock: 30, importShare: 0.015, distanceScale: 20, mainExports: ['tech'] },
};

export const STRAIT_NAMES: Record<StraitId, string> = {
  bosphorus: 'Türk Boğazları',
  hormuz: 'Hürmüz',
  suez: 'Süveyş',
  mandeb: 'Babülmendep',
  malacca: 'Malakka',
  gibraltar: 'Cebelitarık',
  panama: 'Panama',
};

// Kesinti ve telafi
export const SUBSTITUTE_MIN = 0.25; // kesilen payın hemen başka satıcıdan bulunan bölümü
export const SUBSTITUTE_MAX = 0.8; // telafi tamamlanınca bulunan bölüm
export const ADAPT_DAYS = 180; // telafinin tamamlanma süresi
export const REROUTE_COST = 0.005; // kesilen ihtiyaç payı başına yıllık büyüme kaybı (10 puan → %0,05)

// Stok
export const STOCK_REFILL = 0.25; // günde, başlangıç stokuna kadar bedelsiz
export const STOCK_MAX = 180; // gün
export const FILL_CUT_LIMIT = 0.1; // ithalatın bu kadarı kesilince dolum durur; daha küçük kesinti dolumu o oranda yavaşlatır
export const STOCK_HOLDING = 0.02; // başlangıç stokunun üstündeki bölüm için yıllık tutma bedeli

// Tedarikçi payları
export const REFRESH_DAYS = 30;
export const AI_REFRESH_MONTHS = 6; // yapay zekâ ülkeleri bu kadar ayda bir, birikmiş adımla yenilenir
export const REFRESH_SHIFT = 1 / 3; // bir yenilemede hedefle farkın en çok bu kadarı kapanır
export const MAX_SUPPLIERS = 16;
export const MIN_SHARE = 0.005;

// Satıcının kaybı (ihracatının tamamı kesilirse yıllık büyüme)
export const SELLER_LOSS_MAIN = 0.04;
export const SELLER_LOSS_OTHER = 0.01;

/** Bu malın ihracatı tümüyle kesilirse satıcının yıllık büyüme kaybı. */
export function sellerWeight(c: Country, good: GoodId): number {
  return GOODS[good].mainExports.some((r) => c.exports.includes(r)) ? SELLER_LOSS_MAIN : SELLER_LOSS_OTHER;
}

/** Yaptırım, kesinti ve satıcı kaybının toplam yıllık büyüme etkisi en çok bu kadar olur. */
export const SHOCK_CAP = 0.06;

/** Bunun altındaki paylar ekranda anılmaz. */
export const NOTABLE_NEED = 0.005;

// Oyuncu uyarıları
export const ALERT_NEED = 0.05; // ihtiyacın bu kadarından fazlası kesilince
export const ALERT_DAYS = 90; // aynı neden bu süre içinde yeniden pencere açmaz

export const AI_RESTRICTION_DAYS = 180;

export function restrictionKey(by: string, target: string, good: GoodId): string {
  return `${by}>${target}:${good}`;
}

export function closureKey(strait: StraitId, by: string): string {
  return `${strait}:${by}`;
}

export function blockadeKey(by: string, target: string): string {
  return `${by}>${target}`;
}
