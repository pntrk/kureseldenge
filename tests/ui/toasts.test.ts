// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createToastHost } from '../../src/ui/toasts';

describe('bildirim kartları', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('ekran okuyucuya kibarca duyurulur; en fazla 4 kart, en eskisi düşer', () => {
    const host = createToastHost();
    expect(host.el.getAttribute('aria-live')).toBe('polite');
    for (let i = 1; i <= 6; i++) host.push({ tone: 'info', title: `Başlık ${i}`, text: `Metin ${i}` });
    const cards = host.el.querySelectorAll('.toast');
    expect(cards).toHaveLength(4);
    expect(host.el.textContent).not.toContain('Başlık 2');
    expect(host.el.textContent).toContain('Başlık 6');
  });

  it('6 saniyede kendiliğinden kapanır', () => {
    const host = createToastHost();
    host.push({ tone: 'good', title: 'Anlaşma imzalandı', text: 'Bulgaristan' });
    vi.advanceTimersByTime(5900);
    expect(host.el.querySelectorAll('.toast')).toHaveLength(1);
    vi.advanceTimersByTime(1000);
    expect(host.el.querySelectorAll('.toast')).toHaveLength(0);
  });

  it('pencere açıkken süre işlemez, kapanınca yeniden başlar', () => {
    const host = createToastHost();
    host.push({ tone: 'info', title: 'Önce', text: '' });
    host.wait(true);
    host.push({ tone: 'info', title: 'Sonra', text: '' });
    vi.advanceTimersByTime(60_000);
    expect(host.el.querySelectorAll('.toast')).toHaveLength(2);
    host.wait(false);
    vi.advanceTimersByTime(5000);
    host.wait(false); // her çizimde yinelenir: süre baştan başlamaz
    vi.advanceTimersByTime(1500);
    expect(host.el.querySelectorAll('.toast')).toHaveLength(0);
  });

  it('istenirse daha uzun kalır', () => {
    const host = createToastHost();
    host.push({ tone: 'info', title: 'Rapor', text: '', durationMs: 12_000 });
    vi.advanceTimersByTime(11_000);
    expect(host.el.querySelectorAll('.toast')).toHaveLength(1);
    vi.advanceTimersByTime(2000);
    expect(host.el.querySelectorAll('.toast')).toHaveLength(0);
  });

  it('tıklanınca eylemi çağırır ve kapanır; temizle hepsini kaldırır', () => {
    const host = createToastHost();
    let clicked = 0;
    host.push({ tone: 'alert', title: 'Savaş başladı', text: 'Yunanistan', onClick: () => clicked++ });
    host.push({ tone: 'info', title: 'İkinci', text: 'Metin' });
    (host.el.querySelector('.toast') as HTMLElement).click();
    expect(clicked).toBe(1);
    expect(host.el.querySelectorAll('.toast')).toHaveLength(1);
    host.clear();
    expect(host.el.querySelectorAll('.toast')).toHaveLength(0);
  });
});
