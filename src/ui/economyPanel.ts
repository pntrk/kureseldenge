import { yearlyBudget, type BudgetKey } from '../game/budget';
import { financeGauges } from '../game/finance';
import { debtRatio, debtWord, economyGauges, energyEffect, leverChips, NOTABLE_ENERGY, type Lever } from '../game/levers';
import { isEnergyExporter } from '../sim/identity';
import { supplyRows, type SupplyRow } from '../sim/trade/view';
import { SPENDING_KEYS, type Change, type Country, type GameState, type SpendingKey, type StatKey } from '../sim/types';
import { createDetails } from './details';
import { h, syncChildren } from './dom';
import { formatDecimal, formatInt, formatMoney, formatMoneyShort, formatShare, MONEY_STATS, signedStat } from './format';
import { createChip, createRing } from './gauges';
import { createIcon } from './icons';
import { createRange } from './range';
import type { Chip } from '../game/indicators';

export const SPENDING_LABELS: Record<SpendingKey, string> = { health: 'Sağlık', education: 'Eğitim', infrastructure: 'Altyapı', military: 'Ordu' };
const COLORS: Record<Lever | 'interest' | 'social' | 'army', string> = { social: '#e07fb0', tax: 'var(--pos)', health: '#3bb3c4', education: '#4b94d6', infrastructure: '#e5a93c', military: '#df5b4f', army: '#ff9a3d', interest: '#9b77cf' };
const STAT_LABELS: Record<StatKey, string> = { gdp: 'GSYİH', unemployment: 'İşsizlik', stability: 'İstikrar', treasury: 'Hazine', debt: 'Borç' };
const BAD_WHEN_UP = new Set<StatKey>(['unemployment', 'debt']);

/** Ekranda sıfır olarak görünecek kadar küçük değerler gösterilmez. */
const visible = (stat: StatKey, n: number): boolean => Math.abs(n) >= (MONEY_STATS.has(stat) ? 0.5 : 0.005);
const isGood = (stat: StatKey, delta: number): boolean => (BAD_WHEN_UP.has(stat) ? delta <= 0 : delta >= 0);

const swatch = (lever: Lever | 'social') => {
  const el = h('span', { className: 'lever-swatch', 'aria-hidden': 'true' });
  el.style.backgroundColor = COLORS[lever];
  return el;
};

/** Renk, ad, bir puanın etkisi ve yüzde; altında kaydırıcı. */
function createLever(lever: Lever | 'social', label: string, maxPct: number, onChange: (ratio: number) => void) {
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
    update(c: Country, social: number) {
      range.set(Math.round((lever === 'tax' ? c.taxRate : lever === 'social' ? social : c.spending[lever]) * 100));
      const next = lever === 'social' ? SOCIAL_CHIPS : leverChips(c, lever);
      const key = JSON.stringify(next);
      if (key === shown) return;
      shown = key;
      chips.replaceChildren(...next.map(createChip));
    },
  };
}

const SOCIAL_CHIPS: Chip[] = [{ icon: 'people', text: '▲', tone: 'good' }, { icon: 'stability', text: '▲', tone: 'good' }];
const PART_LABELS: Record<BudgetKey, string> = { ...SPENDING_LABELS, social: 'Sosyal', army: 'Ordu açığı', interest: 'Faiz' };

function createBudget() {
  const net = h('strong', { className: 'budget-net' });
  const revenue = h('i', { className: 'budget-revenue' });
  const keys: readonly BudgetKey[] = ['social', ...SPENDING_KEYS, 'army', 'interest'];
  const parts = keys.map((key) => {
    const el = h('i', { className: 'budget-part' });
    el.style.backgroundColor = COLORS[key];
    return { key, el };
  });
  const costs = h('span', { className: 'budget-side' });
  const income = h('span', { className: 'pos' });
  const outgo = h('span', { className: 'neg' });
  const el = h('div', { className: 'budget' }, [
    h('div', { className: 'budget-head' }, [h('span', {}, ['Gelir ', income]), h('span', {}, ['Gider ', outgo])]),
    h('div', { className: 'budget-bars' }, [h('span', { className: 'budget-side is-left' }, [revenue]), costs]),
    net,
  ]);
  return {
    el,
    update(state: GameState, id: string) {
      const year = yearlyBudget(state, id);
      syncChildren(costs, parts.filter((p) => (p.key !== 'social' || state.finance) && (p.key !== 'army' || year.parts.army > 0)).map((p) => p.el));
      const top = Math.max(year.revenue, year.expense, 1e-9);
      revenue.style.width = `${((year.revenue / top) * 100).toFixed(1)}%`;
      for (const p of parts) {
        const part = year.parts[p.key];
        p.el.style.width = `${((part / top) * 100).toFixed(1)}%`;
        p.el.title = `${PART_LABELS[p.key]}: %${Math.round((part / Math.max(year.expense, 1e-9)) * 100)}`;
      }
      income.textContent = formatMoneyShort(year.revenue / 365);
      outgo.textContent = formatMoneyShort(year.expense / 365);
      net.textContent = `${year.net >= 0 ? '+' : ''}${formatMoney(year.net / 365)}/gün`;
      net.className = `budget-net ${year.net >= 0 ? 'pos' : 'neg'}`;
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
export function createEconomyPanel(handlers: { onTax(rate: number): void; onSpending(key: SpendingKey, value: number): void; onSocial?(value: number): void; onFinance?(): void; onTrade(): void }): {
  el: HTMLElement;
  update(state: GameState): void;
} {
  const budget = createBudget();
  const rings = { debt: createRing('credit', 'Borç'), energy: createRing('energy', 'Enerji'), supply: createRing('supply', 'Tedarik') };
  const levers = [createLever('tax', 'Vergi', 60, handlers.onTax), ...SPENDING_KEYS.map((key) => createLever(key, SPENDING_LABELS[key], 30, (v) => handlers.onSpending(key, v)))];
  const social = createLever('social', 'Sosyal', 30, (v) => handlers.onSocial?.(v));
  const [tax, ...rest] = levers;
  const list = h('div', { className: 'levers' });
  const sum = h('span', { className: 'fin-sum' });
  const finance = h('button', { type: 'button', className: 'fin-open' }, [createIcon('credit'), h('strong', { text: 'Maliye' }), sum, createIcon('chevron')]);
  finance.addEventListener('click', () => handlers.onFinance?.());
  let shownSum = '';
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
    const { parts, expense, revenue } = yearlyBudget(last, me.id);
    const spent = (yearly: number) => `${formatMoney(yearly)}/yıl · %${Math.round((yearly / Math.max(expense, 1e-9)) * 100)}`;
    const lines: [string, string][] = [
      ['Hazine', formatMoney(me.treasury)],
      ['Borç', `${formatMoney(me.debt)} · ${debtWord(debt)}`],
      ['Vergi', `${formatMoney(revenue)}/yıl`],
      ...(last.finance ? [['Sosyal', spent(parts.social)] as [string, string]] : []),
      ...SPENDING_KEYS.map((k): [string, string] => [SPENDING_LABELS[k], spent(parts[k])]),
      ...(parts.army > 0 ? [['Ordu açığı', spent(parts.army)] as [string, string]] : []),
      ['Borç faizi', spent(parts.interest)],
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
    finance,
    h('div', { className: 'panel-rings' }, [rings.debt.el, rings.energy.el, rings.supply.el]),
    list,
    details.button,
    details.body,
  ]);

  return {
    el,
    update(state) {
      const me = state.countries[state.playerId ?? ''];
      if (!me) return;
      last = state;
      budget.update(state, me.id);
      const books = financeGauges(state, me.id);
      finance.hidden = !books;
      const shown = books ? [tax, social, ...rest] : levers;
      syncChildren(list, shown.map((l) => l.el));
      const key = books ? JSON.stringify([books.grade.value, books.grade.tone, books.inflation.value, books.inflation.tone]) : '';
      if (books && key !== shownSum) {
        shownSum = key;
        sum.replaceChildren(h('span', { className: `tone-${books.grade.tone}`, text: books.grade.value }), h('span', { className: `tone-${books.inflation.tone}`, title: 'Enflasyon', text: `enf. ${books.inflation.value}` }));
      }
      const views = economyGauges(state);
      for (const id of ['debt', 'energy', 'supply'] as const) rings[id].update(views[id]);
      rings.supply.el.hidden = !state.trade?.supply[me.id];
      for (const l of shown) l.update(me, state.finance?.books[me.id]?.social ?? 0);
      details.update();
    },
  };
}
