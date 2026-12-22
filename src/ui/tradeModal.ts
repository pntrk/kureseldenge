import { GOOD_IDS, STOCK_MAX } from '../sim/trade/goods';
import { dependentRows, supplyRows, type DependentRow, type SupplierRow, type SupplyRow } from '../sim/trade/view';
import type { GameState, GoodId } from '../sim/types';
import { h } from './dom';
import { formatInt, formatMoney, formatShare } from './format';
import { createTabs } from './tabs';

export interface TradeHandlers {
  onStockTarget(good: GoodId, days: number): void;
  onRestrict(target: string, good: GoodId, on: boolean): void;
  onSelectCountry(id: string): void;
  onClose(): void;
}

export interface TradeModal {
  el: HTMLElement;
  update(state: GameState): void;
}

const STATUS_ICONS: Record<SupplierRow['status'], string> = { open: '●', risk: '▲', cut: '✕' };
const STOCK_STEP = 5;

/** Stok kaydırıcısının altındaki açıklama: dolumun bedeli ya da neden dolmadığı. */
function stockHint(row: SupplyRow): string {
  if (row.stock < row.target && !row.filling) return 'Kesinti ithalatın %10’unu bulduğu için stok şimdi dolmuyor.';
  if (row.holdCost > 0) return `Doldurma ${formatMoney(row.fillCost)} · tutma yılda ${formatMoney(row.holdCost)}`;
  return row.stock > row.startStock
    ? 'Stok hedefin üstünde: fazlası kullanıldıkça azalır, bedeli yoktur.'
    : 'Bu düzeye kadar stok kendiliğinden dolar, bedeli yoktur.';
}

/** Ticaret penceresi: neyi kimden aldığın ve kimin sana muhtaç olduğu. Açıkken her gün `update` ile yenilenir. */
export function createTradeModal(state: GameState, handlers: TradeHandlers): TradeModal {
  const countryButton = (id: string, name: string) => {
    const b = h('button', { className: 'link-inline', text: name, 'data-key': `go:${id}` });
    b.addEventListener('click', () => {
      handlers.onClose();
      handlers.onSelectCountry(id);
    });
    return b;
  };

  // Tedarik: kartlar ve kaydırıcılar kalıcıdır, yalnız içerik yenilenir (sürükleme ve odak bozulmasın)
  const createCard = (good: GoodId) => {
    const title = h('h3');
    const summary = h('p', { className: 'trade-summary mono' });
    const alert = h('p', { className: 'trade-alert' });
    const list = h('ul', { className: 'clean-list trade-suppliers' });
    const input = h('input', { type: 'range', name: `stock-${good}`, min: 0, max: STOCK_MAX, step: STOCK_STEP });
    const target = h('span', { className: 'mono' });
    const cost = h('p', { className: 'hint trade-stock-cost' });
    const stock = h('div', { className: 'trade-stock' }, [h('label', { className: 'trade-stock-label' }, [target, input]), cost]);
    const el = h('article', { className: 'trade-card' }, [h('div', { className: 'trade-card-head' }, [title, summary]), alert, list, stock]);
    let shown = '';
    input.addEventListener('input', () => {
      target.textContent = `Hedef ${input.value} gün`;
      handlers.onStockTarget(good, Number(input.value));
    });

    const update = (row: SupplyRow) => {
      title.textContent = row.label;
      const imports = row.need > 0;
      summary.textContent = imports ? `dışa bağımlılık ${formatShare(row.need)} · stok ${formatInt(row.stock)} gün` : 'kendine yetiyor';
      stock.hidden = !imports;
      const cut = row.cutNeed > 0;
      alert.hidden = !cut;
      alert.textContent = !cut
        ? ''
        : row.shortage > 0
          ? `Stok bitti: ihtiyacının ${formatShare(row.shortage)} kadarı karşılanamıyor.`
          : `İhtiyacının ${formatShare(row.cutNeed)} kadarı kesik. Stok ${row.daysLeft! > 999 ? '999 günden fazla' : `${formatInt(row.daysLeft!)} gün`} yeter.`;
      if (document.activeElement !== input) input.value = String(row.target);
      input.setAttribute('aria-label', `${row.label} stok hedefi (gün)`);
      target.textContent = `Hedef ${document.activeElement === input ? input.value : row.target} gün`;
      cost.textContent = stockHint(row);

      const signature = JSON.stringify([row.suppliers, row.other]);
      if (signature === shown) return;
      shown = signature;
      keepFocus(list, () =>
        list.replaceChildren(
          ...row.suppliers.map((s) =>
            h('li', { className: `trade-supplier is-${s.status}` }, [
              countryButton(s.id, s.name),
              h('span', { className: 'mono', text: ` ${formatShare(s.need)} ` }),
              h('span', { className: 'hint', text: `${s.route} ` }),
              h('span', { className: 'trade-status', text: `${STATUS_ICONS[s.status]} ${s.note}` }),
            ]),
          ),
          ...(row.other >= 0.005 ? [h('li', { className: 'trade-others hint', text: `Öteki tedarikçiler ${formatShare(row.other)}` })] : []),
        ),
      );
    };
    return { el, update };
  };
  const cards = GOOD_IDS.map((good) => ({ good, ...createCard(good) }));

  // Bana bağımlı olanlar
  const dependents = h('ul', { className: 'clean-list' });
  let shownOrder: string | null = null;
  const dependentItem = (first: DependentRow) => {
    let row = first;
    const need = h('span');
    const sold = h('p', { className: 'hint trade-sold' });
    const block = h('p', { className: 'hint trade-block' });
    const action = h('button', { 'data-key': `cut:${row.id}:${row.good}` });
    action.addEventListener('click', () => handlers.onRestrict(row.id, row.good, !row.restricted));
    const el = h('li', { className: 'trade-dependent' }, [
      h('div', { className: 'trade-dependent-text' }, [countryButton(row.id, row.name), need, sold, block]),
      action,
    ]);
    const update = (next: DependentRow) => {
      row = next;
      need.textContent = ` · ${row.label}: ihtiyacının ${formatShare(row.need)} kadarı senden`;
      sold.textContent = `Senin bu maldaki satışının ${formatShare(row.exportShare)} kadarı`;
      block.textContent = row.block ?? '';
      block.hidden = row.block === null;
      action.className = row.restricted ? 'btn-subtle' : 'btn-danger-subtle';
      action.textContent = row.restricted ? 'Kısıtlamayı kaldır' : 'İhracatı kısıtla';
      action.disabled = row.block !== null;
    };
    update(first);
    return { el, update };
  };
  // Satırlar kalıcıdır: oran her gün değişir, yeniden kurulan düğme süren tıklamayı yutar
  const items = new Map<string, ReturnType<typeof dependentItem>>();
  const updateDependents = (rows: DependentRow[]) => {
    const keys = rows.map((r) => `${r.id}:${r.good}`);
    for (const key of items.keys()) if (!keys.includes(key)) items.delete(key);
    rows.forEach((row, i) => {
      const item = items.get(keys[i]);
      if (item) item.update(row);
      else items.set(keys[i], dependentItem(row));
    });
    const order = keys.join(' ');
    if (order === shownOrder) return;
    shownOrder = order;
    keepFocus(dependents, () =>
      dependents.replaceChildren(...(keys.length > 0 ? keys.map((k) => items.get(k)!.el) : [h('li', { className: 'hint', text: 'Kimse sana kayda değer ölçüde bağımlı değil.' })])),
    );
  };

  const supplyPane = h('div', { className: 'trade-cards' }, cards.map((c) => c.el));
  const dependentPane = h('div', { className: 'trade-dependents' }, [
    h('p', { className: 'hint', text: 'Kısıtlama yalnız o malı keser; ilişkiyi 15 puan düşürür ve satışından da olursun. Enerjide aradaki enerji paktını bitirir.' }),
    dependents,
  ]);
  const tabs = createTabs([
    { id: 'supply', label: 'Tedarik', el: supplyPane },
    { id: 'dependents', label: 'Bana bağımlı olanlar', el: dependentPane },
  ]);
  const empty = h('p', { className: 'hint', text: 'Ticaret verisi yok.' });
  const close = h('button', { className: 'btn-subtle', text: 'Kapat' });
  close.addEventListener('click', () => handlers.onClose());
  const dialog = h('div', { className: 'dialog trade-dialog', role: 'dialog', 'aria-label': 'Ticaret' }, [
    h('div', { className: 'dialog-head' }, [
      h('div', {}, [h('h2', { text: 'Ticaret' }), h('p', { className: 'hint', text: 'Neyi kimden alıyorsun, kim sana muhtaç. Kısayol: B' })]),
      close,
    ]),
    empty,
    tabs.el,
    h('p', { className: 'hint trade-note', text: 'Paylar oyun içi tahmindir.' }),
  ]);
  const overlay = h('div', { className: 'overlay trade-overlay' }, [dialog]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) handlers.onClose();
  });

  const update = (s: GameState) => {
    const rows = s.playerId ? supplyRows(s, s.playerId) : [];
    empty.hidden = rows.length > 0;
    tabs.el.hidden = rows.length === 0;
    if (rows.length === 0) return;
    for (const c of cards) c.update(rows.find((r) => r.good === c.good)!);
    updateDependents(dependentRows(s, s.playerId!));
  };
  update(state);
  return { el: overlay, update };
}

/** İçerik yenilenirken odağı aynı `data-key` taşıyan düğmede tutar. */
function keepFocus(root: HTMLElement, render: () => void): void {
  const active = document.activeElement;
  const key = active instanceof HTMLElement && root.contains(active) ? active.dataset.key : undefined;
  render();
  if (key) [...root.querySelectorAll<HTMLElement>('[data-key]')].find((b) => b.dataset.key === key)?.focus();
}
