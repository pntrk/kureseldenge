// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { LogEntry } from '../../src/sim/types';
import { classifyEntry } from '../../src/ui/logPanel';
import { createNewsStrip, shortNews } from '../../src/ui/newsStrip';

const entry = (day: number, text = `olay ${day}`): LogEntry => ({ day, countryId: 'TUR', text });
const setup = () => {
  const got: boolean[] = [];
  const panel = document.createElement('section');
  const strip = createNewsStrip({ panel, onToggle: (open) => got.push(open) });
  const button = strip.el.querySelector<HTMLButtonElement>('.news-bar')!;
  const items = () => [...strip.el.querySelectorAll<HTMLElement>('.news-item')];
  return { strip, got, panel, button, items };
};

describe('haber türü', () => {
  it.each(['İran sana deniz ablukası kurdu', 'Bulgaristan kıyılarını ablukaya aldın', 'Türk Boğazları geçidini herkese kapattın'])('%s → Savaş', (t) => expect(classifyEntry(t)).toBe('war'));
  it('"Enerji kesintisi: Katar, Hürmüz kapalı" ekonomi haberi kalır', () => expect(classifyEntry('Enerji kesintisi: Katar, Hürmüz kapalı')).toBe('economy'));
  it('imzalanan ortaklık diplomasi haberidir', () => expect(classifyEntry('Yunanistan ile Ar-Ge ortaklığı imzalandı')).toBe('diplomacy'));
});

describe('haber şeridi', () => {
  it('kısa metin kelime ortasında kesilmez, 36 harfi aşmaz', () => {
    const long = 'Kamerun, Orta Afrika Cumhuriyeti ülkesini ilhak etti';
    expect(shortNews(long)).toBe('Kamerun, Orta Afrika Cumhuriyeti…');
    expect(shortNews('kısa haber')).toBe('kısa haber');
    expect(shortNews('x'.repeat(60))).toHaveLength(36);
    expect(shortNews(long, 12)).toBe('Kamerun…');
  });

  it('en yeni üç haber, yeni haberde eski düğümler korunur; basınca günlük açılır, close kapatır', () => {
    const { strip, got, panel, button, items } = setup();
    const log = [1, 2, 3, 4].map((d) => entry(d));
    strip.update(log);
    expect(items().map((x) => x.title)).toEqual(['olay 4', 'olay 3', 'olay 2']);
    const before = items();
    strip.update([...log, entry(5)]);
    expect(items()[1]).toBe(before[0]);
    const box = panel.parentElement!;
    expect(box.hidden).toBe(true);
    button.click();
    expect(box.hidden).toBe(false);
    expect(strip.open).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(strip.close()).toBe(true);
    expect(box.hidden).toBe(true);
    expect(strip.close()).toBe(false);
    expect(got).toEqual([true, false]);
  });

  it('boş günlükte şerit "Haber yok" yazar ve açılabilir', () => {
    const { strip, button, items } = setup();
    expect(button.textContent).toContain('Haber yok');
    button.click();
    expect(strip.open).toBe(true);
    strip.update([entry(1)]);
    expect(items()).toHaveLength(1);
    expect(button.textContent).not.toContain('Haber yok');
  });
});
