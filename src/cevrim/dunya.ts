/**
 * Çevrimiçi dünya: tek bir ortak durum ve her oyuncunun kendi motoru. Şans yoktur; aynı başlangıç ve aynı hamle defteri her
 * telefonda ve sunucuda aynı dünyayı verir. Sunucu bu yüzden dünyayı taşımaz: yalnız defteri tutar, günde bir kez doğrular.
 */
import { dunyaKur, ortakDunya, PROFILLER, type Motor } from '../motor/motor';
import { ortakSezonBaslat, type OrtakSezon } from '../motor/sezon';
import type { MotorAnlik } from '../motor/kayit';
import { tick } from '../sim/game';
import { asSeat, emptySeat, inSeat } from '../sim/seats';
import { releaseSeat } from '../sim/absence';
import { SEASON_STEPS } from '../sim/clock';
import type { GameState } from '../sim/types';
import { denetle, HAMLELER } from './hamleler';
import { ligBaslat, ligKur, type LigDurum } from './lig';

/** Kuralların sürümü. Süren dünyanın kuralı değişmez: oynanışı etkileyen her değişiklikte bir artar. */
export const SURUM = 10;
export const EN_COK_OYUNCU = 20, GEC_KATILIM = 72; // ilk üç gün boş bir ülke devralınabilir
/** Defterin bir satırı. `adim`: hamlenin yapıldığı dünya saati. */
export interface Satir { sira: number; adim: number; ulke: string; ad: string; args: unknown[] }
export interface DunyaAnlik { surum: 1; tohum: number; temel: number; s: GameState; kayip: Record<string, Record<string, number>>; yeniSinir: string[]; sezon: OrtakSezon; koltuk: Record<string, MotorAnlik>; lig?: LigDurum }
export interface PuanSatiri { ulke: string; puan: number; sira: number; guc: number }

export type Dunya = ReturnType<typeof kur>;
export const dunyaBaslat = (tohum: number, oyuncular: readonly string[]) => { const L = [...oyuncular].sort(), { s, temel } = ortakDunya(tohum, L); return kur({ surum: 1, tohum, temel, s, kayip: {}, yeniSinir: [], sezon: ortakSezonBaslat(), koltuk: {} }, L); };
export const dunyaAc = (a: DunyaAnlik) => kur(structuredClone(a), []);

function kur(a: DunyaAnlik, yeni: readonly string[]) {
  let s = a.s;
  const { tohum, temel, kayip, sezon } = a, yeniSinir = new Set(a.yeniSinir), M = new Map<string, Motor>();
  const canli = () => [...M.keys()].filter((id) => s.seats?.[id] && s.countries[id]).sort();
  const gor = (id: string): GameState => inSeat(s, id, (x) => x);
  /** Motorun elindeki dünyayı ortak dünyaya geri yazar. */
  const yaz = (id: string, m: Motor) => { s = asSeat(s, id, () => m.s); };
  const bak = (id: string) => { const m = M.get(id)!; m.izle(gor(id)); return m; };
  function motorKur(id: string, anlik?: MotorAnlik) {
    const m: Motor = dunyaKur(id, tohum, 'brutal', anlik, { s: gor(id), temel, kayip, yeniSinir, sezon, ev: () => canli()[0] === id, motor: (x) => (s.seats?.[x] ? M.get(x) : undefined), oteki: () => canli().filter((x) => x !== id).map((x) => M.get(x)!) });
    M.set(id, m); yaz(id, m);
  }
  for (const id of Object.keys(a.koltuk).sort()) if (s.seats?.[id]) motorKur(id, a.koltuk[id]);
  for (const id of yeni) motorKur(id);
  const lig = ligKur(a.lig ?? ligBaslat(), tohum, (id) => M.get(id), () => puanlar());
  if (!a.lig) for (const id of canli()) lig.basla(id);

  /** Bir dünya saati: dünya işler, sonra her oyuncunun kabinesi, görevleri ve puanı. */
  function saat() {
    if (s.day >= SEASON_STEPS) return;
    const L = canli();
    s = tick(s);
    if (L[0]) { const m = M.get(L[0])!; m.dunyaIsle(gor(L[0])); yaz(L[0], m); }
    for (const id of L) { const m = bak(id); m.saatIsi(); yaz(id, m); }
    for (const id of L) bak(id).hedefKontrol();
    lig.saat(s.day, canli());
  }
  /** Defterdeki hamleyi uygular; kurala uymayan hamle dünyayı değiştirmez. */
  function hamle(ulke: string, ad: string, args: unknown[]): unknown {
    if (ad === 'katil') return katil(ulke);
    if (ad === 'ayril') return ayril(ulke);
    const m = M.get(ulke);
    if (!m || !s.seats?.[ulke] || !s.countries[ulke] || s.day >= SEASON_STEPS || !Object.hasOwn(HAMLELER, ad)) return false;
    bak(ulke);
    const A = denetle(m.s, ad, args);
    if (!A) return false;
    let sonuc: unknown = false;
    const once = m.s;
    try { sonuc = (m as unknown as Record<string, (...x: unknown[]) => unknown>)[ad](...A); } catch { m.s = once; return false; } // bozuk hamle kimseyi durdurmaz
    if (m.s !== once) lig.hamle(ulke, ad);
    yaz(ulke, m); // öteki motorlar değişikliği kendi sıraları gelince görür: herkeste aynı anda, yoksa puanlar cihazdan cihaza ayrışırdı
    return sonuc;
  }
  function katil(id: string): boolean {
    if (!(id in PROFILLER) || !s.countries[id] || s.countries[id].overlordId || s.seats?.[id] || M.has(id) || Object.keys(s.seats ?? {}).length >= EN_COK_OYUNCU || s.day > GEC_KATILIM) return false;
    const { [id]: _, ...huy } = s.personalities ?? {};
    s = { ...s, personalities: huy, seats: { ...s.seats, [id]: emptySeat() }, plannedAttacks: (s.plannedAttacks ?? []).filter((p) => !p.by.includes(id)) };
    if (sezon.iddia) sezon.iddia = sezon.iddia.filter((x) => x !== id);
    motorKur(id); lig.basla(id);
    return true;
  }
  function ayril(id: string): boolean {
    if (!s.seats?.[id]) return false;
    bak(id); s = releaseSeat(s, id); M.delete(id); lig.ayril(id);
    return true;
  }
  const puanlar = (): PuanSatiri[] => {
    const L = canli().map((id) => ({ ulke: id, puan: Math.round(M.get(id)!.puanVer().puan), guc: M.get(id)!.guc(id) })).sort((x, y) => y.puan - x.puan || y.guc - x.guc || (x.ulke < y.ulke ? -1 : 1));
    return L.map((x, i) => ({ ...x, sira: i + 1 }));
  };
  const disaAktar = (): DunyaAnlik => ({ surum: 1, tohum, temel, s, kayip: structuredClone(kayip), yeniSinir: [...yeniSinir], sezon: structuredClone(sezon), koltuk: Object.fromEntries(canli().map((id) => [id, M.get(id)!.disaAktar()])), lig: structuredClone(lig.durum) });
  return { get s() { return s; }, get adim() { return s.day; }, oyuncular: canli, motor: (id: string) => M.get(id), /** Yalnız ekran kopyasında: motoru dünyanın son haline getirir. */ tazele: (id: string) => (M.has(id) && s.seats?.[id] ? bak(id) : undefined), saat, hamle, puanlar, disaAktar, lig };
}

/** Defteri uygulayarak dünyayı `hedef` saatine getirir: her saatin hamleleri sırayla, ardından saat döner. */
export function oynat(d: Dunya, defter: readonly Satir[], hedef: number, enCok = Infinity): number {
  const L = [...defter].sort((x, y) => x.adim - y.adim || x.sira - y.sira);
  let i = 0, n = 0;
  while (i < L.length && L[i].adim < d.adim) i++;
  while (d.adim < Math.min(hedef, SEASON_STEPS) && n < enCok) {
    while (i < L.length && L[i].adim === d.adim) { const r = L[i++]; d.hamle(r.ulke, r.ad, r.args); }
    d.saat(); n++;
  }
  return n;
}
export { GIZLI, HAMLELER } from './hamleler';
