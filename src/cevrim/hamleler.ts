// Çevrimiçi hamlelerin listesi ve denetimi. Defterden gelen değer motora girmeden önce buradan geçer: listede olmayan hamle,
// yanlış türde ya da sınır dışı değer yok sayılır. Böylece değiştirilmiş bir istemci motoru bozamaz.
import type { GameState } from '../sim/types';
import { TECHS } from '../sim/tech/catalog';

type Kural = 'ulke' | 'ulkeYok' | 'evet' | 'kod' | 'kodlar?' | 'metin' | 'metin?' | 'tek' | 'tekYok' | { say: [number, number] } | { sec: readonly unknown[]; yok?: true };
const KOL = { sec: ['infantry', 'armor', 'air', 'navy', 'drones'] } as const, SILAH = { sec: ['armor', 'air', 'navy', 'drones'] } as const, MAL = { sec: ['energy', 'food', 'industry', 'chips'] } as const;
const ANLASMA = { sec: ['trade', 'customsUnion', 'energyPact', 'researchPact', 'investment', 'nonAggression', 'alliance', 'militaryBase', 'militaryAccess', 'intelSharing'] } as const;
const SINIF = { sec: ['infantry', 'tank', 'artillery', 'airDefense', 'fighter', 'helicopter', 'drone', 'warship', 'submarine', null, undefined], yok: true } as const;
const BAKAN = { sec: ['maliye', 'sanayi', 'savunma', 'harekat', 'disisleri'] } as const, SEVIYE = { sec: ['dusuk', 'dengeli', 'yuksek'] } as const, VURUS = { sec: ['defense', 'silo', 'airbase', 'supply', 'facility', 'front'] } as const, YER = { sec: ['supply', 'airbase', 'facility'] } as const;

export const HAMLELER: Record<string, readonly Kural[]> = {
  // ekonomi ve yönetim
  vergi: [SEVIYE], butce: [{ sec: ['health', 'education', 'infrastructure', 'military'] }, { sec: ['kisik', 'normal', 'yuksek'] }], paraPol: [{ sec: ['loose', 'neutral', 'tight'] }], tahvil: [], borcOde: [], paraBas: [], imf: [],
  krediVer: ['ulke'], krediIste: ['ulke'], krediAffet: [{ say: [0, 1e6] }], krediKapat: [{ say: [0, 1e6] }], tesisKur: ['ulke'], tesisKurUlusal: ['kod'], spotIslem: [MAL, { sec: ['buy', 'sell'] }],
  yildiz: [MAL, 'ulke', 'evet'], stok: [MAL, { say: [0, 400] }], yerli: [MAL], tedarikDuzelt: [], stokDoldur: [],
  kabineTon: [{ sec: ['dengeli', 'kalkinma', 'savasEkonomisi', 'tuccar', 'kale'] }], kabineBakanOtonom: [BAKAN, 'evet'], kabineBakanOncelik: [BAKAN, SEVIYE], kabineOtoFuze: ['evet'], kabineTaban: ['evet'], kabineCalistir: [],
  danismanMod: [{ sec: ['kapali', 'karakter', 'savun', 'biriktir'] }], danismanCalistir: [], yillikOkundu: [],
  // araştırma ve ordu
  arastir: ['tek'], tekHedef: ['tekYok'], program: [SILAH, { sec: [2, 3, 4] }, 'metin?'], modelYukselt: ['kod'], modernize: ['kod'], uret: [KOL, { say: [1, 200000] }, SINIF], odakSec: ['ulke', SINIF], terhis: ['kod', { sec: [10, 50, 100, undefined], yok: true }], araconar: ['kod'], seckinEgit: [{ sec: ['commando', 'special'] }],
  toparla: [], yonet: ['kod', { sec: ['tax', 'draft', 'guard', 'autonomy'] }, { sec: ['low', 'mid', 'high', 'none', 'open', 'forced', 0, 50, 100, 150, true, false] }], direnis: ['kod', { sec: ['arms', 'rally', 'raid', 'world'] }], geriAl: ['kod'], satYanit: ['kod', 'evet'], doktrin: [{ sec: ['maneuver', 'defense', 'asymmetric', 'maritime'] }], gonder: ['kod', 'ulkeYok'], hepsiniGonder: ['ulkeYok', 'kodlar?'], takviye: ['kod'], takviyeTum: [], orduKur: [{ sec: ['assault', 'defense', 'airWing', 'fleet', 'mixed'] }], dagit: ['kod'], birlestir: ['kodlar?'], bol: ['kod'], cepheDagit: [],
  // savaş
  savasAc: ['ulke'], emirVer: ['ulke', { sec: ['breach', 'flank', 'hold', 'counter', 'raid', null], yok: true }], casus: ['ulke'], hedefSec: ['ulke', YER], hedefTahkim: ['ulke', YER], fuzeAt: ['ulke', VURUS, { say: [1, 500] }], onar: [VURUS], acilIkmal: [],
  baris: ['ulke', { sec: ['whitePeace', 'reparations', 'demilitarize', 'vassal', 'ortak', 'bolge'] }], payAl: ['ulke', 'ulke'], payYanit: ['ulke', 'evet'], masaYanit: ['ulke', 'evet'], barisIste: ['ulke'], savasCagir: ['ulke', 'kodlar?'], cagriYanit: ['metin'], ortakAyir: ['ulke'],
  hamle: [{ sec: ['blockade', 'energy', 'cyber', 'airspace', 'hoard'] }, 'ulke', 'evet'], kusatmaSonuc: ['ulke', { sec: ['reparations', 'vassalize', 'toprak'] }], abluka: ['ulke', 'evet'], gecit: [{ sec: ['bosphorus', 'hormuz', 'suez', 'mandeb', 'malacca', 'gibraltar', 'panama'] }, 'evet'],
  // diplomasi
  anlas: ['ulke', ANLASMA], bozAnlasma: ['ulke', ANLASMA], elci: ['ulke'], elciGeri: ['ulke'], garanti: ['ulke'], yaptirim: ['ulke', 'evet'], yaptirimKaldirt: ['ulke'], nota: ['ulke'], ultimatom: ['ulke', { sec: ['liftSanctions', 'openTrade', 'reparations', 'vassalize', 'endProgram'] }], yardim: ['ulke'], yardimGonder: ['ulke'], kopar: ['ulke'],
  birlikKur: [{ sec: ['defense', 'economic'] }], davet: ['ulke'], birlikCik: [], teklifYanit: ['metin', 'evet'], istekYanit: ['metin', 'evet'], nufuzHamle: ['ulke', { sec: [...ANLASMA.sec, 'elci', 'garanti', 'davet', 'tesis'] }],
  bmAday: [], bmOy: [{ sec: ['yes', 'no', 'abstain'] }], bmKulis: ['ulke', { sec: [1, -1] }], bmTasari: ['ulke', { sec: ['condemn', 'embargo', 'ceasefire'] }],
  silahAl: ['ulke', SILAH], silahSat: ['ulke', SILAH], tekAl: ['ulke', 'tek'], tekPaylas: ['ulke', 'tek'], lisansAl: ['ulke', 'kod'],
  // sezon
  destek: [{ sec: ['hazine', 'ikmal', 'diplomasi', 'arastirma'] }], // yalnız sunucu yazar: jeton ya da ücretsiz hak düşülünce
  kararVer: [{ say: [0, 9] }], sezonSec: [{ say: [0, 9] }], duzenIlan: [],
};
/** Karşı taraftan savaş gününün emri çözülene kadar saklanan hamle. */
export const GIZLI: ReadonlySet<string> = new Set(['emirVer']);

const metinMi = (x: unknown, n = 80): x is string => typeof x === 'string' && x.length > 0 && x.length <= n;
const KOTU = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty']);
function uyar(s: GameState, k: Kural, x: unknown): boolean {
  if (typeof x === 'string' && KOTU.has(x)) return false;
  if (typeof k === 'object') return 'say' in k ? Number.isInteger(x) && (x as number) >= k.say[0] && (x as number) <= k.say[1] : k.sec.includes(x);
  switch (k) {
    case 'ulke': return typeof x === 'string' && Object.hasOwn(s.countries, x);
    case 'ulkeYok': return x === null || (typeof x === 'string' && Object.hasOwn(s.countries, x));
    case 'evet': return typeof x === 'boolean';
    case 'kod': return metinMi(x) && /^[\w>:|.-]+$/.test(x);
    case 'kodlar?': return x === undefined || (Array.isArray(x) && x.length <= 24 && x.every((y) => metinMi(y) && /^[\w>:|.-]+$/.test(y) && !KOTU.has(y)));
    case 'metin': return typeof x === 'boolean' || metinMi(x, 160);
    case 'metin?': return x === undefined || metinMi(x, 40);
    case 'tek': return typeof x === 'string' && Object.hasOwn(TECHS, x);
    case 'tekYok': return x === '' || (typeof x === 'string' && Object.hasOwn(TECHS, x));
  }
}
/** Hamle kurala uyuyorsa temiz değerleri, uymuyorsa null döner. JSON'da `undefined` olmadığı için sondaki boş değerler atılır. */
export function denetle(s: GameState, ad: unknown, args: unknown): unknown[] | null {
  if (typeof ad !== 'string' || !Object.hasOwn(HAMLELER, ad) || !Array.isArray(args)) return null;
  const K = HAMLELER[ad];
  if (args.length > K.length) return null;
  const A = K.map((_, i) => (args[i] === null && typeof K[i] === 'object' && 'sec' in (K[i] as object) && !(K[i] as { sec: readonly unknown[] }).sec.includes(null) ? undefined : args[i]));
  return K.every((k, i) => uyar(s, k, A[i] ?? (k === 'ulkeYok' ? A[i] ?? null : A[i]))) ? A : null;
}
