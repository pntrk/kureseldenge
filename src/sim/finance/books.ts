import { diplomaticFiscalMods } from '../diplomacy/effects';
import { shortage } from '../trade/flow';
import { spendPace } from '../economy';
import { armyNet } from '../military/armyBudget';
import { tradeHit } from '../trade/effects';
import { isEnergyExporter } from '../identity';
import { aggregateTechEffects } from '../tech/engine';
import { clamp, SPENDING_KEYS, type Book, type Country, type FinanceState, type GameState, type MoneyStance, type Reason, type TaxMix } from '../types';
import { isHuman } from '../seats';
import { outputOf, unpaidOf } from '../output';
import { tx } from '../../i18n';

export const YEAR = 365;
export const BASE_INTEREST = 0.03; // ekonomi adımının notsuz faizi
export const PROGRAM_RATE = 0.04; // IMF programında en yüksek faiz
export const DEFAULT_MEMORY = 5 * YEAR; // temerrüdün nota yansıdığı süre
export const HIGH_INFLATION = 5;
const INFLATION_SPEED = 0.003; // günde hedefe yaklaşma
const TIGHT_SPEED = 0.004; // sıkı para enflasyonu daha hızlı düşürür
const COMFORT = 2; // teknoloji enflasyonu bunun altına indirmez
const HEAT = 0.04; // bundan hızlı büyüyen ekonomi ısınır
const USUAL_SPEED = 1 / 730;
const SOCIAL_SPEED = 1 / 1095;

export interface StanceSpec { name: string; inflation: number; growth: number; jobs: number; memory: number }
/** Para politikası. `jobs` işsizlik hedefine eklenen puan, `memory` eski enflasyonun beklentide kalan payıdır. */
export const STANCES: Record<MoneyStance, StanceSpec> = {
  loose: { name: tx('Gevşek'), inflation: 4, growth: 0.011, jobs: -1, memory: 0.85 },
  neutral: { name: tx('Nötr'), inflation: 0, growth: 0, jobs: 0, memory: 0.7 },
  tight: { name: tx('Sıkı'), inflation: -3, growth: -0.006, jobs: 1, memory: 0.35 },
};

export interface MixSpec { name: string; revenue: number; growth: number; jobs: number; inflation: number; support: number }
/** Vergi yükünün kime bindiği; toplam oran ayrı ayardır. */
export const MIXES: Record<TaxMix, MixSpec> = {
  balanced: { name: tx('Dengeli'), revenue: 0, growth: 0, jobs: 0, inflation: 0, support: 0 },
  consumption: { name: tx('Tüketim'), revenue: 0.08, growth: 0, jobs: 0, inflation: 1.5, support: -5 },
  wealth: { name: tx('Servet'), revenue: 0.03, growth: -0.004, jobs: 0, inflation: 0, support: 5 },
  business: { name: tx('Yatırım dostu'), revenue: -0.07, growth: 0.004, jobs: -0.5, inflation: 0, support: -1 },
};

/** Ocak 2025'te bilinen yüksek enflasyonlar (yıllık %, yaklaşık). */
const START_INFLATION: Record<string, number> = {
  TUR: 42, ARG: 84, VEN: 50, IRN: 32, EGY: 24, NGA: 30, SDN: 120, SSD: 90, ZWE: 40, LBN: 18, SYR: 60, MMR: 26, ETH: 16, GHA: 23, AGO: 26, MWI: 27, HTI: 28, RUS: 10, UKR: 13, PAK: 5, BRA: 5, IND: 5, JPN: 3, CHN: 0.5, CHE: 0.6, KAZ: 9, BGD: 10, BOL: 10, YEM: 25, CUB: 25,
};
const NORMAL_INFLATION = 3;
/** Ocak 2025'te son yıllarda borcunu ödeyememiş ülkeler; oyunun kaç gün öncesinde. */
const START_DEFAULTS: Record<string, number> = { VEN: 180, LBN: 365, ETH: 365, GHA: 730, LKA: 980, ZMB: 1500, SUR: 1500 };

/** 2024'te bütçe açığının GSYİH'ye oranı (yaklaşık); eksi, fazla demektir. */
const START_DEFICIT: Record<string, number> = {
  USA: 0.06, CHN: 0.05, IND: 0.05, FRA: 0.055, GBR: 0.048, ITA: 0.035, JPN: 0.04, BRA: 0.05, TUR: 0.045, POL: 0.055, EGY: 0.06, ZAF: 0.05, UKR: 0.06, ISR: 0.06, ROU: 0.06, HUN: 0.05, BOL: 0.06, PAK: 0.06, DZA: 0.05, COL: 0.05, MEX: 0.04, IDN: 0.025, ESP: 0.03, DEU: 0.027, CAN: 0.02, AUS: 0.015, KOR: 0.015, RUS: 0.02, SAU: 0.025, ARG: 0, GRC: 0, CHE: 0, SWE: 0.01, DNK: -0.02, NOR: -0.06, QAT: -0.03, KWT: -0.02, ARE: -0.03, SGP: -0.02,
};
const NORMAL_DEFICIT = 0.02;
const OLD_SURPLUS = -0.01;
export const MAX_SOCIAL = 0.3;

/** Bütçenin sosyal harcama dışındaki açığı, GSYİH payı. */
const plainDeficit = (state: GameState, c: Country, book: Pick<Book, 'mix'>, rate: number): number =>
  spendPace(outputOf(c)) * SPENDING_KEYS.reduce((s, k) => s + c.spending[k], 0) + (armyNet(c) + c.debt * rate) / Math.max(c.gdp, 1) - c.taxRate * outputOf(c) * (1 + aggregateTechEffects(c.techs).taxEfficiency + MIXES[book.mix].revenue + diplomaticFiscalMods(state, c.id).taxBonus);

/** `old`: maliyesiz kayıttan geçiş; oyuncunun alıştığı fazla bir anda açığa dönmez, geçmişte kalmış enflasyon hortlamaz. */
export function createFinance(state: GameState, old = false): FinanceState {
  const books: Record<string, Book> = {};
  const gdp: Record<string, number> = {};
  const finance: FinanceState = { books, loans: [], ventures: [], gdp, pulse: {}, spill: {}, nextLoan: 1, crises: [] };
  const seen = { ...state, finance };
  for (const id in state.countries) {
    const known = START_INFLATION[id] ?? NORMAL_INFLATION;
    const inflation = old && state.day > YEAR ? Math.min(known, 10) : known;
    const deficit = old && isHuman(state, id) ? OLD_SURPLUS : (START_DEFICIT[id] ?? NORMAL_DEFICIT);
    books[id] = { inflation, usual: inflation, social: 0, socialUsual: 0, stance: inflation > 10 ? 'tight' : 'neutral', mix: 'balanced', ...(id in START_DEFAULTS ? { defaulted: -START_DEFAULTS[id] } : {}) };
    gdp[id] = state.countries[id].gdp;
    // Vergi ile sayılan harcamaların arası emekli, yardım ve memur gideridir: açık gerçekteki kadar çıkar
    const social = clamp(deficit - plainDeficit(state, state.countries[id], books[id], paidRate(seen, id)), 0, MAX_SOCIAL);
    books[id] = { ...books[id], social, socialUsual: social };
  }
  return finance;
}

export const bookOf = (state: GameState, id: string): Book | undefined => state.finance?.books[id];

/** Yabancı devletlere kalan borç. */
export function owedAbroad(state: GameState, id: string): number {
  let sum = 0;
  for (const l of state.finance?.loans ?? []) if (l.to === id) sum += l.left;
  return sum;
}

/** Kredi notunun gerekçeleri; toplamı 0–100 puandır. */
export function creditReasons(state: GameState, id: string): Reason[] {
  const c = state.countries[id];
  const book = bookOf(state, id);
  if (!c || !book) return [];
  const gdp = Math.max(c.gdp, 1);
  const debt = (c.debt + owedAbroad(state, id)) / gdp;
  const rich = gdp / Math.max(c.population, 1);
  const since = book.defaulted === undefined ? Infinity : state.day - book.defaulted;
  return [
    { label: tx('Temel'), amount: 71 },
    { label: tx('Borç'), amount: -38 * Math.max(0, debt - 0.4) },
    { label: tx('İstikrar'), amount: 0.5 * Math.min(0, c.stability - 60) },
    { label: tx('Enflasyon'), amount: -Math.min(25, 0.8 * Math.max(0, book.inflation - 4)) },
    { label: tx('Zenginlik'), amount: rich >= 30_000 ? 12 : rich >= 12_000 ? 6 : 0 },
    { label: tx('Ekonominin büyüklüğü'), amount: gdp >= 2e12 ? 12 : gdp >= 4e11 ? 5 : 0 },
    { label: tx('Hazine'), amount: Math.min(6, (60 * c.treasury) / gdp) },
    { label: tx('Savaş yorgunluğu'), amount: -0.15 * (c.warExhaustion ?? 0) },
    { label: tx('Üretim düzeyi'), amount: -40 * Math.max(0, 1 - outputOf(c)) },
    { label: tx('Geciken ödemeler'), amount: -15 * unpaidOf(c) },
    { label: tx('Geçmiş temerrüt'), amount: since < DEFAULT_MEMORY ? -30 * (1 - since / DEFAULT_MEMORY) : 0 },
  ].filter((r) => r.amount !== 0);
}

export const creditScore = (state: GameState, id: string): number => clamp(creditReasons(state, id).reduce((s, r) => s + r.amount, 0), 0, 100);

const GRADES: readonly [number, string][] = [[85, 'AAA'], [75, 'AA'], [65, 'A'], [55, 'BBB'], [45, 'BB'], [35, 'B'], [18, 'CCC'], [0, 'D']];
export const creditGrade = (score: number): string => GRADES.find(([min]) => score >= min)![1];

/** Yıllık faiz: 85 puan ve üstü %2, sıfır puan %12. */
export const rateFor = (score: number): number => 0.02 + 0.1 * (Math.max(0, 85 - score) / 85) ** 2;

export function interestRate(state: GameState, id: string): number {
  const rate = rateFor(creditScore(state, id));
  return bookOf(state, id)?.program ? Math.min(rate, PROGRAM_RATE) : rate;
}

/** Teknoloji ve kredi hattıyla inen, gerçekte ödenen faiz. */
export const paidRate = (state: GameState, id: string): number => Math.max(0.008, interestRate(state, id) - aggregateTechEffects(state.countries[id].techs).debtInterestCut - diplomaticFiscalMods(state, id).interestCut);

/** Bütçe açığının GSYİH'ye oranı; fazlada eksi. */
export function deficitShare(state: GameState, id: string): number {
  const c = state.countries[id];
  const book = bookOf(state, id);
  return plainDeficit(state, c, book ?? { mix: 'balanced' }, paidRate(state, id)) + spendPace(outputOf(c)) * (book?.social ?? 0);
}

/** Enflasyonun gideceği düzey ve nedenleri. */
export function inflationReasons(state: GameState, id: string): Reason[] {
  const c = state.countries[id];
  const book = bookOf(state, id);
  if (!c || !book) return [];
  const price = (state.energyPrice ?? 1) - 1;
  const short = tradeHit(state, id) ? shortage(state, id, 'energy') + shortage(state, id, 'food') : 0;
  const reasons = [
    { label: tx('Olağan'), amount: NORMAL_INFLATION },
    { label: tx('Beklenti'), amount: STANCES[book.stance].memory * Math.max(0, book.usual - NORMAL_INFLATION) },
    { label: tx('Isınan ekonomi'), amount: 60 * Math.max(0, (state.finance!.pulse[id] ?? 0) - HEAT) },
    { label: tx('Para politikası'), amount: STANCES[book.stance].inflation },
    { label: tx('Vergi düzeni'), amount: MIXES[book.mix].inflation },
    { label: tx('Bütçe açığı'), amount: 40 * clamp(deficitShare(state, id) - 0.03, 0, 0.3) },
    { label: tx('Enerji fiyatı'), amount: price > 0 && !isEnergyExporter(c) ? 6 * price : 0 },
    { label: tx('Kıtlık'), amount: 15 * short },
    { label: tx('Savaş yorgunluğu'), amount: 0.06 * (c.warExhaustion ?? 0) },
  ];
  const above = reasons.reduce((s, r) => s + r.amount, 0) - COMFORT;
  return [...reasons, { label: tx('Teknoloji'), amount: -Math.min(aggregateTechEffects(c.techs).inflationCut, Math.max(0, above)) }].filter((r) => r.amount !== 0);
}

export const inflationTarget = (state: GameState, id: string): number => Math.max(0.5, inflationReasons(state, id).reduce((s, r) => s + r.amount, 0));

/** Defterin `days` günü: enflasyon hedefine, alışkanlık enflasyona yaklaşır; ekonomi adımı bu günün faizini kullanır. */
export function nextBook(state: GameState, id: string, days = 1): Book {
  const book = state.finance!.books[id];
  const gap = inflationTarget(state, id) - book.inflation;
  const speed = gap < 0 && book.stance === 'tight' ? TIGHT_SPEED : INFLATION_SPEED;
  return {
    ...book,
    rate: interestRate(state, id),
    inflation: book.inflation + days * speed * gap,
    usual: book.usual + days * USUAL_SPEED * (book.inflation - book.usual),
    socialUsual: book.socialUsual + days * SOCIAL_SPEED * (book.social - book.socialUsual),
  };
}

const felt = (b: Book): number => Math.max(0, b.inflation - Math.max(b.usual, HIGH_INFLATION));

/** Enflasyonun, para politikasının ve bağların yıllık büyüme etkisi. */
export function financeGrowth(state: GameState, id: string): Reason[] {
  const book = bookOf(state, id);
  if (!book) return NONE;
  const out: Reason[] = []; // her ülke için her gün: yalnız sıfır olmayan neden kurulur
  const add = (label: string, amount: number) => amount !== 0 && out.push({ label, amount });
  let ventures = 0;
  for (const v of state.finance!.ventures) if (v.to === id) ventures += VENTURE_GROWTH;
  add(tx('Para politikası'), STANCES[book.stance].growth);
  add(tx('Vergi düzeni'), MIXES[book.mix].growth);
  add(tx('Enflasyon'), book.inflation > HIGH_INFLATION ? -Math.min(0.02, 0.0005 * (book.inflation - HIGH_INFLATION)) : 0);
  add(tx('IMF programı'), book.program ? -0.003 : 0);
  add(tx('Ortakların ekonomisi'), state.finance!.spill[id] ?? 0);
  add(tx('Yabancı yatırım'), ventures);
  return out;
}
const NONE: Reason[] = [];
export const VENTURE_GROWTH = 0.002;

/** Sosyal harcamanın alışılandan farkı, GSYİH puanı. */
const socialGap = (b: Book): number => 100 * (b.social - b.socialUsual);

/** Alışılandan yüksek veya kronik enflasyonun ve sosyal kesintinin günlük istikrar etkisi. */
export function financeStability(state: GameState, id: string): Reason[] {
  const book = bookOf(state, id);
  if (!book) return NONE;
  const anger = felt(book);
  const chronic = Math.max(0, book.inflation - 10);
  const gap = socialGap(book);
  if (anger === 0 && chronic === 0 && gap === 0) return NONE;
  return [
    { label: tx('Enflasyon'), amount: -0.02 * Math.min(12, 0.5 * anger) },
    { label: tx('Kronik enflasyon'), amount: chronic > 0 ? -0.012 * Math.min(8, 0.25 * chronic) : 0 },
    { label: tx('Sosyal harcama'), amount: 0.02 * clamp((gap < 0 ? 1.5 : 0.5) * gap, -12, 3) },
  ].filter((r) => r.amount !== 0);
}

/** Halk desteği hedefine etkisi. */
export function financeSupport(state: GameState, id: string): number {
  const book = bookOf(state, id);
  if (!book) return 0;
  const gap = socialGap(book);
  return MIXES[book.mix].support + clamp((gap < 0 ? 2.5 : 1) * gap, -15, 6) - (book.program ? 5 : 0) - Math.min(14, 0.5 * felt(book) + 0.12 * Math.max(0, book.inflation - HIGH_INFLATION));
}

/** `financeSupport`un parçaları (ekran için); toplamları aynıdır. */
export function financeSupportReasons(state: GameState, id: string): Reason[] {
  const book = bookOf(state, id);
  if (!book) return [];
  const gap = socialGap(book);
  return [
    { label: tx('Fiyat artışı'), amount: -Math.min(14, 0.5 * felt(book) + 0.12 * Math.max(0, book.inflation - HIGH_INFLATION)) },
    { label: tx('Sosyal harcama'), amount: clamp((gap < 0 ? 2.5 : 1) * gap, -15, 6) },
    { label: tx('Vergi düzeni'), amount: MIXES[book.mix].support },
    { label: tx('IMF programı'), amount: book.program ? -5 : 0 },
  ];
}

type Mods = { taxBonus: number; interestCut: number; unemploymentPressure?: number; importUnemployment?: number; jobs?: number; social?: number };
export function withFinance(state: GameState, id: string, mods: Mods): Mods {
  const book = bookOf(state, id);
  if (!book) return mods;
  // Kronik yüksek enflasyon reel vergi tahsilatını aşındırır (Tanzi etkisi)
  const inflationTaxDrag = book.inflation > 12 ? -Math.min(0.08, 0.002 * (book.inflation - 12)) : 0;
  return {
    ...mods,
    taxBonus: mods.taxBonus + MIXES[book.mix].revenue + inflationTaxDrag,
    interestCut: mods.interestCut + BASE_INTEREST - (book.rate ?? interestRate(state, id)),
    jobs: STANCES[book.stance].jobs + MIXES[book.mix].jobs,
    social: book.social,
  };
}
