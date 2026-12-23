import { START_DATE, type StatKey } from '../sim/types';

const MS_PER_DAY = 86_400_000;
const START_MS = Date.parse(`${START_DATE}T00:00:00Z`);
const dateFormat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortDateFormat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const twoDecimals = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const oneDecimal = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const scoreFormat = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });

const MONEY_UNITS: [number, string][] = [
  [1e12, 'Tn'],
  [1e9, 'Mr'],
  [1e6, 'Mn'],
  [1e3, 'Bin'],
];

export function formatDate(day: number): string {
  return dateFormat.format(new Date(START_MS + day * MS_PER_DAY));
}

/** Ayın ne kadarı geçti, 0–1. */
export function monthShare(day: number): number {
  const d = new Date(START_MS + day * MS_PER_DAY);
  const [y, m] = [d.getUTCFullYear(), d.getUTCMonth()];
  return d.getUTCDate() / new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
}

/** Oyun başlamadan kurulmuş bağların uydurma bir tarihi yoktur. */
export const sinceText = (day: number, format: (day: number) => string): string => (day < 0 ? 'oyundan önce' : format(day));

/** Telefon üst şeridi için kısa tarih: "1 Şub 2025". */
export function formatShortDate(day: number): string {
  return shortDateFormat.format(new Date(START_MS + day * MS_PER_DAY));
}

export function formatMoney(usd: number): string {
  const sign = usd < 0 ? '-' : '';
  const abs = Math.abs(usd);
  for (const [size, unit] of MONEY_UNITS) {
    if (abs >= size) return `${sign}${twoDecimals.format(abs / size)} ${unit} $`;
  }
  return `${sign}${integer.format(abs)} $`;
}

/** Dar yere sığan tutar: en çok üç anlamlı basamak ("116 Mn $", "1,2 Mr $"). */
export function formatMoneyShort(usd: number): string {
  const [size, unit] = MONEY_UNITS.find(([x]) => Math.abs(usd) >= x) ?? [1, ''];
  const value = usd / size;
  return `${(Math.abs(value) >= 10 ? integer : scoreFormat).format(value)}${unit ? ` ${unit}` : ''} $`;
}

export function formatInt(n: number): string {
  return integer.format(n);
}

export function formatPct(ratio: number): string {
  return `%${oneDecimal.format(ratio * 100)}`;
}

/** İhtiyaç payı: %10'un altında bir ondalık, üstünde tam sayı ("%7,5", "%36"). */
export function formatShare(ratio: number): string {
  const pct = ratio * 100;
  return `%${pct >= 9.95 ? integer.format(pct) : scoreFormat.format(pct)}`;
}

export function formatDecimal(n: number): string {
  return twoDecimals.format(n);
}

export const MONEY_STATS: ReadonlySet<StatKey> = new Set(['gdp', 'treasury', 'debt']);

/** Günlük değişim: "+1,20 Mr $", "-0,30". */
export function signedStat(stat: StatKey, n: number): string {
  const sign = n > 0 ? '+' : '';
  return MONEY_STATS.has(stat) ? `${sign}${formatMoney(n)}` : `${sign}${formatDecimal(n)}`;
}

export function normalizeSearch(s: string): string {
  return s
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** Puanı en fazla bir ondalıkla gösterir (5 → "5", 39,64 → "39,6"). */
export function formatScore(n: number): string {
  return scoreFormat.format(Math.round(n * 10) / 10 || 0);
}

/**
 * Değerleri bir ondalığa yuvarlar; yuvarlanmış parçaların toplamı, toplamın yuvarlanmışına eşit olur
 * (en büyük kalan yöntemi). Böylece ekrandaki nedenler ekrandaki puana tam uyar.
 */
export function roundParts(values: number[]): number[] {
  const scaled = values.map((v) => v * 10);
  const floors = scaled.map((v) => Math.floor(v + 1e-9));
  let deficit = Math.round(scaled.reduce((a, b) => a + b, 0)) - floors.reduce((a, b) => a + b, 0);
  const order = scaled.map((v, i) => ({ i, rem: v - floors[i] })).sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const { i } of order) {
    if (deficit <= 0) break;
    floors[i] += 1;
    deficit -= 1;
  }
  return floors.map((f) => f / 10 || 0);
}
