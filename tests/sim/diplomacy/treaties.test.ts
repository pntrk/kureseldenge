import { describe, expect, it } from 'vitest';
import { adjustRelation, getRelation, hasTreaty, isSanctioning } from '../../../src/sim/diplomacy/relations';
import { cancelTreaty, imposeSanction, liftSanction, proposeTreaty, sendAid } from '../../../src/sim/diplomacy/treaties';
import { createGame } from '../../../src/sim/game';
import { makeCountry } from '../../helpers';

const world = () => createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B', name: 'Bölge' }), makeCountry({ id: 'C' })], 'A');

describe('teklifler', () => {
  it('ilişki eşiğin üstündeyse ticaret kabul edilir, anlaşma eklenir ve ilişki +10', () => {
    const { state, result } = proposeTreaty(world(), 'A', 'B', 'trade');
    expect(result.accepted).toBe(true);
    expect(hasTreaty(state, 'B', 'A', 'trade')).toBe(true);
    expect(getRelation(state, 'A', 'B')).toBe(10);
    expect(state.log.at(-1)?.text).toContain('ticaret anlaşması');
  });

  it('ittifak eşiğin altında reddedilir, nedenler puanı açıklar, ilişki −2', () => {
    const { state, result } = proposeTreaty(world(), 'A', 'B', 'alliance');
    expect(result.accepted).toBe(false);
    expect(result.threshold).toBe(40);
    expect(result.reasons.reduce((s, r) => s + r.amount, 0)).toBe(result.score);
    expect(getRelation(state, 'A', 'B')).toBe(-2);
  });

  it('geçersiz teklifler durumu değiştirmez ve nedenini söyler', () => {
    const g = proposeTreaty(world(), 'A', 'B', 'trade').state;
    for (const [to, label] of [
      ['A', 'Kendine teklif yapılamaz'],
      ['XXX', 'Bilinmeyen ülke'],
      ['B', 'Bu anlaşma zaten var'],
    ] as const) {
      const { state, result } = proposeTreaty(g, 'A', to, 'trade');
      expect(state).toBe(g);
      expect(result.accepted).toBe(false);
      expect(result.reasons.map((r) => r.label)).toEqual([label]);
    }
  });

  it('yaptırım ticaret anlaşmasını düşürür ve sonraki ticaret teklifi reddedilir', () => {
    let g = proposeTreaty(world(), 'A', 'B', 'trade').state;
    g = imposeSanction(g, 'B', 'A');
    expect(hasTreaty(g, 'A', 'B', 'trade')).toBe(false);
    expect(isSanctioning(g, 'B', 'A')).toBe(true);
    const { result } = proposeTreaty(g, 'A', 'B', 'trade');
    expect(result.accepted).toBe(false);
    expect(result.reasons.map((r) => r.label)).toContain('Sana yaptırım uyguluyor');
  });

  it('ilişki 100 olsa da yaptırım varken ticaret ve ittifak reddedilir', () => {
    for (const [by, target] of [['A', 'B'], ['B', 'A']] as const) {
      let g = imposeSanction(world(), by, target);
      g = adjustRelation(g, 'A', 'B', 500);
      for (const type of ['trade', 'alliance'] as const) {
        const { state, result } = proposeTreaty(g, 'A', 'B', type);
        expect(result.accepted).toBe(false);
        expect(result.reasons.map((r) => r.label)).toContain('Yaptırım varken anlaşma yapılamaz');
        expect(hasTreaty(state, 'A', 'B', type)).toBe(false);
      }
    }
  });

  it('yaptırım oyuncunun anlaşmasını düşürünce günlüğe yazılır', () => {
    const g = imposeSanction(proposeTreaty(world(), 'A', 'B', 'trade').state, 'B', 'A');
    expect(g.log.map((e) => e.text)).toContain('Bölge ile ticaret anlaşması yaptırım nedeniyle sona erdi');
  });

  it('10 ticaret ortağı olan ülke yeni ticaret anlaşmasını reddeder (iki taraf için de)', () => {
    const ids = Array.from({ length: 12 }, (_, i) => `P${String(i).padStart(2, '0')}`);
    let g = createGame([makeCountry({ id: 'HUB', name: 'HUB' }), ...ids.map((id) => makeCountry({ id }))], null);
    for (const id of ids.slice(0, 10)) g = proposeTreaty(g, id, 'HUB', 'trade').state;
    for (const [from, to] of [['P10', 'HUB'], ['HUB', 'P10']] as const) {
      const { state, result } = proposeTreaty(g, from, to, 'trade');
      expect(result.accepted).toBe(false);
      expect(result.reasons.map((r) => r.label).some((l) => l.startsWith('Ticaret ortağı sınırı: HUB'))).toBe(true);
      expect(state).toBe(g); // yapısal engel: ilişki cezası yok
    }
  });

  it('aynı yaptırım iki kez eklenmez; kaldırılınca ilişki +10', () => {
    const once = imposeSanction(world(), 'A', 'B');
    expect(imposeSanction(once, 'A', 'B')).toBe(once);
    expect(getRelation(liftSanction(once, 'A', 'B'), 'A', 'B')).toBe(-20);
  });

  it('anlaşma iptali ilişkiyi −20 düşürür, olmayan anlaşmada değişiklik yok', () => {
    const g = proposeTreaty(world(), 'A', 'B', 'trade').state;
    expect(getRelation(cancelTreaty(g, 'A', 'B', 'trade'), 'A', 'B')).toBe(-10);
    expect(cancelTreaty(g, 'A', 'C', 'trade')).toBe(g);
  });

  it('yardım hazineyle sınırlıdır, geçersiz miktar durumu değiştirmez', () => {
    const g = createGame([makeCountry({ id: 'A', treasury: 1e9 }), makeCountry({ id: 'B', gdp: 1e12 })], 'A');
    const n = sendAid(g, 'A', 'B', 5e9);
    expect(n.countries.A.treasury).toBe(0);
    expect(n.countries.B.treasury).toBe(g.countries.B.treasury + 1e9);
    expect(getRelation(n, 'A', 'B')).toBeCloseTo(1);
    for (const bad of [0, -5, NaN, Infinity]) expect(sendAid(g, 'A', 'B', bad)).toBe(g);
  });

  it('büyük yardımın ilişki etkisi 30 ile sınırlı', () => {
    const g = createGame([makeCountry({ id: 'A', treasury: 1e12 }), makeCountry({ id: 'B', gdp: 1e10 })], 'A');
    expect(getRelation(sendAid(g, 'A', 'B', 1e12), 'A', 'B')).toBe(30);
  });

  it('kendine veya bilinmeyen ülkeye yaptırım ve yardım durumu değiştirmez', () => {
    const g = world();
    expect(imposeSanction(g, 'A', 'A')).toBe(g);
    expect(imposeSanction(g, 'A', 'XXX')).toBe(g);
    expect(sendAid(g, 'A', 'A', 100)).toBe(g);
    expect(sendAid(g, 'A', 'XXX', 100)).toBe(g);
  });
});
