/**
 * Telefondaki çevrimiçi dünya. İki kopya vardır: `taban` herkesle kesinleşmiş son saat, `ekran` onun üstüne bu saatin
 * hamleleri konmuş hali. Oyuncunun hamlesi ekranda hemen işler, sunucuya birkaç saniyelik demetlerle gider.
 */
import type { Motor } from '../motor/motor';
import { denetle, GIZLI, HAMLELER } from './hamleler';
import { dunyaAc, dunyaBaslat, SURUM, type Dunya, type DunyaAnlik } from './dunya';
import { dunyaOzeti, paketAc } from './ozet';
import { BagHata, cagir } from './sunucuBagi';
import { anlikOku, anlikSil, anlikYaz } from './depo';

export interface OyuncuSatiri { ulke: string; ad: string | null; ben: boolean; puan: number; guc: number; yer: number | null; ayrildi: boolean; cerceve?: string | null; unvan?: string | null }
export interface DunyaBilgi { id: number; durum: 'bekliyor' | 'suruyor' | 'bitti'; tohum: number; surum: number; ilk: string[] | null; adimSn: number; son: number; adim: number; baslar: number | null; kayit: number | null; destekGun?: number; oyuncular: OyuncuSatiri[] }
type Satir = [sira: number, adim: number, ulke: string, ad: string, args: unknown[], kimlik: string | null];
interface Yanit { adim: number; kalan: number | null; durum: DunyaBilgi['durum']; ayrildi: boolean; red: string[]; dogru: { adim: number; ozet: string | null }; defter: Satir[] }
interface Bekleyen { k: string; ad: string; args: unknown[] }
export type BagDurum = 'iyi' | 'gonderiyor' | 'kopuk' | 'yetisiyor';
export interface Olaylar { degisti(sebep: 'saat' | 'duzeltme'): void; durum(d: BagDurum, oran?: number): void; bitti(sebep: 'sezon' | 'ayrildi'): void }

const DEMET = 1500, NABIZ = 90_000, GERIDE = 30, bekle = (ms: number) => new Promise<void>((c) => setTimeout(c, ms));
export type CevrimOturum = Awaited<ReturnType<typeof baglan>>;

export async function baglan(bilgi: DunyaBilgi, ulke: string, olay: Olaylar) {
  if (bilgi.surum !== SURUM) throw new BagHata('surum');
  const kuyrukYeri = `kd_cevrim_kuyruk_${bilgi.id}`;
  let taban: DunyaAnlik, ekran: Dunya, ekranMotor!: Motor, // sonradan katılanın motoru ilk eşitlemeyle kurulur
     defter: Satir[] = [], hedef = 0, durdu = false, mesgul = false, zorla = false, zaman = 0, zamanAn = 0, sonrakiSaat = 0, ayrildi = false, izler: Record<number, string> = {};
  let haber: ReturnType<Motor['olaylar']> = []; // yürüyen saatlerin olayları: ekran kurulurken kaybolmasın diye burada bekler
  let bekleyen: Bekleyen[] = []; try { bekleyen = JSON.parse(localStorage.getItem(kuyrukYeri) ?? '[]') as Bekleyen[]; } catch { /* bozuk kuyruk atılır */ }
  const kuyrukYaz = () => { try { localStorage.setItem(kuyrukYeri, JSON.stringify(bekleyen)); } catch { /* depo dolu */ } };
  const satir = ([sira, adim, u, ad, args]: Satir) => ({ sira, adim, ulke: u, ad, args });

  async function kayitIndir(): Promise<DunyaAnlik | null> { const k = await cagir<{ adim: number; veri: string } | null>('cv_kayit', { p_dunya: bilgi.id }); return k ? paketAc<DunyaAnlik>(k.veri) : null; }
  const yerel = await anlikOku(bilgi.id), yerelAdim = yerel?.anlik.s.day ?? -1; izler = yerel?.izler ?? {};
  // Sunucudaki doğrulanmış kayıt çok ilerideyse hesaplamak yerine o indirilir
  const uzak = (bilgi.kayit ?? 0) > Math.max(0, yerelAdim) + GERIDE ? await kayitIndir().catch((e: unknown) => { if (yerelAdim >= 0) return null; throw e; }) : null;
  taban = uzak ?? yerel?.anlik ?? dunyaBaslat(bilgi.tohum, bilgi.ilk ?? []).disaAktar();

  /** Ekranı tabandan kurar: önce bu saatin kesin hamleleri, sonra kendi saklı emirlerim ve henüz gitmemiş hamlelerim. */
  function ekranKur() {
    const d = dunyaAc(taban), A = taban.s.day;
    for (const r of defter) if (r[1] === A) d.hamle(r[2], r[3], r[4]);
    for (const r of defter) if (r[1] > A && r[2] === ulke) d.hamle(r[2], r[3], r[4]);
    for (const b of bekleyen) d.hamle(ulke, b.ad, b.args);
    ekran = d; const m = d.tazele(ulke); if (m) { m.olaylar(); ekranMotor = m; }
  }
  /** Kesinleşen saatleri yürütür. Uzun aradan sonra parça parça çalışır ki ekran donmasın. */
  async function yurut() {
    if (taban.s.day >= hedef) return false;
    const d = dunyaAc(taban), bas = taban.s.day, L = defter.map(satir); let t = performance.now();
    while (d.adim < hedef && !durdu) {
      const A = d.adim; for (const r of L) if (r.adim === A) d.hamle(r.ulke, r.ad, r.args);
      d.motor(ulke)?.olaylar(); const son = d.adim === hedef - 1;
      d.saat(); const O = d.motor(ulke)?.olaylar() ?? []; haber.push(...O.map((x) => ({ ...x, gun: d.adim, ...(son ? {} : { sessiz: true }) }))); if (d.adim % 24 === 0) izler[d.adim] = dunyaOzeti(d);
      if (performance.now() - t > 60 && !son) { olay.durum('yetisiyor', (d.adim - bas) / (hedef - bas)); await bekle(0); t = performance.now(); }
    }
    haber = haber.slice(-60); taban = d.disaAktar(); defter = defter.filter((r) => r[1] >= taban.s.day);
    for (const k of Object.keys(izler)) if (+k < taban.s.day - 72) delete izler[+k];
    void anlikYaz(bilgi.id, { anlik: taban, izler });
    return true;
  }
  const uygula = (y: Yanit) => {
    const gitti = new Set([...y.defter.map((r) => r[5]), ...y.red].filter(Boolean)); const once = bekleyen.length;
    bekleyen = bekleyen.filter((b) => !gitti.has(b.k)); if (once !== bekleyen.length) kuyrukYaz();
    const iz = (L: Satir[]) => L.map((r) => r[0]).join(), eski = iz(defter), yeni = iz(y.defter); defter = y.defter; hedef = Math.min(bilgi.son, y.adim); ayrildi = y.ayrildi;
    sonrakiSaat = y.kalan ? Date.now() + y.kalan * 1000 : 0;
    // Yalnız kendi hamlelerim deftere geçtiyse ekran zaten doğrudur
    const yabanci = y.defter.some((r) => r[1] === taban.s.day && r[2] !== ulke && !eski.split(',').includes(String(r[0])));
    return { yabanci: yabanci || y.red.length > 0, degisti: eski !== yeni };
  };
  /** Sunucuyla eşitlenir. Bekleyen hamleler gider, başkalarınınki gelir, geçen saatler yürütülür. */
  async function esitle(): Promise<void> {
    if (mesgul || durdu) return; mesgul = true; clearTimeout(zaman);
    try {
      const giden = bekleyen.slice(0, 40); if (giden.length) olay.durum('gonderiyor');
      const y = await cagir<Yanit>('cv_esitle', { p_dunya: bilgi.id, p_adim: taban.s.day, p_hamleler: giden });
      if (durdu) return;
      const u = uygula(y);
      if (await yurut()) {
        // Günde bir, dünyanın parmak izi sunucununkiyle karşılaştırılır; ayrışan cihaz doğrulanmış kaydı indirir
        const z = izler[y.dogru.adim]; if (y.dogru.ozet && z && z !== y.dogru.ozet) { const k = await kayitIndir(); if (k) { taban = k; izler = {}; if (taban.s.day < hedef) { defter = (await cagir<Yanit>('cv_esitle', { p_dunya: bilgi.id, p_adim: taban.s.day })).defter; await yurut(); } } }
        zorla = false; ekranKur(); olay.degisti('saat');
      } else if (u.yabanci || zorla || !ekranMotor) { zorla = false; ekranKur(); olay.degisti('duzeltme'); }
      olay.durum('iyi');
      if (taban.s.day >= bilgi.son || y.durum === 'bitti') { bitir(); olay.bitti('sezon'); return; }
      if (ayrildi) { bitir(); olay.bitti('ayrildi'); return; }
    } catch (e) { if (durdu) return; olay.durum('kopuk'); if (e instanceof BagHata && e.kod === 'yok') { bitir(); olay.bitti('ayrildi'); return; } } finally { mesgul = false; }
    kur(bekleyen.length ? DEMET : Math.min(NABIZ, sonrakiSaat ? Math.max(1000, sonrakiSaat - Date.now() + 500 + Math.random() * 4000) : NABIZ));
  }
  const kur = (ms: number) => { clearTimeout(zaman); zamanAn = Date.now() + ms; if (!durdu) zaman = setTimeout(() => { if (document.hidden && !bekleyen.length) kur(NABIZ); else void esitle(); }, ms) as unknown as number; };
  const gorundu = () => { if (!document.hidden) void esitle(); };
  function bitir() { durdu = true; clearTimeout(zaman); document.removeEventListener('visibilitychange', gorundu); removeEventListener('online', gorundu); }

  function hamleYap(ad: string, args: unknown[]): unknown {
    if (durdu) return false;
    const A = denetle(ekranMotor.s, ad, JSON.parse(JSON.stringify(args)) as unknown[]);
    const once = ekran.s, sonuc = A ? ekran.hamle(ulke, ad, A) : false;
    if (A && (ekran.s !== once || GIZLI.has(ad) || SESSIZ.has(ad))) { bekleyen.push({ k: crypto.randomUUID(), ad, args: JSON.parse(JSON.stringify(A)) as unknown[] }); kuyrukYaz(); if (!mesgul && zamanAn > Date.now() + DEMET) kur(DEMET); } // hiçbir şeyi değiştirmeyen hamle sunucuyu yormaz
    return sonuc;
  }
  /** Panellerin kullandığı oyun: okumalar motordan, hamleler defterden geçer. */
  const oyun = new Proxy({} as Motor, { get: (_, k) => {
    if (k === 'cevrim') return true;
    if (k === 'destek') return undefined; // sunucudan geçmeden alınamaz
    if (typeof k === 'string' && Object.hasOwn(HAMLELER, k)) return (...a: unknown[]) => hamleYap(k, a);
    if (k === 'olaylar') return () => [...haber.splice(0), ...ekranMotor.olaylar()];
    if (k === 'ilerle') return () => {};
    const v = (ekranMotor as unknown as Record<PropertyKey, unknown>)[k]; return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(ekranMotor) : v;
  }, has: (_, k) => k in ekranMotor });

  ekranKur(); document.addEventListener('visibilitychange', gorundu); addEventListener('online', gorundu);
  return {
    oyun, esitle, kapat: bitir, izler: () => izler, hazir: () => !!ekranMotor, get bekleyen() { return bekleyen.length; }, get sonrakiSaat() { return sonrakiSaat; }, get adim() { return taban.s.day; }, puanlar: () => ekran.puanlar(), lig: () => ({ gorev: ekran.lig.gorevler(ulke), rakip: ekran.lig.rakibi(ulke), sonRakip: ekran.lig.sonRakip(ulke), sonuc: ekran.lig.sonuclar()[ulke] ?? null }), bilgi, haberler: () => [...haber],
    /** k. dünya saatinin bu telefondaki gerçek zamanı. */
    an: (k: number) => (sonrakiSaat || Date.now() + bilgi.adimSn * 1000) + (k - taban.s.day - 1) * bilgi.adimSn * 1000,
    /** Kaynak desteği: sunucu hakkı ya da jetonu düşer ve hamleyi deftere yazar, dünya ondan sonra yenilenir. */
    async destek<K>(tur: string): Promise<K> { const kasa = await cagir<K>('cv_destek', { p_dunya: bilgi.id, p_tur: tur, p_kimlik: crypto.randomUUID() }); zorla = true; while (mesgul) await bekle(60); await esitle(); return kasa; },
    async ayril() { await cagir('cv_ayril', { p_dunya: bilgi.id }); bitir(); void anlikSil(bilgi.id); try { localStorage.removeItem(kuyrukYeri); } catch { /* yok */ } },
  };
}
/** Dünyanın ortak tablosunu değil yalnız oyuncunun kendi kaydını değiştiren hamleler. */
const SESSIZ = new Set(['kabineTon', 'kabineBakanOtonom', 'kabineBakanOncelik', 'kabineOtoFuze', 'kabineTaban', 'danismanMod', 'yillikOkundu', 'tekHedef', 'odakSec', 'sezonSec', 'kararVer', 'cagriYanit', 'ortakVazgec', 'ortakYalniz', 'cepheDagit', 'kabineCalistir', 'danismanCalistir', 'yildiz', 'stok', 'paraPol', 'yerli']);
