// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { stepTrade } from '../../src/sim/trade/flow';
import type { GameState, GoodSupply } from '../../src/sim/types';
import { createLogPanel } from '../../src/ui/logPanel';
import { createSettingsModal } from '../../src/ui/settingsModal';
import { createTradeModal } from '../../src/ui/tradeModal';
import { createCountryPanel } from '../../src/ui/countryPanel';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { realWorld } from '../realWorld';
import { visibleText } from './visible';
import { close, seal, setSupply, tradeWorld, war } from '../sim/trade/world';

const buttonWith = (el: ParentNode, text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === text)!;

let clock = 0;
function open(state: GameState) {
  const calls: string[] = [];
  const modal = createTradeModal(state, {
    onStockTarget: (good, days) => calls.push(`stock:${good}:${days}`),
    onRestrict: (target, good, on) => calls.push(`restrict:${target}:${good}:${on}`),
    onStrait: (strait, action, target) => calls.push(`strait:${strait}:${action}:${target}`),
    onBlockade: (target, on) => calls.push(`blockade:${target}:${on}`),
    onSelectCountry: (id) => calls.push(`select:${id}`),
    onClose: () => calls.push('close'),
    now: () => (clock += 1000),
  });
  document.body.replaceChildren(modal.el);
  return { modal, calls, el: modal.el };
}
const slider = (el: ParentNode, good: string) => el.querySelector<HTMLInputElement>(`input[name="stock-${good}"]`)!;
/** Almanya sanayi ürününün yarısını Türkiye'den alır. */
const exporter = setSupply(tradeWorld(), 'DEU', { industry: { self: 0.8, shares: { TUR: 0.5, RUS: 0.5 } } });

describe('ticaret penceresi', () => {
  const toggle = (el: ParentNode) => el.querySelector<HTMLButtonElement>('.details-toggle')!.click();
  const card = (el: ParentNode, i = 0) => el.querySelectorAll<HTMLElement>('.supply-card')[i];
  const cut = stepTrade({ ...imposeSanction(tradeWorld(), 'TUR', 'IRQ'), day: 1 });
  const dependents = (el: ParentNode) => {
    buttonWith(el, 'Bana bağımlı').click();
    return el.querySelector<HTMLElement>('.trade-dependents')!;
  };
  const row = (el: ParentNode) => [...el.querySelectorAll<HTMLElement>('.dependent')].find((r) => r.textContent!.includes('DEU') && r.querySelector('[title="Sanayi ürünü"]'))!;

  it('dört pil: dış pay, stok ve tedarikçi bayrakları', () => {
    const { el } = open(tradeWorld());
    expect([...el.querySelectorAll('.supply-card h3')].map((x) => x.textContent)).toEqual(['Enerji', 'Gıda', 'Sanayi ürünü', 'Çip']);
    expect(card(el).textContent).toContain('%72');
    expect(card(el).textContent).toContain('45 gün');
    const flags = [...card(el).querySelectorAll<HTMLElement>('.supplier-flag')];
    expect(flags.map((f) => f.getAttribute('aria-label'))).toEqual(['IRQ: %36 · kara · açık', expect.stringMatching(/^RUS: %36 · .+ · açık$/)]);
  });

  it('ilk görünüm en çok 60 kelime; Ayrıntı açılınca yol, notlar ve stok cümlesi görünür', () => {
    const { el } = open(tradeWorld());
    expect((visibleText(el).match(/\p{L}{2,}/gu) ?? []).length).toBeLessThanOrEqual(60);
    expect(el.querySelector('.details-body')!.childElementCount).toBe(0);
    toggle(el);
    const rows = [...el.querySelectorAll('.supply-detail')[0].querySelectorAll('.trade-supplier')].map((r) => r.textContent!);
    expect(rows.find((r) => r.includes('IRQ'))).toMatch(/%36.*kara.*● açık/);
    expect(visibleText(el)).toContain('kendiliğinden dolar');
    expect(visibleText(el)).toContain('Paylar oyun içi tahmindir');
  });

  it('kesintide bayrak ✕ taşır; Ayrıntı nedeni ve karşılanamayan payı yazar', () => {
    const { el } = open(cut);
    expect(card(el).textContent).toMatch(/\d+ gün kaldı/);
    const [first] = card(el).querySelectorAll<HTMLElement>('.supplier-flag');
    expect(first.className).toContain('is-cut');
    expect(first.textContent).toContain('✕');
    toggle(el);
    expect(el.querySelector('.supply-detail')!.textContent).toMatch(/✕ yaptırım/);
    expect(el.querySelector('.supply-detail')!.textContent).toMatch(/İhtiyacının %36 kadarı kesik/);
    const dry = open(setSupply(cut, 'TUR', { energy: { stock: 0 } })).el;
    expect(card(dry).textContent).toContain('Bitti');
    toggle(dry);
    expect(dry.querySelector('.supply-detail')!.textContent).toMatch(/Stok bitti.*%27/);
  });

  it('istenen sekmeyle açılır', () => {
    const handlers = new Proxy({}, { get: () => () => {} }) as Parameters<typeof createTradeModal>[1];
    const active = (tab?: 'dependents') => createTradeModal(tradeWorld(), handlers, tab).el.querySelector('.tab.active')!.textContent;
    expect(active()).toBe('Tedarik');
    expect(active('dependents')).toBe('Bana bağımlı');
  });

  it('pilin çizgisi hedefi bildirir ve bedelini yazar', () => {
    const { el, calls, modal } = open(tradeWorld());
    const s = slider(el, 'energy');
    expect([s.min, s.max, s.step, s.value]).toEqual(['0', '180', '5', '45']);
    expect(card(el).querySelector<HTMLElement>('.supply-cost')!.hidden).toBe(true);
    s.value = '90';
    s.dispatchEvent(new Event('input', { bubbles: true }));
    expect(calls).toEqual(['stock:energy:90']);
    modal.update(setSupply(tradeWorld(), 'TUR', { energy: { target: 90 } }));
    expect(visibleText(card(el))).toMatch(/Hedef 90 gün · Doldurma .* · yılda/);
  });

  it('çizgi tutulurken gelen günlük yenileme değeri ezmez, bırakınca durumdaki yazılır', () => {
    const { el, modal } = open(tradeWorld());
    const s = slider(el, 'energy');
    s.dispatchEvent(new Event('pointerdown'));
    s.value = '120';
    s.dispatchEvent(new Event('input'));
    modal.update(setSupply(tradeWorld(), 'TUR', { energy: { target: 60 } }));
    expect(s.value).toBe('120');
    s.dispatchEvent(new Event('pointerup'));
    expect(s.value).toBe('60');
  });

  it('Ayrıntı, stokun neden dolmadığını ve hedefin üstündeki stoku söyler', () => {
    const text = (energy: Partial<GoodSupply>) => {
      const { el } = open(setSupply(tradeWorld(), 'TUR', { energy }));
      toggle(el);
      return el.querySelector('.trade-stock-cost')!.textContent;
    };
    expect(text({ stock: 45, target: 90, blocked: ['IRQ'], cut: 0.5 })).toBe('Kesinti ithalatın %10’unu bulduğu için stok şimdi dolmuyor.');
    expect(text({ stock: 180, target: 45 })).toBe('Stok hedefin üstünde: fazlası kullanıldıkça azalır, bedeli yoktur.');
    expect(text({ stock: 45, target: 90 })).toMatch(/^Doldurma .* · tutma yılda/);
  });

  it('bayrağa basınca pencere kapanır, ülke seçilir; Kapat ve arka plan kapatır', () => {
    const { el, calls } = open(tradeWorld());
    card(el).querySelector<HTMLButtonElement>('.supplier-flag')!.click();
    expect(calls).toEqual(['close', 'select:IRQ']);
    buttonWith(el, 'Kapat').click();
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(calls.slice(2)).toEqual(['close', 'close']);
  });

  it('kısıtla ve kaldır doğru ülke ve malla çağrılır; engelde nedeni yazar', () => {
    const { el, calls, modal } = open(exporter);
    const pane = dependents(el);
    expect(pane.textContent).toContain('-15'.replace('-', '−'));
    expect(row(pane).textContent).toContain('%10');
    buttonWith(row(pane), 'Kısıtla').click();
    expect(calls).toEqual(['restrict:DEU:industry:true']);
    modal.update({ ...exporter, trade: { ...exporter.trade!, restrictions: { 'TUR>DEU:industry': { by: 'TUR', target: 'DEU', good: 'industry', since: 0, until: null } } } });
    buttonWith(row(pane), 'Kaldır').click();
    expect(calls[1]).toBe('restrict:DEU:industry:false');
    modal.update({ ...exporter, countries: { ...exporter.countries, TUR: { ...exporter.countries.TUR, diplomaticCapital: 0 } } });
    const blocked = buttonWith(row(pane), 'Kısıtla');
    expect(blocked.disabled).toBe(true);
    blocked.click();
    expect(calls).toHaveLength(2);
    expect(row(pane).textContent).toContain('Diplomatik sermaye yetersiz');
  });

  it('GSYİH değişince bağımlı satırları yerinde güncellenir: süren tıklama ve odak kaybolmaz', () => {
    const { el, modal, calls } = open(exporter);
    const b = buttonWith(dependents(el), 'Kısıtla');
    b.focus();
    modal.update({ ...exporter, countries: { ...exporter.countries, DEU: { ...exporter.countries.DEU, gdp: exporter.countries.DEU.gdp * 3 } } });
    expect(b.isConnected).toBe(true);
    expect(document.activeElement).toBe(b);
    b.click();
    expect(calls).toHaveLength(1);
  });

  it('gün geçince bayraklar aynı düğüm kalır', () => {
    const { el, modal } = open(tradeWorld());
    const flag = card(el).querySelector('.supplier-flag');
    modal.update(cut);
    expect([...card(el).querySelectorAll('.supplier-flag')]).toContain(flag);
  });

  it('ticaret verisi olmayan durumda çökmez', () => {
    const { el, modal } = open({ ...tradeWorld(), trade: undefined });
    const empty = [...el.querySelectorAll('p')].find((p) => p.textContent === 'Ticaret verisi yok.')!;
    expect(empty.hidden).toBe(false);
    expect(el.querySelector<HTMLElement>('.tabs')!.hidden).toBe(true);
    modal.update(tradeWorld());
    expect(empty.hidden).toBe(true);
    expect(slider(el, 'energy').value).toBe('45');
  });

  it('kendine yeten ülkede pil dolu ve sabittir', () => {
    const self = { self: 1, shares: {} };
    const { el } = open(setSupply(tradeWorld(), 'TUR', { energy: self, food: self, industry: self, chips: self }));
    for (let i = 0; i < 4; i++) {
      expect(card(el, i).textContent).toContain('Yeterli');
      expect(card(el, i).querySelector('input')!.hidden).toBe(true);
      expect(card(el, i).querySelectorAll('.supplier-flag')).toHaveLength(0);
    }
    toggle(el);
    expect(visibleText(el)).toContain('kendine yetiyor');
    expect(visibleText(el)).not.toMatch(/NaN|Infinity/);
  });
});

describe('ticaretin öteki girişleri', () => {
  it('ülke paneli iki yöndeki en yüksek bağımlılığı yazar; %1 altında yazmaz', () => {
    const text = (s: GameState, id: string) => {
      const p = createCountryPanel();
      p.update(s, id, []);
      return p.el.textContent!;
    };
    const none = { energy: { shares: {} }, food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } };
    const s = setSupply(tradeWorld(), 'IRQ', { ...none, industry: { self: 0.6, shares: { TUR: 0.1, DEU: 0.9 } } });
    expect(text(s, 'IRQ')).toContain('Sen ona enerjide %36, o sana sanayi ürününde %4 bağımlı');
    expect(text(setSupply(s, 'IRQ', { industry: { shares: { TUR: 0.01, DEU: 0.99 } } }), 'IRQ')).toContain('Sen ona enerjide %36 bağımlı');
    const apart = setSupply(setSupply(s, 'GEO', none), 'TUR', { food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } });
    expect(text(apart, 'GEO')).not.toContain('bağımlı');
    expect(text(s, 'TUR')).not.toContain('Sen ona');
  });

  it('tedarik kayıtları haber akışında nedeni ne olursa olsun Ekonomi sınıfındadır', () => {
    const log = createLogPanel({ onSelectCountry() {} });
    const texts = ['Enerji kesintisi: Rusya ile savaş yüzünden ihtiyacının %23 kadarı kesildi.', 'Çip stoğu tükendi: ihtiyacının %9 kadarı karşılanamıyor.', 'Rusya sana gıda satışını kısıtladı', 'Rusya ülkesine yaptırım uygulandı'];
    log.update(texts.map((text, i) => ({ day: i, countryId: 'TUR', text })));
    [...log.el.querySelectorAll('button')].find((b) => b.textContent!.startsWith('Ekonomi'))!.click();
    for (const t of texts.slice(0, 3)) expect(log.el.textContent).toContain(t);
    expect(log.el.textContent).not.toContain(texts[3]);
  });

  it('kısayol listesinde B vardır', () => {
    const noop = () => {};
    const settings = createSettingsModal(DEFAULT_SETTINGS, { desktop: false, onChange: noop, onClose: noop, onQuit: noop });
    const keys = [...settings.querySelectorAll('.shortcut-key')];
    expect(keys.find((k) => k.textContent === 'B')!.nextElementSibling!.textContent).toBe('Ticaret');
  });
});

describe('geçitler sekmesi', () => {
  const g = realWorld();
  const name = (id: string) => g.countries[id].name;
  const show = (state: GameState) => {
    const view = open(state);
    buttonWith(view.el, 'Geçitler').click();
    return view;
  };
  const row = (el: ParentNode, strait: string) => el.querySelector<HTMLElement>(`[data-strait="${strait}"]`)!;
  const visible = (el: ParentNode) => [...el.querySelectorAll('button')].filter((b) => !b.closest('[hidden]')).map((b) => b.textContent);

  it('yedi satır: denetleyen, ihtiyaç ve durum yazıyla', () => {
    const { el } = show(g);
    const rows = [...el.querySelectorAll<HTMLElement>('[data-strait]')];
    expect(rows).toHaveLength(7);
    expect(rows[1].textContent).toMatch(new RegExp(`Hürmüz.*${name('IRN')}, ${name('OMN')}.*ihtiyacının %[\\d,]+ kadarı \\(.+\\).*● açık`));
    expect(visible(rows[1])).toEqual([name('IRN'), name('OMN')]);
    expect(visible(rows[0])).toEqual([name('TUR'), 'Bu ülkeye kapat', 'Herkese kapat']);
    expect(row(open(close(g, 'hormuz', 'IRN')).el, 'hormuz').textContent).toContain(`✕ herkese kapalı (${name('IRN')})`);
  });

  it('herkese kapatma önce bedelini gösterir, sonra uygular', () => {
    const { el, calls } = show(g);
    const bosphorus = row(el, 'bosphorus');
    const all = buttonWith(bosphorus, 'Herkese kapat');
    all.click();
    expect(calls).toEqual([]);
    expect(all.getAttribute('aria-expanded')).toBe('true');
    expect(bosphorus.textContent).toMatch(/\d+ ülkeyle ilişki düşer \(en çok .+ −25\) · itibar −30 · tehdit \+15 · enerji fiyatı \+%10 · sermaye 20, sonra 30 günde bir 25/);
    buttonWith(bosphorus, 'Vazgeç').click();
    expect(visible(bosphorus)).not.toContain('Kapat');
    all.click();
    buttonWith(bosphorus, 'Kapat').click();
    expect(calls).toEqual(['strait:bosphorus:close:null']);
    expect(visible(bosphorus)).not.toContain('Kapat');
  });

  it('seçili ülkeye kapatır; hedef etiketinden yeniden açar', () => {
    const { el, calls, modal } = show(g);
    const bosphorus = row(el, 'bosphorus');
    const select = bosphorus.querySelector('select')!;
    select.value = 'RUS';
    buttonWith(bosphorus, 'Bu ülkeye kapat').click();
    expect(calls).toEqual(['strait:bosphorus:close:RUS']);
    modal.update(close(g, 'bosphorus', 'TUR', { RUS: 'peace' }));
    expect([...select.options].map((o) => o.value)).not.toContain('RUS');
    const free = bosphorus.querySelector<HTMLButtonElement>('[data-key="free:RUS"]')!;
    expect(free.closest('li')!.textContent).toContain(name('RUS'));
    free.click();
    expect(calls.at(-1)).toBe('strait:bosphorus:open:RUS');
    modal.update(close(g, 'bosphorus', 'TUR'));
    expect(visible(bosphorus)).toEqual([name('TUR'), 'Herkese aç']);
    buttonWith(bosphorus, 'Herkese aç').click();
    expect(calls.at(-1)).toBe('strait:bosphorus:open:null');
  });

  it('günlük yenileme açık önizlemeyi, seçimi ve odağı bozmaz', () => {
    const { el, modal } = show(g);
    const bosphorus = row(el, 'bosphorus');
    const select = bosphorus.querySelector('select')!;
    select.value = 'UKR';
    const all = buttonWith(bosphorus, 'Herkese kapat');
    all.click();
    const confirm = buttonWith(bosphorus, 'Kapat');
    confirm.focus();
    modal.update(stepTrade({ ...setSupply(g, 'BGR', { industry: { self: 0.5 } }), day: 1 }));
    expect(document.activeElement).toBe(confirm);
    expect(confirm.isConnected && !confirm.closest('[hidden]')).toBe(true);
    expect(select.isConnected).toBe(true);
    expect(select.value).toBe('UKR');
  });

  it('engelde düğme kapalıdır ve nedeni yazılıdır', () => {
    const poor: GameState = { ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, diplomaticCapital: 3 } } };
    const { el, calls } = show(poor);
    const all = buttonWith(row(el, 'bosphorus'), 'Herkese kapat');
    expect(all.disabled).toBe(true);
    all.click();
    expect(row(el, 'bosphorus').textContent).toContain('Diplomatik sermaye yetersiz (3/20)');
    expect(calls).toEqual([]);
    const forced: GameState = { ...g, trade: { ...g.trade!, forced: { bosphorus: { by: 'USA', against: 'TUR', until: 40 } } } };
    const held = row(show(forced).el, 'bosphorus');
    expect(buttonWith(held, 'Bu ülkeye kapat').disabled).toBe(true);
    expect(held.textContent).toContain(`⚓ ${name('USA')} açık tutuyor (40 gün)`);
  });

  it('kapalı yabancı geçitte zorla açma', () => {
    const shut = close(g, 'hormuz', 'IRN');
    const fleet = (navy: number): GameState => ({ ...shut, countries: { ...shut.countries, TUR: { ...shut.countries.TUR, forces: { ...shut.countries.TUR.forces, navy } } } });
    const strong = show(fleet(100000));
    buttonWith(row(strong.el, 'hormuz'), 'Zorla aç').click();
    expect(strong.calls).toEqual(['strait:hormuz:force:null']);
    const weak = row(show(fleet(1)).el, 'hormuz');
    expect(buttonWith(weak, 'Zorla aç').disabled).toBe(true);
    expect(weak.textContent).toContain('Donanman yetersiz');
  });

  it('abluka bölümü düşmanı listeler', () => {
    const peace = show(g);
    expect(peace.el.querySelector('.trade-blockades')!.textContent).toContain('Savaşta değilsin.');
    const fighting = war(g, 'TUR', 'GRC');
    const weak: GameState = { ...fighting, countries: { ...fighting.countries, GRC: { ...fighting.countries.GRC, forces: { ...fighting.countries.GRC.forces, navy: 1 } } } };
    const { el, calls, modal } = show(weak);
    const list = el.querySelector('.trade-blockades')!;
    buttonWith(list, 'Abluka kur').click();
    expect(calls).toEqual(['blockade:GRC:true']);
    modal.update(seal(weak, 'TUR', 'GRC'));
    buttonWith(list, 'Ablukayı kaldır').click();
    expect(calls.at(-1)).toBe('blockade:GRC:false');
    modal.update(seal(fighting, 'GRC', 'TUR'));
    expect(list.textContent).toContain('seni ablukada tutuyor');
  });
});
