// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { stepTrade } from '../../src/sim/trade/flow';
import type { Country, GameState, GoodSupply } from '../../src/sim/types';
import { createLogPanel } from '../../src/ui/logPanel';
import { createSettingsModal } from '../../src/ui/settingsModal';
import { createTradeModal } from '../../src/ui/tradeModal';
import { createCountryPanel } from '../../src/ui/countryPanel';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { realWorld } from '../realWorld';
import { visibleText } from './visible';
import { close, setSupply, tradeWorld, war } from '../sim/trade/world';

const buttonWith = (el: ParentNode, text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === text)!;

let clock = 0;
function open(state: GameState, tab?: 'dependents' | 'straits') {
  const calls: string[] = [];
  const modal = createTradeModal(state, {
    onStockTarget: (good, days) => calls.push(`stock:${good}:${days}`),
    onRestrict: (target, good, on) => calls.push(`restrict:${target}:${good}:${on}`),
    onStrait: (c) => calls.push(`strait:${c.kind}:${c.strait}:${c.target}`),
    onTile: (c) => calls.push(`tile:${c.kind}:${c.target}`),
    onSelectCountry: (id) => calls.push(`select:${id}`),
    onClose: () => calls.push('close'),
    now: () => (clock += 1000),
  }, tab);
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

describe('geçit hattı', () => {
  const g = realWorld();
  const name = (id: string) => g.countries[id].name;
  const patch = (s: GameState, id: string, c: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...c } } });
  const navy = (s: GameState, id: string, ships: number) => patch(s, id, { forces: { ...s.countries[id].forces, navy: ships } });
  const show = (state: GameState, tab?: 'straits') => {
    const view = open(state, tab);
    const pane = view.el.querySelector<HTMLElement>('.straits')!;
    const lights = () => [...pane.querySelectorAll<HTMLButtonElement>('.strait-light')];
    const light = (text: string) => lights().find((b) => b.textContent!.includes(text))!;
    const shown = () => [...pane.querySelectorAll('button')].filter((b) => !b.closest('[hidden]'));
    const press = (text: string) => (shown().find((b) => b.querySelector('.tile-label')?.textContent === text) ?? shown().find((b) => b.textContent!.includes(text)))!.click();
    return { ...view, pane, lights, light, shown, press, text: () => visibleText(pane) };
  };
  const selected = (t: ReturnType<typeof show>) => t.lights().filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);

  it('yedi ışık; denetimindeki seçili gelir, sorunlu olan varsa o', () => {
    const t = show(g);
    expect(t.lights()).toHaveLength(7);
    expect(selected(t)).toEqual([expect.stringContaining('Türk Boğazları')]);
    expect(t.light('Hürmüz').textContent).toContain('✓');
    const shut = show(close(g, 'hormuz', 'IRN'));
    expect(selected(shut)).toEqual([expect.stringContaining('Hürmüz')]);
    expect(shut.light('Hürmüz').textContent).toContain('✕');
    expect(shut.light('Hürmüz').className).toContain('tone-bad');
    expect(shut.text()).toContain(`herkese kapalı (${name('IRN')})`);
  });

  it('hiçbir geçidi denetlemeyen ülkede, sorun yokken seçim yoktur; ışığa basınca açılır', () => {
    const t = show({ ...g, playerId: 'BRA' });
    expect(selected(t)).toEqual([]);
    t.press('Hürmüz');
    expect(selected(t)).toEqual([expect.stringContaining('Hürmüz')]);
    expect(t.text()).toContain('Yapılacak iş yok');
  });

  it('ilk görünümün tamamı en çok 60 kelime', () => {
    const { el } = show(g);
    expect((visibleText(el).match(/\p{L}{2,}/gu) ?? []).length).toBeLessThanOrEqual(60);
  });

  it('herkese kapatma özetle onaylanır; Vazgeç önce gelir', () => {
    const t = show(g);
    t.press('Herkese kapat');
    expect(t.calls).toEqual([]);
    expect(t.text()).toContain('30 günde bir');
    const buttons = [...t.pane.querySelectorAll<HTMLButtonElement>('.action-choice button')].filter((b) => !b.closest('[hidden]')).map((b) => b.textContent);
    expect(buttons).toEqual(['Vazgeç', 'Herkese kapat']);
    t.press('Vazgeç');
    expect(t.calls).toEqual([]);
    t.press('Herkese kapat');
    t.pane.querySelector<HTMLButtonElement>('.action-choice .btn-danger')!.click();
    expect(t.calls).toEqual(['strait:closeStrait:bosphorus:null']);
  });

  it('tek ülkeye kapatma listeden; bedeli başta yazar; adıyla kapalı olan karosundan açılır', () => {
    const t = show(war(g, 'TUR', 'RUS'));
    t.press('Tek ülkeye kapat');
    expect(t.text()).toContain('−25');
    const row = t.shown().find((b) => b.textContent!.includes(name('RUS')))!;
    expect(row.textContent).toContain('savaşta, bedelsiz');
    row.click();
    expect(t.calls).toEqual(['strait:closeStrait:bosphorus:RUS']);
    t.modal.update(close(g, 'bosphorus', 'TUR', { RUS: 'peace' }));
    t.press(name('RUS'));
    expect(t.calls.at(-1)).toBe('strait:openStrait:bosphorus:RUS');
  });

  it('karoya çift tıklama açılan listeden ülke seçmez; ülkeye çift tıklama hemen geri açmaz', () => {
    const calls: string[] = [];
    let at = 1000;
    const modal = createTradeModal(g, { onStockTarget() {}, onRestrict() {}, onTile() {}, onSelectCountry() {}, onClose() {}, onStrait: (c) => calls.push(`${c.kind}:${c.target}`), now: () => at });
    document.body.replaceChildren(modal.el);
    const tile = (text: string) => [...modal.el.querySelectorAll<HTMLButtonElement>('.straits .tile')].find((b) => b.textContent!.includes(text))!;
    tile('Tek ülkeye').click();
    at += 150;
    const option = () => modal.el.querySelector<HTMLButtonElement>('.strait-target')!;
    option().click();
    expect(calls).toEqual([]);
    at += 1000;
    option().click();
    expect(calls).toHaveLength(1);
    at += 150;
    tile('Herkese kapat').click(); // ikinci basış listenin yerine gelen karoya düşer
    expect(modal.el.querySelector('.strait-panel .outcome')!.closest('[hidden]')).not.toBeNull();
  });

  it('onaylanan karo kaybolunca odak ilk karoya geçer', () => {
    const t = show(g);
    t.press('Herkese kapat');
    const confirm = t.pane.querySelector<HTMLButtonElement>('.action-choice .btn-danger')!;
    confirm.focus();
    confirm.click();
    t.modal.update(close(g, 'bosphorus', 'TUR'));
    expect(document.activeElement!.className).toContain('tile');
    expect(document.activeElement!.textContent).toContain('Herkese aç');
  });

  it('günlük yenileme seçimi, açık özeti ve odağı bozmaz', () => {
    const t = show(g);
    t.press('Herkese kapat');
    const confirm = t.pane.querySelector<HTMLButtonElement>('.action-choice .btn-danger')!;
    confirm.focus();
    t.modal.update(stepTrade({ ...setSupply(g, 'BGR', { industry: { self: 0.5 } }), day: 1 }));
    expect(document.activeElement).toBe(confirm);
    expect(confirm.closest('[hidden]')).toBeNull();
  });

  it('açılan özet ve ülke listesi görünür yere kaydırılır; günlük yenileme kaydırmaz', () => {
    const seen: string[] = [];
    HTMLElement.prototype.scrollIntoView = function () {
      seen.push(this.textContent!.includes('Vazgeç') ? 'özet' : 'liste');
    };
    try {
      const t = show(g);
      t.press('Herkese kapat');
      t.modal.update({ ...g, day: 1 });
      expect(seen).toEqual(['özet']);
      t.press('Vazgeç');
      t.press('Tek ülkeye kapat');
      expect(seen).toEqual(['özet', 'liste']);
    } finally {
      delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
    }
  });

  it('özet açıkken geçidi başkası zorla açarsa onay kalkar, neden yazar', () => {
    const t = show(g);
    t.press('Herkese kapat');
    t.modal.update({ ...g, trade: { ...g.trade!, forced: { bosphorus: { by: 'USA', against: 'TUR', until: 40 } } } });
    expect(t.pane.querySelector('.action-choice')!.closest('[hidden]')).not.toBeNull();
    expect(t.text()).toContain('açık tutuyor (40 gün)');
    expect(t.calls).toEqual([]);
  });

  it('Esc önce açık özeti ya da listeyi kapatır, sonra pencereyi', () => {
    const t = show(g);
    t.press('Herkese kapat');
    expect(t.modal.back()).toBe(true);
    t.press('Tek ülkeye kapat');
    expect(t.modal.back()).toBe(true);
    expect(t.modal.back()).toBe(false);
    expect(t.text()).toContain('Herkese kapat');
  });

  it('kapalı yabancı geçitte zorla açma özetle; donanma yetmezse nedeni yazar, komut gitmez', () => {
    const shut = close(g, 'hormuz', 'IRN');
    const strong = show(navy(shut, 'TUR', 100_000));
    strong.press('Zorla aç');
    expect(strong.text()).toContain('90 gün açık kalır');
    strong.pane.querySelector<HTMLButtonElement>('.action-choice .btn-danger')!.click();
    expect(strong.calls).toEqual(['strait:forceStrait:hormuz:null']);
    const weak = show(navy(shut, 'TUR', 1));
    weak.press('Zorla aç');
    expect(weak.text()).toContain('Donanman yetersiz');
    expect(weak.calls).toEqual([]);
  });

  it('abluka karosu özetle onaylanır; savaş bitince bölüm kalkar', () => {
    const fighting = navy(navy(war(g, 'TUR', 'GRC'), 'GRC', 5), 'TUR', 5000);
    const t = show(fighting);
    expect(show(g).text()).not.toContain('Abluka');
    t.press(name('GRC'));
    expect(t.calls).toEqual([]);
    const danger = () => [...t.pane.querySelectorAll<HTMLButtonElement>('.action-choice .btn-danger')].find((b) => !b.closest('[hidden]'));
    expect(danger()!.textContent).toBe('Abluka kur');
    danger()!.click();
    expect(t.calls).toEqual(['tile:blockade:GRC']);
    t.press(name('GRC'));
    t.modal.update(g);
    expect(danger()).toBeUndefined();
    expect(t.text()).not.toContain('Abluka');
  });

  it('"straits" istenince Tedarik sekmesinde sorunlu geçit seçilidir', () => {
    const t = show(close(g, 'suez', 'EGY'), 'straits');
    expect(t.el.querySelector('.tab.active')!.textContent).toBe('Tedarik');
    expect(selected(t)).toEqual([expect.stringContaining('Süveyş')]);
  });

  it('kurallar Ayrıntı’da; denetleyen bayrak ülkeye götürür', () => {
    const t = show(g);
    t.el.querySelector<HTMLButtonElement>('.trade-supply .details-toggle')!.click();
    expect(visibleText(t.el)).toContain('donanman iki kat');
    t.pane.querySelector<HTMLButtonElement>('.strait-owner')!.click();
    expect(t.calls).toEqual(['close', 'select:TUR']);
  });
});
