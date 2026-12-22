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
  const rejected = { accepted: false, score: 5, threshold: 40, reasons: [{ label: 'İlişki', amount: 5 }] };
  const panel = createDiplomacyPanel({
    onPropose: (t, type) => {
      calls.push(`propose:${t}:${type}`);
      return rejected;
    },
    onCancel: (t, type) => calls.push(`cancel:${t}:${type}`),
    onSanction: (t, on) => calls.push(`sanction:${t}:${on}`),
    onAid: (t) => calls.push(`aid:${t}`),
    onBuyArms: (t, u) => {
      calls.push(`buy:${t}:${u}`);
      return { accepted: true, score: 50, threshold: 40, reasons: [] };
    },
    onExportArms: (t, u) => {
      calls.push(`export:${t}:${u}`);
      return rejected;
    },
  });
  // Teklif düğmeleri metnin yanında bir kabul/ret rozeti taşır; başlangıca göre bul.
  const button = (text: string) => [...panel.el.querySelectorAll('button')].find((b) => b.textContent === text || b.firstElementChild?.textContent === text);
  return { calls, g, panel, button };
};

describe('diplomasi paneli', () => {
  it('başka ülke seçiliyken ilişki, kabul önizlemesi ve düğmeler', () => {
    const { calls, g, panel, button } = setup();
    panel.update(g, 'GRC');
    expect(panel.el.textContent).toContain('İkili İlişki0 · Nötr');
    expect(button('Ticaret anlaşması öner')!.textContent).toContain('Kabul edilir');
    expect(button('İttifak öner')!.textContent).toMatch(/Ret \(−\d+\)/);
    button('Mali yardım gönder')!.click();
    expect(calls).toEqual(['aid:GRC']);
  });

  it('yapısal değişiklik yoksa düğmeler yeniden kurulmaz (oyun akarken tıklamalar kaybolmaz), ilişki metni güncellenir', () => {
    const { g, panel, button } = setup();
    panel.update(g, 'GRC');
    const before = button('İttifak öner');
    const later = { ...g, day: 5, relations: { 'GRC|TUR': 7 } };
    panel.update(later, 'GRC');
    expect(button('İttifak öner')).toBe(before);
    expect(panel.el.textContent).toContain('7 · Nötr');
  });

  it('hazine boşken yardım düğmesi kapalı ve nedeni yazılı', () => {
    const { g, panel, button } = setup();
    const empty = { ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, treasury: 0 } } };
    panel.update(empty, 'GRC');
    expect(button('Mali yardım gönder')!.disabled).toBe(true);
    expect(panel.el.textContent).toContain('Hazinen boş');
  });

  it('ret sonucu puan, eşik ve nedenlerle gösterilir; seçim değişince temizlenir', () => {
    const { calls, g, panel, button } = setup();
    panel.update(g, 'GRC');
    button('İttifak öner')!.click();
    expect(calls).toEqual(['propose:GRC:alliance']);
    expect(panel.el.textContent).toContain('İttifak: Reddedildi (5 / 40)');
    panel.update(g, 'GRC');
    expect(panel.el.textContent).toContain('Reddedildi');
    panel.update(g, 'TUR');
    expect(panel.el.textContent).not.toContain('Reddedildi');
  });

  it('var olan anlaşmanın teklif düğmesi yok, iptal düğmesi var', () => {
    const { calls, g, panel, button } = setup();
    panel.update(proposeTreaty(g, 'TUR', 'GRC', 'trade').state, 'GRC');
    expect(button('Ticaret anlaşması öner')).toBeUndefined();
    button('İptal')!.click();
    expect(calls).toEqual(['cancel:GRC:trade']);
  });

  it('yaptırım düğmesi duruma göre metin değiştirir', () => {
    const { calls, g, panel, button } = setup();
    panel.update(imposeSanction(g, 'TUR', 'GRC'), 'GRC');
    expect(panel.el.textContent).toContain('Bu ülkeye yaptırım uyguluyorsun');
    button('Yaptırımı kaldır')!.click();
    expect(calls).toEqual(['sanction:GRC:false']);
  });

  it('silah ticareti: alım ve ihraç sekmeleri, sonuç gösterilir', () => {
    const { calls, g, panel, button } = setup();
    panel.update(g, 'GRC');
    button('80 Zırhlı Araç')!.click();
    expect(calls).toEqual(['buy:GRC:armor']);
    expect(panel.el.textContent).toContain('Silah Alımı (Zırhlı): Kabul edildi');
    button('Silah İhraç Et')!.click();
    button('80 Zırhlı Araç')!.click();
    expect(calls).toEqual(['buy:GRC:armor', 'export:GRC:armor']);
    expect(panel.el.textContent).toContain('Silah İhracatı (Zırhlı): Reddedildi');
    expect(button('3 Savaş Gemisi')!.textContent).toContain('Uygun değil'); // kıyısız ülkeler
  });

  it('oyuncu seçiliyken kendi anlaşmalarını listeler', () => {
    const { g, panel } = setup();
    panel.update(g, 'TUR');
    expect(panel.el.textContent).toContain('Aktif Anlaşmalar (0)');
    panel.update(proposeTreaty(g, 'TUR', 'GRC', 'trade').state, 'TUR');
    expect(panel.el.textContent).toContain('Aktif Anlaşmalar (1)');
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

  it('sekme açılınca haber verir: gizli panel o an yenilenir', () => {
    const opened: string[] = [];
    const t = createTabs(
      ['a', 'b'].map((id) => ({ id, label: id, el: document.createElement('div') })),
      (id) => opened.push(id),
    );
    expect(opened).toEqual([]);
    t.el.querySelectorAll('button')[1].click();
    t.select('a');
    expect(opened).toEqual(['b', 'a']);
  });

  it('ilişki renkleri uçlarda ve ortada sabit', () => {
    expect([-100, 0, 100].map(relationColor)).toEqual(['#c4483a', '#25374a', '#3d8e64']);
    expect(relationColor(-500)).toBe(relationColor(-100));
  });
});
