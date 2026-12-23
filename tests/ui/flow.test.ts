// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Moment } from '../../src/game/moments';
import type { WheelItem } from '../../src/game/wheel';
import { createMomentStage } from '../../src/ui/moment';
import { createSkipPill } from '../../src/ui/skipPill';
import { createWheel, spokes } from '../../src/ui/wheel';

const item = (id: string, off = false): WheelItem => ({ id, icon: 'trade', label: id, note: off ? 'Savaştasınız' : '', off, tone: 'plain', goal: { kind: 'act', target: 'GRC', tile: 'trade' } });
const room = { left: 0, top: 0, right: 800, bottom: 600 };
const moment = (title: string): Moment => ({ icon: 'tech', kicker: 'Araştırma bitti', title, text: '' });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('çark', () => {
  it('düğmeler birbirine binmez', () => {
    for (const n of [4, 6, 7]) {
      const p = spokes(n);
      for (let i = 0; i < n; i++) expect(Math.hypot(p[i][0] - p[(i + 1) % n][0], p[i][1] - p[(i + 1) % n][1])).toBeGreaterThan(74);
    }
  });

  it('seçince bildirir ve kapanır; engelli iş de nedenini görmek için açılabilir', () => {
    const onPick = vi.fn();
    const w = createWheel({ onPick });
    document.body.append(w.el);
    w.open([400, 300], { id: 'GRC', name: 'Yunanistan' }, [item('a'), item('b', true)], room);
    const b = w.el.querySelectorAll<HTMLButtonElement>('.wheel-item')[1];
    expect(b.disabled).toBe(false);
    expect(b.textContent).toContain('Savaştasınız');
    b.click();
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
    expect(w.el.hidden).toBe(true);
    expect(w.close()).toBe(false);
  });

  it('kenarda basılınca içeride açılır, dışarı basınca kapanır', () => {
    const w = createWheel({ onPick: vi.fn() });
    document.body.append(w.el);
    w.open([2, 598], { id: 'GRC', name: 'Yunanistan' }, [item('a')], room);
    expect(parseInt(w.el.style.left)).toBeGreaterThan(100);
    expect(parseInt(w.el.style.top)).toBeLessThan(500);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(w.el.hidden).toBe(true);
  });
});

describe('kutlama sahnesi', () => {
  it('sahneler peş peşe oynar ve biter', () => {
    const s = createMomentStage({ onOpen: vi.fn() });
    s.push(moment('A'));
    s.push(moment('B'));
    expect(s.el.querySelectorAll('.moment')).toHaveLength(1);
    expect(s.el.textContent).toContain('A');
    vi.advanceTimersByTime(3700);
    expect(s.el.textContent).toContain('B');
    vi.advanceTimersByTime(3700);
    expect(s.el.childElementCount).toBe(0);
  });

  it('sıraya sığmayan an kaybolmaz: geri verilir', () => {
    const onDrop = vi.fn();
    const s = createMomentStage({ onOpen: vi.fn(), onDrop });
    s.wait(true);
    for (const t of ['A', 'B', 'C', 'D']) s.push(moment(t));
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(onDrop).toHaveBeenCalledWith(expect.objectContaining({ title: 'D' }));
  });

  it('pencere açıkken bekler, kapanınca baştan oynar', () => {
    const s = createMomentStage({ onOpen: vi.fn() });
    s.push(moment('A'));
    s.wait(true);
    expect(s.el.childElementCount).toBe(0);
    s.push(moment('B'));
    vi.advanceTimersByTime(9000);
    expect(s.el.childElementCount).toBe(0);
    s.wait(false);
    expect(s.el.textContent).toContain('A');
    s.wait(false);
    vi.advanceTimersByTime(3700);
    expect(s.el.textContent).toContain('B');
  });

  it('basınca ilgili yer açılır, sıradaki gelir', () => {
    const onOpen = vi.fn();
    const s = createMomentStage({ onOpen });
    s.push(moment('A'));
    s.push(moment('B'));
    s.el.querySelector<HTMLButtonElement>('.moment')!.click();
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ title: 'A' }));
    expect(s.el.textContent).toContain('B');
    s.clear();
    expect(s.el.childElementCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('sarma göstergesi', () => {
  it('sararken durdurur, durunca nedeni söyler ve ülkeyi açar', () => {
    const [onStop, onOpen] = [vi.fn(), vi.fn()];
    const p = createSkipPill({ onStop, onOpen });
    const button = p.el.querySelector('button')!;
    p.run(3, 40);
    expect(p.el.textContent).toContain('3 gün');
    button.click();
    expect(onStop).toHaveBeenCalled();
    p.done(12, { title: 'Yeni teklif', countryId: 'GRC' });
    expect(p.el.textContent).toContain('12 gün geçti');
    expect(p.el.textContent).toContain('Yeni teklif');
    button.click();
    expect(onOpen).toHaveBeenCalledWith('GRC');
    expect(p.el.hidden).toBe(true);
    p.done(60, null);
    expect(button.hidden).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(p.el.hidden).toBe(true);
  });
});
