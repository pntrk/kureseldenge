// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/game';
import type { GameState } from '../../src/sim/types';
import { createGoalsModal } from '../../src/ui/goalsModal';
import { victoryProgress, VICTORY_RULES } from '../../src/sim/victory';
import { makeCountry } from '../helpers';
import { ambitionWorld, at, withAmbition } from '../sim/ambition/world';
import { visibleText } from './visible';

const world = () => createGame([makeCountry({ id: 'TUR', name: 'Türkiye', gdp: 1e12 }), makeCountry({ id: 'GRC', gdp: 99e12 })], 'TUR');
const bars = (el: HTMLElement) => [...el.querySelectorAll('[role="progressbar"]')];
const goals = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('.goal')];
const details = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('.details-toggle')!;
/** `n` ülke ilhak etmiş oyun. */
const annexed = (g: GameState, n: number): GameState => ({ ...g, annexed: Object.fromEntries(Array.from({ length: n }, (_, i) => [`X${i}`, 'TUR'])) });

describe('hedefler penceresi', () => {
  it('üç zafer yolu ilerleme halkalarıyla listelenir', () => {
    const m = createGoalsModal(world(), [], { onClose() {} });
    expect(bars(m.el)).toHaveLength(3);
    for (const name of ['Ekonomik Yükseliş', 'Hegemonya', 'Barış Mimarı']) expect(m.el.textContent).toContain(name);
    for (const b of bars(m.el)) expect(Number(b.getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(0);
  });

  it('güncelleme ilerlemeyi değiştirir; kazanılan yol bantta görünür', () => {
    const g = world();
    const m = createGoalsModal(g, [], { onClose() {} });
    expect(bars(m.el)[1].getAttribute('aria-valuenow')).toBe('0');
    const won: GameState = { ...g, annexed: { A: 'TUR', B: 'TUR', C: 'TUR' }, victory: { ...g.victory!, achieved: { path: 'hegemony', day: 400 } } };
    m.update(won, []);
    expect(bars(m.el)[0].getAttribute('aria-valuenow')).toBe('100');
    expect(goals(m.el)[0].textContent).toContain('✓');
    expect(goals(m.el)[0].textContent).toContain('Hegemonya');
    expect(m.el.textContent).toContain('Zafer: Hegemonya');
  });

  it('kapat düğmesi ve arka plan tıklaması kapatır', () => {
    let closed = 0;
    const m = createGoalsModal(world(), [], { onClose: () => closed++ });
    [...m.el.querySelectorAll('button')].find((b) => b.textContent === 'Kapat')!.click();
    m.el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(closed).toBe(2);
  });

  it('gidişat bölümü altı grafik gösterir; geçmiş boşken de çökmez', () => {
    const g = world();
    const sample = (day: number, k: number) => ({ day, gdp: 1e12 * k, treasury: 1e10 * k, debt: 5e11, stability: 60 + k, strength: 4e5, worldShare: 0.01 * k });
    const m = createGoalsModal(g, [sample(0, 1), sample(7, 2), sample(14, 3)], { onClose() {} });
    expect(m.el.querySelectorAll('svg')).toHaveLength(m.el.querySelectorAll('.icon').length); // kapalıyken grafik yok
    details(m.el).click();
    for (const title of ['GSYİH', 'Dünya payı', 'İstikrar', 'Askerî güç', 'Borç', 'Hazine']) expect(m.el.textContent).toContain(title);
    expect(m.el.querySelectorAll('svg.line-chart')).toHaveLength(6);
    const empty = createGoalsModal(g, [], { onClose() {} });
    expect(() => details(empty.el).click()).not.toThrow();
    details(m.el).click();
    m.update({ ...g, day: 21 }, []);
    expect(m.el.querySelectorAll('svg.line-chart')).toHaveLength(0);
  });

  it('en yakın yol önde; eşitlikte sıra sabit', () => {
    const order = (m: { el: HTMLElement }) => goals(m.el).map((x) => x.dataset.path);
    const m = createGoalsModal(world(), [], { onClose() {} });
    expect(order(m)).toEqual(['economic', 'hegemony', 'peace']);
    m.update(annexed(world(), 1), []);
    expect(order(m)).toEqual(['hegemony', 'economic', 'peace']);
  });

  it('yüzde ve ayrıntı victoryProgress ile aynı; koruma sayacı yalnız koşul sağlanınca', () => {
    const g = world();
    const m = createGoalsModal(g, [], { onClose() {} });
    const economic = victoryProgress(g)[0];
    const el = () => goals(m.el).find((x) => x.dataset.path === 'economic')!;
    expect(el().textContent).toContain(`%${Math.round(economic.progress * 100)}`);
    expect(el().textContent).toContain(economic.detail.split(' · ')[0]);
    expect(el().textContent).not.toContain('Koruma');
    const rich: GameState = { ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, gdp: 9e12 } }, victory: { ...g.victory!, streaks: { economic: 73, peace: 0 } } };
    m.update(rich, []);
    expect(el().textContent).toContain('Koruma 73/365 gün');
    expect(el().textContent).toContain('%60');
    expect(el().textContent).toContain('Koruma sürüyor');
  });

  it('halkaya basınca kuralı açılır, tekrar basınca kapanır; günlük yenileme açık kuralı ve odağı korur', () => {
    const m = createGoalsModal(world(), [], { onClose() {} });
    document.body.replaceChildren(m.el);
    const ring = goals(m.el)[1].querySelector('button')!;
    expect(visibleText(m.el)).not.toContain(VICTORY_RULES.hegemony);
    ring.focus();
    ring.click();
    expect(ring.getAttribute('aria-expanded')).toBe('true');
    m.update(annexed(world(), 1), []); // sıra da değişir
    expect(visibleText(m.el)).toContain(VICTORY_RULES.hegemony);
    expect(document.activeElement).toBe(ring);
    ring.click();
    expect(visibleText(m.el)).not.toContain(VICTORY_RULES.hegemony);
  });

  it('ilk görünüm en çok 45 kelime', () => {
    const m = createGoalsModal(world(), [], { onClose() {} });
    expect((visibleText(m.el).match(/\p{L}{2,}/gu) ?? []).length).toBeLessThanOrEqual(45);
  });

  it('"Dünya ne istiyor": en çok altı satır, seni hedefleyen önde; gizliler yalnız sayıyla; basınca ülke açılır', () => {
    const picked: string[] = [];
    let g = withAmbition(at(ambitionWorld(), 'MER', 'OYN', -40), 'MER', { kind: 'dominate', target: 'ZAY' });
    g = withAmbition(withAmbition(g, 'UZK', { kind: 'surpass', target: 'GUC' }), 'ZAY', { kind: 'contain', target: 'OYN', known: true });
    const m = createGoalsModal(g, [], { onClose() {}, onCountry: (id) => picked.push(id) });
    const rows = () => [...m.el.querySelectorAll<HTMLButtonElement>('.want')];
    expect(rows().map((r) => r.dataset.id)).toEqual(['ZAY', 'UZK']);
    expect(rows()[0].getAttribute('aria-label')).toMatch(/^ZAY: Çevrelemek, hedefi sensin, yüzde \d+$/);
    expect(m.el.querySelector('.wants')!.textContent).toContain('1 ülkenin niyeti gizli');
    expect(m.el.querySelector('.wants')!.innerHTML).not.toContain('MER');
    const kept = rows()[1];
    m.update({ ...g, day: g.day + 1 }, []);
    expect(rows()[1]).toBe(kept);
    kept.click();
    expect(picked).toEqual(['UZK']);
    m.update({ ...g, ambitions: undefined }, []);
    expect(m.el.querySelector<HTMLElement>('.wants')!.hidden).toBe(true);
  });
});
