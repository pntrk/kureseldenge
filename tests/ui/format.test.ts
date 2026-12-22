import { describe, expect, it } from 'vitest';
import { formatDate, formatInt, formatShortDate, formatMoney, formatMoneyShort, formatPct, normalizeSearch } from '../../src/ui/format';

describe('biçimlendirme', () => {
  it('dar yer için tutar en çok üç basamaktır', () => {
    expect([116_310_000, 1_234_000_000, 5_600_000, 0, 999].map(formatMoneyShort)).toEqual(['116 Mn $', '1,2 Mr $', '5,6 Mn $', '0 $', '999 $']);
  });

  it('tarih', () => {
    expect(formatDate(0)).toBe('1 Ocak 2025');
    expect(formatDate(31)).toBe('1 Şubat 2025');
    expect(formatShortDate(31)).toBe('1 Şub 2025');
    expect(formatDate(365)).toBe('1 Ocak 2026');
  });

  it('para', () => {
    expect(formatMoney(1_234_000_000_000)).toBe('1,23 Tn $');
    expect(formatMoney(5_600_000_000)).toBe('5,60 Mr $');
    expect(formatMoney(-3_000_000)).toBe('-3,00 Mn $');
    expect(formatMoney(12_500)).toBe('12,50 Bin $');
    expect(formatMoney(950)).toBe('950 $');
  });

  it('tamsayı', () => {
    expect(formatInt(85878556)).toBe('85.878.556');
  });

  it('yüzde', () => {
    expect(formatPct(0.253)).toBe('%25,3');
  });

  it('arama normalleştirme', () => {
    expect(normalizeSearch('Türkiye')).toBe('turkiye');
    expect(normalizeSearch('ŞİLİ')).toBe('sili');
    expect(normalizeSearch('Iğdır')).toBe('igdir');
  });
});
