// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { stepEconomy } from '../../src/sim/economy';
import { createGame } from '../../src/sim/game';
import { stepTrade } from '../../src/sim/trade/flow';
import type { Change, Country, GameState } from '../../src/sim/types';
import { createEconomyPanel } from '../../src/ui/economyPanel';
import { makeCountry } from '../helpers';
import { tradeWorld } from '../sim/trade/world';
import { visibleText } from './visible';

const world = (c: Partial<Country> = {}, lastChanges: Change[] = [], energyPrice = 1): GameState => ({ ...createGame([makeCountry({ id: 'TUR', ...c })], 'TUR'), lastChanges, energyPrice });
const setup = (state: GameState) => {
  const got: string[] = [];
  const p = createEconomyPanel({ onTax: (r) => got.push(`tax:${r}`), onSpending: (k, v) => got.push(`${k}:${v}`), onTrade: () => got.push('trade') });
  document.body.replaceChildren(p.el);
  p.update(state);
  const details = () => p.el.querySelector<HTMLButtonElement>('.details-toggle')!.click();
  const input = (name: string) => p.el.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  const text = () => visibleText(p.el);
  return { p, got, details, input, text };
};

describe('ekonomi paneli', () => {
  it('ilk görünüm: net bütçe, üç halka ve beş kaydırıcı; en çok 45 kelime', () => {
    const t = setup(tradeWorld());
    expect(t.p.el.querySelectorAll('.ring')).toHaveLength(3);
    expect(t.p.el.querySelectorAll('input[type="range"]')).toHaveLength(5);
    expect(t.text()).toMatch(/[+−]?[\d,]+ \S+ \$\/gün/);
    expect((t.text().match(/\p{L}{2,}/gu) ?? []).length).toBeLessThanOrEqual(45);
  });

  it('kaydırıcı oranı bildirir, yüzdesi anında değişir', () => {
    const t = setup(world());
    for (const [name, value] of [['tax', '40'], ['health', '10']]) {
      t.input(name).value = value;
      t.input(name).dispatchEvent(new Event('input'));
    }
    expect(t.got).toEqual(['tax:0.4', 'health:0.1']);
    expect(t.input('tax').closest('label')!.textContent).toContain('%40');
  });

  it('kaydırıcı tutulurken gelen gün değeri ezmez; bırakınca durumdaki değer yazılır', () => {
    const t = setup(world());
    const tax = t.input('tax');
    tax.focus(); // fareyle tutulan kaydırıcı bıraktıktan sonra da odaktadır
    tax.dispatchEvent(new Event('pointerdown'));
    tax.value = '40';
    tax.dispatchEvent(new Event('input'));
    t.p.update(world({ taxRate: 0.33 }));
    expect(tax.value).toBe('40');
    tax.dispatchEvent(new Event('pointerup'));
    expect(tax.value).toBe('33');
    expect(tax.closest('label')!.textContent).toContain('%33');
  });

  it('gider bölmeleri harcama ve faizle orantılıdır, adları okunur', () => {
    const t = setup(world({ gdp: 1e12, debt: 1e12, taxRate: 0.1 }));
    const parts = [...t.p.el.querySelectorAll<HTMLElement>('.budget-part')];
    expect(parts.map((x) => x.title.split(':')[0])).toEqual(['Sağlık', 'Eğitim', 'Altyapı', 'Ordu', 'Faiz']);
    expect(parts[4].title).toBe('Faiz: %15'); // 30 Mr / 200 Mr
    expect(t.p.el.querySelector('.budget-net')!.className).toContain('neg');
  });

  it('kapalı Ayrıntı boştur; açılınca tutarlar, enerji cümlesi, tedarik ve döküm gelir', () => {
    const s = stepTrade({ ...imposeSanction(tradeWorld(), 'TUR', 'IRQ'), day: 1 });
    const t = setup({ ...s, energyPrice: 1.24, lastChanges: stepEconomy({ ...s.countries.TUR, treasury: 0, taxRate: 0.15 }).changes });
    expect(t.p.el.querySelector('.details-body')!.childElementCount).toBe(0);
    t.details();
    for (const part of ['Vergi geliri', 'Kamu harcamaları', 'Dünya enerji fiyatı 1,24×', 'Borç']) expect(t.text()).toContain(part);
    const rows = [...t.p.el.querySelectorAll('.trade-mini-row')].map((r) => r.textContent!);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatch(/^Enerji.*%72 dışa bağımlı.*✕ %36 kesik/);
    expect(rows[1]).toContain('● açık');
  });

  it('gider payları Ayrıntı’da yazıyla da görünür', () => {
    const t = setup(world({ gdp: 1e12, debt: 1e12, taxRate: 0.1 }));
    t.details();
    const share = t.p.el.querySelector<HTMLElement>('.budget-part')!.title.split(': ')[1];
    const row = [...t.p.el.querySelectorAll('dt')].find((x) => x.textContent === 'Sağlık')!.nextElementSibling!;
    expect(row.textContent).toMatch(new RegExp(`/yıl · ${share}$`));
  });

  it('borç ve enerji halkası Ayrıntı’yı, tedarik halkası Ticaret’i açar; ticaret verisi yoksa tedarik halkası gizlidir', () => {
    const t = setup(tradeWorld());
    const ring = (label: string) => [...t.p.el.querySelectorAll<HTMLButtonElement>('.ring')].find((r) => r.textContent!.includes(label))!;
    ring('Tedarik').click();
    expect(t.got).toEqual(['trade']);
    ring('Borç').click();
    expect(t.text()).toContain('Dünya enerji fiyatı');
    t.p.update({ ...tradeWorld(), trade: undefined });
    expect(ring('Tedarik').hidden).toBe(true);
  });

  it('borç %110 üstünde kötü tonda ve "Kritik"', () => {
    const t = setup(world({ gdp: 1e12, debt: 1.2e12 }));
    t.details();
    expect(t.p.el.querySelector('.ring.tone-bad')!.textContent).toContain('Borç');
    expect(t.text()).toContain('Kritik');
  });

  describe('değişim dökümü', () => {
    const shown = (changes: Change[]) => {
      const t = setup(world({}, changes));
      t.details();
      return t;
    };
    it('açılan neden listesi güncellemeden sonra açık kalır', () => {
      const changes: Change[] = [{ stat: 'stability', delta: -0.1, reasons: [{ label: 'Vergi yükü', amount: -0.1 }] }];
      const t = shown(changes);
      t.p.el.querySelector('details')!.open = true;
      t.p.update(world({}, changes));
      expect(t.p.el.querySelector('details')!.open).toBe(true);
    });

    it('günlük yenileme döküm satırının düğümünü ve odağını korur, sayıyı değiştirir', () => {
      const of = (n: number): Change[] => [{ stat: 'stability', delta: n, reasons: [{ label: 'Vergi yükü', amount: n }] }];
      const t = shown(of(-0.1));
      const row = t.p.el.querySelector('summary')!;
      row.tabIndex = 0;
      row.focus();
      t.p.update(world({}, of(-0.3)));
      expect(t.p.el.querySelector('summary')).toBe(row);
      expect(document.activeElement).toBe(row);
      expect(row.textContent).toContain('0,3');
      t.p.update(world({}, []));
      expect(t.text()).toContain('Henüz günlük değişim verisi yok');
    });

    it('renk işarete değil iyi/kötü yönüne göre: işsizlik artışı kötü, borç azalışı iyi', () => {
      const t = shown([
        { stat: 'unemployment', delta: 0.06, reasons: [{ label: 'Vergi yükü', amount: 0.06 }] },
        { stat: 'debt', delta: -5, reasons: [{ label: 'Geri ödeme', amount: -5 }] },
        { stat: 'stability', delta: 0.1, reasons: [{ label: 'Sağlık hizmetleri', amount: 0.1 }] },
      ]);
      const cls = (stat: string) => t.p.el.querySelector(`details[data-stat="${stat}"]`)!.className;
      expect([cls('unemployment'), cls('debt'), cls('stability')]).toEqual(['neg', 'pos', 'pos']);
    });

    it('ekranda sıfır görünecek değişim ve nedenler gizlenir', () => {
      const t = shown([
        { stat: 'stability', delta: 0.001, reasons: [{ label: 'Denge eğilimi', amount: 0.001 }] },
        { stat: 'unemployment', delta: 0.2, reasons: [{ label: 'Vergi yükü', amount: 0.2 }, { label: 'Doğal eğilim', amount: 0.0004 }] },
      ]);
      expect(t.p.el.querySelector('details[data-stat="stability"]')).toBeNull();
      expect(t.text()).toContain('Vergi yükü');
      expect(t.text()).not.toContain('Doğal eğilim');
    });
  });

  it('enerji cümlesi ihracatçıyla ithalatçıyı ayırır', () => {
    const t = setup(world({ exports: ['industry'] }, [], 1.24));
    t.details();
    expect(t.text()).toContain('ithalatçı');
    t.p.update(world({ exports: ['oil'] }, [], 1.24));
    expect(t.text()).toContain('ihracatçı');
  });
});
