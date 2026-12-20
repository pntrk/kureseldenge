import { START_DATE } from '../sim/types';

const MS_PER_DAY = 86_400_000;
const START_MS = Date.parse(`${START_DATE}T00:00:00Z`);
const dateFormat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const twoDecimals = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const oneDecimal = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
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

export function formatMoney(usd: number): string {
  const sign = usd < 0 ? '-' : '';
  const abs = Math.abs(usd);
  for (const [size, unit] of MONEY_UNITS) {
    if (abs >= size) return `${sign}${twoDecimals.format(abs / size)} ${unit} $`;
  }
  return `${sign}${integer.format(abs)} $`;
}

export function formatInt(n: number): string {
  return integer.format(n);
}

export function formatPct(ratio: number): string {
  return `%${oneDecimal.format(ratio * 100)}`;
}

export function formatDecimal(n: number): string {
  return twoDecimals.format(n);
}

export function normalizeSearch(s: string): string {
  return s
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}
