import { describe, expect, it } from 'vitest';
import { setSpending, setTaxRate } from '../../src/sim/actions';
import { createGame } from '../../src/sim/game';
import { makeCountry } from '../helpers';

describe('eylemler', () => {
  it('vergi 0–0.6 aralığına kırpılır', () => {
    const g = createGame([makeCountry({ id: 'TUR' })], 'TUR');
    expect(setTaxRate(g, 'TUR', 5).countries.TUR.taxRate).toBe(0.6);
    expect(setTaxRate(g, 'TUR', -1).countries.TUR.taxRate).toBe(0);
  });

  it('NaN ve bilinmeyen ülke durumu değiştirmez', () => {
    const g = createGame([makeCountry({ id: 'TUR' })], 'TUR');
    expect(setTaxRate(g, 'TUR', NaN)).toBe(g);
    expect(setSpending(g, 'XXX', 'health', 0.1)).toBe(g);
  });

  it('harcama 0–0.3 aralığına kırpılır', () => {
    const g = createGame([makeCountry({ id: 'TUR' })], 'TUR');
    expect(setSpending(g, 'TUR', 'military', 0.9).countries.TUR.spending.military).toBe(0.3);
  });

  it('girdi durumunu değiştirmez', () => {
    const g = createGame([makeCountry({ id: 'TUR' })], 'TUR');
    setSpending(setTaxRate(g, 'TUR', 0.4), 'TUR', 'health', 0.1);
    expect(g.countries.TUR.taxRate).toBe(0.25);
    expect(g.countries.TUR.spending.health).toBe(0.06);
  });
});
