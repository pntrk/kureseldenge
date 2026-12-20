// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { relationColor } from '../../src/map/renderer';
import { imposeSanction, proposeTreaty } from '../../src/sim/diplomacy/treaties';
import { createGame } from '../../src/sim/game';
import { createDiplomacyPanel } from '../../src/ui/diplomacyPanel';
import { createTabs } from '../../src/ui/tabs';
import { roundParts } from '../../src/ui/format';
import { makeCountry } from '../helpers';

const setup = () => {
  const calls: string[] = [];
  const g = createGame([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' })], 'TUR');
  const panel = createDiplomacyPanel({
    onPropose: (t, type) => {
      calls.push(`propose:${t}:${type}`);
      return { accepted: false, score: 5, threshold: 40, reasons: [{ label: 'İlişki', amount: 5 }] };
    },
    onCancel: (t, type) => calls.push(`cancel:${t}:${type}`),
    onSanction: (t, on) => calls.push(`sanction:${t}:${on}`),
    onAid: (t) => calls.push(`aid:${t}`),
  });
  const button = (text: string) => [...panel.el.querySelectorAll('button')].find((b) => b.textContent === text);
  return { calls, g, panel, button };
};

describe('diplomasi paneli', () => {
  it('başka ülke seçiliyken ilişki ve düğmeler', () => {
    const { g, panel, button } = setup();
    panel.update(g, 'GRC');
    expect(panel.el.textContent).toContain('Yunanistan');
    expect(panel.el.textContent).toContain('İlişki: 0 (Nötr)');
    expect(button('İttifak öner')).toBeDefined();
    button('Yardım gönder')!.click();
  });

  it('yapısal değişiklik yoksa düğmeler yeniden kurulmaz (oyun akarken tıklamalar kaybolmaz), ilişki metni güncellenir', () => {
    const { g, panel, button } = setup();
    panel.update(g, 'GRC');
    const before = button('İttifak öner');
    const later = { ...g, day: 5, relations: { 'GRC|TUR': 7 } };
    panel.update(later, 'GRC');
    expect(button('İttifak öner')).toBe(before);
    expect(panel.el.textContent).toContain('İlişki: 7 (Nötr)');
  });

  it('hazine boşken yardım düğmesi kapalı ve nedeni yazılı', () => {
    const { g, panel, button } = setup();
    const empty = { ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, treasury: 0 } } };
    panel.update(empty, 'GRC');
    expect(button('Yardım gönder')!.disabled).toBe(true);
    expect(panel.el.textContent).toContain('Hazinen boş');
  });

  it('ret sonucu puan, eşik ve nedenlerle gösterilir; seçim değişince temizlenir', () => {
    const { calls, g, panel, button } = setup();
    panel.update(g, 'GRC');
    button('İttifak öner')!.click();
    expect(calls).toEqual(['propose:GRC:alliance']);
    expect(panel.el.textContent).toContain('Reddedildi (puan 5 / gereken 40)');
    expect(panel.el.textContent).toContain('İlişki');
    panel.update(g, 'GRC');
    expect(panel.el.textContent).toContain('Reddedildi');
    panel.update(g, 'TUR');
    expect(panel.el.textContent).not.toContain('Reddedildi');
  });

  it('var olan anlaşmanın teklif düğmesi yok, iptal düğmesi var', () => {
    const { calls, g, panel, button } = setup();
    panel.update(proposeTreaty(g, 'TUR', 'GRC', 'trade').state, 'GRC');
    expect(button('Ticaret anlaşması öner')).toBeUndefined();
    button('İptal et')!.click();
    expect(calls).toEqual(['cancel:GRC:trade']);
  });

  it('yaptırım düğmesi duruma göre metin değiştirir', () => {
    const { calls, g, panel, button } = setup();
    panel.update(imposeSanction(g, 'TUR', 'GRC'), 'GRC');
    button('Yaptırımı kaldır')!.click();
    expect(calls).toEqual(['sanction:GRC:false']);
  });

  it('oyuncu seçiliyken kendi anlaşmalarını listeler', () => {
    const { g, panel } = setup();
    panel.update(g, 'TUR');
    expect(panel.el.textContent).toContain('Yok');
    panel.update(proposeTreaty(g, 'TUR', 'GRC', 'trade').state, 'TUR');
    expect(panel.el.textContent).toContain('Anlaşmaların');
    expect(panel.el.textContent).toContain('Yunanistan');
  });
});

describe('sekmeler ve renkler', () => {
  it('yuvarlanmış nedenlerin toplamı yuvarlanmış puana eşittir', () => {
    expect(roundParts([10.26, 10.26, 10.26])).toEqual([10.3, 10.3, 10.2]);
    expect(roundParts([-12.5, 0.04, 30])).toEqual([-12.5, 0, 30]);
    const sum = roundParts([3.33, 3.33, 3.33]).reduce((a, b) => a + b, 0);
    expect(Math.round(sum * 10) / 10).toBe(10);
  });

  it('sekmeler tek paneli gösterir', () => {
    const a = document.createElement('div');
    const b = document.createElement('div');
    const t = createTabs([
      { id: 'eco', label: 'Ekonomi', el: a },
      { id: 'dip', label: 'Diplomasi', el: b },
    ]);
    expect(t.current).toBe('eco');
    expect(b.hidden).toBe(true);
    [...t.el.querySelectorAll('button')].find((x) => x.textContent === 'Diplomasi')!.click();
    expect(t.current).toBe('dip');
    expect(a.hidden).toBe(true);
    expect(b.hidden).toBe(false);
  });

  it('ilişki renkleri uçlarda ve ortada sabit', () => {
    expect([-100, 0, 100].map(relationColor)).toEqual(['#c4483a', '#3d5166', '#4f9e6b']);
  });
});
