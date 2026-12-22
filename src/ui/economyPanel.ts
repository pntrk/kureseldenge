import { dailyBudget, DEBT_INTEREST } from '../game/budget';
import { debtRatio, debtWord, economyGauges, energyEffect, leverChips, NOTABLE_ENERGY, type Lever } from '../game/levers';
import { isEnergyExporter } from '../sim/identity';
import { supplyRows, type SupplyRow } from '../sim/trade/view';
import { SPENDING_KEYS, type Change, type Country, type GameState, type SpendingKey, type StatKey } from '../sim/types';
import { createDetails } from './details';
import { h, syncChildren } from './dom';
import { formatDecimal, formatInt, formatMoney, formatMoneyShort, formatShare, MONEY_STATS, signedStat } from './format';
import { createChip, createRing } from './gauges';
import { createRange } from './range';

const SPENDING_LABELS: Record<SpendingKey, string> = { health: 'Sağlık', education: 'Eğitim', infrastructure: 'Altyapı', military: 'Ordu' };
const COLORS: Record<Lever | 'interest', string> = { tax: 'var(--pos)', health: '#3bb3c4', education: '#4b94d6', infrastructure: '#e5a93c', military: '#df5b4f', interest: '#9b77cf' };
const STAT_LABELS: Record<StatKey, string> = { gdp: 'GSYİH', unemployment: 'İşsizlik', stability: 'İstikrar', treasury: 'Hazine', debt: 'Borç' };
const BAD_WHEN_UP = new Set<StatKey>(['unemployment', 'debt']);

/** Ekranda sıfır olarak görünecek kadar küçük değerler gösterilmez. */
const visible = (stat: StatKey, n: number): boolean => Math.abs(n) >= (MONEY_STATS.has(stat) ? 0.5 : 0.005);
const isGood = (stat: StatKey, delta: number): boolean => (BAD_WHEN_UP.has(stat) ? delta <= 0 : delta >= 0);

const swatch = (lever: Lever | 'interest') => {
  const el = h('span', { className: 'lever-swatch', 'aria-hidden': 'true' });
  el.style.backgroundColor = COLORS[lever];
  return el;
};

/** Renk, ad, bir puanın etkisi ve yüzde; altında kaydırıcı. */
function createLever(lever: Lever, label: string, maxPct: number, onChange: (ratio: number) => void) {
  const value = h('strong', { className: 'lever-value' });
  const chips = h('span', { className: 'lever-chips' });
  const write = (pct: number) => {
    value.textContent = `%${pct}`;
  };
  const range = createRange({
    name: lever,
    min: 0,
    max: maxPct,
    step: 1,
    onInput(pct) {
      write(pct);
      onChange(pct / 100);
    },
    onSet: write,
  });
  range.input.setAttribute('aria-label', label);
  const el = h('label', { className: 'lever' }, [h('span', { className: 'lever-head' }, [swatch(lever), h('span', { className: 'lever-label', text: label }), chips, value]), range.input]);
  let shown = '';
  return {
    el,
    update(c: Country) {
      range.set(Math.round((lever === 'tax' ? c.taxRate : c.spending[lever]) * 100));
      const next = leverChips(c, lever);
      const key = JSON.stringify(next);
      if (key === shown) return;
      shown = key;
      chips.replaceChildren(...next.map(createChip));
    },
  };
}

function createBudget() {
  const net = h('strong', { className: 'budget-net' });
  const revenue = h('i', { className: 'budget-revenue' });
  const keys: readonly (SpendingKey | 'interest')[] = [...SPENDING_KEYS, 'interest'];
  const parts = keys.map((key) => {
    const el = h('i', { className: 'budget-part' });
    el.style.backgroundColor = COLORS[key];
    return { key, el };
  });
  const income = h('span', { className: 'pos' });
  const outgo = h('span', { className: 'neg' });
  const el = h('div', { className: 'budget' }, [
    h('div', { className: 'budget-head' }, [h('span', {}, ['Gelir ', income]), h('span', {}, ['Gider ', outgo])]),
    h('div', { className: 'budget-bars' }, [h('span', { className: 'budget-side is-left' }, [revenue]), h('span', { className: 'budget-side' }, parts.map((p) => p.el))]),
    net,
  ]);
  return {
    el,
    update(c: Country) {
      const day = dailyBudget(c);
      const top = Math.max(day.revenue, day.expense, 1e-9);
      revenue.style.width = `${((day.revenue / top) * 100).toFixed(1)}%`;
      for (const p of parts) {
        const daily = (p.key === 'interest' ? c.debt * DEBT_INTEREST : c.gdp * c.spending[p.key]) / 365;
        p.el.style.width = `${((daily / top) * 100).toFixed(1)}%`;
        p.el.title = `${p.key === 'interest' ? 'Faiz' : SPENDING_LABELS[p.key]}: %${Math.round((daily / Math.max(day.expense, 1e-9)) * 100)}`;
      }
      income.textContent = formatMoneyShort(day.revenue);
      outgo.textContent = formatMoneyShort(day.expense);
      net.textContent = `${day.net >= 0 ? '+' : ''}${formatMoney(day.net)}/gün`;
      net.className = `budget-net ${day.net >= 0 ? 'pos' : 'neg'}`;
    },
  };
}

function supplyLine(row: SupplyRow): HTMLElement {
  const cut = row.cutNeed > 0;
  const status = row.need <= 0 ? '' : row.shortage > 0 ? `✕ ${formatShare(row.shortage)} karşılanamıyor` : cut ? `✕ ${formatShare(row.cutNeed)} kesik` : '● açık';
  return h('div', { className: 'trade-mini-row' }, [
    h('strong', { text: `${row.label} ` }),
    h('span', { className: 'hint', text: row.need > 0 ? `${formatShare(row.need)} dışa bağımlı · stok ${formatInt(row.stock)} gün ` : 'kendine yetiyor ' }),
    h('span', { className: `trade-status${cut ? ' neg' : ''}`, text: status }),
  ]);
}

function energyLine(c: Country, price: number): HTMLElement {
  const effect = energyEffect(c, price);
  const text = Math.abs(effect) < NOTABLE_ENERGY ? 'etkisi yok' : `büyüme ${effect > 0 ? '+' : '−'}%${formatDecimal(Math.abs(effect) * 100)}/yıl`;
  const tone = effect > NOTABLE_ENERGY ? ' pos' : effect < -NOTABLE_ENERGY ? ' neg' : '';
  return h('p', { className: `energy-line${tone}`, text: `Dünya enerji fiyatı ${formatDecimal(price)}× · ${isEnergyExporter(c) ? 'ihracatçı' : 'ithalatçı'}: ${text}` });
}

/** Son günün değişimleri; her göstergenin satırı kalıcıdır, açık ve odakta kalır. */
function createBreakdown(): { el: HTMLElement; update(changes: Change[]): void } {
  const el = h('div', { className: 'reasons' });
  const empty = h('p', { className: 'hint', text: 'Henüz günlük değişim verisi yok.' });
  const rows = new Map<string, { el: HTMLElement; update(ch: Change): void }>();
  const createRow = (stat: string) => {
    const delta = h('span', { className: 'reason-delta mono' });
    const list = h('ul');
    const row = h('details', { 'data-stat': stat }, [h('summary', {}, [h('span', { text: STAT_LABELS[stat as Change['stat']] }), delta]), list]);
    return {
      el: row,
      update(ch: Change) {
        const shown = ch.reasons.filter((r) => visible(ch.stat, r.amount));
        const sorted = [...(shown.length > 0 ? shown : ch.reasons)].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
        row.className = isGood(ch.stat, ch.delta) ? 'pos' : 'neg';
        const text = signedStat(ch.stat, ch.delta);
        if (delta.textContent !== text) delta.textContent = text;
        list.replaceChildren(...sorted.map((r) => h('li', {}, [h('span', { text: r.label }), h('span', { className: 'reason-sub-val mono', text: signedStat(ch.stat, r.amount) })])));
      },
    };
  };
  return {
    el,
    update(changes) {
      const nodes = changes
        .filter((ch) => visible(ch.stat, ch.delta) || ch.reasons.some((r) => visible(ch.stat, r.amount)))
        .map((ch) => {
          let row = rows.get(ch.stat);
          if (!row) rows.set(ch.stat, (row = createRow(ch.stat)));
          row.update(ch);
          return row.el;
        });
      syncChildren(el, nodes.length > 0 ? nodes : [empty]);
    },
  };
}

/** Ekonomi paneli: bütçe dengesi, üç halka, vergi ve harcama kaydırıcıları; sayılar "Ayrıntı"dadır. */
export function createEconomyPanel(handlers: { onTax(rate: number): void; onSpending(key: SpendingKey, value: number): void; onTrade(): void }): {
  el: HTMLElement;
  update(state: GameState): void;
} {
  const budget = createBudget();
  const rings = { debt: createRing('credit', 'Borç'), energy: createRing('energy', 'Enerji'), supply: createRing('supply', 'Tedarik') };
  const levers = [createLever('tax', 'Vergi', 60, handlers.onTax), ...SPENDING_KEYS.map((key) => createLever(key, SPENDING_LABELS[key], 30, (v) => handlers.onSpending(key, v)))];
  let last: GameState | null = null;

  // Bölümler kalıcıdır: günlük yenileme açık döküm satırını ve kaydırmayı bozmaz
  const amounts = h('dl', { className: 'details-list' });
  const energy = h('div');
  const supply = h('div', { className: 'trade-mini-rows' });
  const reasons = createBreakdown();
  const details = createDetails((body) => {
    const me = last?.countries[last.playerId ?? ''];
    if (!last || !me) return;
    const debt = debtRatio(me);
    const interest = me.debt * DEBT_INTEREST;
    const expense = SPENDING_KEYS.reduce((sum, k) => sum + me.spending[k] * me.gdp, interest);
    const spent = (yearly: number) => `${formatMoney(yearly)}/yıl · %${Math.round((yearly / Math.max(expense, 1e-9)) * 100)}`;
    const lines: [string, string][] = [
      ['Hazine', formatMoney(me.treasury)],
      ['Borç', `${formatMoney(me.debt)} · ${debtWord(debt)}`],
      ['Vergi', `${formatMoney(me.taxRate * me.gdp)}/yıl`],
      ...SPENDING_KEYS.map((k): [string, string] => [SPENDING_LABELS[k], spent(me.spending[k] * me.gdp)]),
      ['Borç faizi', spent(interest)],
    ];
    amounts.replaceChildren(...lines.flatMap(([name, value]) => [h('dt', { text: name }), h('dd', { className: 'mono', text: value })]));
    energy.replaceChildren(energyLine(me, last.energyPrice ?? 1));
    supply.replaceChildren(...supplyRows(last, me.id).map(supplyLine));
    reasons.update(last.lastChanges);
    if (body.childElementCount === 0) body.append(amounts, energy, supply, h('h3', { text: 'Son gün' }), reasons.el);
  });
  rings.debt.el.addEventListener('click', () => details.set(true));
  rings.energy.el.addEventListener('click', () => details.set(true));
  rings.supply.el.addEventListener('click', () => handlers.onTrade());

  const el = h('section', { className: 'panel economy-panel' }, [
    budget.el,
    h('div', { className: 'panel-rings' }, [rings.debt.el, rings.energy.el, rings.supply.el]),
    h('div', { className: 'levers' }, levers.map((l) => l.el)),
    details.button,
    details.body,
  ]);

  return {
    el,
    update(state) {
      const me = state.countries[state.playerId ?? ''];
      if (!me) return;
      last = state;
      budget.update(me);
      const views = economyGauges(state);
      for (const id of ['debt', 'energy', 'supply'] as const) rings[id].update(views[id]);
      rings.supply.el.hidden = !state.trade?.supply[me.id];
      for (const l of levers) l.update(me);
      details.update();
    },
  };
}
