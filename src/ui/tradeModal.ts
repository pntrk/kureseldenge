import { holdsMinerals } from '../game/materials';
import { costChip } from '../game/actionCards';
import { batteryOf, GOOD_ICONS, type SupplierFlag } from '../game/supply';
import { GOOD_IDS, STOCK_MAX } from '../sim/trade/goods';
import { RELATION_ON_RESTRICT } from '../sim/trade/restrictions';
import { dependentRows, supplyRows, domesticView, type DependentRow, type SupplyRow } from '../sim/trade/view';
import type { GameState, GoodId } from '../sim/types';
import { createDetails } from './details';
import { h, syncChildren } from './dom';
import { createCountryFlag } from './emblems';
import { formatInt, formatMoney, formatShare } from './format';
import { createBattery, createChip, createSegmentBar } from './gauges';
import { createIcon } from './icons';
import { createPressGuard } from './pressGuard';
import { createStraitPane, type StraitHandlers } from './straitPane';
import { createSupplyChoices, STATUS_ICONS, type ChoiceHandlers } from './supplyChoices';
import { createTabs } from './tabs';
import { createViews } from './views';

/** 'straits': Tedarik sekmesi, geçit hattı görünür yerde. */
export type TradeTab = 'supply' | 'dependents' | 'straits';

export interface TradeHandlers extends StraitHandlers, ChoiceHandlers {
  onStockTarget(good: GoodId, days: number): void;
  onRestrict(target: string, good: GoodId, on: boolean): void;
  onSelectCountry(id: string): void;
  onClose(): void;
  now?: () => number;
}

export interface TradeModal {
  el: HTMLElement;
  update(state: GameState): void;
  /** Açık özeti ya da listeyi kapatır; yoksa `false`. */
  back(): boolean;
}

const STOCK_STEP = 5;
const RULES = [
  'Bir geçidi savaştaki düşmanına bedelsiz kapatırsın; barışta ilişki 25, itibar 5 puan düşer. Zorla açma, kapatanla ilişkiyi 40 puan düşürür ve geçidi 90 gün açık tutar.',
  'Abluka savaştaki düşmanın bütün deniz ticaretini keser. Kurmak için donanman iki kat, sürdürmek için bir buçuk kat güçlü olmalı; güç ablukalar arasında bölünür.',
  'Paylar oyun içi tahmindir.',
];
const STRONG_HOLD = 0.3; // bu kadar muhtaç alıcı üzerindeki baskı güçlüdür

/** Stok hedefinin açıklaması: dolumun bedeli ya da neden dolmadığı. */
function stockHint(row: SupplyRow): string {
  if (row.stock < row.target && !row.filling) return 'Kesinti ithalatın %10’unu bulduğu için stok şimdi dolmuyor.';
  if (row.holdCost > 0) return `Doldurma ${formatMoney(row.fillCost)} · tutma yılda ${formatMoney(row.holdCost)}`;
  return row.stock > row.startStock
    ? 'Stok hedefin üstünde: fazlası kullanıldıkça azalır, bedeli yoktur.'
    : 'Bu düzeye kadar stok kendiliğinden dolar, bedeli yoktur.';
}

function cutHint(row: SupplyRow): string | null {
  if (row.cutNeed <= 0) return null;
  if (row.shortage > 0) return `Stok bitti: ihtiyacının ${formatShare(row.shortage)} kadarı karşılanamıyor.`;
  return `İhtiyacının ${formatShare(row.cutNeed)} kadarı kesik. Stok ${row.daysLeft! > 999 ? '999 günden fazla' : `${formatInt(row.daysLeft!)} gün`} yeter.`;
}

/** Ticaret penceresi: dört malın stok pili ve sana muhtaç ülkeler. Açıkken her gün `update` ile yenilenir; öğeler kalıcıdır. */
export function createTradeModal(state: GameState, handlers: TradeHandlers, tab: TradeTab = 'supply'): TradeModal {
  const guard = createPressGuard(handlers.now);
  const visit = (id: string) => {
    handlers.onClose();
    handlers.onSelectCountry(id);
  };
  const countryButton = (id: string, name: string) => {
    const b = h('button', { className: 'link-inline', type: 'button', text: name, 'data-key': `go:${id}` });
    b.addEventListener('click', () => visit(id));
    return b;
  };

  const createFlag = (id: string) => {
    const share = h('small');
    const mark = h('i', { className: 'supplier-mark', 'aria-hidden': 'true' });
    const star = h('i', { className: 'supplier-star', 'aria-hidden': 'true', text: '★' });
    const el = h('button', { type: 'button' }, [createCountryFlag(id, { size: 'sm' }), mark, share]);
    el.addEventListener('click', () => visit(id));
    return {
      el,
      update(f: SupplierFlag) {
        el.className = `supplier-flag is-${f.status}`;
        if (share.textContent !== f.text) share.textContent = f.text;
        const sign = f.status === 'open' ? '' : STATUS_ICONS[f.status];
        if (mark.textContent !== sign) mark.textContent = sign;
        if (f.starred !== el.contains(star)) {
          if (f.starred) el.append(star);
          else star.remove();
        }
        if (el.title !== f.hint) {
          el.title = f.hint;
          el.setAttribute('aria-label', f.hint);
        }
      },
    };
  };

  const createCard = (good: GoodId) => {
    const title = h('h3');
    const need = h('span', { className: 'supply-need' });
    const flags = h('div', { className: 'supplier-flags' });
    const cost = h('p', { className: 'supply-cost' });
    let target = 0;
    let row: SupplyRow | null = null;
    let dragging = false;
    const drawCost = () => {
      if (!row) return;
      const view = batteryOf(row);
      cost.hidden = !view.editable || !(view.costly || dragging);
      cost.textContent = `Hedef ${target} gün · ${view.cost}`;
    };
    const battery = createBattery({
      icon: GOOD_ICONS[good],
      label: good,
      max: STOCK_MAX,
      step: STOCK_STEP,
      onTarget(days) {
        target = days;
        dragging = true;
        handlers.onStockTarget(good, days);
        drawCost();
      },
    });
    for (const type of ['pointerup', 'pointercancel', 'blur']) {
      battery.input.addEventListener(type, () => {
        dragging = false;
        target = row?.target ?? target;
        drawCost();
      });
    }
    let shown = new Map<string, ReturnType<typeof createFlag>>();
    const choices = createSupplyChoices(good, { onPrefer: handlers.onPrefer, onDomestic: handlers.onDomestic, press: () => guard.accept(), onBack: () => views.back() });
    let last: GameState | null = null;
    const drawChoice = (view = views.current) => {
      if (last?.playerId && view !== 'main') choices[view].update(last, last.playerId);
    };
    const opener = (view: 'sellers' | 'domestic', content: (Node | string)[]) => {
      const b = h('button', { className: 'btn-secondary supply-choice', type: 'button' }, content);
      b.addEventListener('click', () => {
        if (!guard.accept()) return;
        for (const c of cards) if (c.good !== good) c.reset();
        drawChoice(view); // önce dolar: odak ilk satıcıya geçer
        views.show(view);
      });
      return b;
    };
    const domesticText = h('span');
    const actions = h('div', { className: 'supply-choices' }, [
      opener('sellers', [h('span', { className: 'seller-star', 'aria-hidden': 'true', text: '★' }), 'Satıcılar']),
      opener('domestic', [createIcon('home'), domesticText]),
    ]);
    const views = createViews({ main: h('div', { className: 'supply-main' }, [battery.el, flags, cost, actions]), sellers: choices.sellers.el, domestic: choices.domestic.el }, 'main');
    const el = h('article', { className: 'supply-card' }, [h('div', { className: 'supply-head' }, [createIcon(GOOD_ICONS[good]), title, need]), views.el]);
    return {
      good,
      el,
      back: () => views.back(),
      reset: () => views.show('main'),
      update(next: SupplyRow, s: GameState) {
        row = next;
        last = s;
        const view = batteryOf(next);
        if (title.textContent !== next.label) {
          title.textContent = next.label;
          battery.input.setAttribute('aria-label', `${next.label} stok hedefi`);
        }
        need.hidden = !view.editable;
        need.className = `supply-need tone-${view.needTone}`;
        need.textContent = `${formatShare(next.need)} dış`;
        battery.update({ ...view, target: next.target });
        if (!dragging) target = next.target;
        drawCost();
        const kept: typeof shown = new Map();
        for (const f of view.flags) {
          const flag = shown.get(f.id) ?? createFlag(f.id);
          flag.update(f);
          kept.set(f.id, flag);
        }
        shown = kept;
        flags.hidden = kept.size === 0;
        syncChildren(flags, [...kept.values()].map((v) => v.el));
        actions.hidden = !view.editable;
        if (!view.editable) views.show('main');
        const { running } = domesticView(s, s.playerId!, good);
        const text = running?.good === good ? `Yerli ${formatShare(running.progress)}` : 'Yerli';
        if (domesticText.textContent !== text) domesticText.textContent = text;
        drawChoice();
      },
    };
  };
  const cards = GOOD_IDS.map(createCard);

  const createSupplyDetail = () => {
    const el = h('article', { className: 'supply-detail' });
    let shown = '';
    return {
      el,
      update(row: SupplyRow) {
        const cut = cutHint(row);
        const key = JSON.stringify([row.label, row.suppliers, row.other, cut, stockHint(row), row.need, Math.round(row.stock), row.target]);
        if (key === shown) return;
        shown = key;
        const focused = document.activeElement instanceof HTMLElement && el.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
        el.replaceChildren(
          h('h3', { text: row.label }),
          h('p', { className: 'hint', text: row.need > 0 ? `dışa bağımlılık ${formatShare(row.need)} · stok ${formatInt(row.stock)} gün · hedef ${row.target} gün` : 'kendine yetiyor' }),
          ...(cut ? [h('p', { className: 'neg', text: cut })] : []),
          h('ul', { className: 'clean-list trade-suppliers' }, [
            ...row.suppliers.map((s) =>
              h('li', { className: `trade-supplier is-${s.status}` }, [
                countryButton(s.id, s.name),
                h('span', { className: 'mono', text: ` ${formatShare(s.need)} ` }),
                h('span', { className: 'hint', text: `${s.route} ` }),
                h('span', { className: 'trade-status', text: `${STATUS_ICONS[s.status]} ${s.note}` }),
              ]),
            ),
            ...(row.other >= 0.005 ? [h('li', { className: 'trade-others hint', text: `Öteki tedarikçiler ${formatShare(row.other)}` })] : []),
          ]),
          ...(row.need > 0 ? [h('p', { className: 'hint trade-stock-cost', text: stockHint(row) })] : []),
        );
        if (focused) [...el.querySelectorAll<HTMLElement>('[data-key]')].find((b) => b.dataset.key === focused)?.focus({ preventScroll: true });
      },
    };
  };
  let rows: SupplyRow[] = [];
  const rowOf = (good: GoodId) => rows.find((r) => r.good === good)!;
  const supplyDetails = GOOD_IDS.map((good) => ({ good, ...createSupplyDetail() }));
  const more = createDetails((body) => {
    if (rows.length === 0) return;
    for (const d of supplyDetails) d.update(rowOf(d.good));
    if (body.childElementCount === 0) body.append(h('div', { className: 'supply-cards' }, supplyDetails.map((d) => d.el)), ...RULES.map((text) => h('p', { className: 'hint', text })));
  });

  // Bana bağımlı olanlar
  const createDependent = (first: DependentRow) => {
    let row = first;
    const bar = createSegmentBar(GOOD_ICONS[first.good], first.label);
    const small = h('small', { className: 'dependent-note' });
    const action = h('button', { type: 'button' });
    action.addEventListener('click', () => guard.accept() && handlers.onRestrict(row.id, row.good, !row.restricted));
    const name = h('button', { className: 'dependent-name', type: 'button' }, [createCountryFlag(first.id, { size: 'sm' }), h('strong', { text: first.name })]);
    name.addEventListener('click', () => visit(row.id));
    const el = h('li', { className: 'dependent' }, [name, bar.el, action, small]);
    return {
      el,
      update(next: DependentRow, minerals: boolean) {
        row = next;
        bar.update({ segments: Math.min(10, Math.max(next.need > 0 ? 1 : 0, Math.round(next.need * 10))), word: formatShare(next.need), tone: next.need >= STRONG_HOLD ? 'good' : 'mid' });
        const text = [`satışında ${formatShare(next.exportShare)}`, ...(minerals && (next.good === 'industry' || next.good === 'chips') ? ['kritik mineralini de keser'] : []), ...(next.block ? [next.block] : [])].join(' · ');
        if (small.textContent !== text) small.textContent = text;
        const label = next.restricted ? 'Kaldır' : 'Kısıtla';
        if (action.textContent !== label) action.textContent = label;
        action.className = next.restricted ? 'btn-secondary' : 'btn-danger-subtle';
        action.disabled = next.block !== null;
      },
    };
  };
  const price = h('div', { className: 'dependent-price' });
  let shownPrice = '';
  const list = h('ul', { className: 'clean-list dependent-list' });
  const nobody = h('p', { className: 'hint', text: 'Kimse sana kayda değer ölçüde bağımlı değil.' });
  let items = new Map<string, ReturnType<typeof createDependent>>();
  const updateDependents = (s: GameState) => {
    const found = dependentRows(s, s.playerId!);
    const minerals = holdsMinerals(s.playerId!);
    const next: typeof items = new Map();
    for (const row of found) {
      const key = `${row.id}:${row.good}`;
      const item = items.get(key) ?? createDependent(row);
      item.update(row, minerals);
      next.set(key, item);
    }
    items = next;
    syncChildren(list, [...items.values()].map((x) => x.el));
    nobody.hidden = found.length > 0;
    price.hidden = found.length === 0;
    const capital = costChip(s, 'exportRestriction');
    if (capital.text === shownPrice) return;
    shownPrice = capital.text;
    price.replaceChildren('Kısıtlama', createChip({ icon: 'relation', text: `−${-RELATION_ON_RESTRICT}`, tone: 'bad' }), createChip(capital));
  };
  const rules = createDetails((body) => {
    if (body.childElementCount === 0) body.append(h('p', { className: 'hint', text: 'Çubuk, ülkenin o maldaki ihtiyacının ne kadarını senden aldığını gösterir. Kısıtlama yalnız o malı keser ve satışından da olursun; enerjide aradaki enerji paktını bitirir.' }));
  });

  const straits = createStraitPane({ onStrait: handlers.onStrait, onTile: handlers.onTile, onVisit: visit, now: handlers.now });
  const supplyPane = h('div', { className: 'trade-supply' }, [h('div', { className: 'supply-cards' }, cards.map((c) => c.el)), straits.el, more.button, more.body]);
  const dependentPane = h('div', { className: 'trade-dependents' }, [price, list, nobody, rules.button, rules.body]);
  const tabs = createTabs([
    { id: 'supply', label: 'Tedarik', el: supplyPane },
    { id: 'dependents', label: 'Bana bağımlı', el: dependentPane },
  ]);
  tabs.select(tab === 'dependents' ? tab : 'supply');
  if (tab === 'straits') queueMicrotask(() => straits.el.scrollIntoView?.({ block: 'center' })); // pencere bu çağrıdan sonra sayfaya eklenir
  const empty = h('p', { className: 'hint', text: 'Ticaret verisi yok.' });
  const close = h('button', { className: 'btn-subtle', type: 'button', text: 'Kapat' });
  close.addEventListener('click', () => handlers.onClose());
  const dialog = h('div', { className: 'dialog trade-dialog', role: 'dialog', 'aria-label': 'Ticaret' }, [h('div', { className: 'dialog-head' }, [h('h2', { text: 'Ticaret' }), close]), empty, tabs.el]);
  const overlay = h('div', { className: 'overlay trade-overlay' }, [dialog]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) handlers.onClose();
  });

  const update = (s: GameState) => {
    rows = s.playerId ? supplyRows(s, s.playerId) : [];
    empty.hidden = rows.length > 0;
    tabs.el.hidden = rows.length === 0;
    if (rows.length === 0) return;
    for (const c of cards) c.update(rowOf(c.good), s);
    more.update();
    updateDependents(s);
    straits.update(s);
  };
  update(state);
  return { el: overlay, update, back: () => tabs.current === 'supply' && (cards.some((c) => c.back()) || straits.back()) };
}
