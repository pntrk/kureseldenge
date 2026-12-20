import { SPENDING_KEYS, type Change, type Country, type SpendingKey, type StatKey } from '../sim/types';
import { h } from './dom';
import { formatDecimal, formatMoney } from './format';

const SPENDING_LABELS: Record<SpendingKey, string> = {
  health: 'Sağlık',
  education: 'Eğitim',
  infrastructure: 'Altyapı',
  military: 'Ordu',
};

const STAT_LABELS: Record<StatKey, string> = {
  gdp: 'GSYİH',
  unemployment: 'İşsizlik',
  stability: 'İstikrar',
  treasury: 'Hazine',
  debt: 'Borç',
};

const MONEY_STATS = new Set<StatKey>(['gdp', 'treasury', 'debt']);
const BAD_WHEN_UP = new Set<StatKey>(['unemployment', 'debt']);

/** Ekranda sıfır olarak görünecek kadar küçük değerler gösterilmez. */
function visible(stat: StatKey, n: number): boolean {
  return Math.abs(n) >= (MONEY_STATS.has(stat) ? 0.5 : 0.005);
}

function isGood(stat: StatKey, delta: number): boolean {
  return BAD_WHEN_UP.has(stat) ? delta <= 0 : delta >= 0;
}

function signed(stat: StatKey, n: number): string {
  const sign = n > 0 ? '+' : '';
  return MONEY_STATS.has(stat) ? `${sign}${formatMoney(n)}` : `${sign}${formatDecimal(n)}`;
}

interface Slider {
  input: HTMLInputElement;
  value: HTMLElement;
}

function createSlider(name: string, label: string, maxPct: number, onChange: (ratio: number) => void): { el: HTMLElement; slider: Slider } {
  const input = h('input', { type: 'range', name, min: 0, max: maxPct, step: 1 });
  const value = h('span', { className: 'slider-value' });
  input.addEventListener('input', () => {
    value.textContent = `%${input.value}`;
    onChange(Number(input.value) / 100);
  });
  return { el: h('label', { className: 'slider' }, [h('span', { text: label }), input, value]), slider: { input, value } };
}

export function createEconomyPanel(handlers: { onTax(rate: number): void; onSpending(key: SpendingKey, value: number): void }): {
  el: HTMLElement;
  update(country: Country, changes: Change[]): void;
} {
  const tax = createSlider('tax', 'Vergi (GSYİH payı)', 60, handlers.onTax);
  const spending = SPENDING_KEYS.map((key) => ({ key, ...createSlider(key, SPENDING_LABELS[key], 30, (v) => handlers.onSpending(key, v)) }));
  const reasons = h('div', { className: 'reasons' });
  const el = h('section', { className: 'panel economy-panel' }, [
    h('h2', { text: 'Ekonomi' }),
    tax.el,
    h('h3', { text: 'Harcamalar (GSYİH payı)' }),
    ...spending.map((s) => s.el),
    h('h3', { text: 'Dün ne değişti, neden?' }),
    reasons,
  ]);

  const setSlider = ({ input, value }: Slider, ratio: number) => {
    if (document.activeElement === input) return; // kullanıcı sürüklerken ezme
    const pct = String(Math.round(ratio * 100));
    input.value = pct;
    value.textContent = `%${pct}`;
  };

  return {
    el,
    update(country, changes) {
      setSlider(tax.slider, country.taxRate);
      for (const s of spending) setSlider(s.slider, country.spending[s.key]);
      const open = new Set([...reasons.querySelectorAll('details')].filter((d) => d.open).map((d) => d.dataset.stat));
      reasons.replaceChildren(
        ...changes.filter((ch) => visible(ch.stat, ch.delta) || ch.reasons.some((r) => visible(ch.stat, r.amount))).map((ch) => {
          const shown = ch.reasons.filter((r) => visible(ch.stat, r.amount));
          const sorted = (shown.length > 0 ? shown : ch.reasons).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
          const details = h('details', { className: isGood(ch.stat, ch.delta) ? 'pos' : 'neg', 'data-stat': ch.stat }, [
            h('summary', { text: `${STAT_LABELS[ch.stat]} ${signed(ch.stat, ch.delta)}` }),
            h('ul', {}, sorted.map((r) => h('li', { text: `${r.label} ${signed(ch.stat, r.amount)}` }))),
          ]);
          details.open = open.has(ch.stat);
          return details;
        }),
      );
    },
  };
}
