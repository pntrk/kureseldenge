// Sürümlü oyun kaydı ve otomatik devam motoru (localStorage tabanlı, bozulma korumalı).
import type { KararKaydi } from './sonuc';
import { gunNo, SEASON_STEPS } from '../sim/clock';
import type { GameState, UnitType } from '../sim/types';
import type { DanismanDurum } from './danisman';
import type { KabineDurum } from './kabine';
import type { TepkiDurum } from './tepki';
import type { SezonDurum } from './sezon';

export const KAYIT_SURUM = 1;
const KAYIT_ANAHTAR = 'kuresel_denge_kayit_v1';

export interface MotorAnlik {
  ben: string;
  tohum: number;
  zorluk: 'standard' | 'realistic' | 'brutal';
  s: GameState;
  puan: number;
  bitti: boolean;
  ilkBagimli: number;
  sayac: { teknoloji: number; savunma: number; caydirma?: number; paylasim?: number; bos?: number };
  dokum: Record<string, number>;
  kayip: Record<string, Record<string, number>>;
  yeniSinir?: string[];
  istekler: {
    id: string;
    kim: string;
    tur: 'satis' | 'takas' | 'ortak' | 'yaptirim' | 'koruma' | 'yardim' | 'silah' | 'ortakSaldiri' | 'kredi' | 'tedarik';
    kol?: UnitType;
    adet?: number;
    hedef?: string;
    metin: string;
    karsilik: string;
    bedel: number;
    gelir?: number;
    neden?: string;
    son: number;
  }[];
  istekNo: number;
  zar: number;
  sonIstek: Record<string, number>;
  tepki: TepkiDurum;
  danisman: DanismanDurum;
  kabine?: KabineDurum;
  sezon?: SezonDurum;
  imzaBitti?: boolean;
  hakimBolgeler?: string[];
  nufuz?: boolean; // hâkimiyet nüfuzla ölçülüyor; eski kayıtta yoktur, ilk hesap sessizce eşitlenir
  sonBolgeGun?: number;
  duzenIlanGun?: number | null;
  duzenZafer?: boolean;
  oduller?: string[];
  tekPaylasSon?: Record<string, number>;
  kararlar?: KararKaydi[]; // verilen kararlar ve sonuçları
  anlasmaPuan?: Record<string, number>; // imzalanan anlaşmanın verdiği puan: bozulunca aynısı geri alınır
}

export interface KayitVerisi {
  surum: number;
  kaydedildi: number;
  sezonBitti: boolean;
  hizi: number;
  gece: boolean;
  katman?: 'siyasi' | 'iliski' | 'guc' | 'bolge' | 'ikmal';
  sayac: number;
  kamera: { x: number; z: number; d: number };
  topYer: Record<string, [number, number]>;
  kapilar?: Record<string, [string, string, string]>;
  olayGecmisi: { tur: string; metin: string; gun: number; puan?: number; ulke?: string }[];
  ozet: {
    ad: string;
    karakterAd: string;
    gun: number;
    puan: number;
    guc: number;
  };
  motor: MotorAnlik;
}

export interface KayitOzet {
  ben: string;
  ad: string;
  karakterAd: string;
  gun: number;
  sezonGun: number;
  puan: number;
  guc: number;
  kaydedildi: number;
}

function gecerliKayitMi(x: unknown): x is KayitVerisi {
  if (!x || typeof x !== 'object') return false;
  const k = x as Partial<KayitVerisi>;
  if (k.surum !== KAYIT_SURUM || !k.motor || typeof k.motor !== 'object') return false;
  const m = k.motor as Partial<MotorAnlik>;
  return (
    typeof m.ben === 'string' &&
    m.ben.length > 0 &&
    !!m.s &&
    typeof m.s === 'object' &&
    typeof m.s.day === 'number' &&
    !!m.s.countries &&
    typeof m.puan === 'number'
  );
}

export function kayitYaz(veri: KayitVerisi): boolean {
  try {
    localStorage.setItem(KAYIT_ANAHTAR, JSON.stringify(veri));
    return true;
  } catch {
    return false;
  }
}

export function kayitOku(): KayitVerisi | null {
  try {
    const ham = localStorage.getItem(KAYIT_ANAHTAR);
    if (!ham) return null;
    const parsed: unknown = JSON.parse(ham);
    if (!gecerliKayitMi(parsed)) {
      localStorage.removeItem(KAYIT_ANAHTAR);
      return null;
    }
    return parsed;
  } catch {
    try {
      localStorage.removeItem(KAYIT_ANAHTAR);
    } catch {
      // ignore storage errors
    }
    return null;
  }
}

export function kayitOzetOku(sezonToplamGun = SEASON_STEPS): KayitOzet | null {
  const k = kayitOku();
  if (!k) return null;
  const gun = k.motor.s.day;
  return {
    ben: k.motor.ben,
    ad: k.ozet?.ad || k.motor.s.countries[k.motor.ben]?.name || k.motor.ben,
    karakterAd: k.ozet?.karakterAd || '',
    gun,
    sezonGun: gunNo(gun),
    puan: k.ozet?.puan ?? k.motor.puan,
    guc: k.ozet?.guc ?? 100,
    kaydedildi: k.kaydedildi,
  };
}

export function kayitSil(): void {
  try {
    localStorage.removeItem(KAYIT_ANAHTAR);
  } catch {
    // ignore storage errors
  }
}

/** Yedek dosyası: kayıtlı sezon ve geçmiş sezonlar, tek metin. */
export interface Yedek { kayit: KayitVerisi; sezonlar: SezonSonucu[] }
const YEDEK_TUR = 'kuresel-denge-yedek';

export function yedekMetni(): string | null {
  const kayit = kayitOku();
  return kayit && JSON.stringify({ tur: YEDEK_TUR, surum: 1, kayit, sezonlar: sezonGecmisi() });
}

/** Dosya dışarıdan gelir. Oyunun kaydında `<` hiç geçmez; geçiyorsa dosya elle değiştirilmiştir ve ekrana yazı yerine kod sokabilir. */
export function yedekCoz(metin: string): Yedek | null {
  if (!metin || /<|\\u003c/i.test(metin)) return null;
  try {
    const y = JSON.parse(metin) as { tur?: unknown; kayit?: unknown; sezonlar?: unknown } | null;
    if (y?.tur !== YEDEK_TUR || !gecerliKayitMi(y.kayit)) return null;
    return { kayit: y.kayit, sezonlar: gecerliSezonlar(y.sezonlar) };
  } catch {
    return null;
  }
}

/** Kayıtlı sezonun yerine geçer; geçmiş sezonlar birleşir. */
export function yedekYukle(y: Yedek): boolean {
  if (!kayitYaz(y.kayit)) return false;
  const L = [...sezonGecmisi(), ...y.sezonlar].filter((x, i, H) => H.findIndex((z) => z.kimlik === x.kimlik) === i).sort((a, b) => (b.tarih ?? 0) - (a.tarih ?? 0));
  try {
    localStorage.setItem(GECMIS_ANAHTAR, JSON.stringify(L.slice(0, GECMIS_EN_COK)));
  } catch {
    // sezon yüklendi; yalnız geçmiş listesi eski kalır
  }
  return true;
}

/** Biten sezonların sonuçları: yeni sezon oyunu siler ama sonucu silmez. */
export interface SezonSonucu { kimlik: string; ben: string; puan: number; sira: number; gun: number; yasiyor: boolean; tarih: number }
const GECMIS_ANAHTAR = 'kuresel_denge_sezonlar_v1', GECMIS_EN_COK = 20;

const gecerliSezonlar = (L: unknown): SezonSonucu[] => (Array.isArray(L) ? L.filter((x): x is SezonSonucu => !!x && typeof x.kimlik === 'string' && typeof x.ben === 'string' && Number.isFinite(x.puan) && Number.isFinite(x.sira)) : []);

export function sezonGecmisi(): SezonSonucu[] {
  try {
    return gecerliSezonlar(JSON.parse(localStorage.getItem(GECMIS_ANAHTAR) ?? '[]'));
  } catch {
    return [];
  }
}

/** Aynı sezon ikinci kez gelirse (uygulama pencere açıkken kapandıysa) üstüne yazar. */
export function sezonSonucuYaz(x: Omit<SezonSonucu, 'tarih'>): void {
  try {
    const { kimlik, ben, puan, sira, gun, yasiyor } = x;
    localStorage.setItem(GECMIS_ANAHTAR, JSON.stringify([{ kimlik, ben, puan, sira, gun, yasiyor, tarih: Date.now() }, ...sezonGecmisi().filter((y) => y.kimlik !== kimlik)].slice(0, GECMIS_EN_COK)));
  } catch {
    // depolama kapalıysa sonuç yalnız ekranda kalır
  }
}
