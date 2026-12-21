import { describe, expect, it } from 'vitest';
import { aiOption, resolveDecision, rollEvents } from '../../../src/sim/events/engine';
import { EVENTS } from '../../../src/sim/events/catalog';
import { adjustRelation } from '../../../src/sim/diplomacy/relations';
import { advanceDays, createGame, tick } from '../../../src/sim/game';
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

  it('karar aralığı dolmadan gelen karar olayı oyuncu adına uygulanmaz, atlanır', () => {
    let s = world(5);
    const optionLabels = (Object.values(EVENTS) as { label: string; options: unknown[] }[]).filter((e) => e.options.length > 0).map((e) => e.label);
    for (let d = 0; d < 3000; d++) s = rollEvents({ ...s, day: d, lastDecisionDay: d - 1 });
    expect(s.pendingDecision).toBeNull();
    const playerLines = s.log.filter((e) => e.countryId === 'C00').map((e) => e.text);
    expect(playerLines.some((t) => optionLabels.some((l) => t.startsWith(`${l} (`)))).toBe(false);
  });

  it('yapay zekâ sınır olayında yalnızca güçlü ve dargınsa sert karşılık verir', () => {
    const g = createGame([makeCountry({ id: 'A', troops: 600_000 }), makeCountry({ id: 'B', troops: 300_000 })], null, { A: ['B'], B: ['A'] });
    expect(aiOption(g, 'border', 'A', 'B')).toBe(1); // ilişki 0: özür
    expect(aiOption(adjustRelation(g, 'A', 'B', -20), 'border', 'A', 'B')).toBe(0); // güçlü ve dargın: sert
    expect(aiOption(adjustRelation(g, 'A', 'B', -20), 'border', 'B', 'A')).toBe(1); // zayıf: özür
    expect(aiOption(g, 'crisis', 'A', null)).toBe(0);
  });

  it('advanceDays karar çıkınca durur (pencere açıkken zaman akmaz)', () => {
    let s = world(11);
    s = advanceDays(s, 3000);
    expect(s.pendingDecision).not.toBeNull();
    expect(s.day).toBe(s.pendingDecision!.day);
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

  it('zincir olayı günü gelince uygulanır, günlüğe yazılır; ilhak edilen ülkeninki düşer', () => {
    const g = { ...world(3), day: 50, scheduledEvents: [
      { kind: 'scandalGrows' as const, countryId: 'C00', otherId: null, day: 51, chance: 1 },
      { kind: 'strikeWave' as const, countryId: 'C05', otherId: null, day: 51, chance: 1 },
      { kind: 'unrestReturns' as const, countryId: 'C00', otherId: null, day: 90, chance: 1 },
    ] };
    const { C05: _gone, ...rest } = g.countries;
    const n = rollEvents({ ...g, day: 51, countries: rest } as GameState);
    expect(n.countries.C00.support).toBeCloseTo(g.countries.C00.support - 12);
    expect(n.log.some((l) => l.text.includes(EVENTS.scandalGrows.label))).toBe(true);
    expect(n.scheduledEvents).toEqual([g.scheduledEvents[2]]);
  });

  it('şanslı zincir (%50) tohuma göre bazen gelir bazen gelmez', () => {
    const results = new Set<boolean>();
    for (let seed = 1; seed <= 12; seed++) {
      const g = { ...world(seed), day: 51, scheduledEvents: [{ kind: 'scandalGrows' as const, countryId: 'C00', otherId: null, day: 51, chance: 0.5 }] };
      results.add(rollEvents(g).countries.C00.support < g.countries.C00.support);
    }
    expect(results).toEqual(new Set([true, false]));
  });

  it('zincir olayı karar beklerken bekler, sonra uygulanır', () => {
    const g = { ...world(3), day: 51, pendingDecision: { kind: 'crisis' as const, countryId: 'C00', otherId: null, day: 51 }, scheduledEvents: [{ kind: 'scandalGrows' as const, countryId: 'C00', otherId: null, day: 51, chance: 1 }] };
    expect(rollEvents(g).scheduledEvents).toHaveLength(1);
    const resolved = resolveDecision(g, 0);
    expect(rollEvents(resolved).scheduledEvents).toHaveLength(0);
  });

  it('oyuncu yeni bir olayda seçenekleri görür ve seçimi etkileri uygular', () => {
    const g = { ...world(3), day: 100, pendingDecision: { kind: 'factoryStrike' as const, countryId: 'C00', otherId: null, day: 100 } };
    const n = resolveDecision(g, 1); // bastır: destek −6, istikrar −3, grev dalgası zinciri
    expect(n.countries.C00.support).toBeCloseTo(g.countries.C00.support - 6);
    expect(n.scheduledEvents).toContainEqual(expect.objectContaining({ kind: 'strikeWave', countryId: 'C00', day: 160 }));
  });
});
