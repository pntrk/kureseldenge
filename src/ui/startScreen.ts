import type { Country } from '../sim/types';
import { h } from './dom';
import { formatInt, formatMoney, normalizeSearch } from './format';

export function createStartScreen(countries: Country[], onPick: (id: string) => void): HTMLElement {
  const input = h('input', { type: 'search', placeholder: 'Ülke ara…', 'aria-label': 'Ülke ara' });
  const items = countries.map((c) => {
    const li = h('li', {}, [h('strong', { text: c.name }), h('span', { text: `${formatInt(c.population)} kişi · ${formatMoney(c.gdp)}` })]);
    li.tabIndex = 0; // klavyeyle gezilebilir
    li.addEventListener('click', () => onPick(c.id));
    li.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation(); // oyunun boşluk kısayoluna ulaşıp oyunu başlatmasın
        onPick(c.id);
      }
    });
    return { li, key: normalizeSearch(c.name) };
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const first = items.find((i) => !i.li.hidden);
    if (first) onPick(countries[items.indexOf(first)].id);
  });
  input.addEventListener('input', () => {
    const q = normalizeSearch(input.value.trim());
    for (const { li, key } of items) li.hidden = !key.includes(q);
  });
  return h('section', { className: 'start-screen' }, [
    h('h1', { text: 'Küresel Denge' }),
    h('p', { text: 'Yöneteceğin ülkeyi seç.' }),
    input,
    h('ul', { className: 'country-list' }, items.map((i) => i.li)),
  ]);
}
