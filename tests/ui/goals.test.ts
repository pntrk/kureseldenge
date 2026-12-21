// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/game';
import type { GameState } from '../../src/sim/types';
import { createGoalsModal } from '../../src/ui/goalsModal';
import { makeCountry } from '../helpers';

const world = () => createGame([makeCountry({ id: 'TUR', name: 'Türkiye', gdp: 1e12 }), makeCountry({ id: 'GRC', gdp: 99e12 })], 'TUR');
const bars = (el: HTMLElement) => [...el.querySelectorAll('[role="progressbar"]')];

describe('hedefler penceresi', () => {
  it('üç zafer yolu ilerleme çubuklarıyla listelenir', () => {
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
    expect(bars(m.el)[1].getAttribute('aria-valuenow')).toBe('100');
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
    for (const title of ['GSYİH', 'Dünya payı', 'İstikrar', 'Askerî güç', 'Borç', 'Hazine']) expect(m.el.textContent).toContain(title);
    expect(m.el.querySelectorAll('svg.line-chart')).toHaveLength(6);
    expect(() => createGoalsModal(g, [], { onClose() {} })).not.toThrow();
  });
});
