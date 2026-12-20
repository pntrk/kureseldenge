import { describe, expect, it } from 'vitest';
import { adjustRelation, getRelation, pairKey, relationLabel, sanctionKey, treatyKey } from '../../../src/sim/diplomacy/relations';
import { createGame } from '../../../src/sim/game';
import { makeCountry } from '../../helpers';

const two = () => createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' })], 'A');

describe('ilişkiler', () => {
  it('pairKey sırasızdır; anlaşma ve yaptırım anahtarları', () => {
    expect(pairKey('TUR', 'DEU')).toBe('DEU|TUR');
    expect(pairKey('DEU', 'TUR')).toBe('DEU|TUR');
    expect(treatyKey('trade', 'TUR', 'DEU')).toBe('trade:DEU|TUR');
    expect(sanctionKey('TUR', 'GRC')).toBe('TUR>GRC');
  });

  it('yeni oyunda ilişki 0, diplomasi boş', () => {
    const g = two();
    expect(getRelation(g, 'A', 'B')).toBe(0);
    expect(g.treaties).toEqual({});
    expect(g.sanctions).toEqual({});
    expect(g.neighbors).toEqual({});
  });

  it('komşular createGame ile verilir', () => {
    expect(createGame([makeCountry({ id: 'A' })], 'A', { A: [] }).neighbors).toEqual({ A: [] });
  });

  it('başlangıç sahiplikleri (bağımlı topraklar) createGame ile verilir', () => {
    expect(createGame([makeCountry({ id: 'USA' })], 'USA', {}, {}, { VIR: 'USA' }).annexed).toEqual({ VIR: 'USA' });
  });

  it('adjustRelation iki yönde aynı değeri verir ve ±100 ile kırpılır', () => {
    const g = two();
    const n = adjustRelation(g, 'B', 'A', 250);
    expect(getRelation(n, 'A', 'B')).toBe(100);
    expect(getRelation(adjustRelation(n, 'A', 'B', -500), 'B', 'A')).toBe(-100);
    expect(getRelation(g, 'A', 'B')).toBe(0);
  });

  it('adjustRelation NaN, kendine ya da bilinmeyen ülke için durumu değiştirmez', () => {
    const g = two();
    expect(adjustRelation(g, 'A', 'B', NaN)).toBe(g);
    expect(adjustRelation(g, 'A', 'A', 10)).toBe(g);
    expect(adjustRelation(g, 'A', 'XXX', 10)).toBe(g);
  });

  it('ilişki etiketleri', () => {
    expect([-80, -30, 0, 30, 80].map(relationLabel)).toEqual(['Düşmanca', 'Gergin', 'Nötr', 'Dostane', 'Çok yakın']);
  });
});
