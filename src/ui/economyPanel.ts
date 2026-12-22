import { isEnergyExporter } from '../sim/identity';
import { SPENDING_KEYS, type Change, type Country, type SpendingKey, type StatKey } from '../sim/types';
import { h } from './dom';
import type { SupplyRow } from '../sim/trade/view';
import { formatDecimal, formatInt, formatMoney, formatShare } from './format';

const SPENDING_LABELS: Record<SpendingKey, string> = {
  health: 'Sağlık',
  education: 'Eğitim',
  infrastructure: 'Altyapı',
  military: 'Ordu',
};

const SPENDING_COLORS: Record<SpendingKey | 'interest', string> = {
  health: '#3fa77a',
  education: '#4b94d6',
  infrastructure: '#e5a93c',
  military: '#df5b4f',
  interest: '#9b77cf',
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

function createSlider(
  name: string,
  label: string,
  maxPct: number,
  onChange: (ratio: number) => void,
  swatchColor?: string,
): { el: HTMLElement; slider: Slider } {
  const input = h('input', { type: 'range', name, min: 0, max: maxPct, step: 1 });
  const value = h('span', { className: 'slider-value mono' });
  const amount = h('span', { className: 'slider-amount mono' });
  input.addEventListener('input', () => {
    value.textContent = `%${input.value}`;
    onChange(Number(input.value) / 100);
  });

  const labelNodes: Node[] = [];
  if (swatchColor) {
    const sw = h('span', { className: 'econ-swatch', 'aria-hidden': 'true' });
    sw.style.backgroundColor = swatchColor;
    labelNodes.push(sw);
  }
  labelNodes.push(h('span', { className: 'slider-label', text: label }));

  const el = h('label', { className: 'slider-row' }, [
    h('div', { className: 'slider-head' }, [
      h('span', { className: 'slider-label-wrap' }, labelNodes),
      h('span', { className: 'slider-nums' }, [amount, value]),
    ]),
    input,
  ]);
  return { el, slider: { input, value, amount } };
}

function supplyLine(row: SupplyRow): HTMLElement {
  const cut = row.cutNeed > 0;
  const status = row.need <= 0 ? '' : row.shortage > 0 ? `✕ ${formatShare(row.shortage)} karşılanamıyor` : cut ? `✕ ${formatShare(row.cutNeed)} kesik` : '● açık';
  return h('span', { className: 'trade-mini-row' }, [
    h('strong', { text: `${row.label} ` }),
    h('span', { className: 'hint', text: row.need > 0 ? `${formatShare(row.need)} dışa bağımlı · stok ${formatInt(row.stock)} gün ` : 'kendine yetiyor ' }),
    h('span', { className: `trade-status${cut ? ' neg' : ''}`, text: status }),
  ]);
}

export function createEconomyPanel(handlers: { onTax(rate: number): void; onSpending(key: SpendingKey, value: number): void; onTrade?(): void }): {
  el: HTMLElement;
  update(country: Country, changes: Change[], energyPrice?: number, supply?: SupplyRow[]): void;
} {
  const tax = createSlider('tax', 'Vergi Oranı', 60, handlers.onTax);
  const spending = SPENDING_KEYS.map((key) => ({
    key,
    ...createSlider(key, SPENDING_LABELS[key], 30, (v) => handlers.onSpending(key, v), SPENDING_COLORS[key]),
  }));

  const balanceNet = h('strong', { className: 'fiscal-net mono' });
  const balanceSub = h('span', { className: 'fiscal-sub mono' });
  const revFill = h('div', { className: 'fiscal-bar-rev' });
  const expFill = h('div', { className: 'fiscal-bar-exp' });

  // Çok segmentli bütçe dağılım çubuğu
  const allocKeys: readonly (SpendingKey | 'interest')[] = [...SPENDING_KEYS, 'interest'];
  const makeSeg = (k: SpendingKey | 'interest') => {
    const seg = h('div', { className: 'econ-alloc-seg' });
    seg.style.backgroundColor = SPENDING_COLORS[k];
    return seg;
  };
  const allocSegs: Record<SpendingKey | 'interest', HTMLElement> = {
    health: makeSeg('health'),
    education: makeSeg('education'),
    infrastructure: makeSeg('infrastructure'),
    military: makeSeg('military'),
    interest: makeSeg('interest'),
  };
  const allocLegend = h('div', { className: 'econ-alloc-legend mono' });

  const fiscalBox = h('div', { className: 'fiscal-box' }, [
    h('div', { className: 'fiscal-head' }, [h('span', { className: 'fiscal-title', text: 'Günlük Bütçe Dengesi' }), balanceNet]),
    h('div', { className: 'fiscal-bars' }, [
      h('div', { className: 'fiscal-track' }, [revFill]),
      h('div', { className: 'fiscal-track' }, [expFill]),
    ]),
    balanceSub,
    h('div', { className: 'econ-alloc-wrap' }, [
      h('div', { className: 'econ-alloc-track', 'aria-label': 'Kamu gider dağılımı' }, allocKeys.map((k) => allocSegs[k])),
      allocLegend,
    ]),
  ]);

  // Makro gösterge şeridi (Borç/GSYİH yükü + Hazine + Enerji)
  const debtRatioVal = h('strong', { className: 'mono' });
  const debtRatioTag = h('span', { className: 'hint' });
  const debtFill = h('div', { className: 'econ-meter-fill' });
  const treasuryVal = h('strong', { className: 'mono' });
  const treasurySub = h('span', { className: 'hint mono' });

  const macroGrid = h('div', { className: 'econ-macro-grid' }, [
    h('div', { className: 'econ-macro-card' }, [
      h('div', { className: 'econ-macro-head' }, [h('span', { className: 'hint', text: 'Borç / GSYİH' }), debtRatioTag]),
      debtRatioVal,
      h('div', { className: 'econ-meter-track' }, [debtFill]),
    ]),
    h('div', { className: 'econ-macro-card' }, [
      h('div', { className: 'econ-macro-head' }, [h('span', { className: 'hint', text: 'Hazine Rezervi' })]),
      treasuryVal,
      treasurySub,
    ]),
  ]);

  const energyVal = h('strong', { className: 'mono' });
  const energyFill = h('div', { className: 'econ-energy-pin' });
  const energyLine = h('p', { className: 'energy-line' });
  const energyBox = h('div', { className: 'econ-energy-card' }, [
    h('div', { className: 'econ-energy-head' }, [
      h('span', { className: 'hint', text: 'Küresel Enerji Piyasası' }),
      energyVal,
    ]),
    h('div', { className: 'econ-energy-track' }, [energyFill]),
    energyLine,
  ]);

  // Dış tedarik özeti: tıklanınca Ticaret penceresi açılır
  const tradeRows = h('span', { className: 'trade-mini-rows' });
  const tradeMini = h('button', { className: 'trade-mini', title: 'Ticaret penceresini aç (B)' }, [h('span', { className: 'trade-mini-title', text: 'Dış Tedarik' }), tradeRows]);
  tradeMini.addEventListener('click', () => handlers.onTrade?.());

  const reasons = h('div', { className: 'reasons' });
  const el = h('section', { className: 'panel economy-panel' }, [
    fiscalBox,
    macroGrid,
    energyBox,
    tradeMini,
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
    update(country, changes, energyPrice = 1, supply = []) {
      tradeMini.hidden = supply.length === 0;
      tradeRows.replaceChildren(...supply.map(supplyLine));
      const exporter = isEnergyExporter(country);
      const effect = (exporter ? 0.04 : -0.015) * (energyPrice - 1);
      const effectText =
        Math.abs(effect) < 0.0005 ? 'etkisi yok' : `büyüme ${effect > 0 ? '+' : '−'}%${formatDecimal(Math.abs(effect) * 100)}/yıl`;
      energyVal.textContent = `${formatDecimal(energyPrice)}×`;
      energyVal.className = `mono ${effect > 0.0005 ? 'pos' : effect < -0.0005 ? 'neg' : ''}`;
      const energyPct = Math.max(4, Math.min(96, ((energyPrice - 0.5) / 1.5) * 100));
      energyFill.style.left = `${energyPct.toFixed(1)}%`;
      energyLine.textContent = `Dünya enerji fiyatı ${formatDecimal(energyPrice)}× · ${exporter ? 'ihracatçı' : 'ithalatçı'}: ${effectText}`;
      energyLine.className = `energy-line ${effect > 0.0005 ? 'pos' : effect < -0.0005 ? 'neg' : ''}`;

      setSlider(tax.slider, country.taxRate, country.gdp);
      for (const s of spending) setSlider(s.slider, country.spending[s.key], country.gdp);

      // Günlük bütçe dengesi ve gider dağılımı
      const totalSpendingRatio = SPENDING_KEYS.reduce((acc, k) => acc + country.spending[k], 0);
      const annualInterest = country.debt * DEBT_INTEREST;
      const dailyRev = (country.gdp * country.taxRate) / 365;
      const dailyExp = (country.gdp * totalSpendingRatio + annualInterest) / 365;
      const net = dailyRev - dailyExp;
      const maxFlow = Math.max(dailyRev, dailyExp, 1);
      revFill.style.width = `${Math.min(100, (dailyRev / maxFlow) * 100).toFixed(1)}%`;
      expFill.style.width = `${Math.min(100, (dailyExp / maxFlow) * 100).toFixed(1)}%`;
      balanceNet.textContent = `${net >= 0 ? '+' : ''}${formatMoney(net)}/gün`;
      balanceNet.className = `fiscal-net mono ${net >= 0 ? 'pos' : 'neg'}`;
      balanceSub.textContent = `Gelir ${formatMoney(dailyRev)} · Gider ${formatMoney(dailyExp)} (Kamu %${Math.round(totalSpendingRatio * 100)})`;

      const totalOutflow = Math.max(country.gdp * totalSpendingRatio + annualInterest, 1);
      const legendParts: string[] = [];
      for (const k of SPENDING_KEYS) {
        const share = ((country.gdp * country.spending[k]) / totalOutflow) * 100;
        allocSegs[k].style.width = `${share.toFixed(1)}%`;
        allocSegs[k].title = `${SPENDING_LABELS[k]}: %${Math.round(share)}`;
        legendParts.push(`${SPENDING_LABELS[k]} %${Math.round(share)}`);
      }
      const intShare = (annualInterest / totalOutflow) * 100;
      allocSegs.interest.style.width = `${intShare.toFixed(1)}%`;
      allocSegs.interest.title = `Borç Faizi: %${Math.round(intShare)}`;
      if (intShare >= 1) legendParts.push(`Faiz %${Math.round(intShare)}`);
      allocLegend.textContent = legendParts.join(' · ');

      // Makro kartlar
      const debtRatio = country.gdp > 0 ? (country.debt / country.gdp) * 100 : 0;
      debtRatioVal.textContent = `%${Math.round(debtRatio)}`;
      const debtTone = debtRatio >= 110 ? 'neg' : debtRatio >= 75 ? 'warn' : 'pos';
      debtRatioTag.textContent = debtRatio >= 110 ? 'Kritik' : debtRatio >= 75 ? 'Yüksek' : debtRatio >= 40 ? 'Dengeli' : 'Sağlam';
      debtRatioTag.className = `econ-ratio-tag ${debtTone}`;
      debtFill.style.width = `${Math.min(100, (debtRatio / 150) * 100).toFixed(1)}%`;
      debtFill.className = `econ-meter-fill ${debtTone}`;

      treasuryVal.textContent = formatMoney(country.treasury);
      treasuryVal.className = `mono ${country.treasury < 0 ? 'neg' : ''}`;
      treasurySub.textContent = `Borç: ${formatMoney(country.debt)}`;

      const open = new Set([...reasons.querySelectorAll('details')].filter((d) => d.open).map((d) => d.dataset.stat));
      const items = changes
        .filter((ch) => visible(ch.stat, ch.delta) || ch.reasons.some((r) => visible(ch.stat, r.amount)))
        .map((ch) => {
          const shown = ch.reasons.filter((r) => visible(ch.stat, r.amount));
          const sorted = (shown.length > 0 ? shown : ch.reasons).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
          const details = h('details', { className: isGood(ch.stat, ch.delta) ? 'pos' : 'neg', 'data-stat': ch.stat }, [
            h('summary', {}, [
              h('span', { text: STAT_LABELS[ch.stat] }),
              h('span', { className: 'reason-delta mono', text: signed(ch.stat, ch.delta) }),
            ]),
            h(
              'ul',
              {},
              sorted.map((r) =>
                h('li', {}, [
                  h('span', { text: r.label }),
                  h('span', { className: 'reason-sub-val mono', text: signed(ch.stat, r.amount) }),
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
