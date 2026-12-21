import { isEnergyExporter } from '../sim/identity';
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
const DEBT_INTEREST = 0.03;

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
  amount: HTMLElement;
}

function createSlider(name: string, label: string, maxPct: number, onChange: (ratio: number) => void): { el: HTMLElement; slider: Slider } {
  const input = h('input', { type: 'range', name, min: 0, max: maxPct, step: 1 });
  const value = h('span', { className: 'slider-value' });
  const amount = h('span', { className: 'slider-amount' });
  input.addEventListener('input', () => {
    value.textContent = `%${input.value}`;
    onChange(Number(input.value) / 100);
  });
  const el = h('label', { className: 'slider-row' }, [
    h('div', { className: 'slider-head' }, [
      h('span', { className: 'slider-label', text: label }),
      h('span', { className: 'slider-nums' }, [amount, value]),
    ]),
    input,
  ]);
  return { el, slider: { input, value, amount } };
}

export function createEconomyPanel(handlers: { onTax(rate: number): void; onSpending(key: SpendingKey, value: number): void }): {
  el: HTMLElement;
  update(country: Country, changes: Change[], energyPrice?: number): void;
} {
  const tax = createSlider('tax', 'Vergi Oranı', 60, handlers.onTax);
  const spending = SPENDING_KEYS.map((key) => ({ key, ...createSlider(key, SPENDING_LABELS[key], 30, (v) => handlers.onSpending(key, v)) }));

  const balanceNet = h('strong', { className: 'fiscal-net' });
  const balanceSub = h('span', { className: 'fiscal-sub' });
  const revFill = h('div', { className: 'fiscal-bar-rev' });
  const expFill = h('div', { className: 'fiscal-bar-exp' });
  const fiscalBox = h('div', { className: 'fiscal-box' }, [
    h('div', { className: 'fiscal-head' }, [h('span', { className: 'fiscal-title', text: 'Günlük Bütçe Dengesi' }), balanceNet]),
    h('div', { className: 'fiscal-bars' }, [
      h('div', { className: 'fiscal-track' }, [revFill]),
      h('div', { className: 'fiscal-track' }, [expFill]),
    ]),
    balanceSub,
  ]);

  const energyLine = h('p', { className: 'energy-line' });
  const reasons = h('div', { className: 'reasons' });
  const el = h('section', { className: 'panel economy-panel' }, [
    fiscalBox,
    energyLine,
    h('h3', { text: 'Gelir Politikası (GSYİH payı)' }),
    tax.el,
    h('h3', { text: 'Kamu Harcamaları (GSYİH payı)' }),
    ...spending.map((s) => s.el),
    h('h3', { text: 'Son Gün Değişim Dökümü' }),
    reasons,
  ]);

  const setSlider = ({ input, value, amount }: Slider, ratio: number, gdp: number) => {
    const annual = ratio * gdp;
    amount.textContent = `${formatMoney(annual)}/yıl`;
    if (document.activeElement === input) return;
    const pct = String(Math.round(ratio * 100));
    input.value = pct;
    value.textContent = `%${pct}`;
  };

  return {
    el,
    update(country, changes, energyPrice = 1) {
      const exporter = isEnergyExporter(country);
      const effect = (exporter ? 0.04 : -0.015) * (energyPrice - 1);
      const effectText = Math.abs(effect) < 0.0005 ? 'etkisi yok' : `büyüme ${effect > 0 ? '+' : '−'}%${formatDecimal(Math.abs(effect) * 100)}/yıl`;
      energyLine.textContent = `Dünya enerji fiyatı ${formatDecimal(energyPrice)}× · ${exporter ? 'ihracatçı' : 'ithalatçı'}: ${effectText}`;
      energyLine.className = `energy-line ${effect > 0.0005 ? 'pos' : effect < -0.0005 ? 'neg' : ''}`;
      setSlider(tax.slider, country.taxRate, country.gdp);
      for (const s of spending) setSlider(s.slider, country.spending[s.key], country.gdp);

      // Günlük bütçe dengesi göstergesi
      const totalSpendingRatio = SPENDING_KEYS.reduce((acc, k) => acc + country.spending[k], 0);
      const dailyRev = (country.gdp * country.taxRate) / 365;
      const dailyExp = (country.gdp * totalSpendingRatio + country.debt * DEBT_INTEREST) / 365;
      const net = dailyRev - dailyExp;
      const maxFlow = Math.max(dailyRev, dailyExp, 1);
      revFill.style.width = `${Math.min(100, (dailyRev / maxFlow) * 100).toFixed(1)}%`;
      expFill.style.width = `${Math.min(100, (dailyExp / maxFlow) * 100).toFixed(1)}%`;
      balanceNet.textContent = `${net >= 0 ? '+' : ''}${formatMoney(net)}/gün`;
      balanceNet.className = `fiscal-net ${net >= 0 ? 'pos' : 'neg'}`;
      balanceSub.textContent = `Gelir ${formatMoney(dailyRev)} · Gider ${formatMoney(dailyExp)} (Kamu %${Math.round(totalSpendingRatio * 100)})`;

      const open = new Set([...reasons.querySelectorAll('details')].filter((d) => d.open).map((d) => d.dataset.stat));
      const items = changes
        .filter((ch) => visible(ch.stat, ch.delta) || ch.reasons.some((r) => visible(ch.stat, r.amount)))
        .map((ch) => {
          const shown = ch.reasons.filter((r) => visible(ch.stat, r.amount));
          const sorted = (shown.length > 0 ? shown : ch.reasons).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
          const details = h('details', { className: isGood(ch.stat, ch.delta) ? 'pos' : 'neg', 'data-stat': ch.stat }, [
            h('summary', {}, [
              h('span', { text: STAT_LABELS[ch.stat] }),
              h('span', { className: 'reason-delta', text: signed(ch.stat, ch.delta) }),
            ]),
            h(
              'ul',
              {},
              sorted.map((r) =>
                h('li', {}, [
                  h('span', { text: r.label }),
                  h('span', { className: 'reason-sub-val', text: signed(ch.stat, r.amount) }),
                ]),
              ),
            ),
          ]);
          details.open = open.has(ch.stat);
          return details;
        });
      reasons.replaceChildren(...(items.length > 0 ? items : [h('p', { className: 'hint', text: 'Henüz günlük değişim verisi yok.' })]));
    },
  };
}
