import { describe, expect, it } from 'vitest';
import { stepEconomy } from '../../src/sim/economy';
import { makeCountry } from '../helpers';

describe('stepEconomy', () => {
  it('her değişimin nedenleri toplamı deltaya eşit', () => {
    const { changes } = stepEconomy(makeCountry());
    expect(changes.length).toBeGreaterThan(0);
    for (const ch of changes) {
      const sum = ch.reasons.reduce((s, r) => s + r.amount, 0);
      expect(Math.abs(sum - ch.delta)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(ch.delta)));
      expect(ch.reasons.length).toBeGreaterThan(0);
    }
  });

  it('vergi artınca hazine daha çok büyür', () => {
    const d = (t: number) => stepEconomy(makeCountry({ taxRate: t })).next.treasury;
    expect(d(0.4)).toBeGreaterThan(d(0.2));
  });

  it('ağır vergi istikrarı düşürür', () => {
    const s = (t: number) => stepEconomy(makeCountry({ taxRate: t })).next.stability;
    expect(s(0.5)).toBeLessThan(s(0.25));
  });

  it('altyapı ve eğitim harcaması büyümeyi artırır', () => {
    const low = stepEconomy(makeCountry({ spending: { health: 0.06, education: 0.01, infrastructure: 0.01, military: 0.02 } })).next.gdp;
    const high = stepEconomy(makeCountry({ spending: { health: 0.06, education: 0.08, infrastructure: 0.08, military: 0.02 } })).next.gdp;
    expect(high).toBeGreaterThan(low);
  });

  it('hazine yetmezse açık borca eklenir, hazine eksiye düşmez', () => {
    const c = makeCountry({ treasury: 0, taxRate: 0.05, spending: { health: 0.3, education: 0.3, infrastructure: 0.3, military: 0.3 } });
    const { next } = stepEconomy(c);
    expect(next.treasury).toBe(0);
    expect(next.debt).toBeGreaterThan(c.debt);
  });

  it('sınıra takılmayan değişimlerde "Sınır" nedeni yok', () => {
    const { changes } = stepEconomy(makeCountry());
    for (const ch of changes) expect(ch.reasons.map((r) => r.label)).not.toContain('Sınır');
  });

  it('istikrar 0 sınırına takılınca fark "Sınır" nedeniyle açıklanır', () => {
    const { next, changes } = stepEconomy(makeCountry({ stability: 0, unemployment: 50, taxRate: 0.6, spending: { health: 0, education: 0.05, infrastructure: 0.04, military: 0.02 } }));
    expect(next.stability).toBe(0);
    expect(changes.find((c) => c.stat === 'stability')?.reasons.map((r) => r.label) ?? []).toContain('Sınır');
  });

  it('girdi nesnesini değiştirmez', () => {
    const c = makeCountry();
    const copy = structuredClone(c);
    stepEconomy(c);
    expect(c).toEqual(copy);
  });
});
