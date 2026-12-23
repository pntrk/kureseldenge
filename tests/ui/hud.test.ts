// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { FinderGoal } from '../../src/game/finder';
import type { MenuId } from '../../src/game/indicators';
import { createGame } from '../../src/sim/game';
import type { Country, GameState } from '../../src/sim/types';
import { createHud, type HudHandlers } from '../../src/ui/hud';
import { makeCountry } from '../helpers';

const game = (me: Partial<Country> = {}): GameState => createGame([makeCountry({ id: 'TUR', name: 'Türkiye', ...me }), makeCountry({ id: 'GRC', name: 'Yunanistan' })], 'TUR');
const handlers = (over: Partial<HudHandlers> = {}): HudHandlers => ({
  onSpeed: () => {},
  onFind: () => {},
  onRemedy: () => {},
  onRankings: () => {},
  onSettings: () => {},
  onOpen: () => {},
  onMenu: () => {},
  ...over,
});
const mount = (over: Partial<HudHandlers> = {}, state = game()) => {
  const hud = createHud(handlers(over));
  document.body.replaceChildren(hud.el);
  hud.update(state, 1);
  const rings = () => [...hud.el.querySelectorAll<HTMLButtonElement>('.ring')];
  const pop = () => hud.el.querySelector<HTMLElement>('.gauge-pop')!;
  return { hud, rings, pop };
};
const withReasons = (state: GameState): GameState => ({
  ...state,
  lastChanges: [{ stat: 'stability', delta: -0.2, reasons: [{ label: 'Yüksek vergi', amount: -0.3 }, { label: 'Sağlık', amount: 0.1 }] }],
});

afterEach(() => document.body.replaceChildren());

describe('üst çubuk', () => {
  it('altı halkayı gösterir; eski sayılar ve düğmeler üst çubukta yoktur', () => {
    const { hud, rings } = mount();
    expect(rings()).toHaveLength(6);
    const text = hud.el.textContent!;
    for (const old of ['GSYİH', 'Borç', 'Güç', 'Ses', 'Kaynaklar', 'Kayıt', 'Ar-Ge']) expect(text).not.toContain(old);
    expect((hud.el.textContent!.match(/\p{L}{2,}/gu) ?? []).length).toBeLessThanOrEqual(14);
    for (const b of hud.el.querySelectorAll('button')) if (!b.closest('[hidden]')) expect(b.getAttribute('aria-label') ?? b.textContent).toBeTruthy();
  });

  it('tarih gösterir ve hız düğmesi çalışır', () => {
    const speeds: number[] = [];
    const { hud } = mount({ onSpeed: (s) => speeds.push(s) }, { ...game(), day: 31 });
    expect(hud.el.querySelector('.hud-date-long')!.textContent).toBe('1 Şubat 2025');
    expect(hud.el.querySelector('.hud-date-short')!.textContent).toBe('1 Şub 2025');
    [...hud.el.querySelectorAll('button')].find((b) => b.textContent === '2x')!.click();
    hud.el.querySelector<HTMLButtonElement>('.hud-speed-btn')!.click();
    expect(speeds).toEqual([2, 0]);
  });

  it('bekletmede seçili hızı göstermeye devam eder ve bekleme işareti koyar', () => {
    const { hud } = mount();
    hud.update(game(), 4, true);
    expect(hud.el.querySelector('.hud-speed-btn.active')!.textContent).toBe('4x');
    expect(hud.el.querySelector('.hud-speed')!.classList.contains('is-held')).toBe(true);
    hud.update(game(), 4, false);
    expect(hud.el.querySelector('.hud-speed')!.classList.contains('is-held')).toBe(false);
  });

  it('gün ilerleyince halka düğümleri korunur; tehdit 0 → 12 → 0 iken yedinci halka eklenir ve kalkar', () => {
    const { hud, rings } = mount();
    const before = rings();
    hud.update(game({ threat: 12 }), 1);
    expect(rings()).toHaveLength(7);
    expect(rings().slice(0, 6)).toEqual(before);
    expect(rings()[6].getAttribute('aria-label')).toBe('Tehdit: 12');
    hud.update(game({ stability: 41 }), 1);
    expect(rings()).toEqual(before);
    expect(before[0].textContent).toContain('41');
  });

  it('halkaya basınca nedenler ve panele giden düğme açılır; ikinci basış, dışarı basış ve closePopover kapatır', () => {
    const opened: MenuId[] = [];
    const { hud, rings, pop } = mount({ onOpen: (id) => opened.push(id) }, withReasons(game()));
    expect(pop().hidden).toBe(true);
    rings()[0].click();
    expect(pop().hidden).toBe(false);
    expect(rings()[0].getAttribute('aria-expanded')).toBe('true');
    expect(pop().textContent).toContain('İstikrar');
    expect([...pop().querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Yüksek vergi-0,30', 'Sağlık+0,10']);
    rings()[0].click();
    expect(pop().hidden).toBe(true);
    expect(rings()[0].getAttribute('aria-expanded')).toBe('false');
    expect(hud.closePopover()).toBe(false);
    rings()[3].click();
    rings()[4].click(); // başka halka: kutu ona geçer
    expect(pop().textContent).toContain('Sermaye');
    expect(rings()[3].getAttribute('aria-expanded')).toBe('false');
    expect(hud.closePopover()).toBe(true);
    rings()[0].click();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(pop().hidden).toBe(true);
    rings()[0].click();
    pop().querySelector<HTMLButtonElement>('.gauge-pop-go')!.click();
    expect(opened).toEqual(['economy']);
    expect(pop().hidden).toBe(true);
  });

  it('açıklama kutusu açıkken değer güncellenir, kutu kapanmaz, odak kaybolmaz', () => {
    const { hud, rings, pop } = mount({}, withReasons(game()));
    rings()[0].click();
    const go = pop().querySelector<HTMLButtonElement>('.gauge-pop-go')!;
    go.focus();
    hud.update(withReasons(game({ stability: 41 })), 1);
    expect(pop().hidden).toBe(false);
    expect(pop().textContent).toContain('41');
    expect(document.activeElement).toBe(go);
  });

  it('kutusu açık olan halka kalkınca kutu da kapanır', () => {
    const { hud, rings, pop } = mount({}, game({ threat: 12 }));
    rings()[6].click();
    expect(pop().hidden).toBe(false);
    hud.update(game(), 1);
    expect(pop().hidden).toBe(true);
  });

  it('arama simgesi kutuyu açar, Enter ülkeye atlar ve kutuyu kapatır; focusSearch da açar', () => {
    const goals: FinderGoal[] = [];
    const { hud } = mount({ onFind: (goal) => goals.push(goal) });
    const box = hud.el.querySelector<HTMLElement>('.hud-search')!;
    const input = hud.el.querySelector<HTMLInputElement>('.hud-search-input')!;
    expect(box.hidden).toBe(true);
    hud.el.querySelector<HTMLButtonElement>('.hud-search-btn')!.click();
    expect(box.hidden).toBe(false);
    expect(document.activeElement).toBe(input);
    input.value = 'yuna';
    input.dispatchEvent(new Event('input'));
    expect(hud.el.querySelector('.hud-search-results')!.textContent).toContain('Yunanistan');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(goals).toEqual([{ kind: 'country', id: 'GRC' }]);
    expect(box.hidden).toBe(true);
    hud.focusSearch();
    expect(box.hidden).toBe(false);
    expect(input.value).toBe('');
    expect(hud.closePopover()).toBe(true);
    expect(box.hidden).toBe(true);
  });

  it('sıralama, ayarlar ve telefon menüsü düğmeleri bildirir', () => {
    const calls: string[] = [];
    const { hud } = mount({ onRankings: () => calls.push('sıra'), onSettings: () => calls.push('ayar'), onMenu: () => calls.push('menü') });
    for (const label of ['Sıralama', 'Ayarlar', 'Menü']) hud.el.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!.click();
    expect(calls).toEqual(['sıra', 'ayar', 'menü']);
  });
});
