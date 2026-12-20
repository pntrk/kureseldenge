import { describe, expect, it } from 'vitest';
import { DEPENDENCIES, featureKey, toCountry } from '../../src/data/normalize';

describe('toCountry', () => {
  it('harita anahtarı: kimlik varsa kimlik, yoksa ad', () => {
    expect(featureKey('792', 'Turkey')).toBe('792');
    expect(featureKey(undefined, 'Kosovo')).toBe('name:Kosovo');
  });

  it('bağımlı topraklar bağlı oldukları ülkeye işaret eder', () => {
    expect(DEPENDENCIES.VIR).toBe('USA');
    expect(DEPENDENCIES.GRL).toBe('DNK');
    expect(DEPENDENCIES.HKG).toBe('CHN');
    expect(DEPENDENCIES.ABW).toBe('NLD');
    expect(DEPENDENCIES.TUR).toBeUndefined();
  });

  it('nüfus veya GSYİH yoksa null', () => {
    expect(toCountry('XXX', 'X', { gdp: 1e9 })).toBeNull();
    expect(toCountry('XXX', 'X', { population: 1e6 })).toBeNull();
  });

  it('eksik alanlar varsayılanla dolar, NaN olmaz', () => {
    const c = toCountry('TUV', 'Tuvalu', { population: 11000, gdp: 6e7 })!;
    expect(c.unemployment).toBe(6);
    expect(c.stability).toBe(60);
    expect(c.taxRate).toBe(0.25);
    expect(c.spending).toEqual({ health: 0.06, education: 0.05, infrastructure: 0.04, military: 0.02 });
    expect(c.debt).toBe(3e7);
    expect(c.treasury).toBe(1.2e6);
    expect(c.troops).toBe(33);
  });

  it('veri varsa kullanılır ve sınırlara kırpılır', () => {
    const c = toCountry('TUR', 'Türkiye', { population: 85e6, gdp: 1.1e12, unemployment: 9.4, militaryPctGdp: 45, armedForces: 512000, debtPctGdp: 30 })!;
    expect(c.unemployment).toBe(9.4);
    expect(c.spending.military).toBe(0.3);
    expect(c.troops).toBe(512000);
    expect(c.debt).toBeCloseTo(3.3e11);
  });

  it('inanılmaz borç oranı (>300) varsayılana döner', () => {
    expect(toCountry('SOM', 'Somali', { population: 18e6, gdp: 1.3e10, debtPctGdp: 345062 })!.debt).toBe(0.65e10);
  });

  it('NaN girdi eksik sayılır', () => {
    expect(toCountry('A', 'A', { population: 1e6, gdp: 1e9, unemployment: NaN })!.unemployment).toBe(6);
  });

  it('sıfır veya negatif nüfus/GSYİH oynanamaz', () => {
    expect(toCountry('A', 'A', { population: 0, gdp: 1e9 })).toBeNull();
    expect(toCountry('A', 'A', { population: 1e6, gdp: -5 })).toBeNull();
  });
});
