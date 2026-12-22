// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { powerText } from '../../src/game/shortReason';
import { ownerOf } from '../../src/map/renderer';
import { adjustRelation } from '../../src/sim/diplomacy/relations';
import { strength } from '../../src/sim/military/forces';
import { createGame } from '../../src/sim/game';
import type { GameState } from '../../src/sim/types';
import { createCountryCard } from '../../src/ui/countryCard';
import { makeCountry } from '../helpers';

const world = (): GameState =>
  adjustRelation(
    createGame([makeCountry({ id: 'TUR', name: 'Türkiye', gdp: 2e12 }), makeCountry({ id: 'GRC', name: 'Yunanistan' }), makeCountry({ id: 'BGR', name: 'Bulgaristan' })], 'TUR'),
    'TUR',
    'GRC',
    43,
  );
const setup = () => {
  const calls: (string | boolean)[] = [];
  const details = document.createElement('section');
  const card = createCountryCard({ details, onClose: () => calls.push('kapat'), onDetails: (open) => calls.push(open), onCommand: (c) => calls.push(c.kind) });
  const visible = (sel: string) => [...card.el.querySelectorAll<HTMLElement>(sel)].filter((x) => !x.closest('[hidden]'));
  const button = (text: string) => visible('button').find((b) => b.textContent === text || b.getAttribute('aria-label') === text);
  return { card, calls, details, visible, button };
};

describe('ülke kartı', () => {
  it('kendi ülkende altı çubuk, sıra ve Ayrıntı; ilişki göstergesi ve kapat yok', () => {
    const { card, visible, button } = setup();
    card.update(world(), 'TUR');
    expect(visible('.power-bar')).toHaveLength(6);
    expect(visible('.card-rank')[0].textContent).toBe('#1');
    expect(visible('h2')[0].textContent).toBe('Türkiye');
    expect(button('Ayrıntı')).toBeDefined();
    expect(visible('.relation-gauge')).toHaveLength(0);
    expect(button('Kartı kapat')).toBeUndefined();
    const text = visible('h2, small, .card-rank, .bar-word, button').map((x) => x.textContent).join(' ');
    expect((text.match(/\p{L}{2,}/gu) ?? []).length).toBeLessThanOrEqual(14);
  });

  it('başka ülkede ilişki, güç karşılaştırması ve altı karo; çubuklar yalnız Ayrıntı’da', () => {
    const { card, calls, visible, button } = setup();
    card.update(world(), 'GRC');
    expect(visible('.relation-gauge')[0].textContent).toContain('+43');
    expect(visible('.card-power')[0].textContent).toBe(powerText(strength(world().countries.TUR), strength(world().countries.GRC)));
    expect(visible('.tile')).toHaveLength(6);
    expect(visible('.power-bar')).toHaveLength(0);
    expect(button('Bütün eylemler')).toBeDefined();
    const text = visible('h2, small, .card-power, .relation-value, .tile-label, .tile-note, .chip, .card-foot button').map((x) => x.textContent).join(' ');
    expect((text.match(/\p{L}{2,}/gu) ?? []).length).toBeLessThanOrEqual(45);
    visible('.tile')[0].click();
    button('Kartı kapat')!.click();
    expect(calls).toEqual(['treaty', 'kapat']);
  });

  it('alt görünümde göstergeler, alt düğmeler ve ayrıntı gizlenir; back ile döner', () => {
    const { card, visible, button } = setup();
    card.update(world(), 'GRC');
    button('Ayrıntı')!.click();
    button('Bütün eylemler')!.click();
    expect(card.el.classList.contains('is-sub')).toBe(true);
    expect(visible('.card-foot')).toHaveLength(0);
    expect(card.back()).toBe(true);
    expect(card.el.classList.contains('is-sub')).toBe(false);
    expect(visible('.card-foot')).toHaveLength(1);
    expect(card.detailsOpen).toBe(true);
    expect(card.back()).toBe(false);
  });

  it('gün ilerleyince çubuk düğümleri korunur, ülke değişince bayrak ve ad değişir', () => {
    const { card, visible } = setup();
    const s = world();
    card.update(s, 'TUR');
    const bars = visible('.power-bar');
    const flag = card.el.querySelector('.card-flag')!.firstChild;
    card.update({ ...s, day: 9, countries: { ...s.countries, TUR: { ...s.countries.TUR, stability: 12, support: 12 } } }, 'TUR');
    expect(visible('.power-bar')).toEqual(bars);
    expect(card.el.querySelector('.card-flag')!.firstChild).toBe(flag);
    expect(card.el.textContent).toContain('Huzursuz');
    card.update(s, 'BGR');
    expect(visible('h2')[0].textContent).toBe('Bulgaristan');
    expect(card.el.querySelector('.card-flag')!.firstChild).not.toBe(flag);
    card.update(s, 'TUR');
    expect(visible('.power-bar')).toEqual(bars);
  });

  it('Ayrıntı bugünkü satırları açar ve ülke değişince açık kalır', () => {
    const { card, calls, details, button } = setup();
    card.update(world(), 'TUR');
    expect(details.hidden).toBe(true);
    expect(card.detailsOpen).toBe(false);
    button('Ayrıntı')!.click();
    expect(calls).toEqual([true]);
    expect(details.hidden).toBe(false);
    card.update(world(), 'GRC');
    expect(card.detailsOpen).toBe(true);
    expect(button('Ayrıntı')!.getAttribute('aria-expanded')).toBe('true');
    button('Ayrıntı')!.click();
    expect(card.detailsOpen).toBe(false);
    expect(calls).toEqual([true, false]);
  });

  it('ülke haritadan kalkmışsa kart hata vermez, önceki içeriğini korur', () => {
    const { card, visible } = setup();
    card.update(world(), 'GRC');
    card.update(world(), 'YOK');
    expect(visible('h2')[0].textContent).toBe('Yunanistan');
  });

  it('seçili ülke ilhak edilince kart yeni sahibini gösterir', () => {
    const { card, visible } = setup();
    const s = world();
    card.update(s, 'GRC');
    const { GRC: _gone, ...countries } = s.countries;
    const annexed: GameState = { ...s, countries, annexed: { GRC: 'BGR' } };
    card.update(annexed, ownerOf(annexed, 'GRC'));
    expect(visible('h2')[0].textContent).toBe('Bulgaristan');
    expect(visible('.tile').length).toBeGreaterThanOrEqual(5);
  });
});
