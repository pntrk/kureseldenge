import { describe, expect, it } from 'vitest';
import { noticesBetween } from '../../src/game/notifications';
import { priorityViews, rewardText } from '../../src/game/priorities';
import { PRIORITIES, PRIORITY_KINDS } from '../../src/sim/priorities/catalog';
import { stepPriorities } from '../../src/sim/priorities/engine';
import type { GameState, Priority } from '../../src/sim/types';
import { realStart } from '../realStart';

const only = (s: GameState, ...active: Priority[]): GameState => ({ ...s, priorities: { ...s.priorities!, active } });

describe('öncelik görünümü', () => {
  it('ad, bayrak, nereden nereye, ödül ve doğru ekran', () => {
    const [war, army] = priorityViews(realStart('UKR'));
    expect(war).toMatchObject({ kind: 'endWar', name: 'Savaşı bitir', flag: 'RUS', progress: 0, now: 'Savaş sürüyor', goal: null, how: { kind: 'country', id: 'RUS' }, swap: null });
    expect(war.reward.map((c) => c.text)).toEqual(['+20', '+6']);
    expect(army).toMatchObject({ kind: 'army', now: '%28', goal: '%37', how: { kind: 'tab', tab: 'military' } });
    const usa = priorityViews(realStart('USA'));
    expect(usa.find((v) => v.kind === 'debt')).toMatchObject({ now: '%118', goal: '%100', how: { kind: 'tab', tab: 'economy' } });
    expect(usa.find((v) => v.kind === 'reserve')).toMatchObject({ now: '30 gün', goal: '60 gün', how: { kind: 'trade', tab: 'supply' } });
    expect(priorityViews(realStart(null))).toEqual([]);
  });

  it('her türün adı en çok dört kelime, sayılar yazıya dökülür', () => {
    const s = realStart('TUR');
    for (const kind of PRIORITY_KINDS) {
      expect(PRIORITIES[kind].name.split(' ').length).toBeLessThanOrEqual(4);
      const [v] = priorityViews(only(s, { kind, target: 'GRC', good: 'energy', from: 1, goal: 5, since: 0 }));
      expect(v.now, kind).not.toMatch(/NaN|undefined|Infinity/);
      expect(v.reward.length, kind).toBeGreaterThan(0);
    }
  });

  it('tamamlanınca ödülü ve yeni önceliği anlatan tek bildirim', () => {
    const kor = realStart('KOR');
    const now = kor.countries.KOR.stability;
    const prev = only(kor, { kind: 'stability', from: now - 12, goal: now, since: 0 });
    const next = stepPriorities({ ...prev, day: 1 });
    const [notice, ...rest] = noticesBetween(prev, next).filter((n) => n.id.startsWith('priority'));
    expect(rest).toEqual([]);
    expect(notice).toMatchObject({ tone: 'good', title: 'Öncelik tamamlandı: İstikrarı yükselt' });
    expect(notice.text).toContain(rewardText('stability'));
    expect(rewardText('stability')).toBe('+10 diplomatik sermaye, +4 halk desteği');
    const { priorities: _, ...old } = kor;
    expect(noticesBetween(old as GameState, stepPriorities(old as GameState)).filter((n) => n.id.startsWith('priority'))).toEqual([]);
  });
});
