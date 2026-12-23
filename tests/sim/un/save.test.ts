import { describe, expect, it, vi } from 'vitest';
import { loadSave, saveGame } from '../../../src/game/storage';
import type { GameState } from '../../../src/sim/types';
import { openDraft } from '../../../src/sim/un/agenda';
import { createUn, unOf } from '../../../src/sim/un/council';
import { realStart } from '../../realStart';

const start = realStart('TUR');
const memory = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) });
const load = (s: unknown): GameState => {
  saveGame('slot-1', s as GameState, []);
  return loadSave('slot-1')!.state;
};

describe('Konsey kaydı', () => {
  it('sağlam kayıt olduğu gibi döner', () => {
    const s = openDraft({ ...start, un: { ...createUn(), candidate: true, calls: { 'RUS|UKR': 90 }, raised: { x: 3 } } }, 'SOM', 'condemn', 'RUS', 'UKR');
    expect(load(s).un).toEqual(s.un);
  });

  it('eski kayıtta Konsey kurulur ve görev süreleri bugünden sonra biter', () => {
    const { un: _, ...old } = { ...start, day: 1900 };
    const un = unOf(load(old));
    expect(Object.keys(un.elected)).toHaveLength(10);
    for (const until of Object.values(un.elected)) {
      expect(until).toBeGreaterThan(1900);
      expect(until % 365).toBe(0);
    }
    expect(un.nextDay).toBeGreaterThan(1900);
  });

  it('bozuk alanlar ayıklanır', () => {
    const un = unOf(load({ ...start, un: { elected: { DZA: 'x', YOK: 400, GRC: 730 }, draft: { kind: 'savaş', target: 'RUS' }, past: [null, { kind: 'condemn' }], nextDay: 'q', raised: [], calls: { 'RUS|UKR': null }, candidate: 1 } }));
    expect(un.draft).toBeNull();
    expect(un.past).toEqual([]);
    expect(un.elected).toEqual({ GRC: 730 });
    expect(un.calls).toEqual({});
    expect(Number.isFinite(un.nextDay)).toBe(true);
    expect(unOf(load({ ...start, un: { ...createUn(), draft: { kind: 'condemn', target: 'YOK', victim: null, by: 'SOM', day: 0, voteDay: 21, lobbied: {} } } })).draft).toBeNull();
  });
});
