import { describe, expect, it } from 'vitest';
import { resolveDecision, rollEvents } from '../../../src/sim/events/engine';
import { createGame, tick } from '../../../src/sim/game';
import { annex } from '../../../src/sim/military/combat';
import type { GameState } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';

const ids = Array.from({ length: 20 }, (_, i) => `C${String(i).padStart(2, '0')}`);
const world = (seed: number, player: string | null = 'C00') =>
  createGame(ids.map((id) => makeCountry({ id })), player, Object.fromEntries(ids.map((id, i) => [id, [ids[(i + 1) % 20], ids[(i + 19) % 20]]])), {}, {}, seed);

const run = (g: GameState, days: number) => {
  let s = g;
  for (let d = 0; d < days; d++) {
    s = tick(s);
    if (s.pendingDecision) s = resolveDecision(s, 0);
  }
  return s;
};

describe('olay motoru', () => {
  it('aynı tohum aynı olaylar, farklı tohum farklı', () => {
    const a = run(world(7), 365);
    const b = run(world(7), 365);
    const c = run(world(8), 365);
    expect(b.activeEvents).toEqual(a.activeEvents);
    expect(b.log).toEqual(a.log);
    expect(c.activeEvents).not.toEqual(a.activeEvents);
  });

  it('dünyada 3 yılda 60–160 olay', () => {
    let s = world(3, null);
    let count = 0;
    for (let d = 0; d < 1095; d++) {
      const before = s.rng;
      const next = rollEvents({ ...s, day: d });
      if (next !== s && (next.activeEvents.length !== s.activeEvents.length || next.countries !== s.countries)) count++;
      s = { ...next, rng: next.rng === before ? before : next.rng };
    }
    expect(count).toBeGreaterThanOrEqual(60);
    expect(count).toBeLessThanOrEqual(160);
  });

  it('oyuncuya karar sorulur; beklerken yeni olay atılmaz; geçersiz seçenek yok sayılır', () => {
    let s = world(11);
    let d = 0;
    while (!s.pendingDecision && d < 3000) s = rollEvents({ ...s, day: d++ });
    expect(s.pendingDecision?.countryId).toBe('C00');
    expect(rollEvents({ ...s, day: s.day + 1 })).toEqual({ ...s, day: s.day + 1 });
    expect(resolveDecision(s, 9)).toBe(s);
    const r = resolveDecision(s, 1);
    expect(r.pendingDecision).toBeNull();
    expect(r.lastDecisionDay).toBe(s.day);
  });

  it('iki karar arasında en az 30 gün', () => {
    let s = world(5);
    const days: number[] = [];
    for (let d = 0; d < 3000; d++) {
      s = rollEvents({ ...s, day: d });
      if (s.pendingDecision) {
        days.push(d);
        s = resolveDecision(s, 0);
      }
    }
    expect(days.length).toBeGreaterThan(3);
    for (let i = 1; i < days.length; i++) expect(days[i] - days[i - 1]).toBeGreaterThanOrEqual(30);
  });

  it('karar bekleyen oyuncu ilhak edilince karar temizlenir; yapay zekâ karar beklemez', () => {
    let s = world(11);
    let d = 0;
    while (!s.pendingDecision && d < 3000) s = rollEvents({ ...s, day: d++ });
    expect(annex(s, 'C01', 'C00').pendingDecision).toBeNull();
    let ai = world(11, null);
    for (let i = 0; i < 1000; i++) ai = rollEvents({ ...ai, day: i });
    expect(ai.pendingDecision).toBeNull();
  });
});
