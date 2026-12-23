import { describe, expect, it } from 'vitest';
import { adjustRelation, getRelation } from '../../src/sim/diplomacy/relations';
import { createGame, tick } from '../../src/sim/game';
import { declareWar } from '../../src/sim/military/war';
import { PRIORITIES } from '../../src/sim/priorities/catalog';
import { MAX_PRIORITIES, priorityProgress, restorePriorities, stepPriorities, SWAP_DAYS, swapBlock, swapPriority } from '../../src/sim/priorities/engine';
import type { GameState, Priority } from '../../src/sim/types';
import { makeCountry } from '../helpers';
import { realStart } from '../realStart';

const kinds = (s: GameState) => s.priorities!.active.map((p) => p.kind);
const only = (s: GameState, ...active: Priority[]): GameState => ({ ...s, priorities: { ...s.priorities!, active } });
const drop = (s: GameState, id: string): GameState => ({ ...s, countries: Object.fromEntries(Object.entries(s.countries).filter(([k]) => k !== id)) });

describe('ulusal önceliklerin seçimi', () => {
  it('ülkenin gerçek durumundan çıkar', () => {
    const ukr = realStart('UKR');
    expect(ukr.priorities!.active[0]).toMatchObject({ kind: 'endWar', target: 'RUS', from: 1, goal: 0 });
    expect(kinds(realStart('RUS'))).toContain('sanctions');
    expect(realStart('PAK').priorities!.active).toContainEqual(expect.objectContaining({ kind: 'mend', target: 'IND' }));
    expect(kinds(realStart('BRA'))).toContain('ally');
    expect(realStart('KOR').priorities!.active).toContainEqual(expect.objectContaining({ kind: 'reserve', good: 'energy' }));
    expect(kinds(realStart('SDN'))).toContain('stability');
    expect(kinds(realStart('PAK')).length).toBe(MAX_PRIORITIES);
  });

  it('aynı alandan en çok iki, hepsi seçildiği gün bitmemiş; aynı durum aynı seçim', () => {
    for (const id of ['TUR', 'USA', 'JPN', 'TON', 'NER', 'CHE', 'BRA', 'IRN']) {
      const s = realStart(id);
      const { active } = s.priorities!;
      expect(active.length, id).toBeGreaterThanOrEqual(2);
      const areas = active.map((p) => PRIORITIES[p.kind].area);
      for (const a of areas) expect(areas.filter((x) => x === a).length, id).toBeLessThanOrEqual(2);
      for (const p of active) expect(priorityProgress(s, p), `${id} ${p.kind}`).toBe(0);
      expect(realStart(id).priorities).toEqual(s.priorities);
    }
  });

  it('oyuncusuz ve tutumsuz dünyada kapalıdır', () => {
    expect(realStart(null).priorities).toBeUndefined();
    const plain = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' })], 'A');
    expect(plain.priorities).toBeUndefined();
    expect(stepPriorities(plain)).toBe(plain);
  });
});

describe('tamamlanma ve düşme', () => {
  const kor = realStart('KOR');
  const mend: Priority = { kind: 'mend', target: 'JPN', from: 0, goal: 25, since: 0 };

  it('hedefe varınca ödül bir kez verilir, yerine başkası gelir ve aynı konu iki yıl açılmaz', () => {
    let s = only(kor, mend);
    s = { ...s, countries: { ...s.countries, KOR: { ...s.countries.KOR, diplomaticCapital: 40 } } };
    const now = getRelation(s, 'KOR', 'JPN');
    const near = only(s, { ...mend, from: now - 20, goal: now });
    const next = stepPriorities(near);
    expect(next.countries.KOR.diplomaticCapital).toBe(40 + PRIORITIES.mend.reward.capital!);
    expect(next.priorities!.won[0]).toMatchObject({ kind: 'mend', target: 'JPN', day: 0 });
    expect(next.priorities!.total).toBe(1);
    expect(next.priorities!.active.some((p) => p.kind === 'mend' && p.target === 'JPN')).toBe(false);
    expect(next.priorities!.active.length).toBe(MAX_PRIORITIES);
    expect(stepPriorities(next).countries.KOR.diplomaticCapital).toBe(next.countries.KOR.diplomaticCapital);
    expect(next.log.at(-1)!.text).toContain('Öncelik tamamlandı');
  });

  it('ilerleme yolun payıdır; geri gidiş sıfırın altına inmez', () => {
    const now = getRelation(kor, 'KOR', 'JPN');
    expect(priorityProgress(kor, { ...mend, from: now - 10, goal: now + 10 })).toBeCloseTo(0.5);
    expect(priorityProgress(kor, { ...mend, from: now + 10, goal: now + 30 })).toBe(0);
  });

  it('hedef silinir ya da onunla savaş çıkarsa ödülsüz düşer', () => {
    const s = only(kor, mend);
    for (const gone of [drop(s, 'JPN'), declareWar({ ...s, truces: {}, treaties: {} }, 'JPN', 'KOR')]) {
      const next = stepPriorities(gone);
      expect(next.priorities!.active.some((p) => p.target === 'JPN' && p.kind === 'mend')).toBe(false);
      expect(next.priorities!.total).toBe(0);
      expect(next.countries.KOR.diplomaticCapital).toBe(gone.countries.KOR.diplomaticCapital);
    }
  });

  it('kendi açtığı savaşı bitirmek öncelik olmaz', () => {
    const s = declareWar({ ...realStart('USA'), truces: {} }, 'USA', 'CUB');
    expect(stepPriorities({ ...s, priorities: { ...s.priorities!, active: [] } }).priorities!.active.some((p) => p.kind === 'endWar')).toBe(false);
  });
});

describe('değiştirme ve kayıt', () => {
  const tur = realStart('TUR');

  it('bırakılanın yerine başka öncelik gelir; doksan gün yeniden değiştirilemez, bırakılan bir yıl gelmez', () => {
    const [old, { kind: other }] = tur.priorities!.active;
    expect(swapBlock(tur, old.kind)).toBeNull();
    const s = swapPriority(tur, old.kind);
    expect(s.priorities!.active).toHaveLength(tur.priorities!.active.length);
    expect(s.priorities!.active[0]).not.toEqual(old);
    expect(swapBlock(s, other)).toBe(`${SWAP_DAYS} gün sonra`);
    expect(swapPriority(s, other)).toBe(s);
    const later = { ...s, day: s.day + SWAP_DAYS };
    expect(swapBlock(later, other)).toBeNull();
    expect(swapPriority(later, other).priorities!.active.some((p) => p.kind === old.kind && p.target === old.target)).toBe(false);
    expect(swapPriority(tur, 'endWar')).toBe(tur);
  });

  it('kayıt geri yüklenir; bozuk alanlar ayıklanır', () => {
    expect(restorePriorities(JSON.parse(JSON.stringify(tur.priorities)), tur)).toEqual(tur.priorities);
    expect(restorePriorities(undefined, tur)).toBeUndefined();
    const bad = restorePriorities({ active: [{ kind: 'uzay', from: 0, goal: 1, since: 0 }, { kind: 'mend', target: 'YOK', from: 0, goal: 1, since: 0 }, null], closed: { a: 'x' }, won: 5, total: 'q' }, tur)!;
    expect(bad).toEqual({ active: [], closed: {}, won: [], total: 0 });
  });

  it('eski kayıtta ilk günde seçilir; oyun akarken rastgeleliğe dokunmaz', () => {
    const { priorities: _, ...old } = tur;
    const next = stepPriorities(old as GameState);
    expect(next.priorities!.active.length).toBeGreaterThanOrEqual(2);
    expect(next.rng).toBe(old.rng);
    let g = tur;
    for (let d = 0; d < 60; d++) g = tick(g);
    expect(g.priorities!.active.length).toBeGreaterThanOrEqual(2);
    expect(adjustRelation(g, 'TUR', 'GRC', 1).priorities).toBe(g.priorities);
  });
});
