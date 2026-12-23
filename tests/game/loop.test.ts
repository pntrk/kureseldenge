import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameLoop, runClock } from '../../src/game/loop';

const setup = () => {
  const days: number[] = [];
  const l = new GameLoop({ onDays: (d) => days.push(d), msPerDay: 1000 });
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

describe('GameLoop bekletme (olay pencereleri)', () => {
  it('bekletilirken gün geçmez, bırakılınca seçili hızdan sürer', () => {
    const { l, days } = setup();
    l.setSpeed(4);
    l.frame(0);
    l.hold('olay');
    expect(l.speed).toBe(4);
    expect(l.running).toBe(false);
    l.frame(5000);
    expect(days).toEqual([]);
    l.release('olay');
    expect(l.running).toBe(true);
    l.frame(20000);
    l.frame(20500);
    expect(days).toEqual([2]);
  });

  it('birden çok bekletmede sonuncusu bırakılana dek durur', () => {
    const { l } = setup();
    l.setSpeed(2);
    l.hold('a');
    l.hold('b');
    l.release('a');
    expect(l.running).toBe(false);
    l.release('b');
    expect(l.running).toBe(true);
  });

  it('oyuncu durdurmuşsa bekletme bitince de duruk kalır', () => {
    const { l } = setup();
    l.hold('a');
    l.release('a');
    expect(l.running).toBe(false);
  });
});

describe('oyun saati', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const start = (speed: 0 | 1 | 4) => {
    vi.useFakeTimers();
    const page = { hidden: false };
    const requestFrame = vi.fn();
    vi.stubGlobal('document', page);
    vi.stubGlobal('requestAnimationFrame', requestFrame);
    let days = 0;
    const loop = new GameLoop({ onDays: (n) => (days += n), msPerDay: 1000 });
    loop.setSpeed(speed);
    return { page, requestFrame, stop: runClock(loop), days: () => days };
  };

  it('günleri seçilen hızda ilerletir ama ekranın yeniden çizilmesini istemez', () => {
    const { days, requestFrame } = start(4);
    vi.advanceTimersByTime(5050);
    expect(days()).toBe(20);
    expect(requestFrame).not.toHaveBeenCalled(); // boşta her kare istemek sayfayı sürekli birleştiriyordu
  });

  it('sekme gizliyken ve durdurulunca gün geçmez', () => {
    const { page, stop, days } = start(1);
    vi.advanceTimersByTime(2050);
    expect(days()).toBe(2);
    page.hidden = true;
    vi.advanceTimersByTime(5000);
    expect(days()).toBe(2);
    page.hidden = false;
    stop();
    vi.advanceTimersByTime(5000);
    expect(days()).toBe(2);
  });
});
