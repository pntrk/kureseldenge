import { describe, expect, it } from 'vitest';
import { resourceGrowth, stepEnergy } from '../../../src/sim/energy';
import { detourNeed, tradeGrowth } from '../../../src/sim/trade/effects';
import { needCut, stepTrade } from '../../../src/sim/trade/flow';
import { GOOD_IDS } from '../../../src/sim/trade/goods';
import type { GameState, StraitId } from '../../../src/sim/types';
import { realWorld } from '../../realWorld';
import { close } from './world';

/** Tasarımın kabul senaryoları: tek geçit bir yıl tam kapalı, dünyanın kalanı durağan. */
const world: GameState = { ...realWorld(), playerId: null };

/** `days` gün ilerletir; izlenen ülkelerin ticaret ve enerji fiyatından doğan yıllık büyüme puanını toplar. */
function run(strait: StraitId, by: string, days: number, watched: readonly string[]) {
  let s = close(world, strait, by);
  const points = Object.fromEntries(watched.map((id) => [id, 0]));
  for (let i = 0; i < days; i++) {
    s = stepEnergy(stepTrade({ ...s, day: s.day + 1 }));
    for (const id of watched) {
      const price = resourceGrowth(s, id).filter((r) => r.label === 'Enerji fiyatı');
      for (const r of [...tradeGrowth(s, id), ...price]) points[id] += (r.amount * 100) / 365;
    }
  }
  return { state: s, points };
}

describe('bir yıl kapalı geçit', () => {
  it('Hürmüz: enerji fiyatı 1,4\'ü aşar; Asya\'nın alıcıları 0,5–2 puan, Körfez\'in satıcıları daha çok kaybeder', () => {
    const buyers = ['JPN', 'KOR', 'IND'];
    const sellers = ['IRQ', 'QAT', 'KWT'];
    const { state, points } = run('hormuz', 'IRN', 365, [...buyers, ...sellers]);
    expect(state.energyPrice).toBeGreaterThan(1.4);
    for (const id of buyers) {
      expect(points[id], id).toBeLessThan(-0.5);
      expect(points[id], id).toBeGreaterThan(-2);
    }
    const worstBuyer = Math.min(...buyers.map((id) => points[id]));
    for (const id of sellers) expect(points[id], id).toBeLessThan(worstBuyer);
  });

  it('Süveyş: hiçbir ülkede arz kesilmez, taşıma bedeli görünür', () => {
    const { state } = run('suez', 'EGY', 365, []);
    const cut = Object.keys(state.countries).filter((id) => GOOD_IDS.some((good) => needCut(state, id, good) > 0));
    expect(cut).toEqual([]);
    expect(Object.keys(state.countries).filter((id) => detourNeed(state, id) > 0.05).length).toBeGreaterThanOrEqual(100);
  });

  it('Boğazlar: Bulgaristan ve Moldova enerji açığı verir', () => {
    const { state } = run('bosphorus', 'TUR', 30, []);
    for (const id of ['BGR', 'MDA']) expect(needCut(state, id, 'energy'), id).toBeGreaterThan(0.2);
  });
});
