import { strength } from '../sim/military/forces';
import type { Country } from '../sim/types';
import { h } from './dom';
import { formatDecimal, formatInt, formatMoney } from './format';

export function createCountryPanel(): { el: HTMLElement; update(country: Country | null): void } {
  const el = h('section', { className: 'panel country-panel' });
  return {
    el,
    update(country) {
      if (!country) {
        el.replaceChildren(h('p', { className: 'hint', text: 'Bir ülke seç: haritada bir ülkeye tıkla.' }));
        return;
      }
      const rows: [string, string][] = [
        ['Nüfus', formatInt(country.population)],
        ['GSYİH', formatMoney(country.gdp)],
        ['İşsizlik', `%${formatDecimal(country.unemployment)}`],
        ['İstikrar', formatDecimal(country.stability)],
        ['Borç', formatMoney(country.debt)],
        ['Asker', formatInt(country.troops)],
        ['Güç', formatInt(strength(country))],
      ];
      el.replaceChildren(
        h('h2', { text: country.name }),
        h('dl', {}, rows.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })])),
      );
    },
  };
}
