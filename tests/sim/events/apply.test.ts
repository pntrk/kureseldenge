import { describe, expect, it } from 'vitest';
import { adjustRelation, getRelation } from '../../../src/sim/diplomacy/relations';
import { declareWar, isAtWar } from '../../../src/sim/military/war';
import { proposeTreaty } from '../../../src/sim/diplomacy/treaties';
import { stepEconomy } from '../../../src/sim/economy';
import { applyEvent, eventGrowth, eventOther, eventStability, expireEvents } from '../../../src/sim/events/apply';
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

  it('diplomatik yakınlaşma ilişkiyi 30 artırır ve uzak bir ülke seçebilir', () => {
    expect(getRelation(applyEvent(pair(), 'rapprochement', 'A', 'C', 0), 'A', 'C')).toBe(30);
    const { otherId } = eventOther(pair(), 'rapprochement', 'A', 1);
    expect(['B', 'C']).toContain(otherId);
  });

  it('düşmanca sınır olayı, güçlü yapay zekâ için savaşa dönüşür; oyuncunun ilk yılı korunur', () => {
    const base = createGame([makeCountry({ id: 'P', troops: 300_000 }), makeCountry({ id: 'A', troops: 600_000, gdp: 3e12 }), makeCountry({ id: 'B', troops: 300_000 })], 'P', { A: ['B', 'P'], B: ['A'], P: ['A'] });
    const hostile = adjustRelation(base, 'A', 'B', -30);
    expect(isAtWar(applyEvent(hostile, 'border', 'A', 'B', 0), 'A', 'B')).toBe(true);
    expect(applyEvent(hostile, 'border', 'B', 'A', 0).wars['A|B']?.attacker).toBe('A'); // olay zayıf tarafta olsa da güçlü taraf ilan eder
    expect(isAtWar(applyEvent(base, 'border', 'A', 'B', 0), 'A', 'B')).toBe(false); // −60: henüz −70 altı değil
    const vsPlayer = adjustRelation(base, 'A', 'P', -30);
    expect(isAtWar(applyEvent(vsPlayer, 'border', 'A', 'P', 0), 'A', 'P')).toBe(false);
    expect(isAtWar(applyEvent({ ...vsPlayer, day: 400 }, 'border', 'A', 'P', 0), 'A', 'P')).toBe(true);
  });

  it('özür dileyen oyuncuya sınır olayından savaş çıkmaz; düğmeler net etkiyi söyler', () => {
    let g = createGame([makeCountry({ id: 'P', troops: 100_000 }), makeCountry({ id: 'A', troops: 1_000_000 })], 'P', { A: ['P'], P: ['A'] });
    g = { ...adjustRelation(g, 'A', 'P', -60), day: 400 };
    expect(isAtWar(applyEvent(g, 'border', 'P', 'A', 1), 'A', 'P')).toBe(false);
    expect(EVENTS.border.options.map((o) => o.label).join(' ')).toContain('−60');
    expect(EVENTS.border.options[1].label).toContain('−15');
  });

  it('tırmanma: savaştaki, paktlı ya da gücü sıfır taraflar arasında savaş çıkmaz', () => {
    const base = createGame([makeCountry({ id: 'P', troops: 300_000 }), makeCountry({ id: 'A', troops: 600_000, gdp: 3e12 }), makeCountry({ id: 'B', troops: 300_000 }), makeCountry({ id: 'C' })], 'P', { A: ['B', 'C'], B: ['A'], C: ['A'] });
    const hostile = adjustRelation(base, 'A', 'B', -30);
    expect(isAtWar(applyEvent(declareWar(hostile, 'A', 'C'), 'border', 'A', 'B', 0), 'A', 'B')).toBe(false);
    const pact = adjustRelation(proposeTreaty(adjustRelation(base, 'A', 'B', 20), 'A', 'B', 'nonAggression').state, 'A', 'B', -70);
    expect(isAtWar(applyEvent(pact, 'border', 'A', 'B', 0), 'A', 'B')).toBe(false);
    const zero = adjustRelation(createGame([makeCountry({ id: 'X', troops: 0, spending: { health: 0.06, education: 0.05, infrastructure: 0.04, military: 0 } }), makeCountry({ id: 'Y', troops: 0, spending: { health: 0.06, education: 0.05, infrastructure: 0.04, military: 0 } })], null, { X: ['Y'], Y: ['X'] }), 'X', 'Y', -30);
    expect(isAtWar(applyEvent(zero, 'border', 'X', 'Y', 0), 'X', 'Y')).toBe(false);
  });

  it('anlık olaylar da 30 gün haritada işaretlenir', () => {
    const g = applyEvent(pair(), 'border', 'A', 'B', 0);
    expect(g.recentEvents).toEqual([{ kind: 'border', countryId: 'A', day: 0 }]);
    expect(expireEvents({ ...g, day: 29 }).recentEvents).toHaveLength(1);
    expect(expireEvents({ ...g, day: 30 }).recentEvents).toHaveLength(0);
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
