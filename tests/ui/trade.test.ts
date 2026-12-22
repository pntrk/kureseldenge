// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { stepTrade } from '../../src/sim/trade/flow';
import type { GameState, GoodSupply } from '../../src/sim/types';
import { createDiplomacyPanel, type DiplomacyHandlers } from '../../src/ui/diplomacyPanel';
import { createLogPanel } from '../../src/ui/logPanel';
import { createHud, type HudHandlers } from '../../src/ui/hud';
import { createSettingsModal } from '../../src/ui/settingsModal';
import { createTradeModal } from '../../src/ui/tradeModal';
import { supplyRows } from '../../src/sim/trade/view';
import { createCountryPanel } from '../../src/ui/countryPanel';
import { createEconomyPanel } from '../../src/ui/economyPanel';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { realWorld } from '../realWorld';
import { close, seal, setSupply, tradeWorld, war } from '../sim/trade/world';

const buttonWith = (el: ParentNode, text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === text)!;

function open(state: GameState) {
  const calls: string[] = [];
  const modal = createTradeModal(state, {
    onStockTarget: (good, days) => calls.push(`stock:${good}:${days}`),
    onRestrict: (target, good, on) => calls.push(`restrict:${target}:${good}:${on}`),
    onStrait: (strait, action, target) => calls.push(`strait:${strait}:${action}:${target}`),
    onBlockade: (target, on) => calls.push(`blockade:${target}:${on}`),
    onSelectCountry: (id) => calls.push(`select:${id}`),
    onClose: () => calls.push('close'),
  });
  document.body.replaceChildren(modal.el);
  return { modal, calls, el: modal.el };
}
const slider = (el: ParentNode, good: string) => el.querySelector<HTMLInputElement>(`input[name="stock-${good}"]`)!;
/** Almanya sanayi ürününün yarısını Türkiye'den alır. */
const exporter = setSupply(tradeWorld(), 'DEU', { industry: { self: 0.8, shares: { TUR: 0.5, RUS: 0.5 } } });

describe('ticaret penceresi', () => {
  it('dört mal kartı bağımlılık, stok ve tedarikçi durumunu yazıyla verir', () => {
    const { el } = open(tradeWorld());
    const cards = [...el.querySelectorAll('.trade-card')];
    expect(cards.map((c) => c.querySelector('h3')!.textContent)).toEqual(['Enerji', 'Gıda', 'Sanayi ürünü', 'Çip']);
    expect(cards[0].textContent).toContain('dışa bağımlılık %72');
    expect(cards[0].textContent).toContain('stok 45 gün');
    const rows = [...cards[0].querySelectorAll('.trade-supplier')].map((r) => r.textContent!);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.includes('IRQ'))).toMatch(/%36.*kara.*● açık/);
    expect(el.textContent).toContain('Paylar oyun içi tahmindir');
  });

  it('kesintide nedeni, telafi edilemeyen açığı ve stokun ömrünü yazar', () => {
    const cut = stepTrade({ ...imposeSanction(tradeWorld(), 'TUR', 'IRQ'), day: 1 });
    const { el } = open(cut);
    const card = el.querySelector('.trade-card')!;
    expect(card.textContent).toContain('✕ yaptırım');
    expect(card.textContent).toMatch(/İhtiyacının %36 kadarı kesik/);
    expect(card.textContent).toMatch(/Stok \d+ gün yeter/);
    const dry = open(setSupply(cut, 'TUR', { energy: { stock: 0 } })).el.querySelector('.trade-card')!;
    expect(dry.textContent).toMatch(/Stok bitti.*%27/);
  });

  it('stok kaydırıcısı hedefi bildirir ve bedelini yazar', () => {
    const { el, calls, modal } = open(tradeWorld());
    const s = slider(el, 'energy');
    expect([s.min, s.max, s.step, s.value]).toEqual(['0', '180', '5', '45']);
    s.value = '90';
    s.dispatchEvent(new Event('input', { bubbles: true }));
    expect(calls).toEqual(['stock:energy:90']);
    modal.update(setSupply(tradeWorld(), 'TUR', { energy: { target: 90 } }));
    expect(el.querySelector('.trade-card')!.textContent).toMatch(/hedef 90 gün/i);
    expect(el.querySelector('.trade-card')!.textContent).toMatch(/doldurma.*\$/i);
  });

  it('bağımlılar sekmesinde kısıtlama konur, kaldırılır; engelde düğme kapalıdır', () => {
    const { el, calls, modal } = open(exporter);
    buttonWith(el, 'Bana bağımlı olanlar').click();
    const row = () => [...el.querySelectorAll<HTMLElement>('.trade-dependent')].find((r) => r.textContent!.includes('DEU') && r.textContent!.includes('Sanayi'))!;
    expect(row().textContent).toMatch(/%10/);
    buttonWith(row(), 'İhracatı kısıtla').click();
    expect(calls).toEqual(['restrict:DEU:industry:true']);

    modal.update({ ...exporter, trade: { ...exporter.trade!, restrictions: { 'TUR>DEU:industry': { by: 'TUR', target: 'DEU', good: 'industry', since: 0, until: null } } } });
    buttonWith(row(), 'Kısıtlamayı kaldır').click();
    expect(calls[1]).toBe('restrict:DEU:industry:false');

    const poor = { ...exporter, countries: { ...exporter.countries, TUR: { ...exporter.countries.TUR, diplomaticCapital: 0 } } };
    modal.update(poor);
    const blocked = buttonWith(row(), 'İhracatı kısıtla');
    expect(blocked.disabled).toBe(true);
    blocked.click();
    expect(calls).toHaveLength(2);
    expect(row().textContent).toContain('Diplomatik sermaye yetersiz');
  });

  it('GSYİH değişince bağımlı satırları yerinde güncellenir: süren tıklama kaybolmaz', () => {
    const { el, modal, calls } = open(exporter);
    buttonWith(el, 'Bana bağımlı olanlar').click();
    const b = buttonWith(el.querySelector('.trade-dependents')!, 'İhracatı kısıtla');
    const grown = { ...exporter, countries: { ...exporter.countries, DEU: { ...exporter.countries.DEU, gdp: exporter.countries.DEU.gdp * 3 } } };
    modal.update(grown);
    expect(b.isConnected).toBe(true);
    b.click();
    expect(calls).toHaveLength(1);
  });

  it('kart, stokun neden dolmadığını ve hedefin üstündeki stoku söyler', () => {
    const text = (energy: Partial<GoodSupply>) => open(setSupply(tradeWorld(), 'TUR', { energy })).el.querySelector('.trade-stock-cost')!.textContent;
    expect(text({ stock: 45, target: 90, blocked: ['IRQ'], cut: 0.5 })).toBe('Kesinti ithalatın %10’unu bulduğu için stok şimdi dolmuyor.');
    expect(text({ stock: 180, target: 45 })).toBe('Stok hedefin üstünde: fazlası kullanıldıkça azalır, bedeli yoktur.');
    expect(text({ stock: 45, target: 90 })).toMatch(/^Doldurma .* · tutma yılda/);
  });

  it('günlük yenilemede açık sekme, odaktaki kaydırıcı ve düğme korunur', () => {
    const { el, modal } = open(exporter);
    const s = slider(el, 'food');
    s.focus();
    s.value = '120';
    modal.update({ ...exporter, day: 5 });
    expect(document.activeElement).toBe(s);
    expect(s.isConnected).toBe(true);
    expect(s.value).toBe('120'); // sürüklenen kaydırıcı geri atlamaz

    buttonWith(el, 'Bana bağımlı olanlar').click();
    const b = buttonWith(el.querySelector('.trade-dependents')!, 'İhracatı kısıtla');
    const key = b.dataset.key;
    b.focus();
    modal.update(setSupply({ ...exporter, day: 6 }, 'DEU', { industry: { self: 0.7 } }));
    expect(el.querySelector<HTMLElement>('.trade-dependents')!.hidden).toBe(false);
    expect((document.activeElement as HTMLElement).dataset.key).toBe(key);
  });

  it('tedarikçi adı ülkeye götürür; Kapat ve arka plan kapatır', () => {
    const { el, calls } = open(tradeWorld());
    buttonWith(el.querySelector('.trade-card')!, 'IRQ').click();
    expect(calls).toEqual(['close', 'select:IRQ']);
    buttonWith(el, 'Kapat').click();
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(calls.slice(2)).toEqual(['close', 'close']);
  });

  it('ticaret verisi olmayan durumda çökmez', () => {
    const { el, modal } = open({ ...tradeWorld(), trade: undefined });
    const empty = [...el.querySelectorAll('p')].find((p) => p.textContent === 'Ticaret verisi yok.')!;
    expect(empty.hidden).toBe(false);
    expect(el.querySelector<HTMLElement>('.tabs')!.hidden).toBe(true);
    modal.update(tradeWorld());
    expect(empty.hidden).toBe(true);
    expect(el.querySelector<HTMLElement>('.tabs')!.hidden).toBe(false);
    expect(slider(el, 'energy').value).toBe('45');
  });

  it('kendine yeten ülkede kart bunu söyler, kaydırıcı göstermez', () => {
    const { el } = open(setSupply(tradeWorld(), 'TUR', { food: { self: 1, shares: {} } }));
    const food = el.querySelectorAll<HTMLElement>('.trade-card')[1];
    expect(food.textContent).toContain('kendine yetiyor');
    expect(slider(food, 'food').closest<HTMLElement>('.trade-stock')!.hidden).toBe(true);
  });
});

describe('ticaretin öteki girişleri', () => {
  const panel = (state: GameState, target: string) => {
    const none = () => ({ accepted: false, score: 0, threshold: 0, reasons: [] });
    const handlers = { onPropose: none, onCancel() {}, onSanction() {}, onAid() {}, onBuyArms: none, onExportArms: none } satisfies DiplomacyHandlers;
    const p = createDiplomacyPanel(handlers);
    p.update(state, target);
    return p.el;
  };

  it('yaptırım düğmesinin altında iki tarafın açığı yazar', () => {
    const s = setSupply(tradeWorld(), 'IRQ', { energy: { self: 1, shares: {} }, food: { self: 0.5, shares: { TUR: 0.6, DEU: 0.4 } }, industry: { self: 0.6, shares: { DEU: 1 } }, chips: { self: 0, shares: { TUR: 0.004, DEU: 0.996 } } });
    const only = setSupply(s, 'TUR', { food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } });
    // Irak enerji satışının %61'ini (× %1 × 0,75), Türkiye çip satışının tümünü (%1) ve gıda satışının %91'ini (× %4 × 0,75) yitirir
    expect(panel(only, 'IRQ').querySelector('.sanction-preview')!.textContent).toBe('Onlara: gıda %30 açık, satış kaybı yılda −%0,5 · Sana: enerji %36 açık, satış kaybı yılda −%3,7');
  });

  it('yalnız satış kaybı olan yaptırım da bedelini söyler; ticaret zaten kesikse bunu yazar', () => {
    const none = { energy: { shares: {} }, food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } };
    let s = tradeWorld(none);
    for (const id of ['DEU', 'IRQ', 'RUS']) s = setSupply(s, id, none);
    s = setSupply(s, 'GEO', { ...none, chips: { self: 0.996, shares: { TUR: 1 } } });
    expect(panel(s, 'GEO').querySelector('.sanction-preview')!.textContent).toBe('Sana: satış kaybı yılda −%1');
    expect(panel(imposeSanction(s, 'GEO', 'TUR'), 'GEO').querySelector('.sanction-preview')!.textContent).toBe('Aranızdaki ticaret zaten kesik; yaptırım yeni açık doğurmaz.');
  });

  it('kayda değer ticaret yoksa bunu söyler; yaptırım sürerken önizleme çıkmaz', () => {
    const s = setSupply(setSupply(tradeWorld(), 'GEO', { energy: { shares: {} }, food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } }), 'TUR', { food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } });
    expect(panel(s, 'GEO').querySelector('.sanction-preview')!.textContent).toBe('Aranızda kayda değer ticaret yok.');
    expect(panel(imposeSanction(s, 'TUR', 'GEO'), 'GEO').querySelector('.sanction-preview')).toBeNull();
  });

  it('ekonomi sekmesi dört malı tek satırla özetler ve pencereyi açar', () => {
    let opened = 0;
    const eco = createEconomyPanel({ onTax() {}, onSpending() {}, onTrade: () => opened++ });
    const s = stepTrade({ ...imposeSanction(tradeWorld(), 'TUR', 'IRQ'), day: 1 });
    eco.update(s.countries.TUR, [], 1, supplyRows(s, 'TUR'));
    const box = eco.el.querySelector<HTMLButtonElement>('.trade-mini')!;
    const rows = [...box.querySelectorAll('.trade-mini-row')].map((r) => r.textContent!);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatch(/^Enerji.*%72 dışa bağımlı.*✕ %36 kesik/);
    expect(rows[1]).toContain('● açık');
    box.click();
    expect(opened).toBe(1);
    eco.update(s.countries.TUR, []);
    expect(box.hidden).toBe(true);
  });

  it('ülke paneli iki yöndeki en yüksek bağımlılığı yazar; %1 altında yazmaz', () => {
    const text = (s: GameState, id: string) => {
      const p = createCountryPanel({ onFocusPlayer() {} });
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
    const log = createLogPanel({ onSelectCountry() {}, onToggleCollapse() {} });
    const texts = ['Enerji kesintisi: Rusya ile savaş yüzünden ihtiyacının %23 kadarı kesildi.', 'Çip stoğu tükendi: ihtiyacının %9 kadarı karşılanamıyor.', 'Rusya sana gıda satışını kısıtladı', 'Rusya ülkesine yaptırım uygulandı'];
    log.update(texts.map((text, i) => ({ day: i, countryId: 'TUR', text })));
    [...log.el.querySelectorAll('button')].find((b) => b.textContent!.startsWith('Ekonomi'))!.click();
    for (const t of texts.slice(0, 3)) expect(log.el.textContent).toContain(t);
    expect(log.el.textContent).not.toContain(texts[3]);
  });

  it('üst çubukta Ticaret düğmesi, kısayol listesinde B vardır', () => {
    let opened = 0;
    const noop = () => {};
    const handlers = { onSpeed: noop, onFocusPlayer: noop, onJumpCountry: noop, onOpenHq: noop, onOpenTech: noop, onTrade: () => opened++, onRankings: noop, onSaves: noop, onToggleSound: () => false, onSources: noop, initialMuted: false } satisfies HudHandlers;
    buttonWith(createHud(handlers).el, 'Ticaret').click();
    expect(opened).toBe(1);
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
