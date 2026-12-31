// Sezonun ritmi: 30 gün üç döneme (kodda perde) bölünür. Her dönemin puanlı görevleri, ikinci ve üçüncünün ilk gününde
// sezon başından duyurulan bir dünya krizi, ardından ilk beşteki bir ülkeye karşı kurulan ve günü önceden belli bir ortak saldırı düzenleyen koalisyon vardır.
import { SEASON_DAYS, SEASON_STEPS, zaman } from '../sim/clock';
import { hash01 } from '../sim/personality';
import { isHuman } from '../sim/seats';
import { blocsOf, areBlocPartners, guaranteeIndependence } from '../sim/diplomacy/actions';
import { capitalCostFor } from '../sim/diplomacy/geopolitics';
import { adjustRelation, getRelation, hasTreaty, isGuaranteeing, isSanctioning, pairKey } from '../sim/diplomacy/relations';
import { imposeSanction, liftSanction } from '../sim/diplomacy/treaties';
import { hasResource } from '../sim/identity';
import { syncInventory } from '../sim/military/inventory';
import { strength } from '../sim/military/forces';
import { manpowerTotal } from '../sim/military/units';
import { helpersStrength } from '../sim/military/odds';
import { canDeclareWar, declareWar, isAtWar } from '../sim/military/war';
import { closureKey, STRAIT_NAMES } from '../sim/trade/goods';
import { controllersOf, seaPower, straitNeed } from '../sim/trade/straits';
import { tx } from '../i18n';
import type { ZirveKayit } from './nufuz';
import type { Country, GameState, MoodId, PlannedAttack, StraitId } from '../sim/types';
import { IKILI_GUN, ikiliBul, ikiliGecerli, ikiliSecenek, type IkiliBaglam, type IkiTeklif } from './ikiTeklif';
import { ayir, ayirSonuc, ORTAK_ESIK, ortakAyar, ortakGirer, ortakOlur, ortakPuan, planKur, savunanGuc, vazgecme } from './ortak';

const DONEM_GUN = SEASON_DAYS / 3; // üç dönem
export const PERDE_GUN = SEASON_STEPS / 3;
const DENGE_GUN = 48; // perdenin üçüncü gününde lider tartılır
const KRIZ_GUN = 72; // geçit krizinin süresi
const YOKLAMA = 24; // koalisyon günde bir (sezon günü) yoklanır
const AYRILMA = 20; // bu ilişkiye çıkan üye koalisyondan ayrılır
const SALDIRI_GUN = 96; // koalisyon kurulduktan dört gün sonra saldırır: herkes günü ve güçleri önceden görür
const HEDEF_SIRA = 5; // koalisyon ilk beşteki, bu sezon henüz hedef alınmamış en üst ülkeye karşı kurulur
const SEFER_SIRA = 12, SEFER_ORAN = 1.1, CAYDIR_PUAN = 60;
const ORTAK_PLAN = 3, ORTAK_DAVET = 2, AYIR_KASA = 0.25; // sezonda yapay zekânın ortak planı, oyuncuya davet; ayırmaya kasanın en çok bu payı gider
export const DAGITMA_PUAN = 120, BAHIS_PUAN = 80, YALNIZ_PUAN = 40;

export type KrizId = 'gecit' | 'enerji' | 'cokus' | 'borc';
type GorevId = 'anlasma' | 'teknoloji' | 'guc' | 'ittifak' | 'bolge' | 'ilk5' | 'zafer' | 'ilk3' | 'istikrar';
interface Gorev { id: GorevId; ad: string; kac: number; puan: number; sira?: boolean; sonda?: boolean }
interface Perde { ad: string; gorevler: Gorev[] }

export const PERDELER: readonly Perde[] = [
  { ad: tx('Kuruluş'), gorevler: [
    { id: 'anlasma', ad: tx('8 anlaşman yürürlükte olsun'), kac: 8, puan: 60 }, { id: 'teknoloji', ad: tx('3 teknoloji geliştir'), kac: 3, puan: 60 }, { id: 'guc', ad: tx('Gücünü 120 yap'), kac: 120, puan: 60 }] },
  { ad: tx('Bloklaşma'), gorevler: [
    { id: 'ittifak', ad: tx('Bir ittifak ya da birlik kur'), kac: 1, puan: 80 }, { id: 'bolge', ad: tx('Bir bölgede hâkimiyet kur'), kac: 1, puan: 80 }, { id: 'ilk5', ad: tx('Dönemi ilk 5 ülke arasında bitir'), kac: 5, puan: 60, sira: true, sonda: true }] },
  { ad: tx('Final'), gorevler: [
    { id: 'zafer', ad: tx('Bu dönemde bir savaş kazan ya da bir ülkeyi kendine bağla'), kac: 1, puan: 100 }, { id: 'ilk3', ad: tx('Sezonu ilk 3 ülke arasında bitir'), kac: 3, puan: 100, sira: true, sonda: true }, { id: 'istikrar', ad: tx('Sezonu en az 50 istikrarla bitir'), kac: 50, puan: 100, sonda: true }] },
];

/** Perde sonunda genel sıralamanın ödülü: 1. sıra, ilk 3, ilk 10, ilk 20. Asıl ödül sondadır, yarış son güne kadar sürer. */
const SIRA_ODUL = [[40, 25, 15, 5], [80, 50, 30, 10], [200, 140, 80, 40]] as const;
export const siraOdul = (perde: number, sira: number): number => { const o = SIRA_ODUL[Math.min(2, perde)]; return sira <= 1 ? o[0] : sira <= 3 ? o[1] : sira <= 10 ? o[2] : sira <= 20 ? o[3] : 0; };

/**
 * İddialı ülkeler: her sezon tohumdan çekilen dört ülke zirveye oynar, ordusunu ve ekonomisini oyuncu gibi büyütür. Hedef
 * sezon boyunca 100'den 100 + IDDIA_GUC (ekonomide IDDIA_EKO) düzeyine çıkar; savaşta hırpalanan ülke hedefinin gerisinde kalır ve yavaş toparlanır.
 */
const IDDIA_GUC = [115, 95, 75, 60] as const, IDDIA_EKO = [50, 42, 34, 26] as const, IDDIA_ADIM = 1.08, IDDIA_EKO_ADIM = 1.02;

interface Kriz { id: KrizId; ulke?: string; gecit?: StraitId; gun: number; cevap?: number }
interface Koalisyon { hedef: string; uyeler: string[]; gun: number; sira?: number; saldiri?: number; taraf?: 'koalisyon' | 'lider' }
type Bekleyen = { tur: 'perde'; perde: number; sira?: number; odul?: number } | { tur: 'kriz' } | { tur: 'koalisyon' } | { tur: 'ikili'; q: IkiTeklif };

export interface SezonDurum extends ZirveKayit {
  ikili?: number; // iki teklif takviminde sıradaki gün
  ikiliCift?: string[]; // daha önce birlikte gelen ülkeler
  ortakSayi?: number; // yapay zekânın kurduğu ortak planlar
  davetSayi?: number; // oyuncuya gelen ortak saldırı davetleri
  bekleme?: number; // sıradaki pencerenin beklediği adım (çevrimiçi: dünya durmaz, süre dolunca karar kapanır)
  krizCevap?: number;
  ortaklar?: string[]; // oyuncunun daha önce birlikte saldırdığı ülkeler
  perde: number; // sürmekte olan perde (0–2), 3 = sezon bitti
  denge: number; // liderin en son tartıldığı perde
  zafer: number; // bu perdedeki zaferler
  kuyruk: Bekleyen[]; // oyuncunun yanıtını bekleyen pencereler
  kriz: Kriz | null;
  krizler: KrizId[];
  koalisyon: Koalisyon | null;
  dereceler: (number | null)[]; // biten perdelerin sırası
  hedefler?: string[]; // koalisyonun bu sezon hedef aldıkları
  bahis?: { hedef: string; sira: number; taraf: 'koalisyon' | 'lider' }; // oyuncunun tuttuğu taraf: koalisyon erken dağılsa da dönem sonunda görülür
  iddia?: string[]; // bu sezonun iddialı ülkeleri, en hırslısı önde; eski kayıtta ilk sezon gününde seçilir
}

/** Yeni sezon ilk perdeyle açılır; bu özellikten önceki kayıtlar bulunduğu perdeden, geçmişe ödül vermeden sürer. */
export function sezonBaslat(gun = 0): SezonDurum {
  const perde = Math.min(3, Math.floor(gun / PERDE_GUN));
  return { perde, denge: perde, zafer: 0, kuyruk: gun ? [] : [{ tur: 'perde', perde: 0 }], kriz: null, krizler: [], koalisyon: null, dereceler: Array.from({ length: perde }, () => null) };
}

/** Çevrimiçi dünyada bütün oyuncuların paylaştığı sezon kaydı: kriz, koalisyon ve iddialı ülkeler dünyada birer tanedir. */
export const ORTAK_ALAN = ['kriz', 'krizler', 'koalisyon', 'hedefler', 'iddia', 'ortakSayi', 'zirve', 'zirveler', 'zirveNo'] as const;
export type OrtakSezon = Partial<Pick<SezonDurum, (typeof ORTAK_ALAN)[number]>>;
export const ortakSezonBaslat = (): OrtakSezon => ({ kriz: null, krizler: [], koalisyon: null });
/** Oyuncunun sezon kaydındaki ortak alanları dünyanın kaydına bağlar. */
export function sezonBagla(d: SezonDurum, ortak: OrtakSezon): void {
  for (const k of ORTAK_ALAN) Object.defineProperty(d, k, { enumerable: true, configurable: true, get: () => ortak[k], set: (v) => { (ortak as Record<string, unknown>)[k] = v; } });
}
/** Oyuncunun kendi kaydı: ortak alanlar dünyanın kaydında durur. */
export const sezonAyir = (d: SezonDurum): SezonDurum => { const c = structuredClone(d) as unknown as Record<string, unknown>; for (const k of ORTAK_ALAN) delete c[k]; return c as unknown as SezonDurum; };
const PENCERE_SURE = 24; // çevrimiçi dünyada pencere bir gün bekler

/** Bir oyuncunun sezon motorunun ötekilere açtığı kısım. */
export interface SezonUc { bahisGor: (kazanan: 'koalisyon' | 'lider', metin: string) => boolean; pencereKoy: (q: 'kriz' | 'koalisyon') => void; pencereSil: () => void }
export interface SezonBaglam {
  /** Çevrimiçi dünya: `ev` dünyaya ait işleri yapan oyuncu mu, `kime` o oyuncunun motoruna ulaşır, `oteki` geri kalan oyuncular. */
  cok?: { ev: () => boolean; kime: (id: string) => SezonBaglam | null; oteki: () => SezonUc[] };
  al: () => GameState;
  koy: (s: GameState) => void;
  ben: string;
  tohum: number;
  durum: SezonDurum;
  profil: (id: string) => boolean;
  adi: (id: string) => string;
  guc: (id: string) => number;
  tablo: () => { id: string; genel: number; ekonomi: number }[];
  hakimBolge: () => number;
  odul: { has: (k: string) => boolean; add: (k: string) => unknown };
  carpili: (ad: string, n: number) => number;
  say: (ad: string, n: number, metin: string, ulke?: string) => void;
  olay: (tur: 'iyi' | 'kotu' | 'bilgi', metin: string, ulke?: string, konu?: string) => void;
  para: number; // 1 hazine
  garantiPuan: number; // bir ülkeyi ilk kez korumanın puanı
  hazine: () => number;
  yap: (f: () => void) => boolean;
  ikili: IkiliBaglam;
  davet: (kim: string, hedef: string) => void; // oyuncuya ortak saldırı teklifi
}

interface Secenek { ad: string; alt: string; engel: string; f: () => void }
export interface SezonPencere {
  tur: 'perde' | 'kriz' | 'koalisyon' | 'ikili';
  ad: string;
  metin: string;
  etiket: string;
  not: string;
  ulke: string;
  meta: { ad: string; cls?: string }[];
  secenek: { ad: string; alt: string; engel: string }[];
}

const GECITLER = Object.keys(STRAIT_NAMES) as StraitId[];
const KRIZ_AD: Record<KrizId, string> = { gecit: tx('Boğaz krizi'), enerji: tx('Enerji şoku'), cokus: tx('Devlet çöküşü'), borc: tx('Borç krizi') };
const KRIZ_HAVA: Record<KrizId, MoodId> = { gecit: 'coldWar', enerji: 'energy', cokus: 'arms', borc: 'debt' };

export function sezonKur(b: SezonBaglam) {
  const { ben, durum: d, adi } = b, s = b.al;
  const yaz = (id: string, f: (c: Country) => Partial<Country>) => { const c = s().countries[id]; if (c) b.koy({ ...s(), countries: { ...s().countries, [id]: { ...c, ...f(c) } } }); };
  const iliski = (x: string, y: string, n: number) => { if (s().countries[x] && s().countries[y]) b.koy(adjustRelation(s(), x, y, n)); };
  const sinir = (n: number) => Math.max(0, Math.min(100, n));
  /** Bu ülkeyi bir oyuncu mu yönetiyor? Tek kişilik oyunda yalnız `ben`. */
  const insan = (x: string) => x === ben || isHuman(s(), x);
  /** Dünyaya ait iş bu motorda mı görülür? İlgili bir oyuncu varsa onun motorunda, yoksa ev sahibinde. */
  const bende = (...ilgili: string[]) => { if (!b.cok) return true; const x = ilgili.find((i) => s().countries[i] && isHuman(s(), i)); return x ? x === ben : b.cok.ev(); };
  const kime = (id: string, f: (z: SezonBaglam) => void) => { if (id === ben) f(b); else { const z = b.cok?.kime(id); if (z) f(z); } };
  const oteki = () => b.cok?.oteki() ?? [];
  const hazineVer = (n: number) => yaz(ben, (c) => ({ treasury: Math.max(0, c.treasury + n * b.para) }));
  const diploVer = (n: number) => yaz(ben, (c) => ({ diplomaticCapital: sinir((c.diplomaticCapital ?? 0) + n) }));
  const istikrarVer = (id: string, n: number) => yaz(id, (c) => ({ stability: sinir(c.stability + n) }));
  const hazineEngel = (n: number) => (b.hazine() >= n ? '' : tx`${n} hazine gerek`);
  const diploEngel = (n: number) => ((s().countries[ben]?.diplomaticCapital ?? 0) >= n ? '' : tx`${n} diplomasi gerek`);
  const sirali = () => [...b.tablo()].sort((x, y) => y.genel - x.genel || (x.id < y.id ? -1 : 1));
  if (d.koalisyon?.taraf && !d.bahis) d.bahis = { hedef: d.koalisyon.hedef, sira: d.koalisyon.sira ?? 1, taraf: d.koalisyon.taraf }; // eski kayıt
  const siram = () => { const T = b.tablo(), n = T.find((x) => x.id === ben)?.genel; return n === undefined ? T.length : 1 + T.filter((x) => x.genel > n).length; };

  function olc(id: GorevId): number {
    const c = s().countries[ben];
    if (!c) return 0;
    switch (id) {
      case 'anlasma': return Object.values(s().treaties).filter((t) => t.a === ben || t.b === ben).length;
      case 'teknoloji': return c.techs.length;
      case 'guc': return b.guc(ben);
      case 'ittifak': return Object.values(s().treaties).filter((t) => t.type === 'alliance' && (t.a === ben || t.b === ben)).length + blocsOf(s(), ben).length;
      case 'bolge': return b.hakimBolge();
      case 'zafer': return d.zafer;
      case 'istikrar': return Math.round(c.stability);
      case 'ilk5': case 'ilk3': return siram();
    }
  }
  const anahtar = (p: number, g: Gorev) => `p:${p}:${g.id}`;
  const oldu = (g: Gorev) => { const n = olc(g.id); return g.sira ? n <= g.kac : n >= g.kac; };
  function gorevBak(p: number, son: boolean) {
    for (const g of PERDELER[p]?.gorevler ?? []) {
      if ((g.sonda && !son) || b.odul.has(anahtar(p, g)) || !oldu(g)) continue;
      b.odul.add(anahtar(p, g));
      b.say('perde', g.puan, tx`Dönem görevi tamam: ${g.ad}.`);
    }
  }

  // ---- Dünya krizi
  function gecitSec(): { gecit: StraitId; ulke: string } | null {
    if (!s().trade) return null;
    const L = GECITLER.flatMap((gecit) => {
      const ulke = controllersOf(s(), gecit).filter((x) => !insan(x) && !s().countries[x].overlordId && !s().trade!.closures?.[closureKey(gecit, x)]).sort((x, y) => b.guc(y) - b.guc(x))[0];
      return ulke ? [{ gecit, ulke, w: hash01(b.tohum, 'gecit' + gecit) }] : [];
    }).sort((x, y) => y.w - x.w);
    return L[0] ?? null;
  }
  function cokenSec(): string | null {
    const L = Object.keys(s().countries).filter((x) => !insan(x) && b.profil(x) && !s().countries[x].overlordId && b.guc(x) >= 60)
      .map((x) => ({ x, w: hash01(b.tohum, 'cokus' + x) })).sort((p, q) => q.w - p.w);
    return L[0]?.x ?? null;
  }
  /** Krizlerin sırası tohumdan gelir ve sezon başından bellidir: hazırlanan kazanır. */
  const krizSirasi = () => (['gecit', 'enerji', 'cokus', 'borc'] as KrizId[]).sort((x, y) => hash01(b.tohum, `kriz${y}`) - hash01(b.tohum, `kriz${x}`));
  const takvim = () => krizSirasi().slice(0, 2).map((id, i) => ({ id, ad: KRIZ_AD[id], donem: i + 2, gun: (i + 1) * DONEM_GUN + 1, gecti: d.perde > i }));
  function krizAc(p: number) {
    if (!bende()) return;
    const plan = krizSirasi();
    for (const id of [plan[p - 1], ...plan].filter((k) => !d.krizler.includes(k))) {
      const g = id === 'gecit' ? gecitSec() : null, u = id === 'cokus' ? cokenSec() : null;
      if ((id === 'gecit' && !g) || (id === 'cokus' && !u)) continue;
      const gun = s().day;
      d.kriz = { id, gun, ...(g ? { gecit: g.gecit, ulke: g.ulke } : u ? { ulke: u } : {}) };
      d.krizler.push(id);
      if (s().fortune) b.koy({ ...s(), fortune: { ...s().fortune!, mood: KRIZ_HAVA[id], since: gun, until: (p + 1) * PERDE_GUN } });
      if (g) b.koy({ ...s(), trade: { ...s().trade!, closures: { ...s().trade!.closures, [closureKey(g.gecit, g.ulke)]: { strait: g.gecit, by: g.ulke, targets: null, since: gun, until: gun + KRIZ_GUN } } } });
      if (u) {
        const P = 0.6, kes = <T extends Record<string, number>>(o: T) => Object.fromEntries(Object.entries(o).map(([k, n]) => [k, n * P])) as T;
        yaz(u, (c) => ({ stability: Math.min(c.stability, 24), treasury: Math.max(0, c.treasury) * 0.2, gdp: c.gdp * 0.88, troops: Math.round(c.troops * P), forces: kes(c.forces), inventory: kes(c.inventory) }));
        b.koy({ ...s(), deployments: Object.fromEntries(Object.entries(s().deployments).map(([k, n]) => [k, k.startsWith(u + '>') ? Math.round(n * P) : n])) });
      }
      if (id === 'borc') { const C = { ...s().countries }; for (const k in C) C[k] = { ...C[k], treasury: C[k].treasury > 0 ? C[k].treasury * 0.7 : C[k].treasury }; b.koy({ ...s(), countries: C }); }
      d.kuyruk.push({ tur: 'kriz' }); for (const z of oteki()) z.pencereKoy('kriz');
      return;
    }
  }
  function gecitAc() {
    const k = d.kriz;
    if (!k?.gecit || !k.ulke || !s().trade?.closures) return;
    const { [closureKey(k.gecit, k.ulke)]: _, ...kalan } = s().trade!.closures!;
    b.koy({ ...s(), trade: { ...s().trade!, closures: kalan } });
  }
  function krizMetin(k: Kriz): string {
    const u = k.ulke ? adi(k.ulke) : '';
    if (k.id === 'gecit') { const n = Math.round(straitNeed(s(), ben, k.gecit!).need * 100); return tx`${u}, ${STRAIT_NAMES[k.gecit!]} geçidini 3 gün boyunca herkese kapattı.` + ' ' + (n > 0 ? tx`Dışarıdan aldığın bir malın %${n} kadarı buradan geçiyor.` : tx('Senin aldığın mallar buradan geçmiyor.')); }
    if (k.id === 'enerji') return tx('Enerji fiyatı dönem sonuna kadar yüksek. Enerji satan kazanır, alan yavaşlar.');
    if (k.id === 'cokus') return tx`${u}: ordusu %40, ekonomisi %12, hazinesi %80 küçüldü.`;
    return tx('Bütün ülkelerin hazinesi %30 azaldı.');
  }
  /** Çözümün puanı önceden yazılıdır; bedeli ödeyen sonucu kesin alır. */
  function krizSecenek(k: Kriz): Secenek[] {
    const u = k.ulke ?? '', bekle = (alt: string): Secenek => ({ ad: tx('Karışma'), alt, engel: '', f: () => {} });
    const puan = (n: number) => b.say('kriz', n, tx`${KRIZ_AD[k.id]}: çözüme katkın yazıldı.`, u || undefined);
    if (k.id === 'gecit') {
      const guclu = seaPower(s(), ben) >= seaPower(s(), u) * 1.2;
      return [
        { ad: tx('Arabuluculuk yap'), alt: tx`20 diplomasi; geçit hemen açılır, +60 puan`, engel: diploEngel(20), f: () => { diploVer(-20); gecitAc(); iliski(ben, u, 5); puan(60); } },
        { ad: tx('Donanmayla zorla aç'), alt: tx`geçit hemen açılır, +90 puan; ${adi(u)} ile ilişki −30, tehdit algın +8`, engel: guclu ? '' : tx('donanman yetmiyor'), f: () => { gecitAc(); iliski(ben, u, -30); yaz(ben, (c) => ({ threat: sinir((c.threat ?? 0) + 8) })); puan(90); } },
        bekle(tx('geçit 3 gün sonra kendiliğinden açılır'))];
    }
    if (k.id === 'enerji') {
      const petrol = Object.keys(s().countries).filter((x) => x !== ben && b.profil(x) && hasResource(s().countries[x], 'oil') && !isAtWar(s(), ben, x)).sort((x, y) => getRelation(s(), ben, y) - getRelation(s(), ben, x) || (x < y ? -1 : 1)).slice(0, 3);
      return [
        { ad: tx('Acil rezerv al'), alt: tx`18 hazine; ${zaman(60)} yetecek enerji stoku, +60 puan`, engel: hazineEngel(18), f: () => { hazineVer(-18); const t = s().trade, g = t?.supply[ben]; if (t && g) b.koy({ ...s(), trade: { ...t, supply: { ...t.supply, [ben]: { ...g, energy: { ...g.energy, stock: g.energy.stock + 60 } } } } }); puan(60); } },
        { ad: tx('Üreticilere elçi gönder'), alt: tx`15 diplomasi; ${petrol.map(adi).join(', ')} ile ilişki +15, +50 puan`, engel: petrol.length ? diploEngel(15) : tx('uygun ülke yok'), f: () => { diploVer(-15); for (const p of petrol) iliski(ben, p, 15); puan(50); } },
        { ad: tx('Kısıtlama uygula'), alt: tx`bedava; istikrar −5, +30 puan`, engel: '', f: () => { istikrarVer(ben, -5); puan(30); } }];
    }
    if (k.id === 'cokus') {
      const gb = capitalCostFor(s(), 'guarantee'), var_ = isGuaranteeing(s(), ben, u), ilk = b.odul.has('g:' + u) ? 0 : b.carpili('garanti', b.garantiPuan); // ilk korumanın kendi puanı da gelir
      return [
        { ad: tx('Yardım gönder'), alt: tx`20 hazine; ilişki +30, istikrarı +20, +60 puan`, engel: hazineEngel(20), f: () => { hazineVer(-20); yaz(u, (c) => ({ treasury: c.treasury + 20 * b.para })); istikrarVer(u, 20); iliski(ben, u, 30); puan(60); } },
        { ad: tx('Koruman altına al'), alt: tx`${gb} diplomasi; ilişki +12, +${40 + ilk} puan. Saldırana karşı yanında durursun`, engel: var_ ? tx('zaten koruyorsun') : diploEngel(gb), f: () => { b.koy(guaranteeIndependence(s(), ben, u)); puan(40); } },
        { ad: tx('Fırsatı kolla'), alt: tx`bedava; gücü ${b.guc(u)} kaldı, ilişki −10`, engel: '', f: () => iliski(ben, u, -10) }];
    }
    const ortak = [...new Set(Object.values(s().treaties).filter((t) => t.type === 'trade' && (t.a === ben || t.b === ben)).map((t) => (t.a === ben ? t.b : t.a)))].filter((x) => s().countries[x]);
    return [
      { ad: tx('Bankaları kurtar'), alt: tx`20 hazine; istikrar +6, +60 puan`, engel: hazineEngel(20), f: () => { hazineVer(-20); istikrarVer(ben, 6); puan(60); } },
      { ad: tx('Ortaklarınla dayanış'), alt: tx`15 diplomasi; ${ortak.length} ticaret ortağıyla ilişki +8, +50 puan`, engel: ortak.length ? diploEngel(15) : tx('ticaret ortağın yok'), f: () => { diploVer(-15); for (const o of ortak) iliski(ben, o, 8); puan(50); } },
      { ad: tx('Kemer sık'), alt: tx`istikrar −6; hazine +15, +30 puan`, engel: '', f: () => { istikrarVer(ben, -6); hazineVer(15); puan(30); } }];
  }

  // ---- Koalisyon: zirvedeki ülke hedef olur
  function koalisyonKur() {
    const L = sirali().slice(0, HEDEF_SIRA).map((x) => x.id).filter((x) => s().countries[x] && !(d.hedefler ?? []).includes(x));
    for (const lider of L) if (karsiKur(lider)) return;
    if (L[0]) kime(L[0], (z) => z.say('koalisyon', YALNIZ_PUAN, tx('Zirvedesin ama kimse sana karşı birleşmedi.')));
  }
  function karsiKur(lider: string): boolean {
    const komsu = new Set(s().neighbors[lider] ?? []);
    const uyeler = Object.keys(s().countries).filter((x) => x !== lider && !insan(x) && b.profil(x) && !s().countries[x].overlordId && !hasTreaty(s(), lider, x, 'alliance') && !hasTreaty(s(), lider, x, 'nonAggression') && !areBlocPartners(s(), lider, x) && getRelation(s(), lider, x) < 35)
      .map((x) => ({ x, w: b.guc(x) - getRelation(s(), lider, x) + (komsu.has(x) ? 60 : canDeclareWar(s(), x, lider) ? 0 : 30) })).sort((p, q) => q.w - p.w || (p.x < q.x ? -1 : 1)).slice(0, 4).map((x) => x.x);
    if (uyeler.length < 2) return false;
    for (const u of uyeler) { iliski(lider, u, -20); for (const v of uyeler) if (u < v) iliski(u, v, 15); }
    for (const u of [...uyeler].sort((x, y) => getRelation(s(), lider, x) - getRelation(s(), lider, y)).slice(0, 2)) if (!isAtWar(s(), u, lider)) b.koy(imposeSanction(s(), u, lider));
    d.koalisyon = { hedef: lider, uyeler, gun: s().day, sira: sirasi(lider), saldiri: s().day + SALDIRI_GUN };
    (d.hedefler ??= []).push(lider);
    ortakYaz();
    d.kuyruk.push({ tur: 'koalisyon' }); for (const z of oteki()) z.pencereKoy('koalisyon');
    return true;
  }
  const sirasi = (id: string) => { const T = b.tablo(), n = T.find((x) => x.id === id)?.genel; return n === undefined ? T.length : 1 + T.filter((x) => x.genel > n).length; };
  /** Ortak saldırıya katılacak iki üye: sınırı olan önce, sonra güçlüsü. Başka savaşı olan katılmaz. */
  function saldiranlar(k: { hedef: string; uyeler: string[] }): string[] {
    const komsu = new Set(s().neighbors[k.hedef] ?? []), mesgul = savasta();
    return k.uyeler.filter((u) => s().countries[u] && !mesgul.has(u) && !canDeclareWar(s(), u, k.hedef)).sort((x, y) => +komsu.has(y) - +komsu.has(x) || b.guc(y) - b.guc(x) || (x < y ? -1 : 1)).slice(0, 2);
  }
  const savasta = () => new Set(Object.values(s().wars).flatMap((w) => [w.attacker, w.defender]));
  /** İki tarafın o günkü gücü: saldıranların toplamı, hedefin kendi gücü ve savaşa girecek müttefikleri. Büyük olan kararı belirler. */
  function saldiriGuc(k: { hedef: string; uyeler: string[] }, by = saldiranlar(k)) {
    const el = b.guc(k.hedef), oz = strength(s().countries[k.hedef], s().customModels);
    return { by, saldiran: by.reduce((n, u) => n + b.guc(u), 0), savunan: by.length ? Math.round(el * (1 + helpersStrength(s(), by[0], k.hedef) / Math.max(1, oz))) : el };
  }
  function ortakYaz() {
    const k = d.koalisyon, by = k?.saldiri ? saldiranlar(k) : [];
    const kalan = (s().plannedAttacks ?? []).filter((p) => !p.joint && !by.some((u) => p.by.includes(u)));
    b.koy({ ...s(), plannedAttacks: by.length ? [...kalan, { target: k!.hedef, by, day: k!.saldiri!, joint: true }] : kalan });
  }
  function ortakSaldiri(k: Koalisyon) {
    const { by, saldiran, savunan } = saldiriGuc(k), ad = by.map(adi).join(', ');
    k.saldiri = undefined;
    ortakYaz();
    if (!by.length || saldiran < savunan) {
      const metin = k.hedef === ben ? tx`Koalisyon sana saldırmaya cesaret edemedi: ${savunan} güce karşı ${saldiran}.` : tx`Koalisyon ${adi(k.hedef)} ülkesine saldırmaya cesaret edemedi.`;
      if (k.hedef === ben) otekiBahis('lider', tx`Koalisyon ${adi(k.hedef)} ülkesine saldırmaya cesaret edemedi.`);
      const odendi = d.bahis?.taraf === 'lider' && bahisGor('lider', metin);
      return koalisyonBitir(metin, 'bilgi', k.hedef === ben ? DAGITMA_PUAN : 0, odendi);
    }
    for (const u of by) b.koy(declareWar(s(), u, k.hedef, false, true));
    if (k.hedef !== ben) b.olay('bilgi', tx`Koalisyon saldırdı: ${ad}, ${adi(k.hedef)} ülkesine karşı savaşta.`, k.hedef, 'koalisyon');
  }
  const otekiBahis = (kazanan: 'koalisyon' | 'lider', metin: string) => { for (const z of oteki()) z.bahisGor(kazanan, metin); };
  /** Tarafını tuttuğun kazandıysa söz verilen puan yazılır; öteki sonuçta söz düşer. */
  function bahisGor(kazanan: 'koalisyon' | 'lider', metin: string): boolean {
    const h = d.bahis;
    if (!h) return false;
    d.bahis = undefined;
    if (h.taraf !== kazanan) return false;
    b.say('koalisyon', BAHIS_PUAN, metin);
    return true;
  }
  function koalisyonBitir(metin: string, tur: 'iyi' | 'bilgi', puan = 0, sessiz = false) {
    const k = d.koalisyon;
    if (!k) return;
    d.koalisyon = null;
    ortakYaz();
    d.kuyruk = d.kuyruk.filter((q) => q.tur !== 'koalisyon'); for (const z of oteki()) z.pencereSil();
    for (const u of k.uyeler) if (isSanctioning(s(), u, k.hedef) && !isAtWar(s(), u, k.hedef)) b.koy(liftSanction(s(), u, k.hedef));
    if (puan) b.say('koalisyon', puan, metin); else if (!sessiz) b.olay(tur, d.bahis ? `${metin} ${tx`Tuttuğun taraf dönem sonunda belli olur: +${BAHIS_PUAN} puan.`}` : metin, undefined, 'koalisyon');
  }
  function koalisyonBak() {
    const k = d.koalisyon;
    if (!k || !bende(k.hedef)) return;
    if (!s().countries[k.hedef]) { const metin = tx`${adi(k.hedef)} yıkıldı, ona karşı kurulan koalisyon dağıldı.`; otekiBahis('koalisyon', metin); return koalisyonBitir(metin, 'bilgi', 0, bahisGor('koalisyon', metin)); }
    const kalan = k.uyeler.filter((u) => s().countries[u] && !s().countries[u].overlordId && getRelation(s(), u, k.hedef) < AYRILMA && !hasTreaty(s(), u, k.hedef, 'alliance') && !hasTreaty(s(), u, k.hedef, 'nonAggression'));
    for (const u of k.uyeler) if (!kalan.includes(u)) {
      if (isSanctioning(s(), u, k.hedef) && s().countries[u]) b.koy(liftSanction(s(), u, k.hedef));
      if (k.hedef === ben) b.olay('iyi', tx`${adi(u)} sana karşı kurulan koalisyondan ayrıldı.`, u);
    }
    k.uyeler = kalan;
    if (kalan.length < 2) return koalisyonBitir(k.hedef === ben ? tx('Sana karşı kurulan koalisyonu dağıttın.') : tx`${adi(k.hedef)} ülkesine karşı kurulan koalisyon dağıldı.`, 'bilgi', k.hedef === ben ? DAGITMA_PUAN : 0);
    if (!k.saldiri) return;
    if (s().day >= k.saldiri) ortakSaldiri(k); else if ((s().day - k.gun) % YOKLAMA === 0) ortakYaz();
  }
  /** Perde biterken koalisyonun hesabı görülür: ayakta kalan lider ya da doğru tarafı seçen kazanır. */
  function koalisyonHesap() {
    const k = d.koalisyon;
    if (!k) {
      const h = d.bahis;
      if (!h) return;
      const korudu = !!s().countries[h.hedef] && sirasi(h.hedef) <= h.sira;
      bahisGor(korudu ? 'lider' : 'koalisyon', korudu ? tx`${adi(h.hedef)} dönem sonunda sırasını korudu.` : tx`${adi(h.hedef)} dönem sonunda sıralamada geriledi.`);
      return;
    }
    if (!bende(k.hedef)) return;
    const lider = !!s().countries[k.hedef] && sirasi(k.hedef) <= (k.sira ?? 1);
    otekiBahis(lider ? 'lider' : 'koalisyon', lider ? tx`${adi(k.hedef)} koalisyona rağmen sırasını korudu.` : tx`Koalisyon ${adi(k.hedef)} ülkesini sıralamada geriletti.`);
    if (k.hedef === ben) koalisyonBitir(lider ? tx('Koalisyona rağmen sıranı korudun.') : tx('Dönem bitti, sana karşı kurulan koalisyon dağıldı.'), 'bilgi', lider ? DAGITMA_PUAN : 0);
    else { const metin = lider ? tx`${adi(k.hedef)} koalisyona rağmen sırasını korudu.` : tx`Koalisyon ${adi(k.hedef)} ülkesini sıralamada geriletti.`; koalisyonBitir(metin, 'bilgi', 0, bahisGor(lider ? 'lider' : 'koalisyon', metin)); }
  }
  function koalisyonSecenek(k: Koalisyon): Secenek[] {
    if (k.hedef === ben) {
      const zayif = [...k.uyeler].sort((x, y) => getRelation(s(), ben, y) - getRelation(s(), ben, x))[0];
      return [
        { ad: tx`${adi(zayif)} ile gizlice anlaş`, alt: tx`20 diplomasi; koalisyondan ayrılır`, engel: diploEngel(20), f: () => { diploVer(-20); iliski(ben, zayif, Math.max(10, AYRILMA + 5 - getRelation(s(), ben, zayif))); koalisyonBak(); } },
        { ad: tx('Meydan oku'), alt: tx`istikrar +6, üyelerle ilişki −8`, engel: '', f: () => { istikrarVer(ben, 6); for (const u of k.uyeler) iliski(ben, u, -8); } },
        { ad: tx('Sessiz kal'), alt: tx('şimdilik hiçbir şey yapma'), engel: '', f: () => {} }];
    }
    const dost = hasTreaty(s(), ben, k.hedef, 'alliance') || s().countries[ben]?.overlordId === k.hedef;
    return [
      { ad: tx('Koalisyona katıl'), alt: tx`15 diplomasi; üyelerle ilişki +12, ${adi(k.hedef)} ile −25. Dönem sonunda sırası düşerse +${BAHIS_PUAN} puan`, engel: dost ? tx('müttefikin') : diploEngel(15), f: () => { diploVer(-15); k.taraf = 'koalisyon'; d.bahis = { hedef: k.hedef, sira: k.sira ?? 1, taraf: 'koalisyon' }; if (b.cok) delete k.taraf; for (const u of k.uyeler) if (!isAtWar(s(), ben, u)) iliski(ben, u, 12); iliski(ben, k.hedef, -25); } },
      { ad: tx`${adi(k.hedef)} yanında dur`, alt: tx`10 diplomasi; onunla ilişki +20, üyelerle −8. Sırasını korursa +${BAHIS_PUAN} puan`, engel: isAtWar(s(), ben, k.hedef) ? tx('savaştasınız') : diploEngel(10), f: () => { diploVer(-10); k.taraf = 'lider'; d.bahis = { hedef: k.hedef, sira: k.sira ?? 1, taraf: 'lider' }; if (b.cok) delete k.taraf; iliski(ben, k.hedef, 20); for (const u of k.uyeler) iliski(ben, u, -8); } },
      { ad: tx('Tarafsız kal'), alt: tx('bedeli de ödülü de yok'), engel: '', f: () => {} }];
  }

  // ---- İddialı ülkeler
  const iddiaSec = () => (d.iddia ??= Object.keys(s().countries).filter((x) => !insan(x) && b.profil(x) && !s().countries[x].overlordId).map((x) => [hash01(b.tohum, 'iddia' + x), x] as const).sort((x, y) => x[0] - y[0]).slice(0, IDDIA_GUC.length).map((x) => x[1]));
  function iddiaGun() {
    const oran = Math.min(1, s().day / (3 * PERDE_GUN)) ** 0.75;
    iddiaSec().forEach((id, i) => {
      const c = s().countries[id], n = c && !c.overlordId && !insan(id) ? b.guc(id) : 0, hedef = 100 + IDDIA_GUC[i] * oran;
      if (n <= 0) return;
      const eko = b.tablo().find((x) => x.id === id)?.ekonomi ?? 100, eh = 100 + IDDIA_EKO[i] * oran;
      if (eko < eh) yaz(id, (x) => ({ gdp: x.gdp * Math.min(IDDIA_EKO_ADIM, eh / eko) }));
      if (n >= hedef) return;
      const k = Math.min(IDDIA_ADIM, 1 + (hedef / n - 1) * 1.5), f = { ...c.forces };
      for (const u of ['armor', 'air', 'drones', 'navy'] as const) f[u] *= k;
      yaz(id, (x) => syncInventory({ ...x, forces: f, troops: manpowerTotal(f) }, s().customModels));
    });
  }

  /**
   * İddialı ülkenin seferi: ikinci ve üçüncü dönemde birer kez, ulaşabildiği ve yenebileceği en üst sıradaki ülkeyi hedef alır.
   * Dört gün önceden duyurulur; o gün hedefin gücü (müttefikleriyle) saldıranınkini geçmişse ya da ilişki düzelmişse vazgeçer.
   */
  const seferEngel = (u: string, h: string) => !!canDeclareWar(s(), u, h) || hasTreaty(s(), u, h, 'alliance') || hasTreaty(s(), u, h, 'nonAggression') || areBlocPartners(s(), u, h) || getRelation(s(), u, h) >= AYRILMA;
  const davetSay = (id: string) => { let n = 0; kime(id, (z) => { n = z.durum.davetSayi ?? 0; }); return n; };
  function seferSec(u: string) {
    if (!s().countries[u] || insan(u) || s().countries[u].overlordId || savasta().has(u) || (s().plannedAttacks ?? []).some((p) => p.by.includes(u))) return;
    const mesgul = savasta(), P = s().plannedAttacks ?? [];
    for (const { id: h } of sirali().slice(0, SEFER_SIRA)) {
      if (h === u || !s().countries[h] || s().countries[h].overlordId || mesgul.has(h) || P.some((p) => p.target === h || p.by.includes(h)) || seferEngel(u, h)) continue;
      const { saldiran, savunan } = saldiriGuc({ hedef: h, uyeler: [u] }, [u]);
      if (saldiran < savunan * SEFER_ORAN) continue;
      b.koy({ ...s(), plannedAttacks: [...P, { target: h, by: [u], day: s().day + SALDIRI_GUN }] });
      kime(h, (z) => z.olay('kotu', tx`${adi(u)} ${zaman(SALDIRI_GUN)} sonra sana saldırmayı planlıyor. Gücü ${saldiran}, seninki ${savunan}. Onu geçersen vazgeçer.`, u, 'alarm'));
      return;
    }
    // Yalnız yenemediği hedefe toprağın yarısını vererek bir ortakla gider; hedefi en üst sıradakinden seçer
    if (!ortakAyar.acik || (d.ortakSayi ?? 0) >= ORTAK_PLAN || P.some((p) => p.pact)) return;
    for (const { id: h } of sirali().slice(0, SEFER_SIRA)) {
      if (h === u || !s().countries[h] || s().countries[h].overlordId || mesgul.has(h) || P.some((p) => p.target === h || p.by.includes(h)) || seferEngel(u, h)) continue;
      const savunan = savunanGuc(s(), b.guc, u, h);
      const m = Object.keys(s().countries).filter((x) => (b.profil(x) || (s().neighbors[h] ?? []).includes(x)) && ortakOlur(s(), b.guc, u, x, h) && b.guc(u) + b.guc(x) >= savunan * SEFER_ORAN)
        .map((x) => ({ x, n: ortakPuan(s(), b.guc, u, x, h, 'toprak', savunan).puan })).filter((x) => x.n >= ORTAK_ESIK && (!insan(x.x) || davetSay(x.x) < ORTAK_DAVET)).sort((x, y) => y.n - x.n || (x.x < y.x ? -1 : 1))[0]?.x;
      if (!m) continue;
      if (insan(m)) { kime(m, (z) => { z.durum.davetSayi = (z.durum.davetSayi ?? 0) + 1; z.davet(u, h); }); return; }
      d.ortakSayi = (d.ortakSayi ?? 0) + 1;
      b.koy(planKur(s(), u, m, h, 'toprak', SALDIRI_GUN));
      kime(h, (z) => z.olay('kotu', tx`${adi(u)} ve ${adi(m)} ${zaman(SALDIRI_GUN)} sonra sana birlikte saldıracak. Güçleri ${b.guc(u) + b.guc(m)}, seninki ${savunan}.`, u, 'ortakTehdit'));
      return;
    }
  }
  /** Ortak planın günlük işi: yapay zekâ hedefse bir gün sonra, parası yetiyorsa ve sonuç verecekse ortağı ayırır. */
  function ortakGun() {
    for (const p of (s().plannedAttacks ?? []).filter((x) => x.pact && !x.pact.split)) {
      const { lead, ally, since } = p.pact!, h = s().countries[p.target];
      if (!bende(lead, ally) || insan(p.target) || !h || s().day !== since + 24) continue;
      const a = ayirSonuc(s(), b.guc, p, b.para);
      if (!a.olur || (h.diplomaticCapital ?? 0) < a.diplomasi || h.treasury * AYIR_KASA < a.hazine * b.para) continue;
      b.koy(ayir(ode(ode(s(), p.target, -a.hazine * b.para, -a.diplomasi), ally, a.hazine * b.para), p));
      if (lead === ben) b.olay('kotu', tx`${adi(p.target)} ortağın ${adi(ally)} ülkesine ${a.hazine} hazine verdi, plandan ayrıldı. Yalnız saldırabilir ya da vazgeçebilirsin.`, p.target, 'ortakPlan');
      else if (ally === ben) b.olay('bilgi', tx`${adi(p.target)} saldırıdan çekilmen için ${a.hazine} hazine ödedi.`, p.target, 'ortakPlan');
    }
  }
  const ode = (x: GameState, id: string, para: number, dip = 0): GameState => { const c = x.countries[id]; return { ...x, countries: { ...x.countries, [id]: { ...c, treasury: c.treasury + para, diplomaticCapital: (c.diplomaticCapital ?? 0) + dip } } }; };
  /** Günü gelen ortak saldırı: hedef güçlenip ikisini geçtiyse ikisi de vazgeçer. */
  function ortakBasla(p: PlannedAttack) {
    const { lead, ally, pay, split, alone } = p.pact!, h = p.target;
    if (!s().countries[lead] || !s().countries[h]) return;
    const benim = lead === ben || ally === ben, acik = isAtWar(s(), lead, h), eslik = !split && !!s().countries[ally] && !isAtWar(s(), ally, h) && !canDeclareWar(s(), ally, h) && !savasta().has(ally);
    if (split && lead === ben && !alone) return b.olay('bilgi', tx`${adi(h)} saldırısı düştü: ortağın ayrıldı, yalnız sürdürmedin.`, h, 'ortakPlan');
    if (!acik && (canDeclareWar(s(), lead, h) || (savasta().has(lead) && lead !== ben))) { if (benim || h === ben) b.olay('bilgi', tx`${adi(h)} ülkesine ortak saldırı yapılamadı: ${adi(lead)} savaş açamıyor.`, lead, 'ortakPlan'); return; }
    const by = eslik ? [lead, ally] : [lead], { saldiran, savunan } = saldiriGuc({ hedef: h, uyeler: by }, by);
    if (!acik && savunan > (eslik ? vazgecme(saldiran) : saldiran) && !(alone && lead === ben)) {
      kime(h, (z) => z.say('caydir', CAYDIR_PUAN, tx`${adi(lead)} saldırmaya cesaret edemedi: ${savunan} güce karşı ${saldiran}.`, lead));
      if (h === ben) return;
      if (benim && !eslik && !split) b.olay('kotu', tx`${adi(ally)} saldırıya katılamadı, ${adi(h)} saldırısı düştü.`, h, 'ortakPlan');
      else if (benim) b.olay('kotu', tx`${adi(h)} güçlendi: ${savunan} güce karşı ${saldiran}. ${adi(lead === ben ? ally : lead)} vazgeçti, saldırı düştü.`, h, 'ortakPlan');
      return;
    }
    if (!acik) b.koy(declareWar(s(), lead, h, false, true));
    if (eslik && isAtWar(s(), lead, h)) { b.koy(ortakGirer(s(), lead, ally, h, pay)); if (lead === ben) (d.ortaklar ??= []).push(ally); }
    else if (benim && !split) b.olay('kotu', tx`${adi(ally)} saldırıya katılamadı.`, ally, 'ortakPlan');
  }
  function seferBak() {
    for (const p of (s().plannedAttacks ?? []).filter((x) => !x.joint && x.day <= s().day && bende(...(x.pact ? [x.pact.lead, x.pact.ally] : []), x.target))) {
      b.koy({ ...s(), plannedAttacks: s().plannedAttacks!.filter((x) => x !== p) });
      if (p.pact) { ortakBasla(p); continue; }
      const u = p.by[0], h = p.target;
      if (!s().countries[u] || !s().countries[h] || isAtWar(s(), u, h)) continue;
      const { saldiran, savunan } = saldiriGuc({ hedef: h, uyeler: [u] }, [u]), mesgulMu = savasta().has(u), dur = mesgulMu || seferEngel(u, h);
      if (!dur && saldiran >= savunan) b.koy(declareWar(s(), u, h, false, true));
      else if (h === ben && mesgulMu) b.olay('bilgi', tx`${adi(u)} başka bir savaşa girdi, sana saldırmaktan vazgeçti.`, u);
      else if (h === ben) b.say('caydir', CAYDIR_PUAN, dur ? tx`${adi(u)} saldırıdan vazgeçti.` : tx`${adi(u)} saldırmaya cesaret edemedi: ${savunan} güce karşı ${saldiran}.`, u);
    }
  }

  // ---- İki teklif
  /** Günü gelince uygun çift aranır; o gün yoksa sıradaki güne kadar günde dört kez yeniden bakılır. Geçmiş günler birikmez. */
  function ikiliGun() {
    let n = d.ikili ?? 0; while (n < IKILI_GUN.length - 1 && s().day >= IKILI_GUN[n + 1]) n++;
    if (n !== d.ikili) d.ikili = n;
    if (n >= IKILI_GUN.length || s().day < IKILI_GUN[n] || (s().day - IKILI_GUN[n]) % 6 || d.kuyruk.length) return;
    const q = ikiliBul(s(), b.ikili, Object.keys(s().countries).filter(b.profil), d.ikiliCift ?? []); if (!q) return;
    d.ikili = n + 1; (d.ikiliCift ??= []).push(pairKey(q.a, q.b)); d.kuyruk.push({ tur: 'ikili', q });
  }
  const ikiliSec = (q: IkiTeklif): Secenek[] => ikiliSecenek(s(), b.ikili, q).map((x, i) => ({ ad: x.ad, alt: x.alt, engel: '', f: () => {
    b.koy(x.y);
    if (x.ek) b.say('karar', x.ek, tx`${adi(q.a)} teklifini ${adi(q.b)} yerine seçtin.`, q.a);
    if (i < 2) { const o = i ? q.a : q.b; b.olay('kotu', tx`${adi(o)} teklifini geri çekti.`, o); }
  } }));

  // ---- Günlük adım
  function perdeKapat(p: number) {
    gorevBak(p, true);
    koalisyonHesap();
    const sira = siram(), odul = siraOdul(p, sira);
    d.dereceler[p] = sira;
    if (odul) b.say('perde', odul, tx`${p + 1}. dönemi ${sira}. sırada bitirdin.`);
    return { sira, odul };
  }
  /** Dünya beklemez: yanıtsız pencere bir gün sonra bedelsiz seçenekle (sonuncusu) kapanır. */
  function pencereSure() {
    if (!d.kuyruk.length) { d.bekleme = 0; return; }
    d.bekleme = (d.bekleme ?? 0) + 1;
    if (d.bekleme < PENCERE_SURE) return;
    d.bekleme = 0;
    if (!pencere()) return;
    if (!sec(secenekler().length - 1)) d.kuyruk.shift();
  }
  function gun() {
    if (!s().countries[ben]) return;
    if (b.cok) pencereSure();
    const no = Math.min(3, Math.floor(s().day / PERDE_GUN));
    if (no > d.perde) {
      const biten = perdeKapat(d.perde);
      d.perde = no; d.zafer = 0; d.krizCevap = undefined; if (bende()) d.kriz = null;
      if (no < 3) { d.kuyruk.push({ tur: 'perde', perde: no, ...biten }); krizAc(no); }
      return;
    }
    if (no >= 3) return;
    if (s().day % 24 === 0 && bende()) iddiaGun();
    if (no > 0 && bende()) { const i = (s().day - no * PERDE_GUN - DENGE_GUN) / 24; if (Number.isInteger(i) && i >= 0) { const u = iddiaSec()[i]; if (u) seferSec(u); } }
    ikiliGun();
    ortakGun();
    seferBak();
    if (no > 0 && d.denge < no && s().day >= no * PERDE_GUN + DENGE_GUN) { d.denge = no; if (bende()) koalisyonKur(); }
    koalisyonBak();
    gorevBak(no, false);
  }

  // ---- Pencereler ve panel
  function saldiriMetni(k: Koalisyon): string {
    const { by, saldiran, savunan } = saldiriGuc(k);
    if (!k.saldiri || !by.length) return tx('Saldıracak sınırları yok.');
    const ad = by.map(adi).join(', '), gun = zaman(Math.max(1, k.saldiri - s().day));
    return k.hedef === ben ? tx`Saldıracaklar: ${ad}. Kalan süre ${gun}. Güçleri ${saldiran}, seninki müttefiklerinle ${savunan}. ${savunan > saldiran ? tx('Böyle kalırsa saldıramazlar.') : tx('Güçlerini geçersen saldıramazlar.')}` : tx`Saldıracaklar: ${ad}. Kalan süre ${gun}. Güçleri ${saldiran}, savunan taraf ${savunan}.`;
  }
  function secenekler(): Secenek[] {
    const q = d.kuyruk[0];
    if (q?.tur === 'kriz' && d.kriz) return krizSecenek(d.kriz);
    if (q?.tur === 'koalisyon' && d.koalisyon) return koalisyonSecenek(d.koalisyon);
    if (q?.tur === 'ikili') return ikiliSec(q.q);
    return [{ ad: tx('Dönemi başlat'), alt: '', engel: '', f: () => {} }];
  }
  function pencere(): SezonPencere | null {
    const q = d.kuyruk[0];
    if (!q) return null;
    if (q.tur === 'ikili' && !ikiliGecerli(s(), ben, q.q)) { d.kuyruk.shift(); return pencere(); }
    const secenek = secenekler().map(({ ad, alt, engel }) => ({ ad, alt, engel }));
    if (q.tur === 'perde') {
      const p = PERDELER[q.perde], O = SIRA_ODUL[q.perde];
      return { tur: 'perde', ad: tx`${q.perde + 1}. dönem: ${p.ad}`, etiket: tx`${q.perde * DONEM_GUN + 1}.–${(q.perde + 1) * DONEM_GUN}. gün`, ulke: '', secenek,
        metin: q.sira ? tx`Biten dönemde ${q.sira}. oldun, +${q.odul ?? 0} puan.` : '',
        meta: p.gorevler.map((g) => ({ ad: `${g.ad} +${g.puan}` })), not: (takvim().filter((x) => !x.gecti).map((x) => tx`${x.gun}. gün: ${x.ad}.`).join(' ') + ' ' + tx`Bu sezonun iddialı ülkeleri: ${iddiaSec().filter((x) => s().countries[x]).map(adi).join(', ')}. Zirve için seninle yarışır, ikinci ve üçüncü dönemde yenebilecekleri en üst sıradaki ülkeye saldırırlar.` + ' ' + tx`Dönem sonunda sıralama ödülü: birinci +${O[0]}, ilk 3 +${O[1]}, ilk 10 +${O[2]}, ilk 20 +${O[3]} puan.`).trim() };
    }
    if (q.tur === 'kriz' && d.kriz) return { tur: 'kriz', ad: KRIZ_AD[d.kriz.id], etiket: tx('Dünya krizi'), metin: krizMetin(d.kriz), ulke: d.kriz.ulke ?? '', meta: [], not: '', secenek };
    if (q.tur === 'koalisyon' && d.koalisyon) {
      const k = d.koalisyon, bana = k.hedef === ben;
      return { tur: 'koalisyon', ad: bana ? tx('Sana karşı birleştiler') : tx`${adi(k.hedef)} ülkesine karşı koalisyon`, etiket: tx('Güç dengesi'), ulke: k.hedef, secenek,
        metin: bana ? tx`Sıralamada ${k.sira ?? 1}. sıradasın. Sana karşı ${k.uyeler.length} ülke birleşti: ${k.uyeler.map(adi).join(', ')}.` + ' ' + saldiriMetni(k) : tx`${adi(k.hedef)} sıralamada ${k.sira ?? 1}. sırada. Ona karşı birleşenler: ${k.uyeler.map(adi).join(', ')}.` + ' ' + saldiriMetni(k),
        meta: k.uyeler.map((u) => ({ ad: `${adi(u)} ${b.guc(u)}` })),
        not: bana ? tx`İlişkisi ${AYRILMA} olan ya da saldırmazlık imzalayan üye ayrılır. Koalisyonu dağıtırsan, saldırıdan caydırırsan ya da dönem sonunda sıranı korursan +${DAGITMA_PUAN} puan.` : '' };
    }
    if (q.tur === 'ikili') { const { a, b: z } = q.q, kim = (x: string) => ({ ad: tx`${adi(x)}: ilişkiniz ${Math.round(getRelation(s(), ben, x))}, gücü ${b.guc(x)}` });
      return { tur: 'ikili', ad: tx('İki teklif, bir imza'), etiket: tx('Seçim'), ulke: '', secenek, not: '', meta: [kim(a), kim(z)],
        metin: isAtWar(s(), a, z) ? tx`${adi(a)} ve ${adi(z)} birbiriyle savaşta. İkisi de seninle imza istiyor. Birini seçersen öteki teklifini geri çeker.` : tx`${adi(a)} ve ${adi(z)} birbirine düşman, ilişkileri ${Math.round(getRelation(s(), a, z))}. İkisi de seninle imza istiyor. Birini seçersen öteki teklifini geri çeker.` }; }
    d.kuyruk.shift(); // karşılığı kalmamış pencere
    return pencere();
  }
  function sec(i: number): boolean {
    const o = secenekler()[i];
    if (!d.kuyruk.length || !o || o.engel) return false;
    const q = d.kuyruk.shift()!;
    if (q.tur === 'kriz' && d.kriz) { if (b.cok) d.krizCevap = i; else d.kriz.cevap = i; }
    d.bekleme = 0;
    b.yap(o.f);
    return true;
  }
  function gorunum() {
    const p = Math.min(2, d.perde), bitti = d.perde >= 3, sira = siram(), k = d.koalisyon;
    const T = b.tablo();
    return {
      iddia: iddiaSec().filter((x) => s().countries[x]).map((x) => { const n = T.find((y) => y.id === x)?.genel ?? 0; return { id: x, ad: adi(x), genel: n, sira: 1 + T.filter((y) => y.genel > n).length }; }).sort((x, y) => x.sira - y.sira),
      benGenel: T.find((x) => x.id === ben)?.genel ?? 0,
      no: p, bitti, ad: PERDELER[p].ad, takvim: takvim(), adlar: PERDELER.map((x) => x.ad), kalan: Math.max(0, Math.ceil(((p + 1) * PERDE_GUN - s().day) / 24)),
      sira, odul: siraOdul(p, sira), dereceler: d.dereceler.map((x) => x ?? 0),
      gorevler: PERDELER[p].gorevler.map((g) => { const n = olc(g.id); return { id: g.id, ad: g.ad, puan: g.puan, kac: g.kac, simdi: g.sira ? n : Math.min(g.kac, n), sira: !!g.sira, sonda: !!g.sonda, tamam: b.odul.has(anahtar(p, g)) }; }),
      kriz: d.kriz ? { ad: KRIZ_AD[d.kriz.id], ulke: d.kriz.ulke ?? '', kalan: d.kriz.gecit ? Math.max(0, Math.ceil((d.kriz.gun + KRIZ_GUN - s().day) / 24)) : 0 } : null,
      koalisyon: k ? { saldiri: k.saldiri ? saldiriMetni(k) : '', acik: k.saldiri && k.hedef === ben ? (({ saldiran, savunan, by }) => by.length ? Math.max(0, saldiran - savunan + 1) : 0)(saldiriGuc(k)) : 0, kalan: k.saldiri ? Math.max(0, k.saldiri - s().day) : 0, bana: k.hedef === ben, hedef: k.hedef, ad: adi(k.hedef), taraf: (b.cok ? d.bahis?.taraf : k.taraf) ?? '', esik: AYRILMA, puan: k.hedef === ben ? DAGITMA_PUAN : BAHIS_PUAN, uyeler: k.uyeler.map((u) => ({ id: u, ad: adi(u), guc: b.guc(u), n: Math.round(getRelation(s(), k.hedef, u)) })).sort((x, y) => y.n - x.n) } : null,
    };
  }
  /** Oyuncuya karşı günü belli saldırının güçleri; yoksa boş. */
  const plan = (u: string) => { const p = (s().plannedAttacks ?? []).find((x) => x.target === ben && x.by.includes(u)); return p ? { ...saldiriGuc({ hedef: ben, uyeler: p.by }, p.by), ortak: !!p.joint, puan: p.joint ? DAGITMA_PUAN : b.carpili('caydir', CAYDIR_PUAN) } : null; };
  const uc: SezonUc = { bahisGor, pencereKoy: (q) => { if (s().countries[ben]) d.kuyruk.push({ tur: q }); }, pencereSil: () => { d.kuyruk = d.kuyruk.filter((q) => q.tur !== 'koalisyon'); } };
  return { uc, baglam: b, plan, gun, pencere, sec, gorunum, bekliyor: () => d.kuyruk.length > 0, zafer: () => { d.zafer++; } };
}
