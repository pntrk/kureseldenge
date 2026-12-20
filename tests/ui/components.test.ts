// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { stepEconomy } from '../../src/sim/economy';
import { createGame } from '../../src/sim/game';
import { createCountryPanel } from '../../src/ui/countryPanel';
import { createEconomyPanel } from '../../src/ui/economyPanel';
import { createHud } from '../../src/ui/hud';
import { createLogPanel } from '../../src/ui/logPanel';
import { createSourcesScreen } from '../../src/ui/sourcesScreen';
import { createStartScreen } from '../../src/ui/startScreen';
import { makeCountry } from '../helpers';

describe('arayüz bileşenleri', () => {
  it('başlangıç ekranı arama ve seçim', () => {
    const picked: string[] = [];
    const el = createStartScreen([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'CHL', name: 'Şili' })], (id) => picked.push(id));
    const input = el.querySelector('input')!;
    input.value = 'turk';
    input.dispatchEvent(new Event('input'));
    const items = [...el.querySelectorAll('li')].filter((li) => !li.hidden);
    expect(items.map((li) => li.textContent)).toEqual([expect.stringContaining('Türkiye')]);
    items[0].click();
    expect(picked).toEqual(['TUR']);
  });

  it('başlangıç ekranı klavyeyle kullanılabilir', () => {
    const picked: string[] = [];
    const el = createStartScreen([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'CHL', name: 'Şili' })], (id) => picked.push(id));
    const input = el.querySelector('input')!;
    input.value = 'şili';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    const item = [...el.querySelectorAll('li')].find((li) => li.textContent?.includes('Türkiye'))!;
    expect(item.tabIndex).toBe(0);
    item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(picked).toEqual(['CHL', 'TUR']);
  });

  it('listede boşlukla seçim olayı yukarı taşmaz', () => {
    const el = createStartScreen([makeCountry({ id: 'TUR', name: 'Türkiye' })], () => {});
    let reached = false;
    document.body.append(el);
    window.addEventListener('keydown', () => (reached = true), { once: true });
    el.querySelector('li')!.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    el.remove();
    expect(reached).toBe(false);
  });

  it('HUD tarih gösterir ve hız düğmesi çalışır', () => {
    const speeds: number[] = [];
    const hud = createHud({ onSpeed: (s) => speeds.push(s), onSources: () => {}, onMapMode: () => {} });
    hud.update({ ...createGame([makeCountry({ id: 'TUR' })], 'TUR'), day: 31 }, 1);
    expect(hud.el.textContent).toContain('1 Şubat 2025');
    [...hud.el.querySelectorAll('button')].find((b) => b.textContent === '2x')!.click();
    expect(speeds).toEqual([2]);
  });

  it('HUD harita modu düğmesi siyasi ve ilişkiler arasında geçer', () => {
    const modes: string[] = [];
    const hud = createHud({ onSpeed: () => {}, onSources: () => {}, onMapMode: (m) => modes.push(m) });
    const b = [...hud.el.querySelectorAll('button')].find((x) => x.textContent === 'Harita: Siyasi')!;
    b.click();
    expect(modes).toEqual(['relations']);
    expect(b.textContent).toBe('Harita: İlişkiler');
    b.click();
    expect(modes).toEqual(['relations', 'political']);
  });

  it('ekonomi paneli kaydırıcı değeri oran olarak bildirir ve nedenleri yazar', () => {
    const taxes: number[] = [];
    const spends: [string, number][] = [];
    const p = createEconomyPanel({ onTax: (r) => taxes.push(r), onSpending: (k, v) => spends.push([k, v]) });
    p.update(makeCountry(), [{ stat: 'stability', delta: -0.12, reasons: [{ label: 'Vergi yükü', amount: -0.12 }] }]);
    const slider = p.el.querySelector<HTMLInputElement>('input[name="tax"]')!;
    slider.value = '40';
    slider.dispatchEvent(new Event('input'));
    expect(taxes).toEqual([0.4]);
    const health = p.el.querySelector<HTMLInputElement>('input[name="health"]')!;
    health.value = '10';
    health.dispatchEvent(new Event('input'));
    expect(spends).toEqual([['health', 0.1]]);
    expect(p.el.textContent).toContain('Vergi yükü');
  });

  it('açılan neden listesi güncellemeden sonra açık kalır', () => {
    const p = createEconomyPanel({ onTax: () => {}, onSpending: () => {} });
    const changes = [{ stat: 'stability' as const, delta: -0.1, reasons: [{ label: 'Vergi yükü', amount: -0.1 }] }];
    p.update(makeCountry(), changes);
    p.el.querySelector('details')!.open = true;
    p.update(makeCountry(), changes);
    expect(p.el.querySelector('details')!.open).toBe(true);
  });

  it('renk işarete değil iyi/kötü yönüne göre: işsizlik artışı kötü, borç azalışı iyi', () => {
    const p = createEconomyPanel({ onTax: () => {}, onSpending: () => {} });
    p.update(makeCountry(), [
      { stat: 'unemployment', delta: 0.06, reasons: [{ label: 'Vergi yükü', amount: 0.06 }] },
      { stat: 'debt', delta: -5, reasons: [{ label: 'Geri ödeme', amount: -5 }] },
      { stat: 'stability', delta: 0.1, reasons: [{ label: 'Sağlık hizmetleri', amount: 0.1 }] },
    ]);
    const cls = (stat: string) => p.el.querySelector(`details[data-stat="${stat}"]`)!.className;
    expect(cls('unemployment')).toBe('neg');
    expect(cls('debt')).toBe('pos');
    expect(cls('stability')).toBe('pos');
  });

  it('ekranda sıfır görünecek değişim ve nedenler gizlenir', () => {
    const p = createEconomyPanel({ onTax: () => {}, onSpending: () => {} });
    p.update(makeCountry(), [
      { stat: 'stability', delta: 0.001, reasons: [{ label: 'Denge eğilimi', amount: 0.001 }] },
      { stat: 'unemployment', delta: 0.2, reasons: [{ label: 'Vergi yükü', amount: 0.2 }, { label: 'Doğal eğilim', amount: 0.0004 }] },
    ]);
    expect(p.el.querySelector('details[data-stat="stability"]')).toBeNull();
    expect(p.el.textContent).toContain('Vergi yükü');
    expect(p.el.textContent).not.toContain('Doğal eğilim');
  });

  it('hazine boşken bütçe dökümü görünür (delta 0 ama nedenler büyük)', () => {
    const c = makeCountry({ treasury: 0, taxRate: 0.15 });
    const p = createEconomyPanel({ onTax: () => {}, onSpending: () => {} });
    p.update(c, stepEconomy(c).changes);
    expect(p.el.textContent).toContain('Vergi geliri');
    expect(p.el.textContent).toContain('Kamu harcamaları');
  });

  it('ülke paneli boşken yönlendirme gösterir', () => {
    const p = createCountryPanel();
    p.update(null);
    expect(p.el.textContent).toContain('Bir ülke seç');
    p.update(makeCountry({ name: 'Türkiye' }));
    expect(p.el.textContent).toContain('Türkiye');
  });

  it('ülke paneli askeri gücü gösterir', () => {
    const p = createCountryPanel();
    p.update(makeCountry({ name: 'Türkiye' }));
    expect(p.el.textContent).toContain('Güç');
  });

  it('günlük en yeni kaydı üstte gösterir', () => {
    const p = createLogPanel();
    p.update([{ day: 0, countryId: 'A', text: 'eski' }, { day: 5, countryId: 'A', text: 'yeni' }]);
    expect(p.el.querySelector('li')!.textContent).toContain('yeni');
  });

  it('kaynaklar ekranı atıfları içerir', () => {
    const t = createSourcesScreen(() => {}).textContent!;
    expect(t).toContain('Dünya Bankası');
    expect(t).toContain('CC BY 4.0');
    expect(t).toContain('Natural Earth');
  });
});
