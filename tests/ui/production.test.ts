// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { MODELS } from '../../src/data/models';
import type { OrderCommand } from '../../src/game/production';
import { createGame } from '../../src/sim/game';
import { startProgram, stepPrograms } from '../../src/sim/military/programs';
import { orderModel } from '../../src/sim/military/recruit';
import type { Country, GameState } from '../../src/sim/types';
import { createProductionView } from '../../src/ui/productionView';
import { makeCountry } from '../helpers';
import { visibleText } from './visible';

const world = (me: Partial<Country> = {}): GameState => createGame([makeCountry({ id: 'TUR', name: 'Türkiye', coastal: true, treasury: 1e11, techs: [], ...me })], 'TUR');
const setup = (state: GameState) => {
  const orders: OrderCommand[] = [];
  const got: string[] = [];
  const clock = { t: 1000 };
  const view = createProductionView({ onOrder: (c) => orders.push(c), onHq: () => got.push('hq'), onClose: () => got.push('close'), now: () => clock.t });
  document.body.replaceChildren(view.el);
  view.update(state);
  const shown = () => [...view.el.querySelectorAll('button')].filter((b) => !b.closest('[hidden]'));
  const button = (text: string) => shown().find((b) => b.textContent!.trim() === text) ?? shown().find((b) => b.textContent!.includes(text));
  const press = (text: string) => {
    clock.t += 1000;
    button(text)!.click();
  };
  const row = (name: string) => [...view.el.querySelectorAll<HTMLElement>('.model-row')].find((r) => r.querySelector('.model-name')!.textContent === name)!;
  return { view, orders, got, clock, button, press, row, text: () => visibleText(view.el) };
};

describe('üç adımda üretim', () => {
  it('kuvvet → model → adet; sipariş doğru model ve adetle gider, adet adımında kalınır', () => {
    const g = world();
    const t = setup(g);
    t.press('Zırhlı');
    t.press('M60T');
    t.press('+200 araç');
    expect(t.orders).toEqual([{ kind: 'order', unit: 'armor', count: 200, model: 'm60t' }]);
    t.view.update(orderModel(g, 'TUR', 'm60t', 200));
    expect(t.text()).toContain('+200 araç');
    expect(t.text()).toMatch(/Yolda.*200 M60T/s);
  });

  it('piyade modele uğramaz', () => {
    const t = setup(world());
    t.press('Piyade');
    expect(t.view.el.querySelectorAll('.model-row')).toHaveLength(0);
    t.press('+10.000 asker');
    expect(t.orders).toEqual([{ kind: 'order', unit: 'infantry', count: 10_000 }]);
  });

  it('kuvvet satırından girince model adımı açılır; oradan geri panele döner', () => {
    const t = setup(world());
    t.view.open('armor');
    expect(t.row('Altay')).toBeDefined();
    expect(t.view.back()).toBe(false);
    t.view.open('infantry');
    expect(t.button('+10.000 asker')).toBeDefined();
  });

  it('back bir adım geri gider, ilk adımda false; tamamlanan adıma izden dönülür', () => {
    const t = setup(world());
    t.press('Zırhlı');
    t.press('Altay');
    expect(t.view.back()).toBe(true);
    expect(t.row('Altay')).toBeDefined();
    expect(t.view.back()).toBe(true);
    expect(t.button('Piyade')).toBeDefined();
    expect(t.view.back()).toBe(false);
    t.press('Zırhlı');
    t.press('Altay');
    t.press('Zırhlı'); // izdeki ilk adım
    expect([...t.view.el.querySelectorAll('.tile')].filter((x) => !x.closest('[hidden]'))).toHaveLength(5);
    t.press('Geri');
    expect(t.got).toEqual(['close']);
  });

  it('çift tıklama iki sipariş vermez', () => {
    const t = setup(world());
    t.press('Piyade');
    t.press('+10.000 asker');
    t.clock.t += 50;
    t.button('+10.000 asker')!.click();
    expect(t.orders).toHaveLength(1);
  });

  it('adet adımındayken hazine biterse karo kilitlenir, basmak sipariş vermez', () => {
    const g = world();
    const t = setup(g);
    t.press('Piyade');
    t.view.update({ ...g, countries: { TUR: { ...g.countries.TUR, treasury: 0 } } });
    expect(t.text()).toContain('hazine yetersiz');
    t.press('+10.000 asker');
    expect(t.orders).toEqual([]);
  });

  it('seçim kol başına hatırlanır; model artık üretilemiyorsa en iyisi gelir ve adı değişir', () => {
    const base = world({ techs: ['ind_ports', 'ind_modular'] });
    let g = startProgram(base, 'TUR', { branch: 'armor', generation: 2, trait: 'armored', name: 'Bozkır' });
    for (let d = g.countries.TUR.programs[0].totalDays; d > 0; d--) g = stepPrograms(g);
    const t = setup(g);
    t.press('Zırhlı');
    t.press('Bozkır');
    expect(t.text()).toContain('Bozkır');
    t.view.update({ ...g, customModels: {} });
    expect(t.text()).not.toContain('Bozkır');
    expect(t.text()).toContain('Altay');
    t.press('+50 araç');
    expect(t.orders).toEqual([{ kind: 'order', unit: 'armor', count: 50, model: 'altay' }]);
  });

  it('karargâh düğmesi ayrıntılı üretimi açar', () => {
    const t = setup(world());
    t.press('Karargâh');
    expect(t.got).toEqual(['hq']);
  });

  describe('model listesi', () => {
    it('en iyi model seçili; kilitli satır nedenini yazar ve seçilemez', () => {
      const t = setup(world());
      t.press('Zırhlı');
      expect(t.row('Altay').classList.contains('active')).toBe(true);
      expect(t.row('Altay').querySelectorAll('.trait-badge').length).toBeGreaterThan(0);
      const leo = t.row('Leopard 2A7');
      expect(leo.classList.contains('is-locked')).toBe(true);
      expect(leo.textContent).toContain('Yalnızca');
      t.clock.t += 1000;
      leo.click();
      expect(t.row('Altay')).toBeDefined();
      expect(t.view.el.querySelectorAll('.model-row.is-locked').length).toBeLessThanOrEqual(6);
    });

    it('satır üreticiyi, nesli ve gücü gösterir', () => {
      const t = setup(world());
      t.press('Zırhlı');
      for (const part of ['TUR', '3. nesil', 'Güç ×1,35', 'gün']) expect(t.row('Altay').textContent).toContain(part);
      expect(t.row(MODELS['generic-armor'].name).textContent).toContain('Genel');
    });

    it('gün geçip fiyat değişince satır aynı düğüm kalır', () => {
      const g = world();
      const t = setup(g);
      t.press('Zırhlı');
      const row = t.row('Altay');
      const before = row.textContent;
      t.view.update({ ...g, countries: { TUR: { ...g.countries.TUR, gdp: g.countries.TUR.gdp * 2 } } });
      expect(t.row('Altay')).toBe(row);
      expect(row.textContent).not.toBe(before);
    });
  });
});
