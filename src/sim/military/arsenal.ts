// Savaş envanteri: her araç sınıfının ötekilere karşı üstün ve zayıf olduğu yönler. Cephede her sınıf ateşini hedeflere
// dağıtır, vurduğu hedefteki etkisi tablodan gelir; güç çarpanı da kayıp da bu ateşten çıkar. Şans yoktur.
import { tx } from '../../i18n';
import { clamp, type ClassId, type Country, type Forces, type TraitId, type UnitType } from '../types';
import { UNITS } from './units';

export const CLASS_IDS: readonly ClassId[] = ['infantry', 'tank', 'artillery', 'airDefense', 'fighter', 'helicopter', 'drone', 'warship', 'submarine'];
export const CLASS_NAMES: Record<ClassId, string> = {
  infantry: tx('Piyade'), tank: tx('Tank'), artillery: tx('Topçu'), airDefense: tx('Uçaksavar'), fighter: tx('Savaş uçağı'),
  helicopter: tx('Taarruz helikopteri'), drone: tx('İHA'), warship: tx('Savaş gemisi'), submarine: tx('Denizaltı'),
};
export const CLASS_BRANCH: Record<ClassId, UnitType> = { infantry: 'infantry', tank: 'armor', artillery: 'armor', airDefense: 'armor', fighter: 'air', helicopter: 'air', drone: 'drones', warship: 'navy', submarine: 'navy' };
export const classesOf = (u: UnitType): ClassId[] => CLASS_IDS.filter((k) => CLASS_BRANCH[k] === u);
/** Sezon başında herkesin kolunun içindeki paylar. */
const START_MIX: Record<ClassId, number> = { infantry: 1, tank: 0.6, artillery: 0.25, airDefense: 0.15, fighter: 0.65, helicopter: 0.35, drone: 1, warship: 0.75, submarine: 0.25 };

/** Satırdaki sınıfın sütundaki sınıfı vurma etkisi: 1 olağan, 1,4 ve üstü üstün, 0 vuramaz. Sütunlar CLASS_IDS sırasındadır. */
const EFFECT: Record<ClassId, readonly number[]> = {
  //            piyade tank topçu uçaksavar uçak heli İHA gemi denizaltı
  infantry:   [1, 0.5, 1.4, 1.5, 0.05, 0.3, 0.2, 0, 0],
  tank:       [1.9, 1, 1.5, 1.6, 0, 0.2, 0.1, 0.1, 0],
  artillery:  [2.4, 0.9, 1.2, 2.2, 0, 0, 0, 0.3, 0],
  airDefense: [0.4, 0.2, 0.2, 0.3, 2.7, 2.9, 2.7, 0, 0],
  fighter:    [1.2, 1.5, 1.5, 0.4, 1, 1.9, 1.6, 0.8, 0.1],
  helicopter: [1.6, 2, 1.6, 0.4, 0.1, 0.6, 0.4, 0.5, 1.5],
  drone:      [1.4, 1.5, 1.7, 0.6, 0.1, 0.3, 0.5, 0.6, 0],
  warship:    [0.5, 0.4, 0.5, 0.5, 0.9, 1.1, 1.5, 1, 0.8],
  submarine:  [0, 0, 0, 0, 0, 0, 0, 1.9, 1],
};
const STRONG = 1.4;
const FOCUS = 2; // öncelikli hedef bu kadar kat çok ateş çeker
const WASTE = 0.6; // vuramadığı hedefle karşılaşan birliğin ateşi boşa gider
const FLAK_WASTE = 0.2; // uçaksavar geride bekler, kara hedefine pek ateş etmez
const HIT_MIN = 0.15, HIT_MAX = 3.5; // sınıfın kayıp katının sınırları
const EDGE = 0.7, EDGE_MAX = 0.4;
export const effectOf = (k: ClassId, target: ClassId): number => EFFECT[k][CLASS_IDS.indexOf(target)];
export const strongAgainst = (k: ClassId): ClassId[] => CLASS_IDS.filter((x) => effectOf(k, x) >= STRONG && x !== k).sort((a, b) => effectOf(k, b) - effectOf(k, a));
export const weakAgainst = (k: ClassId): ClassId[] => CLASS_IDS.filter((x) => effectOf(x, k) >= STRONG && x !== k).sort((a, b) => effectOf(b, k) - effectOf(a, k));

type Amounts = Record<ClassId, number>;
const amounts = (f: (k: ClassId) => number): Amounts => Object.fromEntries(CLASS_IDS.map((k) => [k, f(k)])) as Amounts;
/** Sınıfın kendi kolundaki payı, 0–1. */
export const classShare = (c: Pick<Country, 'kit'>, k: ClassId): number => c.kit?.[k] ?? START_MIX[k];
export const classCounts = (c: Pick<Country, 'kit'>, f: Forces): Amounts => amounts((k) => (f[CLASS_BRANCH[k]] ?? 0) * classShare(c, k));
/** Kolların cephedeki gücü sınıflara payları kadar bölünür. */
export const classPowers = (c: Pick<Country, 'kit'>, branch: Record<UnitType, number>): Amounts => amounts((k) => Math.max(0, branch[CLASS_BRANCH[k]]) * classShare(c, k));

/** Yeni gelen birlik kolun karışımını değiştirir; sınıfı yazılmayan sipariş eldeki karışımla gelir. */
export function mixIn(c: Country, u: UnitType, k: ClassId | undefined, added: number): Country['kit'] {
  if (!k || CLASS_BRANCH[k] !== u || added <= 0 || classesOf(u).length < 2) return c.kit;
  const have = Math.max(0, c.forces[u] ?? 0), kit = { ...c.kit };
  for (const x of classesOf(u)) kit[x] = (classShare(c, x) * have + (x === k ? added : 0)) / (have + added);
  return kit;
}

const NO_TRAITS = {} as Partial<Record<TraitId, number>>;
type Traits = Partial<Record<TraitId, number>>;
const AIRBORNE: readonly ClassId[] = ['fighter', 'helicopter', 'drone'];
/** Model özellikleri tablodaki etkiyi değiştirir: tanksavar, hava savunma, gemisavar; hayalet uçak hava savunmaya yarı görünür. */
export const traitMult = (target: ClassId, mine: Traits, foe: Traits): number =>
  target === 'tank' ? 1 + 0.5 * (mine.antiArmor ?? 0)
    : AIRBORNE.includes(target) ? (1 + 0.5 * (mine.antiAir ?? 0)) * (1 - 0.4 * (foe.stealth ?? 0))
      : target === 'warship' ? 1 + 0.4 * (mine.antiShip ?? 0) : 1;

export interface Volley {
  mult: number; // birim güç başına ortalama etki
  fire: Record<ClassId, Amounts>; // vuran → hedef → ateş
  hit: Amounts; // hedefe düşen toplam ateş
}
/** Bir tarafın bütün ateşi: her sınıf karşısında en çok bulunan ve en iyi vurduğu hedefe yönelir, öncelikli hedefe daha çok. */
export function volley(mine: Amounts, foe: Amounts, focus: ClassId | null = null, mineT: Traits = NO_TRAITS, foeT: Traits = NO_TRAITS): Volley {
  const fire = {} as Record<ClassId, Amounts>, hit = amounts(() => 0);
  let total = 0, power = 0;
  for (const i of CLASS_IDS) {
    const row = (fire[i] = amounts(() => 0));
    if (mine[i] <= 0) continue;
    power += mine[i];
    const eff = CLASS_IDS.map((j) => effectOf(i, j) * traitMult(j, mineT, foeT));
    const pull = CLASS_IDS.map((j, n) => foe[j] * Math.max(i === 'airDefense' ? FLAK_WASTE : WASTE, eff[n]) * (j === focus ? FOCUS : 1)), sum = pull.reduce((a, b) => a + b, 0);
    if (sum <= 0) continue;
    CLASS_IDS.forEach((j, n) => { const v = (mine[i] * pull[n] * eff[n]) / sum; row[j] = v; hit[j] += v; total += v; });
  }
  return { mult: power > 0 ? total / power : 1, fire, hit };
}

/** Kendiliğinden seçilen hedef: vurunca rakibin en çok can yakan ve senin en kolay vurduğun sınıfı. */
export function bestFocus(mine: Amounts, foe: Amounts): ClassId | null {
  const back = volley(foe, mine);
  let best: ClassId | null = null, top = 0;
  for (const j of CLASS_IDS) {
    if (foe[j] <= 0) continue;
    const pain = CLASS_IDS.reduce((n, i) => n + back.fire[j][i], 0) / foe[j];
    const reach = CLASS_IDS.reduce((n, i) => n + mine[i] * effectOf(i, j), 0);
    const v = pain * reach * Math.sqrt(foe[j]);
    if (v > top) [best, top] = [j, v];
  }
  return best;
}

/** İki tarafın ateş etkisinin farkı, güç çarpanına −0,4…+0,4 olarak girer. */
export const matchEdge = (a: Volley, d: Volley): number => clamp(EDGE * Math.log2(Math.max(0.05, a.mult) / Math.max(0.05, d.mult)), -EDGE_MAX, EDGE_MAX);

/** Sınıfların kayıp katı: üstüne düşen ateş, gücüne göre. Ordunun toplam kaybı değişmez, kimin öleceği değişir. */
export function hitRates(c: Pick<Country, 'kit'>, f: Forces, power: Amounts, incoming: Volley): Amounts {
  const n = classCounts(c, f), raw = amounts((k) => (power[k] > 0 ? incoming.hit[k] / power[k] : 0));
  const men = CLASS_IDS.reduce((s, k) => s + (power[k] > 0 ? n[k] * UNITS[CLASS_BRANCH[k]].manpowerPerUnit : 0), 0);
  const mean = men > 0 ? CLASS_IDS.reduce((s, k) => s + raw[k] * n[k] * UNITS[CLASS_BRANCH[k]].manpowerPerUnit, 0) / men : 0;
  return amounts((k) => (power[k] <= 0 ? 0 : mean > 0 ? clamp(raw[k] / mean, HIT_MIN, HIT_MAX) : 1));
}

/** Uçaksavarın gökyüzünü kapatması: hava gücünün kalan payı. */
export const underFlak = (air: number, flak: number): number => (air > 0 ? air / (air + 0.6 * Math.max(0, flak)) : 1);

/** Bu kolda hangi sınıfı üretmek rakibe karşı en çok kazandırır. */
export function bestClass(mine: Record<UnitType, number>, c: Country, foe: Amounts, u: UnitType): ClassId {
  const L = classesOf(u);
  if (L.length < 2) return L[0];
  const score = (k: ClassId) => {
    const p = classPowers({ kit: { ...c.kit, ...Object.fromEntries(L.map((x) => [x, 0.75 * classShare(c, x) + (x === k ? 0.25 : 0)])) } }, mine);
    return matchEdge(volley(p, foe), volley(foe, p));
  };
  return L.map((k) => ({ k, v: score(k) })).sort((a, b) => b.v - a.v)[0].k;
}
