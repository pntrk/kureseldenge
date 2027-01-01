// Bölge nüfuzu: seçilebilir ülkelerin küçük ülkelerle kurduğu bağların ağırlığı. Bölgede en ağır bağ kimdeyse o hâkimdir.
// Zirveler: sezonda üç kez üç bölge birden yarışa açılır; o günlerde kurulan yeni bağ iki kat sayılır.
import { holders } from '../sim/military/joint';
import { zaman } from '../sim/clock';
import { blocsOf, envoysOf, evaluateInviteToBloc, MAX_ENVOYS, sendEnvoy } from '../sim/diplomacy/actions';
import { capitalCostFor } from '../sim/diplomacy/geopolitics';
import { getRelation, hasTreaty, isGuaranteeing } from '../sim/diplomacy/relations';
import { evaluateProposal, proposeTreaty } from '../sim/diplomacy/treaties';
import { isAtWar } from '../sim/military/war';
import { isHuman } from '../sim/seats';
import { original, tx } from '../i18n';
import type { GameState, TreatyType } from '../sim/types';
import { BOLGELER, IMZA_HEDEFLER, type BolgeDurum, type BolgeTanimi } from './bolge';

export const NUFUZ_TAVAN = 6; // bir ülkenin bir küçük ülkedeki en çok nüfuzu
const UYDU_NUFUZ = 4; // uydu tek başına bölge kazandırmaz; ilhak edilen ülke tam sayılır
const ZIRVE_TAVAN = 9;
const ESIK_KAT = 2; // hâkimiyet eşiği: bölgedeki ülke sayısının bu kadar katı
export const BOLGE_GUNLUK = 5; // yıldız başına günlük puan
export const BOLGE_ILK = 25; // yıldız başına, ilk kez kurulan hâkimiyet
const BAG: Partial<Record<TreatyType, number>> = { alliance: 3, militaryBase: 2, trade: 1, energyPact: 1, researchPact: 1, investment: 1, customsUnion: 1, intelSharing: 1, militaryAccess: 1 };
export type BagTur = TreatyType | 'elci' | 'garanti' | 'davet' | 'tesis';
const AD: Record<string, string> = { alliance: tx('İttifak'), militaryBase: tx('Askeri üs'), trade: tx('Ticaret'), energyPact: tx('Enerji'), researchPact: tx('Araştırma'), investment: tx('Yatırım'), customsUnion: tx('Gümrük birliği'), intelSharing: tx('İstihbarat'), militaryAccess: tx('Askeri geçiş'), elci: tx('Elçi'), garanti: tx('Koruma'), davet: tx('Birlik'), tesis: tx('Ortak tesis'), uydu: tx('Uydu') };

type Bag = { tur: string; n: number };
type Tablo = Record<string, Record<string, Bag[]>>; // küçük ülke → güç → bağları
const BOLGE_ULKE = new Set(BOLGELER.flatMap((b) => b.ulkeler));
/** Nüfuz yarışına giren ülkeler: seçilebilir kırk ülke. */
const yarisir = (id: string) => id in IMZA_HEDEFLER;

let son: { t: unknown; b: unknown; e: unknown; g: unknown; v: unknown; a: unknown; u: string; T: Tablo } | null = null;
export function nufuzTablosu(s: GameState, ben: string): Tablo {
  const v = s.finance?.ventures;
  let u = v?.some((x) => !x.by) ? ben : ''; for (const id of BOLGE_ULKE) { const o = s.countries[id]?.overlordId; if (o) { u += id + o; const j = s.joint?.[id]; if (j) for (const k in j.shares) u += k + Math.round(j.shares[k]); } else if (!s.countries[id]) u += '-' + id; }
  if (son && son.t === s.treaties && son.b === s.blocs && son.e === s.envoys && son.g === s.guarantees && son.v === v && son.a === s.annexed && son.u === u) return son.T;
  const T: Tablo = {}, ekle = (kim: string, ulke: string, tur: string, n: number) => { if (n && kim !== ulke && yarisir(kim) && s.countries[kim] && BOLGE_ULKE.has(ulke)) ((T[ulke] ??= {})[kim] ??= []).push({ tur, n }); };
  for (const k in s.treaties) { const t = s.treaties[k], n = BAG[t.type] ?? 0; ekle(t.a, t.b, t.type, n); ekle(t.b, t.a, t.type, n); }
  for (const b of Object.values(s.blocs ?? {})) for (const x of b.members) if (yarisir(x)) for (const y of b.members) ekle(x, y, 'davet', 2);
  for (const e of s.envoys ?? []) ekle(e.from, e.to, 'elci', 1);
  for (const g of Object.values(s.guarantees ?? {})) ekle(g.guarantor, g.target, 'garanti', 1);
  for (const x of v ?? []) ekle(x.by ?? ben, x.to, 'tesis', 2);
  // Uydu ve ilhak nüfuzu yalnız sahibine verir, ötekilerinkini siler
  for (const id of BOLGE_ULKE) { const o = s.countries[id] ? s.countries[id].overlordId : s.annexed[id]; if (o && s.countries[id] && s.joint?.[id]) { T[id] = {}; for (const [x, n] of holders(s, id)) if (yarisir(x)) T[id][x] = [{ tur: 'uydu', n: Math.round((UYDU_NUFUZ * n) / 100) }]; } else if (o) T[id] = yarisir(o) ? { [o]: [{ tur: 'uydu', n: s.countries[id] ? UYDU_NUFUZ : NUFUZ_TAVAN }] } : {}; }
  son = { t: s.treaties, b: s.blocs, e: s.envoys, g: s.guarantees, v, a: s.annexed, u, T };
  return T;
}
const topla = (L: Bag[] | undefined) => Math.min(NUFUZ_TAVAN, (L ?? []).reduce((n, x) => n + x.n, 0));
export const nufuz = (s: GameState, ben: string, kim: string, ulke: string): number => topla(nufuzTablosu(s, ben)[ulke]?.[kim]);

const gecerli = (s: GameState, b: BolgeTanimi) => b.ulkeler.filter((id) => s.countries[id] || s.annexed[id]);
export const nufuzEsik = (n: number): number => Math.max(1, Math.ceil(ESIK_KAT * n));

// ---- Zirve
export const ZIRVE_BAS = [264, 432, 552] as const; // sezonun 12., 19. ve 24. günü
export const ZIRVE_SURE = 72;
const ZIRVE_DUYURU = 72;
const ZIRVE_ODUL = [40, 20, 10] as const; // yıldız başına: birinci, ikinci, üçüncü
/** Her zirvede üç kıta kümesinden birer bölge açılır: kimse yarışa uzak kalmaz. */
const KUME = [['bati_avrupa', 'kuzey_avrupa', 'dogu_avrupa', 'balkanlar'], ['dogu_akdeniz', 'korfez', 'kafkas_orta_asya', 'guney_asya', 'guneydogu_asya', 'okyanusya'], ['kuzey_afrika', 'bati_afrika', 'orta_afrika', 'dogu_afrika', 'guney_afrika', 'orta_amerika', 'guney_amerika']];
export interface ZirveDurum { no: number; bolgeler: string[]; bas: number; taban?: Record<string, Record<string, number>> }

const tanim = (id: string) => BOLGELER.find((b) => b.id === id)!;
/** Bölgedeki güçler, en çok nüfuzu olandan başlayarak. Zirvede başlangıçtan beri artan nüfuz bir kez daha sayılır. */
const siraBellek = new WeakMap<Tablo, { a: unknown; L: Record<string, { id: string; n: number; yeni: number }[]> }>(); // aynı tablodan aynı sıra çıkar; çevrimiçi dünyada yirmi oyuncu sorar
export function bolgeSirasi(s: GameState, ben: string, id: string, z?: ZirveDurum | null): { id: string; n: number; yeni: number }[] {
  const T = nufuzTablosu(s, ben), zirvede = !!z?.taban && z.bolgeler.includes(id);
  if (zirvede) return siraHesap(s, T, id, z);
  let b = siraBellek.get(T); if (!b || b.a !== s.annexed) siraBellek.set(T, (b = { a: s.annexed, L: {} }));
  return (b.L[id] ??= siraHesap(s, T, id));
}
function siraHesap(s: GameState, T: Tablo, id: string, z?: ZirveDurum | null): { id: string; n: number; yeni: number }[] {
  const N: Record<string, { n: number; yeni: number }> = {}, taban = z?.bolgeler.includes(id) ? z.taban : undefined;
  for (const u of gecerli(s, tanim(id))) for (const kim in T[u] ?? {}) {
    const n = topla(T[u][kim]), yeni = taban ? Math.max(0, n - (taban[u]?.[kim] ?? 0)) : 0, x = (N[kim] ??= { n: 0, yeni: 0 });
    x.n += Math.min(taban ? ZIRVE_TAVAN : NUFUZ_TAVAN, n + yeni); x.yeni += yeni;
  }
  return Object.entries(N).map(([k, x]) => ({ id: k, ...x })).sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : 1));
}

/** Oyuncunun bölgelerdeki yeri. `elinde` nüfuzu, `gereken` hâkimiyet eşiğidir. */
export function bolgelerDurum(s: GameState, ben: string): { liste: BolgeDurum[]; hakimIds: string[]; hakimSayisi: number; toplamYildiz: number } {
  const liste = BOLGELER.map((b): BolgeDurum => {
    const toplam = Math.max(1, gecerli(s, b).length), gereken = nufuzEsik(toplam), L = bolgeSirasi(s, ben, b.id), h = hakimi(L, gereken);
    return { id: b.id, ad: b.ad, yildiz: b.yildiz, elinde: L.find((x) => x.id === ben)?.n ?? 0, gereken, toplam, hakim: h === ben, lider: L[0]?.id ?? '', liderN: L[0]?.n ?? 0, hakimId: h };
  }).sort((a, b) => Number(b.hakim) - Number(a.hakim) || b.elinde / b.gereken - a.elinde / a.gereken || b.yildiz - a.yildiz);
  const hakim = liste.filter((x) => x.hakim);
  return { liste, hakimIds: hakim.map((x) => x.id), hakimSayisi: hakim.length, toplamYildiz: hakim.reduce((n, x) => n + x.yildiz, 0) };
}
/** Eşiği geçen ve ikinciden önde olan ülke; yoksa boş. */
const hakimi = (L: { id: string; n: number }[], esik: number): string => (L[0] && L[0].n >= esik && L[0].n > (L[1]?.n ?? 0) ? L[0].id : '');

export function bolgeHarita(s: GameState, ben: string, z?: ZirveDurum | null) {
  return BOLGELER.map((b) => {
    const U = gecerli(s, b), L = bolgeSirasi(s, ben, b.id), esik = nufuzEsik(U.length);
    return { id: b.id, ad: b.ad, ulkeler: [...b.ulkeler], lider: L[0]?.id ?? '', hakim: hakimi(L, esik), pay: L[0] ? Math.min(1, Math.round(L[0].n / esik * 100) / 100) : 0, cekisme: !!L[1] && L[0].n - L[1].n <= 2, zirve: !!z?.bolgeler.includes(b.id) };
  });
}

/** Bugün bu ülkeyle kurulabilecek bağlar; `n` toplama gerçekten eklenecek nüfuz, `engel` boşsa hemen kurulur. */
export function bagHamleleri(s: GameState, ben: string, ulke: string, tesis: { engel: string; bedel: number } | null): { tur: BagTur; ad: string; n: number; bedel: number; engel: string }[] {
  const c = s.countries[ulke], para = s.countries[ben]?.diplomaticCapital ?? 0;
  if (!c || !s.countries[ben] || c.overlordId || ulke === ben || isAtWar(s, ben, ulke)) return [];
  const var_ = nufuz(s, ben, ben, ulke), O: { tur: BagTur; ad: string; n: number; bedel: number; engel: string }[] = [], koy = (tur: BagTur, n: number, bedel: number, engel: string) => { const k = Math.min(NUFUZ_TAVAN - var_, n); if (k > 0) O.push({ tur, ad: AD[tur], n: k, bedel, engel: engel || (para < bedel ? tx`${bedel} gerek` : '') }); };
  for (const t of ['alliance', 'trade', 'energyPact', 'researchPact', 'investment', 'militaryAccess'] as const) {
    if (hasTreaty(s, ben, ulke, t)) continue;
    const e = evaluateProposal(s, ben, ulke, t), yapi = (e.blocked ? e.reasons : []).find((r) => r.amount === 0 && !/^Yetersiz/.test(original(r.label)));
    koy(t, BAG[t]!, capitalCostFor(s, t), yapi ? yapi.label : e.score < e.threshold ? tx`${Math.max(1, Math.ceil(e.threshold - e.score))} puan eksik` : '');
  }
  if (!isGuaranteeing(s, ben, ulke)) koy('garanti', 1, capitalCostFor(s, 'guarantee'), '');
  const E = envoysOf(s, ben);
  if (!E.some((e) => e.to === ulke)) koy('elci', 1, capitalCostFor(s, 'envoy'), E.length >= MAX_ENVOYS ? tx('Elçi yuvaların dolu') : '');
  const b = blocsOf(s, ben).find((x) => x.leaderId === ben);
  if (b && !b.members.includes(ulke)) { const e = evaluateInviteToBloc(s, ben, ulke, b.id), r = e.blocked ? e.reasons.find((x) => !/^Yetersiz/.test(original(x.label)))?.label ?? '' : ''; koy('davet', 2, capitalCostFor(s, 'inviteBloc'), r || (e.score < e.threshold ? tx`${Math.ceil(e.threshold - e.score)} puan eksik` : '')); }
  if (tesis && !(s.finance?.ventures ?? []).some((v) => (v.by ?? ben) === ben && v.to === ulke)) koy('tesis', 2, tesis.bedel, tesis.engel);
  return O.sort((x, y) => Number(!!x.engel) - Number(!!y.engel) || y.n / y.bedel - x.n / x.bedel).slice(0, 4);
}

/** Bu bağ kurulunca hâkimiyeti bana geçecek bölge; geçmiyorsa boş. */
export function hakimiyetGetirir(s: GameState, ben: string, ulke: string, tur: BagTur): string {
  const b = BOLGE_ULKE.has(ulke) ? BOLGELER.find((x) => x.ulkeler.includes(ulke)) : undefined; if (!b) return '';
  const L = bolgeSirasi(s, ben, b.id), n = L.find((x) => x.id === ben)?.n ?? 0, rakip = L.find((x) => x.id !== ben)?.n ?? 0, esik = nufuzEsik(gecerli(s, b).length);
  if (n >= esik && n > rakip) return '';
  const y = n + Math.max(0, Math.min(NUFUZ_TAVAN - nufuz(s, ben, ben, ulke), tur === 'garanti' || tur === 'elci' ? 1 : tur === 'davet' || tur === 'tesis' ? 2 : BAG[tur] ?? 0));
  return y >= esik && y > rakip ? b.id : '';
}

export interface BolgeSayfaBaglam { s: GameState; ben: string; adi: (id: string) => string; carpili: (n: number) => number; ilkAlindi: boolean; tesis: (ulke: string) => { engel: string; bedel: number } | null; puan: (ulke: string, tur: BagTur) => number; zirve: ReturnType<typeof zirveGorunum> }
/** Bölge sayfası: kim ne kadar nüfuzlu, hâkimiyete ne kaldı, hangi ülkede hangi bağ kurulabilir. */
export function bolgeSayfa(k: BolgeSayfaBaglam, id: string) {
  const b = BOLGELER.find((x) => x.id === id); if (!b) return null;
  const { s, ben, adi } = k, U = gecerli(s, b), esik = nufuzEsik(U.length), L = bolgeSirasi(s, ben, id), T = nufuzTablosu(s, ben), h = hakimi(L, esik), n = L.find((x) => x.id === ben)?.n ?? 0;
  const rakip = L.find((x) => x.id !== ben)?.n ?? 0, eksik = Math.max(0, esik - n, rakip + 1 - n), gunluk = k.carpili(b.yildiz * BOLGE_GUNLUK);
  const sira = L.slice(0, 5).map((x) => ({ id: x.id, ad: adi(x.id), n: x.n })); if (!sira.some((x) => x.id === ben)) sira.push({ id: ben, ad: adi(ben), n });
  return {
    id, ad: b.ad, yildiz: b.yildiz, esik, ben: n, hakim: h, hakimAd: h ? adi(h) : '', gunluk, ilk: k.ilkAlindi ? 0 : k.carpili(b.yildiz * BOLGE_ILK), sira,
    durum: h === ben ? tx`Hâkim sensin: günde ${gunluk} puan. En yakın rakibinle aran ${n - rakip}.` : tx`Hâkim olmak için ${eksik} nüfuz daha gerek.`,
    ulkeler: U.map((u) => {
      const N = Object.entries(T[u] ?? {}).filter(([x]) => x !== ben).map(([x, l]) => ({ id: x, ad: adi(x), n: topla(l) })).sort((p, q) => q.n - p.n || (p.id < q.id ? -1 : 1))[0] ?? null;
      return { id: u, ad: adi(u), ben: topla(T[u]?.[ben]), tavan: NUFUZ_TAVAN, en: N, baglar: (T[u]?.[ben] ?? []).map((x) => ({ tur: x.tur, ad: AD[x.tur] ?? x.tur, n: x.n })), hamle: bagHamleleri(s, ben, u, k.tesis(u)).map((x) => ({ ...x, puan: k.puan(u, x.tur) })) };
    }).sort((x, y) => Number(!y.hamle[0]?.engel && !!y.hamle[0]) - Number(!x.hamle[0]?.engel && !!x.hamle[0]) || (y.hamle[0]?.n ?? 0) - (x.hamle[0]?.n ?? 0) || (x.id < y.id ? -1 : 1)),
    zirve: k.zirve?.bolge === id || k.zirve?.oteki.some((x) => x.bolge === id) ? k.zirve : null,
  };
}

const odulu = (b: BolgeTanimi, carpili: (n: number) => number) => ZIRVE_ODUL.map((x) => carpili(b.yildiz * x));
/** Bitse kaçıncı: yeni bağ kurmayan sayılmaz (0), eşitlikte ikisi de alttaki sırayı alır. */
const zirveYer = (L: ReturnType<typeof bolgeSirasi>, kim: string): number => { const x = L.find((q) => q.id === kim); return !x || !x.yeni ? 0 : L.filter((q) => q.id !== kim && q.n >= x.n).length + 1; };

/** Süren ya da duyurulan zirve; oyuncunun en iddialı olduğu bölge başta, ötekiler `oteki` içinde. */
export function zirveGorunum(s: GameState, ben: string, z: ZirveDurum | null | undefined, adi: (id: string) => string, carpili: (n: number) => number) {
  if (!z) return null;
  const basladi = !!z.taban, X = z.bolgeler.map((id) => { const b = tanim(id), L = bolgeSirasi(s, ben, id, z), n = L.find((x) => x.id === ben)?.n ?? 0, fark = (L.find((x) => x.id !== ben)?.n ?? 0) + 1 - n; return { b, L, n, fark, yer: 1 + L.filter((x) => x.id !== ben && x.n >= n).length }; }).sort((x, y) => x.fark - y.fark || y.b.yildiz - x.b.yildiz || (x.b.id < y.b.id ? -1 : 1));
  const { b, L, n, fark, yer } = X[0], bagla = basladi && !L.find((x) => x.id === ben)?.yeni;
  const sira = L.slice(0, 5).map((x) => ({ id: x.id, ad: adi(x.id), n: x.n })); if (!sira.some((x) => x.id === ben)) sira.push({ id: ben, ad: adi(ben), n });
  const kalan = Math.max(0, z.bas + (basladi ? ZIRVE_SURE : 0) - s.day);
  return { bolge: b.id, ad: b.ad, yildiz: b.yildiz, basladi, kalan, bas: z.bas, son: z.bas + ZIRVE_SURE, odul: odulu(b, carpili), sira, ben: n, yer,
    metin: [basladi ? tx`Bitmesine ${zaman(kalan)} var.` : tx`${zaman(kalan)} sonra başlar.`, fark > 0 ? tx`Birinci olmak için ${fark} nüfuz daha gerek.` : tx('Öndesin.'), !basladi ? tx('Ödül, zirve sürerken bölgede en az bir yeni bağ kurana verilir.') : bagla ? tx('Bu bölgede yeni bağın yok: bir bağ kurmazsan ödül alamazsın.') : '', tx('Zirvede kurulan yeni bağ iki kat sayılır.')].filter(Boolean).join(' '), yeniBag: !bagla && basladi,
    oteki: X.slice(1).map((x) => ({ bolge: x.b.id, ad: x.b.ad, yildiz: x.b.yildiz, ben: x.n, yer: x.yer, yeniBag: basladi && !!x.L.find((q) => q.id === ben)?.yeni, odul: odulu(x.b, carpili), fark: Math.max(0, x.fark) })) };
}

export interface ZirveKayit { zirve?: ZirveDurum | null; zirveler?: string[]; zirveNo?: number }
export interface ZirveOlay { olay: (metin: string) => void; odul: (n: number, metin: string) => void; adi: (id: string) => string; koy: (s: GameState) => void }
/** Günün zirve işi: duyuru, başlangıç, yapay zekânın hamlesi, kapanış. Bölge seçimi şanssızdır: ilk ikisinin arası en dar olan. */
export function zirveAdim(s: GameState, ben: string, d: ZirveKayit, b: ZirveOlay, oyuncular: { ben: string; olay: ZirveOlay['olay']; odul: ZirveOlay['odul'] }[] = [{ ben, olay: b.olay, odul: b.odul }]): void {
  const duyur = (metin: string) => { for (const o of oyuncular) o.olay(metin); };
  const no = d.zirveNo ?? 0, z = d.zirve;
  if (!z) {
    if (no >= ZIRVE_BAS.length || s.day < ZIRVE_BAS[no] - ZIRVE_DUYURU) return;
    if (s.day >= ZIRVE_BAS[no]) { d.zirveNo = no + 1; return; } // eski kayıt: günü geçmiş zirve atlanır
    const once = new Set(d.zirveler ?? []), fark = (id: string) => { const L = bolgeSirasi(s, ben, id); return L[1] ? L[0].n - L[1].n : 99; };
    const bolgeler = KUME.map((K) => K.filter((id) => !once.has(id) && gecerli(s, tanim(id)).length > 1).sort((x, y) => fark(x) - fark(y) || tanim(y).yildiz - tanim(x).yildiz || (x < y ? -1 : 1))[0]).filter(Boolean);
    d.zirve = { no, bolgeler, bas: ZIRVE_BAS[no] }; (d.zirveler ??= []).push(...bolgeler);
    duyur(tx`Zirve duyuruldu: ${bolgeler.map((x) => tanim(x).ad).join(', ')}. ${zaman(ZIRVE_BAS[no] - s.day)} sonra başlar, yeni bağlar iki kat sayılır.`);
    return;
  }
  if (!z.taban) {
    if (s.day < z.bas) return;
    const T = nufuzTablosu(s, ben), taban: Record<string, Record<string, number>> = {};
    for (const id of z.bolgeler) for (const u of tanim(id).ulkeler) if (T[u]) taban[u] = Object.fromEntries(Object.entries(T[u]).map(([k, L]) => [k, topla(L)]));
    z.taban = taban;
    duyur(tx`Zirve başladı: ${z.bolgeler.map((x) => tanim(x).ad).join(', ')}. ${zaman(ZIRVE_SURE)} sürer.`);
  }
  if (s.day >= z.bas + ZIRVE_SURE) {
    for (const id of z.bolgeler) {
      const t = tanim(id), L = bolgeSirasi(s, ben, id, z), kazanan = L[0] && L[0].n > (L[1]?.n ?? 0) ? b.adi(L[0].id) : '';
      for (const o of oyuncular) {
      const kim = o.ben, yer = zirveYer(L, kim);
      if (yer === 1) o.odul(t.yildiz * ZIRVE_ODUL[0], tx`${t.ad} zirvesini kazandın.`);
      else if (yer === 2 || yer === 3) o.odul(t.yildiz * ZIRVE_ODUL[yer - 1], tx`${t.ad} zirvesinde ${yer}. oldun.`);
      else if (L.some((x) => x.id === kim && !x.yeni && L.filter((q) => q.id !== kim && q.n >= x.n).length < 3)) o.olay(tx`${t.ad} zirvesinde ilk üçteydin ama yeni bağ kurmadığın için ödül yok.`);
      else if (L.some((x) => x.id === kim)) o.olay(kazanan ? tx`${t.ad} zirvesini ${kazanan} kazandı.` : tx`${t.ad} zirvesi berabere bitti.`);
      }
    }
    d.zirve = null; d.zirveNo = no + 1;
    return;
  }
  // Bölgenin en nüfuzlu dört yapay zekâ ülkesi günde birer bağ kurar; kabul kuralı ve bedel oyuncununkiyle aynıdır
  if ((s.day - z.bas) % 24 !== 0) return;
  for (const id of z.bolgeler) for (const { id: x } of bolgeSirasi(s, ben, id, z).filter((q) => !isHuman(s, q.id) && q.id !== ben).slice(0, 4)) { const n = yzBag(s, ben, x, id); if (n) { s = n; b.koy(s); } }
}
function yzBag(s: GameState, ben: string, x: string, bolge: string): GameState | null {
  const U = gecerli(s, tanim(bolge)).filter((u) => s.countries[u] && !s.countries[u].overlordId && !isHuman(s, u) && !isAtWar(s, x, u) && nufuz(s, ben, x, u) < NUFUZ_TAVAN).sort((p, q) => getRelation(s, x, q) - getRelation(s, x, p) || (p < q ? -1 : 1));
  for (const t of ['alliance', 'trade', 'energyPact', 'researchPact', 'investment'] as const) for (const u of U) {
    if (hasTreaty(s, x, u, t)) continue;
    const r = proposeTreaty(s, x, u, t); if (r.result.accepted) return r.state;
  }
  const u = U.find((q) => !(s.envoys ?? []).some((e) => e.from === x && e.to === q)), r = u ? sendEnvoy(s, x, u) : null;
  return r?.ok ? r.state : null;
}
