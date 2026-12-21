import { describe, expect, it } from 'vitest';
import { getRelation } from '../../../src/sim/diplomacy/relations';
import { EVENTS, eventWeight } from '../../../src/sim/events/catalog';
import { applyEffects } from '../../../src/sim/events/effects';
import { applyEvent } from '../../../src/sim/events/apply';
import { createGame } from '../../../src/sim/game';
import type { Country, EventKind, GameState } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';

const base = (over: Partial<Country> = {}, extra: Partial<GameState> = {}): GameState => ({
  ...createGame(
    [
      makeCountry({ id: 'A', regime: 'democracy', nextElection: 1000, ...over }),
      makeCountry({ id: 'O1', exports: ['oil'] }),
      makeCountry({ id: 'O2', exports: ['oil'] }),
      makeCountry({ id: 'D1', regime: 'democracy' }),
      makeCountry({ id: 'H1', regime: 'hybrid' }),
    ],
    'A',
    { A: ['O1', 'D1'], O1: ['A'], D1: ['A'] },
  ),
  day: 100,
  ...extra,
});
const fx = (g: GameState, effects: Parameters<typeof applyEffects>[4], id = 'A', other: string | null = null) => applyEffects(g, 'scandal', id, other, effects);

describe('olay etkileri', () => {
  it('anlık etkiler: GSYİH, istikrar, destek, işsizlik, vergi', () => {
    const g = base({ gdp: 1e12, stability: 60, support: 50, unemployment: 8, taxRate: 0.01 });
    const a = fx(g, [
      { type: 'gdp', pct: -0.005 },
      { type: 'stability', amount: -3 },
      { type: 'support', amount: 6 },
      { type: 'unemployment', amount: 1 },
      { type: 'taxCut', points: 2 },
    ]).countries.A;
    expect(a.gdp).toBeCloseTo(1e12 * 0.995);
    expect(a.stability).toBe(57);
    expect(a.support).toBe(56);
    expect(a.unemployment).toBe(9);
    expect(a.taxRate).toBe(0);
  });

  it('hazine yetmezse borçla öder; borç etkisi doğrudan eklenir', () => {
    const g = base({ gdp: 1e12, treasury: 4e9, debt: 0 });
    const a = fx(g, [{ type: 'treasury', gdpShare: 0.01 }]).countries.A;
    expect(a.treasury).toBe(0);
    expect(a.debt).toBeCloseTo(6e9);
    expect(fx(g, [{ type: 'debt', gdpShare: 0.02 }]).countries.A.debt).toBeCloseTo(2e10);
  });

  it('süreli büyüme activeEvents kaydı açar', () => {
    const n = fx(base(), [{ type: 'growth', rate: 0.01, days: 180 }]);
    expect(n.activeEvents).toContainEqual(expect.objectContaining({ kind: 'scandal', countryId: 'A', start: 100, end: 280, growth: 0.01 }));
  });

  it('ilişki: karşı ülke, diğer petrolcüler, demokrasiler (yalnızca ülke demokrasiyse)', () => {
    const g = base();
    expect(getRelation(fx(g, [{ type: 'relation', target: 'other', amount: 20 }], 'A', 'O1'), 'A', 'O1')).toBe(20);
    const oil = fx(g, [{ type: 'relation', target: 'oilExporters', amount: -10 }], 'O1');
    expect(getRelation(oil, 'O1', 'O2')).toBe(-10);
    expect(getRelation(oil, 'O1', 'A')).toBe(0);
    const dem = fx(g, [{ type: 'relation', target: 'democracies', amount: -5 }]);
    expect(getRelation(dem, 'A', 'D1')).toBe(-5);
    expect(getRelation(dem, 'A', 'H1')).toBe(0);
    const hyb = fx(g, [{ type: 'relation', target: 'democracies', amount: -5 }], 'H1');
    expect(getRelation(hyb, 'H1', 'D1')).toBe(0);
  });

  it('enerji şoku durumdaki şoku değiştirir', () => {
    expect(fx(base({}, { energyShock: 0.1 } as Partial<GameState>), [{ type: 'energyShock', amount: 0.25 }]).energyShock).toBeCloseTo(0.35);
  });

  it('zincir: gün sonra ya da seçimden 30 gün sonra; seçim yoksa eklenmez', () => {
    const g = base();
    expect(fx(g, [{ type: 'chain', kind: 'scandalGrows', delay: 120, chance: 0.5 }]).scheduledEvents).toEqual([{ kind: 'scandalGrows', countryId: 'A', otherId: null, day: 220, chance: 0.5 }]);
    expect(fx(g, [{ type: 'chain', kind: 'billsArrive', delay: 'afterElection' }]).scheduledEvents[0]).toMatchObject({ day: 1030, chance: 1 });
    expect(fx(base({ regime: 'authoritarian' }), [{ type: 'chain', kind: 'billsArrive', delay: 'afterElection' }]).scheduledEvents).toEqual([]);
  });

  it('oyuncuyu ilgilendiren olay günlüğe etki özetiyle yazılır', () => {
    const n = applyEvent(base({ support: 50 }), 'nationalPride', 'A', null, 0);
    expect(n.countries.A.support).toBe(56);
    expect(n.log.at(-1)!.text).toContain(EVENTS.nationalPride.label);
    expect(n.log.at(-1)!.text).toContain('destek +6');
  });
});

describe('yeni olayların uygunluğu', () => {
  const eligible = (kind: EventKind, g: GameState, id = 'A') => EVENTS[kind].eligible(g, id);

  it('kaynağa bağlı olaylar', () => {
    expect(eligible('opecCut', base(), 'O1')).toBe(true);
    expect(eligible('opecCut', base())).toBe(false);
    expect(eligible('energyCrisis', base({}, { energyPrice: 1.5 } as Partial<GameState>))).toBe(true);
    expect(eligible('energyCrisis', base({}, { energyPrice: 1.2 } as Partial<GameState>))).toBe(false);
    expect(eligible('energyCrisis', base({}, { energyPrice: 1.5 } as Partial<GameState>), 'O1')).toBe(false);
    expect(eligible('drought', base({ exports: ['agriculture'] }))).toBe(true);
    expect(eligible('drought', base({ exports: ['tech'] }))).toBe(false);
    expect(eligible('pipelineDeal', { ...base(), countries: { ...base().countries, O1: { ...base().countries.O1, exports: ['gas'] } } }, 'O1')).toBe(true);
  });

  it('siyasete bağlı olaylar', () => {
    expect(eligible('electionPromises', base({ nextElection: 250 }))).toBe(true); // seçime 150 gün
    expect(eligible('electionPromises', base({ nextElection: 130 }))).toBe(false); // 30 gün
    expect(eligible('electionPromises', base({ nextElection: 500 }))).toBe(false); // 400 gün
    expect(eligible('protests', base({ support: 35 }))).toBe(true);
    expect(eligible('protests', base({ support: 45 }))).toBe(false);
    expect(eligible('reformMovement', base({ regime: 'authoritarian' }))).toBe(true);
    expect(eligible('scandal', base({ regime: 'authoritarian' }))).toBe(false);
  });

  it('sınır olayı dünyada 8, oyuncuda 4 ağırlıklı (oyuncunun kararları çeşitli kalsın)', () => {
    expect(eventWeight('border', false)).toBe(8);
    expect(eventWeight('border', true)).toBe(4);
    expect(eventWeight('scandal', true)).toBe(1);
  });

  it('zincir olayları rastgele çekilmez', () => {
    for (const k of ['opecRetaliation', 'subsidyBill', 'strikeWave', 'scandalGrows', 'unrestReturns', 'billsArrive'] as EventKind[]) {
      expect(EVENTS[k].chainOnly).toBe(true);
    }
    expect(Object.values(EVENTS).filter((e) => !e.chainOnly)).toHaveLength(30);
  });
});
