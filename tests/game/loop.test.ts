import { describe, expect, it } from 'vitest';
import { GameLoop } from '../../src/game/loop';

const setup = () => {
  const days: number[] = [];
  const l = new GameLoop({ onDays: (d) => days.push(d) });
  return { l, days };
};

describe('GameLoop', () => {
  it('varsayılan hız duraklatılmış', () => {
    expect(setup().l.speed).toBe(0);
  });

  it('duraklatılmışken gün geçmez', () => {
    const { l, days } = setup();
    l.frame(0);
    l.frame(5000);
    expect(days).toEqual([]);
  });

  it('2x hızda 1 saniyede 2 gün', () => {
    const { l, days } = setup();
    l.setSpeed(2);
    l.frame(0);
    l.frame(1000);
    expect(days).toEqual([2]);
  });

  it('kesirli birikim kaybolmaz', () => {
    const { l, days } = setup();
    l.setSpeed(1);
    l.frame(0);
    l.frame(600);
    l.frame(1200);
    expect(days).toEqual([1]);
  });

  it('dev zaman farkında kare başına en fazla 10 gün, fazlası atılır', () => {
    const { l, days } = setup();
    l.setSpeed(4);
    l.frame(0);
    l.frame(60000);
    l.frame(60016);
    expect(days).toEqual([10]);
  });

  it('duraklatmadan çıkınca biriken süre patlamaz', () => {
    const { l, days } = setup();
    l.setSpeed(1);
    l.frame(0);
    l.setSpeed(0);
    l.frame(30000);
    l.setSpeed(1);
    l.frame(30500);
    l.frame(31000);
    expect(days).toEqual([]);
    l.frame(31500);
    expect(days).toEqual([1]);
  });
});
