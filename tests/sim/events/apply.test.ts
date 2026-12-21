import { describe, expect, it } from 'vitest';
import { getRelation } from '../../../src/sim/diplomacy/relations';
import { stepEconomy } from '../../../src/sim/economy';
import { applyEvent, eventGrowth, eventStability, expireEvents } from '../../../src/sim/events/apply';
import { EVENTS } from '../../../src/sim/events/catalog';
import { createGame } from '../../../src/sim/game';
import { makeCountry } from '../../helpers';

const pair = () => createGame([makeCountry({ id: 'A', name: 'Ülke A' }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })], 'A', { A: ['B'], B: ['A'], C: [] });

describe('olay etkileri', () => {
  it('deprem: GSYİH −%2, istikrar −5, 180 günlük −%3 büyüme etkisi', () => {
    const g = applyEvent(pair(), 'earthquake', 'A', null, 2);
    expect(g.countries.A.gdp).toBeCloseTo(0.98e12);
    expect(g.countries.A.stability).toBe(55);
    expect(g.activeEvents).toEqual([{ kind: 'earthquake', countryId: 'A', start: 0, end: 180, growth: -0.03, stability: 0 }]);
    expect(eventGrowth(g, 'A')).toEqual([{ label: 'Olay: Deprem', amount: -0.03 }]);
    expect(g.log.at(-1)?.text).toContain('Deprem');
  });

  it('deprem, kendi kaynaklarınla onar: hazine düşer, süreli etki yarıya iner', () => {
    const before = pair();
    const g = applyEvent(before, 'earthquake', 'A', null, 1);
    expect(g.countries.A.treasury).toBeLessThan(before.countries.A.treasury);
    expect(g.activeEvents[0].growth).toBeCloseTo(-0.015);
  });

  it('sınır olayı komşuyla ilişkiyi 40 düşürür (sert karşılık: 20 daha)', () => {
    expect(getRelation(applyEvent(pair(), 'border', 'A', 'B', 1), 'A', 'B')).toBe(-15); // −40 + 25 (özür)
    expect(getRelation(applyEvent(pair(), 'border', 'A', 'B', 0), 'A', 'B')).toBe(-60);
  });

  it('süresi dolan etki silinir', () => {
    const g = applyEvent(pair(), 'boom', 'A', null, 0);
    expect(expireEvents({ ...g, day: 364 }).activeEvents).toHaveLength(1);
    expect(expireEvents({ ...g, day: 365 }).activeEvents).toHaveLength(0);
  });

  it('koşullar: darbe düşük istikrar, sınır olayı komşu ister', () => {
    const g = pair();
    expect(EVENTS.coup.eligible(g, 'A')).toBe(false);
    expect(EVENTS.coup.eligible({ ...g, countries: { ...g.countries, A: { ...g.countries.A, stability: 20 } } }, 'A')).toBe(true);
    expect(EVENTS.border.eligible(g, 'C')).toBe(false);
    expect(EVENTS.border.eligible(g, 'A')).toBe(true);
  });

  it('üst üste olaylarda değerler sınırda kalır', () => {
    let g = pair();
    for (let i = 0; i < 20; i++) g = applyEvent(applyEvent(g, 'earthquake', 'A', null, 2), 'coup', 'A', null, 0);
    const a = g.countries.A;
    expect(a.stability).toBeGreaterThanOrEqual(0);
    expect(a.troops).toBeGreaterThanOrEqual(0);
    expect(a.gdp).toBeGreaterThan(0);
  });

  it('salgın istikrar nedeni olarak görünür ve toplam kuralı tutar', () => {
    const g = applyEvent(pair(), 'pandemic', 'A', null, 0);
    expect(eventStability(g, 'A').map((r) => r.label)).toEqual(['Olay: Salgın']);
    const { changes } = stepEconomy(g.countries.A, eventGrowth(g, 'A'), eventStability(g, 'A'));
    for (const ch of changes) expect(Math.abs(ch.reasons.reduce((s, r) => s + r.amount, 0) - ch.delta)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(ch.delta)));
  });
});
