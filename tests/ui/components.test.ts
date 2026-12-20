// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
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

  it('HUD tarih gösterir ve hız düğmesi çalışır', () => {
    const speeds: number[] = [];
    const hud = createHud({ onSpeed: (s) => speeds.push(s), onSources: () => {} });
    hud.update({ ...createGame([makeCountry({ id: 'TUR' })], 'TUR'), day: 31 }, 1);
    expect(hud.el.textContent).toContain('1 Şubat 2025');
    [...hud.el.querySelectorAll('button')].find((b) => b.textContent === '2x')!.click();
    expect(speeds).toEqual([2]);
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

  it('ülke paneli boşken yönlendirme gösterir', () => {
    const p = createCountryPanel();
    p.update(null);
    expect(p.el.textContent).toContain('Bir ülke seç');
    p.update(makeCountry({ name: 'Türkiye' }));
    expect(p.el.textContent).toContain('Türkiye');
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
