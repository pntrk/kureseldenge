import { aggregateTechEffects } from './tech/engine';
import { clamp, LIMITS, type Change, type Country, type Reason, type StatKey } from './types';

const DAYS_PER_YEAR = 365;
const DEBT_INTEREST = 0.03; // yıllık temel faiz
const UNEMPLOYMENT_ADJUST = 0.01; // günlük, hedefe yaklaşma oranı
const STABILITY_ADJUST = 0.02; // günlük, hedefe yaklaşma oranı
const DEBT_REPAY_SHARE = 0.5; // bütçe fazlasının borca giden payı
const MAX_INFRA_GROWTH = 0.02;
const MAX_EDUCATION_GROWTH = 0.015;
const MAX_HEALTH_STABILITY = 15;
/** Sağlık payının istikrara katkısının durduğu yer. */
export const FULL_HEALTH = 0.06 + MAX_HEALTH_STABILITY / 300;

/** Nedenleri toplar, sonucu sınırlara kırpar; kırpma farkını "Sınır" nedeniyle ekler. */
function settle(stat: StatKey, current: number, reasons: Reason[], lo: number, hi: number): { value: number; change: Change | null } {
  const sum = reasons.reduce((s, r) => s + r.amount, 0);
  const unclamped = current + sum;
  const value = clamp(unclamped, lo, hi);
  const delta = value === unclamped ? sum : value - current;
  const limit = value !== unclamped ? [{ label: 'Sınır', amount: delta - sum }] : [];
  const all = [...reasons, ...limit].filter((r) => r.amount !== 0);
  if (all.length === 0) return { value: current, change: null };
  return { value, change: { stat, delta, reasons: all } };
}

const NORMAL_STABILITY = 60; // etkiler olmasa istikrarın varacağı düzey
const SETTLE_DAYS = 10 * DAYS_PER_YEAR;

/** Ülkenin kendine özgü istikrar düzeyi yıllar içinde ortalamaya yaklaşır. */
const settling = (c: Country): Pick<Country, 'baseStability'> => (c.baseStability === undefined ? {} : { baseStability: c.baseStability + (NORMAL_STABILITY - c.baseStability) / SETTLE_DAYS });

/** Ülkenin bütçesi, işsizliği, borcu ve teknolojisi istikrarı düzeyinin ne kadar üstüne ya da altına çeker. */
export function stabilityOffset(c: Country): number {
  const debtRatio = c.debt / Math.max(c.gdp, 1);
  return (
    aggregateTechEffects(c.techs).stabilityBonus +
    Math.min(MAX_HEALTH_STABILITY, 300 * (c.spending.health - 0.06)) -
    1.5 * (c.unemployment - 5) -
    80 * Math.max(0, c.taxRate - 0.3) -
    15 * Math.max(0, debtRatio - 1)
  );
}

/** extraGrowth: GSYİH'ye eklenecek yıllık büyüme oranı nedenleri (ör. diplomasiden). */
/** extraStability: istikrara eklenecek günlük değişim nedenleri (ör. savaştan). */
export function stepEconomy(
  c: Country,
  extraGrowth: Reason[] = [],
  extraStability: Reason[] = [],
  recordChanges = true,
  fiscalMods?: { taxBonus: number; interestCut: number; unemploymentPressure?: number; importUnemployment?: number; jobs?: number; social?: number; army?: number; industryJobs?: number },
): { next: Country; changes: Change[] } {
  const social = fiscalMods?.social ?? 0; // sosyal harcamanın GSYİH payı
  const totalSpending = c.spending.health + c.spending.education + c.spending.infrastructure + c.spending.military + social;
  const army = fiscalMods?.army ?? 0; // savunma bütçesini aşan yıllık ordu gideri
  const industryJobs = fiscalMods?.industryJobs ?? 0;
  const debtRatio = c.debt / c.gdp;
  const tech = aggregateTechEffects(c.techs);
  const taxBonus = fiscalMods?.taxBonus ?? 0;
  const interestCut = fiscalMods?.interestCut ?? 0;
  const unempPressure = fiscalMods?.unemploymentPressure ?? 0;
  const importUnemp = fiscalMods?.importUnemployment ?? 0;
  const jobs = (fiscalMods?.jobs ?? 0) + industryJobs - tech.jobsBonus; // işsizlik hedefine eklenen puan

  if (!recordChanges) {
    let annualGrowth =
      0.02 +
      Math.min(MAX_INFRA_GROWTH, 0.4 * (c.spending.infrastructure - 0.04)) +
      Math.min(MAX_EDUCATION_GROWTH, 0.3 * (c.spending.education - 0.05)) +
      (tech.gdpGrowth > 0 ? tech.gdpGrowth : 0) +
      -0.15 * Math.max(0, c.taxRate - 0.3) +
      -0.03 * Math.max(0, (50 - c.stability) / 50) +
      -0.05 * Math.max(0, debtRatio - 0.9);
    for (let i = 0; i < extraGrowth.length; i++) annualGrowth += extraGrowth[i].amount;
    const gdpVal = clamp(c.gdp + (c.gdp * annualGrowth) / DAYS_PER_YEAR, Number.MIN_VALUE, Number.MAX_VALUE);

    const effInterest = Math.max(0.008, DEBT_INTEREST - tech.debtInterestCut - interestCut);
    const flow =
      (c.gdp * c.taxRate * (1 + tech.taxEfficiency + taxBonus) - c.gdp * totalSpending - army - c.debt * effInterest) / DAYS_PER_YEAR;
    const raw = c.treasury + flow;
    const borrowed = raw < 0 ? -raw : 0;
    const repaid = flow > 0 ? Math.min(c.debt, flow * DEBT_REPAY_SHARE) : 0;
    const treasuryVal = clamp(c.treasury + flow + borrowed - repaid, 0, Number.MAX_VALUE);
    const debtVal = clamp(c.debt + borrowed - repaid, 0, Number.MAX_VALUE);

    const k = UNEMPLOYMENT_ADJUST;
    const unempVal = clamp(
      c.unemployment + k * (5 + unempPressure + importUnemp + jobs - c.unemployment) + k * 30 * (c.taxRate - 0.25) + k * -40 * (c.spending.infrastructure - 0.04),
      LIMITS.unemployment[0],
      LIMITS.unemployment[1],
    );

    const s = STABILITY_ADJUST;
    let stabDelta =
      s * ((c.baseStability ?? NORMAL_STABILITY) + tech.stabilityBonus - c.stability) +
      s * Math.min(MAX_HEALTH_STABILITY, 300 * (c.spending.health - 0.06)) +
      s * -1.5 * (c.unemployment - 5) +
      s * -80 * Math.max(0, c.taxRate - 0.3) +
      s * -15 * Math.max(0, debtRatio - 1);
    for (let i = 0; i < extraStability.length; i++) stabDelta += extraStability[i].amount;
    const stabVal = clamp(c.stability + stabDelta, LIMITS.stability[0], LIMITS.stability[1]);

    return {
      next: {
        ...c,
        gdp: gdpVal,
        treasury: treasuryVal,
        debt: debtVal,
        unemployment: unempVal,
        stability: stabVal,
        ...settling(c),
      },
      changes: [],
    };
  }

  const perDay = (annual: number) => annual / DAYS_PER_YEAR;
  // GSYİH: yıllık büyüme oranının bileşenleri
  const growth: Reason[] = [
    { label: 'Temel büyüme', amount: 0.02 },
    { label: 'Altyapı yatırımı', amount: Math.min(MAX_INFRA_GROWTH, 0.4 * (c.spending.infrastructure - 0.04)) },
    { label: 'Eğitim', amount: Math.min(MAX_EDUCATION_GROWTH, 0.3 * (c.spending.education - 0.05)) },
    ...(tech.gdpGrowth > 0 ? [{ label: 'Teknoloji verimliliği', amount: tech.gdpGrowth }] : []),
    { label: 'Vergi yükü', amount: -0.15 * Math.max(0, c.taxRate - 0.3) },
    { label: 'Siyasi istikrarsızlık', amount: -0.03 * Math.max(0, (50 - c.stability) / 50) },
    { label: 'Borç yükü', amount: -0.05 * Math.max(0, debtRatio - 0.9) },
    ...extraGrowth,
  ].map((r) => ({ label: r.label, amount: perDay(c.gdp * r.amount) }));
  const gdp = settle('gdp', c.gdp, growth, Number.MIN_VALUE, Number.MAX_VALUE);

  // Hazine ve borç
  const effInterest = Math.max(0.008, DEBT_INTEREST - tech.debtInterestCut - interestCut);
  const budget: Reason[] = [
    { label: 'Vergi geliri', amount: perDay(c.gdp * c.taxRate * (1 + tech.taxEfficiency + taxBonus)) },
    { label: 'Kamu harcamaları', amount: -perDay(c.gdp * (totalSpending - social)) },
    ...(social > 0 ? [{ label: 'Sosyal harcama', amount: -perDay(c.gdp * social) }] : []),
    ...(army > 0 ? [{ label: 'Ordu açığı', amount: -perDay(army) }] : []),
    { label: 'Borç faizi', amount: -perDay(c.debt * effInterest) },
  ];
  const flow = budget.reduce((s, r) => s + r.amount, 0);
  const raw = c.treasury + flow;
  const borrowed = raw < 0 ? -raw : 0;
  const repaid = flow > 0 ? Math.min(c.debt, flow * DEBT_REPAY_SHARE) : 0;
  if (borrowed > 0) budget.push({ label: 'Borçlanma', amount: borrowed });
  if (repaid > 0) budget.push({ label: 'Borç geri ödemesi', amount: -repaid });
  const treasury = settle('treasury', c.treasury, budget, 0, Number.MAX_VALUE);
  const debt = settle(
    'debt',
    c.debt,
    [
      { label: 'Bütçe açığı', amount: borrowed },
      { label: 'Borç geri ödemesi', amount: -repaid },
    ],
    0,
    Number.MAX_VALUE,
  );

  // İşsizlik: doğal orana yaklaşır
  const k = UNEMPLOYMENT_ADJUST;
  const unemployment = settle(
    'unemployment',
    c.unemployment,
    [
      { label: 'Doğal eğilim', amount: k * (5 - c.unemployment) },
      { label: 'Vergi yükü', amount: k * 30 * (c.taxRate - 0.25) },
      { label: 'Altyapı yatırımı', amount: k * -40 * (c.spending.infrastructure - 0.04) },
      { label: 'Para politikası ve vergi düzeni', amount: k * (fiscalMods?.jobs ?? 0) },
      { label: 'Nitelikli işgücü', amount: -k * tech.jobsBonus },
      ...(industryJobs !== 0 ? [{ label: 'Savunma sanayii', amount: k * industryJobs }] : []),
      ...(unempPressure > 0 ? [{ label: 'Gümrük / sanayi rekabeti', amount: k * unempPressure }] : []),
      ...(importUnemp > 0 ? [{ label: 'Sanayi girdisi eksiği', amount: k * importUnemp }] : []),
    ],
    LIMITS.unemployment[0],
    LIMITS.unemployment[1],
  );

  // İstikrar: hedefe yaklaşır
  const s = STABILITY_ADJUST;
  const stability = settle(
    'stability',
    c.stability,
    [
      { label: 'Denge eğilimi', amount: s * ((c.baseStability ?? NORMAL_STABILITY) + tech.stabilityBonus - c.stability) },
      { label: 'Sağlık hizmetleri', amount: s * Math.min(MAX_HEALTH_STABILITY, 300 * (c.spending.health - 0.06)) },
      { label: 'İşsizlik', amount: s * -1.5 * (c.unemployment - 5) },
      { label: 'Vergi yükü', amount: s * -80 * Math.max(0, c.taxRate - 0.3) },
      { label: 'Borç yükü', amount: s * -15 * Math.max(0, debtRatio - 1) },
      ...extraStability,
    ],
    LIMITS.stability[0],
    LIMITS.stability[1],
  );

  const next: Country = {
    ...c,
    spending: { ...c.spending },
    gdp: gdp.value,
    treasury: treasury.value,
    debt: debt.value,
    unemployment: unemployment.value,
    stability: stability.value,
    ...settling(c),
  };
  const changes = [gdp, treasury, debt, unemployment, stability].flatMap((x) => (x.change ? [x.change] : []));
  return { next, changes };
}
