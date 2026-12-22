// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { stepEconomy } from '../../src/sim/economy';
import { createGame } from '../../src/sim/game';
import { createCountryPanel } from '../../src/ui/countryPanel';
import { createEconomyPanel } from '../../src/ui/economyPanel';
import { createLogPanel } from '../../src/ui/logPanel';
import { createSourcesScreen } from '../../src/ui/sourcesScreen';
import { createStartScreen, type StartScreenOptions } from '../../src/ui/startScreen';
import type { SaveRecord } from '../../src/game/storage';
import { makeCountry } from '../helpers';

describe('arayüz bileşenleri', () => {
  const startOpts = (onStart: (id: string) => void, extra: Partial<StartScreenOptions> = {}): StartScreenOptions => ({
    countries: [makeCountry({ id: 'TUR', name: 'Türkiye', gdp: 1e12 }), makeCountry({ id: 'CHL', name: 'Şili', gdp: 3e11 })],
    neighbors: {},
    mapFeatures: [],
    latestSave: null,
    onStart,
    onResumeSave: () => {},
    onOpenSaves: () => {},
    onSources: () => {},
    ...extra,
  });

  it('başlangıç ekranı arama, inceleme ve seçim', () => {
    const picked: string[] = [];
    const el = createStartScreen(startOpts((id) => picked.push(id)));
    const input = el.querySelector<HTMLInputElement>('input.start-search')!;
    input.value = 'şili';
    input.dispatchEvent(new Event('input'));
    const items = [...el.querySelectorAll('.start-country-list li')];
    expect(items.map((li) => li.textContent)).toEqual([expect.stringContaining('Şili')]);
    expect(el.querySelector('.start-briefing-body h2')!.textContent).toBe('Şili');
    el.querySelector<HTMLButtonElement>('.start-cta')!.click();
    expect(picked).toEqual(['CHL']);
  });

  it('başlangıç ekranı: seçim özeti açar, kapat düğmesi kapatır', () => {
    const el = createStartScreen(startOpts(() => {}));
    expect(el.classList.contains('briefing-open')).toBe(false);
    expect(el.querySelector('.start-cta')).not.toBeNull();
    const sili = [...el.querySelectorAll<HTMLLIElement>('.start-country-list li')].find((li) => li.textContent?.includes('Şili'))!;
    sili.click();
    expect(el.classList.contains('briefing-open')).toBe(true);
    el.querySelector<HTMLButtonElement>('.briefing-close')!.click();
    expect(el.classList.contains('briefing-open')).toBe(false);
    expect(el.querySelector('.start-cta')).not.toBeNull();
  });

  it('başlangıç ekranı klavyeyle kullanılabilir: ilk Enter inceler, ikincisi başlatır', () => {
    const picked: string[] = [];
    const el = createStartScreen(startOpts((id) => picked.push(id)));
    const input = el.querySelector<HTMLInputElement>('input.start-search')!;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(picked).toEqual(['TUR']); // varsayılan odak Türkiye
    const sili = () => [...el.querySelectorAll<HTMLLIElement>('.start-country-list li')].find((li) => li.textContent?.includes('Şili'))!;
    expect(sili().tabIndex).toBe(0);
    sili().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(picked).toEqual(['TUR']);
    sili().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(picked).toEqual(['TUR', 'CHL']);
  });

  it('listede boşlukla seçim olayı yukarı taşmaz', () => {
    const el = createStartScreen(startOpts(() => {}));
    let reached = false;
    document.body.append(el);
    window.addEventListener('keydown', () => (reached = true), { once: true });
    el.querySelector('.start-country-list li')!.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    el.remove();
    expect(reached).toBe(false);
  });

  it('son kayıt varsa devam düğmesi o kaydı açar', () => {
    const resumed: string[] = [];
    const save = { slotId: 'auto', savedAt: 0, summary: { playerName: 'Türkiye', day: 40, gdp: 1e12, stability: 60 } } as unknown as SaveRecord;
    const el = createStartScreen(startOpts(() => {}, { latestSave: save, onResumeSave: (s) => resumed.push(s.summary.playerName) }));
    expect(el.textContent).toContain('Son Kayıt: Türkiye');
    [...el.querySelectorAll('button')].find((b) => b.textContent === 'Devam Et')!.click();
    expect(resumed).toEqual(['Türkiye']);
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

  it('ülke paneli yapay zekâ ülkesinin tutumunu gösterir, oyuncununkini göstermez', () => {
    const p = createCountryPanel({ onFocusPlayer: () => {} });
    const g = createGame([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' })], 'TUR');
    p.update({ ...g, personalities: { GRC: 'mercantile' } }, 'GRC', []);
    expect(p.el.textContent).toContain('Tutum');
    expect(p.el.textContent).toContain('Tüccar');
    p.update({ ...g, personalities: { GRC: 'mercantile' } }, 'TUR', []);
    expect(p.el.textContent).not.toContain('Tutum');
  });

  it('oyuncu kıvılcım grafikleri yalnız son bir yılı (52 örnek + bugün) çizer', () => {
    const p = createCountryPanel({ onFocusPlayer: () => {} });
    const g = createGame([makeCountry({ id: 'TUR', name: 'Türkiye' })], 'TUR');
    const history = Array.from({ length: 120 }, (_, i) => ({ day: i * 7, gdp: 1e12, treasury: 1e10, debt: 1e11, stability: 60, strength: 1e5 }));
    p.update({ ...g, day: 900 }, 'TUR', history);
    const line = [...p.el.querySelectorAll('.spark-row path')].find((x) => x.getAttribute('fill') === 'none')!;
    expect(line.getAttribute('d')!.match(/[ML]/g)).toHaveLength(53);
  });

  it('ülke paneli boşken yönlendirme gösterir', () => {
    const p = createCountryPanel({ onFocusPlayer: () => {} });
    const g = createGame([makeCountry({ id: 'TUR', name: 'Türkiye' })], 'TUR');
    p.update(g, null, []);
    expect(p.el.textContent).toContain('haritada bir ülkeye tıkla');
    p.update(g, 'TUR', []);
    expect(p.el.textContent).toContain('Türkiye');
  });

  it('ülke paneli askeri gücü gösterir; başka ülkede ülkeme dön düğmesi çalışır', () => {
    let focused = 0;
    const p = createCountryPanel({ onFocusPlayer: () => focused++ });
    const g = createGame([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' })], 'TUR');
    p.update(g, 'GRC', []);
    expect(p.el.textContent).toContain('Asker / Güç');
    expect(p.el.textContent).toContain('Doktrin');
    [...p.el.querySelectorAll('button')].find((b) => b.textContent === 'Ülkeme Dön')!.click();
    expect(focused).toBe(1);
  });

  it('ülke paneli öne çıkan silahları gösterir (TUR: Altay veya M60T geçer)', () => {
    const p = createCountryPanel({ onFocusPlayer: () => {} });
    const g = createGame([makeCountry({ id: 'TUR', name: 'Türkiye', coastal: true }), makeCountry({ id: 'GRC', name: 'Yunanistan' })], 'GRC');
    p.update(g, 'TUR', []);
    expect(p.el.textContent).toContain('Öne çıkan silahlar');
    expect(p.el.textContent).toMatch(/Altay|M60T/);
  });

  it('ülke kartı kimliği gösterir: ihracat, rejim, destek, seçim', () => {
    const p = createCountryPanel({ onFocusPlayer: () => {} });
    const g = createGame(
      [
        makeCountry({ id: 'SAU', name: 'Suudi Arabistan', exports: ['oil'], regime: 'authoritarian', support: 48 }),
        makeCountry({ id: 'NOR', name: 'Norveç', exports: ['oil', 'gas'], regime: 'democracy', support: 61, nextElection: 400 }),
      ],
      'NOR',
    );
    p.update(g, 'SAU', []);
    expect(p.el.textContent).toContain('Ana ihracat');
    expect(p.el.textContent).toContain('Petrol');
    expect(p.el.textContent).toContain('Otoriter');
    expect(p.el.textContent).toContain('Halk desteği');
    expect(p.el.textContent).not.toContain('Sonraki seçim');
    p.update(g, 'NOR', []);
    expect(p.el.textContent).toContain('Petrol · Doğalgaz');
    expect(p.el.textContent).toContain('Demokrasi');
    expect(p.el.textContent).toContain('Sonraki seçim');
    expect(p.el.textContent).toContain('2026'); // 400. gün: Şubat 2026
  });

  it('ekonomi paneli dünya enerji fiyatını ve ülkeye etkisini gösterir', () => {
    const p = createEconomyPanel({ onTax: () => {}, onSpending: () => {} });
    p.update(makeCountry({ exports: ['industry'] }), [], 1.24);
    expect(p.el.textContent).toContain('Dünya enerji fiyatı');
    expect(p.el.textContent).toContain('1,24×');
    expect(p.el.textContent).toContain('ithalatçı');
    p.update(makeCountry({ exports: ['oil'] }), [], 1.24);
    expect(p.el.textContent).toContain('ihracatçı');
  });

  it('günlük en yeni kaydı üstte gösterir, süzgeç ve tıklama çalışır', () => {
    const selected: string[] = [];
    const p = createLogPanel({ onSelectCountry: (id) => selected.push(id), onToggleCollapse: () => {} });
    p.update([
      { day: 0, countryId: 'A', text: 'eski anlaşma' },
      { day: 5, countryId: 'B', text: 'yeni savaş ilanı' },
    ]);
    const first = p.el.querySelector<HTMLLIElement>('.log-list li')!;
    expect(first.textContent).toContain('yeni');
    first.click();
    expect(selected).toEqual(['B']);
    [...p.el.querySelectorAll('button')].find((b) => b.textContent === 'Diplomasi')!.click();
    expect([...p.el.querySelectorAll('.log-list li')].map((li) => li.textContent)).toEqual([expect.stringContaining('eski anlaşma')]);
  });

  it('günlüğe olay eklenince eski satırlar yerinde kalır, klavye odağı kaybolmaz', () => {
    const p = createLogPanel({ onSelectCountry: () => {}, onToggleCollapse: () => {} });
    document.body.replaceChildren(p.el);
    const [old, mid, fresh] = [0, 5, 9].map((day) => ({ day, countryId: 'A', text: `olay ${day}` }));
    p.update([old, mid]);
    const rows = () => [...p.el.querySelectorAll<HTMLLIElement>('.log-list li')];
    const before = rows();
    before[0].focus();
    p.update([mid, fresh]); // en eski kayıt düştü, yenisi geldi
    expect(rows().map((r) => r.querySelector('.log-text')!.textContent)).toEqual(['olay 9', 'olay 5']);
    expect(rows()[1]).toBe(before[0]);
    expect(document.activeElement).toBe(before[0]);
  });

  it('kaynaklar ekranı atıfları içerir', () => {
    const t = createSourcesScreen(() => {}).textContent!;
    expect(t).toContain('Dünya Bankası');
    expect(t).toContain('CC BY 4.0');
    expect(t).toContain('Natural Earth');
  });
});
