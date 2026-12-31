/**
 * Lig, günlük görevler ve haftalık rakip. Hepsi dünyanın kendisinden hesaplanır: telefonda görünen ile sunucunun yazdığı aynıdır.
 * Hiçbiri oyunda güç ya da sezon puanı vermez; yalnız sezonlar arasında kalan lig puanını belirler. Ödüllerin tamamı önceden bellidir.
 */
import type { Motor } from '../motor/motor';

export type GorevTur = 'puan' | 'guc' | 'anlasma' | 'uret' | 'elci';
/** Ligler alttan üste. `bedel`: o ligdeyken her sezonun sonunda düşülen lig puanı. SQL'deki cv.lig_bedel ile aynıdır. */
export const LIGLER = [{ id: 'bronz', alt: 0, bedel: 0 }, { id: 'gumus', alt: 300, bedel: 60 }, { id: 'altin', alt: 800, bedel: 140 }, { id: 'elmas', alt: 1500, bedel: 220 }] as const;
export const ligNo = (puan: number): number => LIGLER.reduce((n, l, i) => (puan >= l.alt ? i : n), 0);
export const GECEN_PUAN = 10, KURSU = [100, 60, 40] as const, KURSU_EN_AZ = 8, GOREV_PUAN = 1, RAKIP_PUAN = 20;
export const HEDEF: Record<GorevTur, number> = { puan: 20, guc: 1, anlasma: 1, uret: 1, elci: 1 };
/** Rakip dönemleri: koruma bitince başlar, yedi gün sürer; sonuncusu sezonla biter. */
export const RAKIP_BAS = [72, 240, 408, 576] as const, RAKIP_SON = [240, 408, 576, 720] as const;

/** Günün üç görevi: dünyadaki herkese aynısı düşer. */
export const gunGorevleri = (tohum: number, gun: number): GorevTur[] => ['puan', (gun + tohum) % 2 ? 'guc' : 'anlasma', ((gun >> 1) + tohum) % 2 ? 'uret' : 'elci'];

interface Taban { puan: number; guc: number; anlasma: string[]; tamam: GorevTur[] }
export interface LigDurum {
  gun: number;
  taban: Record<string, Taban>;
  gorev: Record<string, number>; // sezonda biten görev sayısı
  rakip: { no: number; es: Record<string, string>; bas: Record<string, number> } | null;
  galip: Record<string, number>;
  son: Record<string, { rakip: string; ben: number; o: number }>; // biten son rakip dönemi
}
export const ligBaslat = (): LigDurum => ({ gun: 0, taban: {}, gorev: {}, rakip: null, galip: {}, son: {} });

export interface LigSonuc { sira: number; n: number; gecen: number; kursu: number; gorev: number; rakip: number; ham: number }
export interface GorevDurum { tur: GorevTur; hedef: number; simdi: number; tamam: boolean }

export function ligKur(d: LigDurum, tohum: number, motor: (id: string) => Motor | undefined, puanlar: () => { ulke: string; puan: number; sira: number }[]) {
  const anlasmalar = (m: Motor) => Object.keys(m.s.treaties).filter((k) => k.slice(k.indexOf(':') + 1).split('|').includes(m.ben));
  const tabanAl = (id: string) => { const m = motor(id); if (m) d.taban[id] = { puan: m.puanVer().puan, guc: m.guc(id), anlasma: anlasmalar(m), tamam: [] }; };
  const olc = (m: Motor, t: Taban, g: GorevTur): number => {
    if (g === 'puan') return Math.floor(m.puanVer().puan - t.puan);
    if (g === 'guc') return m.guc(m.ben) - t.guc;
    if (g === 'anlasma') return anlasmalar(m).filter((k) => !t.anlasma.includes(k)).length;
    return 0; // hamleyle biter
  };
  const bitir = (id: string, g: GorevTur) => { const t = d.taban[id]; if (!t || t.tamam.includes(g) || !gunGorevleri(tohum, d.gun).includes(g)) return; t.tamam.push(g); d.gorev[id] = (d.gorev[id] ?? 0) + 1; };
  const olcGorev = (id: string) => { const m = motor(id), t = d.taban[id]; if (m && t) for (const g of gunGorevleri(tohum, d.gun)) if (g !== 'uret' && g !== 'elci' && olc(m, t, g) >= HEDEF[g]) bitir(id, g); };
  /** Ülkeyi değiştiren hamleden sonra. */
  const hamle = (id: string, ad: string) => { if (ad === 'uret' || ad === 'seckinEgit') bitir(id, 'uret'); else if (ad === 'elci') bitir(id, 'elci'); };
  function rakipAc(no: number) {
    const L = puanlar(), es: Record<string, string> = {}, bas: Record<string, number> = {};
    L.forEach((x, i) => { const y = L[i ^ 1] ?? L[i - 1]; bas[x.ulke] = x.puan; if (y) es[x.ulke] = y.ulke; });
    d.rakip = { no, es, bas };
  }
  function rakipKapa() {
    if (!d.rakip) return;
    const P = new Map(puanlar().map((x) => [x.ulke, x.puan])), { es, bas } = d.rakip; d.son = {};
    for (const [id, o] of Object.entries(es)) {
      if (!P.has(id)) continue;
      const ben = P.get(id)! - bas[id], onun = P.has(o) ? P.get(o)! - bas[o] : null;
      if (onun === null || ben > onun) d.galip[id] = (d.galip[id] ?? 0) + 1;
      d.son[id] = { rakip: o, ben, o: onun ?? 0 };
    }
    d.rakip = null;
  }
  /** Dünya bir saat ilerledikten sonra: önce biten günün ve haftanın hesabı, sonra yenisi. */
  function saat(adim: number, oyuncular: readonly string[]) {
    for (const id of oyuncular) olcGorev(id);
    if (adim % 24 === 0) { d.gun = adim / 24; for (const id of oyuncular) tabanAl(id); }
    if ((RAKIP_SON as readonly number[]).includes(adim)) rakipKapa();
    const no = (RAKIP_BAS as readonly number[]).indexOf(adim); if (no >= 0) rakipAc(no);
  }
  const gorevler = (id: string): GorevDurum[] => { const m = motor(id), t = d.taban[id]; return !m || !t ? [] : gunGorevleri(tohum, d.gun).map((tur) => { const tamam = t.tamam.includes(tur), hedef = HEDEF[tur]; return { tur, hedef, tamam, simdi: tamam ? hedef : Math.max(0, Math.min(hedef, olc(m, t, tur))) }; }); };
  const rakibi = (id: string) => { const r = d.rakip?.es[id]; if (!r) return null; const P = new Map(puanlar().map((x) => [x.ulke, x.puan])); return { no: d.rakip!.no, ulke: r, ben: (P.get(id) ?? 0) - d.rakip!.bas[id], o: P.has(r) ? P.get(r)! - d.rakip!.bas[r] : null, son: RAKIP_SON[d.rakip!.no] }; };
  /** Sezon şimdi bitse yazılacak lig puanı; ligin bedeli sunucuda düşülür. */
  function sonuclar(): Record<string, LigSonuc> {
    const L = puanlar(), n = L.length;
    return Object.fromEntries(L.map((x) => { const gecen = (n - x.sira) * GECEN_PUAN, kursu = n >= KURSU_EN_AZ ? KURSU[x.sira - 1] ?? 0 : 0, gorev = (d.gorev[x.ulke] ?? 0) * GOREV_PUAN, rakip = (d.galip[x.ulke] ?? 0) * RAKIP_PUAN; return [x.ulke, { sira: x.sira, n, gecen, kursu, gorev, rakip, ham: gecen + kursu + gorev + rakip }]; }));
  }
  return { durum: d, basla: (id: string) => tabanAl(id), ayril: (id: string) => { delete d.taban[id]; }, hamle, saat, gorevler, rakibi, sonRakip: (id: string) => d.son[id] ?? null, sonuclar };
}
