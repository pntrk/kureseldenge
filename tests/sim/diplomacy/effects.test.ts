import { describe, expect, it } from 'vitest';
import { diplomaticGrowth, driftRelations } from '../../../src/sim/diplomacy/effects';
import { adjustRelation, getRelation } from '../../../src/sim/diplomacy/relations';
import { imposeSanction, proposeTreaty } from '../../../src/sim/diplomacy/treaties';
import { stepEconomy } from '../../../src/sim/economy';
import { createGame, tick } from '../../../src/sim/game';
import { makeCountry } from '../../helpers';

const pair = () => createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' })], 'A');

describe('diplomasinin etkileri', () => {
  it('ticaret bonusu ortakların dünya GSYİH payıyla orantılı, üst sınır %1,5', () => {
    let g = createGame(['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((id) => makeCountry({ id })), 'A');
    expect(diplomaticGrowth(g, 'A', 7e12)).toEqual([]);
    g = proposeTreaty(g, 'A', 'B', 'trade').state;
    expect(diplomaticGrowth(g, 'B', 7e12)[0].label).toBe('Ticaret anlaşmaları');
    expect(diplomaticGrowth(g, 'B', 7e12)[0].amount).toBeCloseTo(0.06 / 7); // ortak A: dünyanın 1/7'si
    for (const id of ['C', 'D', 'E', 'F', 'G']) g = proposeTreaty(g, 'A', id, 'trade').state;
    expect(diplomaticGrowth(g, 'A', 7e12)[0].amount).toBeCloseTo(0.015);
  });

  it('sanayi ülkesi ticaretten 1,5 kat kazanır (üst sınır da 1,5 kat)', () => {
    let g = createGame([makeCountry({ id: 'A', exports: ['industry'] }), makeCountry({ id: 'B' }), ...['C', 'D', 'E', 'F', 'G'].map((id) => makeCountry({ id }))], 'A');
    g = proposeTreaty(g, 'A', 'B', 'trade').state;
    expect(diplomaticGrowth(g, 'A', 7e12)[0].amount).toBeCloseTo((0.06 / 7) * 1.5);
    for (const id of ['C', 'D', 'E', 'F', 'G']) g = proposeTreaty(g, 'A', id, 'trade').state;
    expect(diplomaticGrowth(g, 'A', 7e12)[0].amount).toBeCloseTo(0.0225);
  });

  it('enerji ithalatçısına petrolcü yaptırımı 1,5 kat acıtır', () => {
    const base = [makeCountry({ id: 'B' }), makeCountry({ id: 'C' })];
    const byOil = imposeSanction(createGame([makeCountry({ id: 'A', gdp: 5e12, exports: ['oil'] }), ...base], 'A'), 'A', 'B');
    const byOther = imposeSanction(createGame([makeCountry({ id: 'A', gdp: 5e12 }), ...base], 'A'), 'A', 'B');
    const loss = (g: typeof byOil) => diplomaticGrowth(g, 'B', 1e14).find((r) => r.label === 'Maruz kalınan yaptırımlar')!.amount;
    expect(loss(byOil)).toBeCloseTo(loss(byOther) * 1.5);
  });

  it('büyük ekonomiyle ticaret küçük ekonomiyle ticaretten değerlidir', () => {
    let g = createGame([makeCountry({ id: 'BIG', gdp: 5e12 }), makeCountry({ id: 'SML', gdp: 1e10 }), makeCountry({ id: 'X' }), makeCountry({ id: 'Y' })], null);
    g = proposeTreaty(proposeTreaty(g, 'X', 'BIG', 'trade').state, 'Y', 'SML', 'trade').state;
    expect(diplomaticGrowth(g, 'X', 7e12)[0].amount).toBeGreaterThan(diplomaticGrowth(g, 'Y', 7e12)[0].amount * 10);
  });

  it('yaptırım hedefin büyümesini düşürür, uygulayana küçük maliyet', () => {
    const g = imposeSanction(createGame([makeCountry({ id: 'A', gdp: 5e12 }), makeCountry({ id: 'B' })], 'A'), 'A', 'B');
    const target = diplomaticGrowth(g, 'B', 1e13).find((r) => r.label === 'Maruz kalınan yaptırımlar')!;
    expect(target.amount).toBeCloseTo(-0.03);
    expect(diplomaticGrowth(g, 'A', 1e13)).toEqual([{ label: 'Uygulanan yaptırımlar', amount: -0.001 }]);
  });

  it('küçük ülkenin yaptırımı orantılı ve küçüktür', () => {
    const g = imposeSanction(createGame([makeCountry({ id: 'A', gdp: 1e11 }), makeCountry({ id: 'B' })], 'A'), 'A', 'B');
    const target = diplomaticGrowth(g, 'B', 1e13).find((r) => r.label === 'Maruz kalınan yaptırımlar')!;
    expect(target.amount).toBeCloseTo(-0.002); // −0.02 × 0.01 × 10
  });

  it('stepEconomy ek büyüme nedenlerini GSYİH değişimine katar ve toplam kuralı tutar', () => {
    const base = stepEconomy(makeCountry());
    const withTrade = stepEconomy(makeCountry(), [{ label: 'Ticaret anlaşmaları', amount: 0.01 }]);
    expect(withTrade.next.gdp).toBeGreaterThan(base.next.gdp);
    const ch = withTrade.changes.find((c) => c.stat === 'gdp')!;
    expect(ch.reasons.map((r) => r.label)).toContain('Ticaret anlaşmaları');
    expect(Math.abs(ch.reasons.reduce((s, r) => s + r.amount, 0) - ch.delta)).toBeLessThanOrEqual(1e-9 * Math.abs(ch.delta));
  });

  it('ilişkiler anlaşma hedefine yaklaşır, hedefsiz küçük kayıtlar silinir', () => {
    let g = proposeTreaty(pair(), 'A', 'B', 'trade').state;
    g = driftRelations(g);
    expect(getRelation(g, 'A', 'B')).toBeCloseTo(10.1);
    const h = adjustRelation(pair(), 'A', 'B', 0.005);
    expect(Object.keys(driftRelations(h).relations)).toEqual([]);
  });

  it('yaptırım hedefi ilişkiyi −40 yönüne çeker', () => {
    const g = driftRelations(imposeSanction(pair(), 'A', 'B')); // −30 → hedef −40
    expect(getRelation(g, 'A', 'B')).toBeCloseTo(-30.1);
  });

  it('tick ekonomiye diplomasiyi katar ve ilişkileri kaydırır', () => {
    const g = proposeTreaty(pair(), 'A', 'B', 'trade').state;
    const n = tick(g);
    expect(n.lastChanges.find((c) => c.stat === 'gdp')!.reasons.map((r) => r.label)).toContain('Ticaret anlaşmaları');
    expect(getRelation(n, 'A', 'B')).toBeGreaterThan(10);
  });
});

describe('tarihsel ilişkiler', () => {
  const withHistory = () => createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' })], 'A', { A: ['B'], B: ['A'] }, { 'A|B': -55 });

  it('kayıt yoksa ilişki tarihsel değerdir ve kayma onu değiştirmez', () => {
    const g = driftRelations(withHistory());
    expect(getRelation(g, 'A', 'B')).toBe(-55);
    expect(Object.keys(g.relations)).toEqual([]);
  });

  it('değişen ilişki tarihsel değere geri kayar', () => {
    const g = driftRelations(adjustRelation(withHistory(), 'A', 'B', 20)); // −35, hedef −55
    expect(getRelation(g, 'A', 'B')).toBeCloseTo(-35.2);
  });
});

describe('ilişki sınırları', () => {
  it('tarihsel +60 ve üç anlaşma ile ilişki 100 sınırını aşmaz', () => {
    let g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })], null, { A: ['B'], B: ['A'] }, { 'A|B': 60 });
    for (const type of ['trade', 'nonAggression', 'alliance'] as const) g = proposeTreaty(g, 'A', 'B', type).state;
    for (let i = 0; i < 400; i++) g = driftRelations(g);
    expect(getRelation(g, 'A', 'B')).toBeLessThanOrEqual(100);
    expect(getRelation(g, 'A', 'B')).toBeGreaterThan(99);
  });
});

describe('toplu kayma', () => {
  it('7 günlük tek kayma, 7 ayrı günlük kaymayla aynı sonucu verir', () => {
    const g = proposeTreaty(createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' })], 'A'), 'A', 'B', 'trade').state;
    let daily = g;
    for (let i = 0; i < 7; i++) daily = driftRelations(daily);
    expect(getRelation(driftRelations(g, 7), 'A', 'B')).toBeCloseTo(getRelation(daily, 'A', 'B'), 9);
  });
});
