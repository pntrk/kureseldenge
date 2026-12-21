import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/game';
import { nextRandom, pick } from '../../src/sim/rng';
import { makeCountry } from '../helpers';

describe('tohumlu rastgelelik', () => {
  it('aynı girdiye aynı çıktı, [0,1) aralığı ve dengeli ortalama', () => {
    expect(nextRandom(42)).toEqual(nextRandom(42));
    let rng = 7;
    let sum = 0;
    for (let i = 0; i < 10_000; i++) {
      const r = nextRandom(rng);
      expect(r.value).toBeGreaterThanOrEqual(0);
      expect(r.value).toBeLessThan(1);
      sum += r.value;
      rng = r.rng;
    }
    expect(sum / 10_000).toBeGreaterThan(0.45);
    expect(sum / 10_000).toBeLessThan(0.55);
  });

  it('pick deterministik', () => {
    expect(pick(5, ['a', 'b', 'c'])).toEqual(pick(5, ['a', 'b', 'c']));
  });

  it('yeni oyunda tohum ve boş olay durumu', () => {
    const g = createGame([makeCountry({ id: 'A' })], 'A', {}, {}, {}, 42);
    expect(g.rng).toBe(42);
    expect(g.activeEvents).toEqual([]);
    expect(g.pendingDecision).toBeNull();
  });
});
