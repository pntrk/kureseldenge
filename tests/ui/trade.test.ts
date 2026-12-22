// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { stepTrade } from '../../src/sim/trade/flow';
import type { GameState } from '../../src/sim/types';
import { createDiplomacyPanel, type DiplomacyHandlers } from '../../src/ui/diplomacyPanel';
import { createHud, type HudHandlers } from '../../src/ui/hud';
import { createSettingsModal } from '../../src/ui/settingsModal';
import { createTradeModal } from '../../src/ui/tradeModal';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { setSupply, tradeWorld } from '../sim/trade/world';

const buttonWith = (el: ParentNode, text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === text)!;

function open(state: GameState) {
  const calls: string[] = [];
  const modal = createTradeModal(state, {
    onStockTarget: (good, days) => calls.push(`stock:${good}:${days}`),
    onRestrict: (target, good, on) => calls.push(`restrict:${target}:${good}:${on}`),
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
    expect(panel(only, 'IRQ').querySelector('.sanction-preview')!.textContent).toBe('Onlara: gıda %30 açık · Sana: enerji %36 açık');
  });

  it('kayda değer ticaret yoksa bunu söyler; yaptırım sürerken önizleme çıkmaz', () => {
    const s = setSupply(setSupply(tradeWorld(), 'GEO', { energy: { shares: {} }, food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } }), 'TUR', { food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } });
    expect(panel(s, 'GEO').querySelector('.sanction-preview')!.textContent).toBe('Aranızda kayda değer ticaret yok.');
    expect(panel(imposeSanction(s, 'TUR', 'GEO'), 'GEO').querySelector('.sanction-preview')).toBeNull();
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
