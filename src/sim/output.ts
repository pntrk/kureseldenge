import { CUT_BUILD, CUT_ENERGY, CUT_FUEL, CUT_HOARD, CUT_RESEARCH, SQUEEZE_FROM, SQUEEZE_OUTPUT } from './squeeze';
import { tx } from '../i18n';
import { plantsOf } from './course';
import { sanctionKey } from './diplomacy/relations';
import { buildDiplomacyIndex, type DiplomacyIndex } from './diplomacy/effects';
import { moodOf } from './fortune/mood';
import { hasResource, isEnergyExporter } from './identity';
import { occupationShare } from './military/effects';
import { buildStrategicIndex, type StrategicIndex } from './military/strategy';
import { isHuman } from './seats';
import { siteDamage } from './sru/facilities';
import { dayOffset } from './stagger';
import { copyTable } from './table';
import { shortageOf } from './trade/effects';
import { clamp, type Country, type GameState, type Reason, type TreatyType, type War } from './types';

/**
 * Üretim düzeyi: ekonominin çarkları ne kadar hızlı dönüyor (1 = olağan).
 *
 * GSYİH ülkenin yıllar içinde değişen büyüklüğüdür; üretim düzeyi haftalar içinde oynar. Savaş, işgal, füze, yaptırım,
 * anlaşma, fiyatlar ve huzur onu iter; o da vergi gelirini, işsizliği, halk desteğini, araştırmayı, cephane üretimini,
 * sipariş sürelerini, kredi notunu ve barış masasını iter. Ekonomi ile oyunun geri kalanı burada buluşur.
 */
export const OUTPUT_LIMITS = [0.45, 1.3] as const;
const FALL = 0.035; // günde hedefe yaklaşma: kötü haber çabuk işler
const RISE = 0.02; // toparlanma daha yavaştır
const REFRESH = 5; // öteki ülkeler beş günde bir yenilenir
const UNPAID_UP = 1 / 45; // hazine boşken geciken ödemeler
const UNPAID_DOWN = 1 / 20;

export const outputOf = (c: Country): number => c.output ?? 1;
/** Geciken maaş ve ödemeler, 0–1. */
export const unpaidOf = (c: Country): number => c.unpaid ?? 0;

// ---- Üretimi iten nedenler (puan; toplamları 100'e eklenir) ----

const WAR = -5; // savaş başına: seferberlik, kesilen yollar
const MAX_WAR = -12;
const EXHAUSTION = -0.15;
const OCCUPIED = -45; // toprağın tamamı işgaldeyken
const HELD = 12; // düşman toprağının tamamı elindeyken
const STRUCK = -25; // sanayi tesisleri tamamen vurulmuşken
const SHORTAGE = { energy: 40, industry: 25, food: 15 } as const; // mal tamamen kesilirse
const NEIGHBOR_WAR = -1.5;
const MAX_NEIGHBOR_WAR = -4;

/** Eşit büyüklükte bir ortakla imzalanan anlaşmanın puanı. */
export const TREATY_OUTPUT: Partial<Record<TreatyType, number>> = { trade: 2.6, customsUnion: 3, energyPact: 2, investment: 2, creditLine: 1 };
const TREATY_IDS = Object.keys(TREATY_OUTPUT) as TreatyType[];
const TREATY_CAP = 18; // anlaşmalar çoğaldıkça her yenisi daha az getirir
const BLOC = 1; // ekonomi birliğinde üye başına
const MAX_BLOC = 4;
const SANCTION = 4; // eşit büyüklükte bir ülkenin yaptırımı
const SUPPLIER = 14; // yaptırım uygulayan aynı zamanda satıcıysa, ihtiyacın payı başına
const SANCTION_CAP = 30;
const SANCTION_BACK = 0.3; // yaptırım uygulayanın kendi kaybı, verdiği zararın payı
const MAX_SANCTION_BACK = 8;

const size = (other: Country, me: Country): number => clamp(Math.sqrt(other.gdp / Math.max(me.gdp, 1)), 0.25, 1.4);
const soften = (sum: number, cap: number): number => cap * (1 - Math.exp(-sum / cap));

/** Bir anlaşmanın bu ortakla ham puanı; ortağın ekonomisi bozulursa getirisi de düşer. */
const treatyWeight = (me: Country, other: Country, type: TreatyType): number => (TREATY_OUTPUT[type] ?? 0) * size(other, me) * clamp(outputOf(other), 0.5, 1.1);

function treatySum(state: GameState, id: string, index: DiplomacyIndex): number {
  const me = state.countries[id];
  let sum = 0;
  for (const type of TREATY_IDS) {
    const partners = index.partnersByType[type]?.[id];
    if (!partners) continue;
    for (const p of partners) if (state.countries[p]) sum += treatyWeight(me, state.countries[p], type);
  }
  return sum;
}

/** Yeni bir anlaşmanın üretime katacağı puan. */
export function treatyGain(state: GameState, id: string, other: string, type: TreatyType): number {
  const [me, them] = [state.countries[id], state.countries[other]];
  if (!me || !them || !TREATY_OUTPUT[type]) return 0;
  const sum = treatySum(state, id, buildDiplomacyIndex(state));
  return soften(sum + treatyWeight(me, them, type), TREATY_CAP) - soften(sum, TREATY_CAP);
}

/** `by` ülkesinin yaptırımının `target` üretiminden götüreceği ham puan. */
export function sanctionWeight(state: GameState, by: string, target: string): number {
  const [b, t] = [state.countries[by], state.countries[target]];
  if (!b || !t) return 0;
  let need = 0;
  const supply = state.trade?.supply[target];
  if (supply) for (const good in supply) {
    const slot = supply[good as keyof typeof supply];
    need += (1 - slot.self) * (slot.shares[by] ?? 0);
  }
  return SANCTION * size(b, t) + SUPPLIER * need;
}

// Yaptırım zamanla körelir: ülke yeni yollar ve satıcılar bulur. Kendine yeten ülke baştan daha az etkilenir.
const FADE_FROM = 48;
const FADE_TO = 168;
const FADE_FLOOR = 0.4;
const SELF_SHIELD = 0.35; // dışarıya hiç muhtaç olmayan ülkenin payı
const PLANT_SHIELD = 0.07; // sezon içinde kurulan her üretim tesisinin payı
const MAX_SHIELD = 0.7;
const SELF_PLANTS = ['energyPlant', 'agriComplex', 'heavyIndustry', 'chipFab'] as const;
export const sanctionFade = (age: number): number => clamp(1 - ((1 - FADE_FLOOR) * (age - FADE_FROM)) / (FADE_TO - FADE_FROM), FADE_FLOOR, 1);
/** Yaptırımın boşa çıkan payı, 0–1: malların yerli karşılanan bölümü ve kurulan üretim tesisleri. */
export function selfShield(state: GameState, id: string): number {
  const supply = state.trade?.supply[id], c = state.countries[id];
  if (!c) return 0;
  const self = supply ? (SHORTAGE.energy * supply.energy.self + SHORTAGE.industry * supply.industry.self + SHORTAGE.food * supply.food.self) / (SHORTAGE.energy + SHORTAGE.industry + SHORTAGE.food) : 0.5;
  return Math.min(MAX_SHIELD, SELF_SHIELD * self + PLANT_SHIELD * SELF_PLANTS.reduce((n, p) => n + plantsOf(c, p), 0));
}
/** Süren yaptırımın bugünkü ham puanı: ağırlığı, eskiliği ve ülkenin kendine yeterliği. */
export function sanctionBite(state: GameState, by: string, target: string): number {
  const x = state.sanctions[sanctionKey(by, target)];
  return sanctionWeight(state, by, target) * sanctionFade(x ? state.day - x.since : 0) * (1 - selfShield(state, target));
}
/** Ülkenin üstündeki bütün yaptırımların üretimden götürdüğü, puan (≥ 0). */
export const sanctionLoss = (state: GameState, id: string, against: readonly string[] = buildDiplomacyIndex(state).sanctionedBy[id] ?? []): number => soften(against.reduce((s, by) => s + sanctionBite(state, by, id), 0), SANCTION_CAP);

/** Yeni bir yaptırımın hedefe ve uygulayana maliyeti, puan (ikisi de ≥ 0). */
export function sanctionCost(state: GameState, by: string, target: string): { them: number; me: number } {
  const old = buildDiplomacyIndex(state).sanctionedBy[target] ?? [];
  const sum = old.reduce((s, x) => s + (x === by ? 0 : sanctionBite(state, x, target)), 0);
  return { them: soften(sum + sanctionWeight(state, by, target) * (1 - selfShield(state, target)), SANCTION_CAP) - soften(sum, SANCTION_CAP), me: SANCTION_BACK * sanctionWeight(state, target, by) * (1 - selfShield(state, by)) };
}

interface Sanctions { by: Record<string, string[]> }
const sanctionCache = new WeakMap<object, Sanctions>();
function imposedBy(state: GameState): Record<string, string[]> {
  let hit = sanctionCache.get(state.sanctions);
  if (!hit) {
    const by: Record<string, string[]> = {};
    for (const k in state.sanctions) (by[state.sanctions[k].by] ??= []).push(state.sanctions[k].target);
    sanctionCache.set(state.sanctions, (hit = { by }));
  }
  return hit.by;
}

const NO_WARS: War[] = [];

/** Üretimin ülkenin kendi yönetiminden gelen payları, puan. */
export const homeOutput = (c: Country) => ({ stability: clamp(0.3 * (c.stability - 50), -12, 5), tax: clamp(-50 * (c.taxRate - 0.3), -8, 4), infrastructure: clamp(120 * (c.spending.infrastructure - 0.035), -3, 4) });

/** Üretim düzeyinin gideceği yerin nedenleri; toplamları 100'e eklenir. */
export function outputReasons(state: GameState, id: string, index = buildDiplomacyIndex(state), strat: StrategicIndex = buildStrategicIndex(state)): Reason[] {
  const c = state.countries[id];
  if (!c) return [];
  const out: Reason[] = [];
  const add = (label: string, amount: number) => { if (Math.abs(amount) >= 0.05) out.push({ label, amount }); };

  // Savaş
  const wars = strat.warsByCountry.get(id) ?? NO_WARS;
  if (wars.length > 0) {
    add(tx('Savaş'), Math.max(MAX_WAR, WAR * wars.length));
    add(tx('İşgal altındaki toprak'), OCCUPIED * occupationShare(wars, id));
    let held = 0;
    for (const w of wars) {
      const adv = (w.attacker === id ? w.control : -w.control) / 100;
      const enemy = state.countries[w.attacker === id ? w.defender : w.attacker];
      if (adv > 0 && enemy) held += HELD * adv * size(enemy, c);
    }
    add(tx('Ele geçirilen toprak'), Math.min(HELD, held));
  }
  add(tx('Savaş yorgunluğu'), EXHAUSTION * (c.warExhaustion ?? 0));
  if (state.facilities) add(tx('Vurulan sanayi'), STRUCK * siteDamage(state, id, 'facility'));
  let near = 0;
  for (const n of state.neighbors[id] ?? []) if (strat.warsByCountry.has(n) && !wars.some((w) => w.attacker === n || w.defender === n)) near++;
  add(tx('Komşudaki savaş'), Math.max(MAX_NEIGHBOR_WAR, NEIGHBOR_WAR * near));

  // Diplomasi
  add(tx('Ekonomik anlaşmalar'), soften(treatySum(state, id, index), TREATY_CAP));
  let mates = 0;
  for (const b in state.blocs) if (state.blocs[b].kind === 'economic' && state.blocs[b].members.includes(id)) mates += state.blocs[b].members.length - 1;
  add(tx('Ekonomi birliği'), Math.min(MAX_BLOC, BLOC * mates));
  const against = index.sanctionedBy[id];
  if (against) add(tx('Sana uygulanan yaptırım'), -sanctionLoss(state, id, against));
  const mine = imposedBy(state)[id];
  if (mine) add(tx('Uyguladığın yaptırım'), -Math.min(MAX_SANCTION_BACK, mine.reduce((s, t) => s + SANCTION_BACK * sanctionWeight(state, t, id) * sanctionFade(state.day - (state.sanctions[sanctionKey(id, t)]?.since ?? state.day)), 0) * (1 - selfShield(state, id))));
  if (c.squeeze) {
    add(tx('Kuşatma'), -SQUEEZE_OUTPUT * Math.max(0, c.squeeze.v - SQUEEZE_FROM));
    if (c.squeeze.kinds.includes('energy')) add(tx('Kesilen enerji'), -CUT_ENERGY);
    if (c.squeeze.kinds.includes('hoard')) add(tx('Pahalanan mallar'), -CUT_HOARD);
  }
  add(tx('Dünyadaki korku'), -Math.min(8, 0.15 * Math.max(0, (c.threat ?? 0) - 35)));

  // Pazar
  add(tx('Enerji kıtlığı'), -SHORTAGE.energy * shortageOf(state, id, 'energy'));
  add(tx('Sanayi girdisi kıtlığı'), -SHORTAGE.industry * shortageOf(state, id, 'industry'));
  add(tx('Gıda kıtlığı'), -SHORTAGE.food * shortageOf(state, id, 'food'));
  const price = (state.energyPrice ?? 1) - 1;
  add(tx('Enerji fiyatı'), clamp((isEnergyExporter(c) ? 10 : -6) * price, -6, 8));
  const mood = moodOf(state);
  if (mood) add(tx`Dünyanın hali: ${mood.label}`, 250 * mood.growth + (mood.resource ? 200 * (hasResource(c, mood.resource.id) ? mood.resource.have : mood.resource.lack) : 0));

  // Yönetim
  const y = homeOutput(c);
  add(tx('İstikrar'), y.stability);
  add(tx('Vergi yükü'), y.tax);
  add(tx('Altyapı bütçesi'), y.infrastructure);
  add(tx('Enflasyon'), -Math.min(12, 0.5 * Math.max(0, (state.finance?.books[id]?.inflation ?? 0) - 8)));
  add(tx('Geciken ödemeler'), -12 * unpaidOf(c));
  return out;
}

export const outputTarget = (state: GameState, id: string, index?: DiplomacyIndex, strat?: StrategicIndex): number =>
  clamp(1 + outputReasons(state, id, index, strat).reduce((s, r) => s + r.amount, 0) / 100, ...OUTPUT_LIMITS);

export const near = (value: number, target: number, days: number): number => value + (target - value) * (1 - (1 - (target < value ? FALL : RISE)) ** days);

/** Günlük adım: üretim hedefine yaklaşır; hazine boşken ödemeler gecikir. */
export function stepOutput(state: GameState, index: DiplomacyIndex, strat: StrategicIndex): GameState {
  const countries = copyTable(state.countries);
  for (const id in countries) {
    const days = isHuman(state, id) ? 1 : REFRESH;
    if (days > 1 && (state.day + dayOffset(id, REFRESH)) % REFRESH !== 0) continue;
    const c = state.countries[id];
    const unpaid = clamp(unpaidOf(c) + days * (c.treasury <= 0 ? UNPAID_UP : -UNPAID_DOWN), 0, 1);
    countries[id] = { ...c, unpaid, output: near(outputOf(c), outputTarget(state, id, index, strat), days) };
  }
  return { ...state, countries };
}

// ---- Üretimin ittikleri ----

/** Maaşı ve bakımı geciken ordunun cephe gücü. */
export const payCombatMult = (c: Country): number => 1 - 0.25 * unpaidOf(c);
/** Cephane, yakıt ve füze üretiminin hızı. */
export const supplyPace = (c: Country): number => clamp(outputOf(c), 0.6, 1.15) * (c.squeeze?.kinds.includes('energy') ? 1 - CUT_FUEL : 1);
/** Yeni birliklerin hazırlanma hızı. */
export const buildPace = (c: Country): number => clamp(outputOf(c), 0.7, 1.15) * (c.squeeze?.kinds.includes('airspace') ? 1 - CUT_BUILD : 1);
/** Araştırma hızı. */
export const researchPace = (c: Country): number => clamp(0.4 + 0.6 * outputOf(c), 0.7, 1.12) * (c.squeeze?.kinds.includes('cyber') ? 1 - CUT_RESEARCH : 1);
/** Halk desteği hedefine etkisi. */
export const livelihoodSupport = (c: Country): number => clamp(20 * (outputOf(c) - 1), -8, 4) - 5 * unpaidOf(c);
/** Ekonominin savaşı bitirme baskısı, 0–20: çarkları duran ülke masaya daha çabuk oturur, yeni savaş aramaz. */
export const economicStrain = (c: Country): number => clamp(70 * (0.97 - outputOf(c)) + 8 * unpaidOf(c), 0, 20);
/** Parlayan ekonomiyle anlaşmak cazip, batan ekonomiyle risklidir. */
export const economicPull = (c: Country): number => clamp(Math.round(50 * (outputOf(c) - 1)), -10, 6);

/** Savaşın bugünkü üretime ilk faturası, puan (≥ 0): seferberlik, biten anlaşmalar ve kesilen mallar. `others`: karşı safta savaşa girecek ülke sayısı. İşgal ve füze sonradan eklenir. */
export function warCost(state: GameState, id: string, enemy: string, others = 0): number {
  const me = state.countries[id];
  const them = state.countries[enemy];
  if (!me || !them) return 0;
  const index = buildDiplomacyIndex(state);
  const sum = treatySum(state, id, index);
  let lost = 0;
  for (const type of TREATY_IDS) if (index.partnersByType[type]?.[id]?.includes(enemy)) lost += treatyWeight(me, them, type);
  const supply = state.trade?.supply[id];
  let cut = 0;
  if (supply) for (const good of ['energy', 'industry', 'food'] as const) {
    const slot = supply[good];
    if (slot) cut += SHORTAGE[good] * (1 - slot.self) * (slot.shares[enemy] ?? 0);
  }
  const fronts = Object.values(state.wars).filter((w) => w.attacker === id || w.defender === id).length;
  return Math.max(MAX_WAR, WAR * fronts) - Math.max(MAX_WAR, WAR * (fronts + 1 + others)) + soften(sum, TREATY_CAP) - soften(Math.max(0, sum - lost), TREATY_CAP) + cut;
}
