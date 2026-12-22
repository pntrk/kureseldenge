import type { Chip } from '../game/indicators';
import { GOOD_ICONS } from '../game/supply';
import { DOMESTIC_DAYS, MAX_PREFERRED } from '../sim/trade/goods';
import { domesticView, sellerChoices, type SellerChoice, type SupplierRow } from '../sim/trade/view';
import type { GameState, GoodId } from '../sim/types';
import { h, syncChildren } from './dom';
import { createCountryFlag } from './emblems';
import { formatInt, formatMoneyShort, formatShare } from './format';
import { createChip, createSteps } from './gauges';
import { createIcon } from './icons';

export const STATUS_ICONS: Record<SupplierRow['status'], string> = { open: '●', risk: '▲', cut: '✕' };

export interface ChoiceHandlers {
  onPrefer(good: GoodId, seller: string, on: boolean): void;
  onDomestic(good: GoodId): void;
}

interface ChoicePane {
  el: HTMLElement;
  update(state: GameState, id: string): void;
}

const setText = (el: HTMLElement, text: string) => {
  if (el.textContent !== text) el.textContent = text;
};

/** Mal kartının iki alt görünümü: satıcıya yıldız vermek ve yerli üretim. `press`: çift tıklamayı eleyen kapı. */
export function createSupplyChoices(good: GoodId, o: ChoiceHandlers & { press(): boolean; onBack(): void }): { sellers: ChoicePane; domestic: ChoicePane } {
  const backButton = () => {
    const b = h('button', { className: 'btn-secondary', type: 'button', text: 'Geri' });
    b.addEventListener('click', () => o.press() && o.onBack());
    return b;
  };

  const createRow = (first: SellerChoice) => {
    let row = first;
    const name = h('strong', { text: first.name });
    const mark = h('i', { className: 'supplier-mark', 'aria-hidden': 'true' });
    const shift = h('span', { className: 'seller-shift' });
    const star = h('span', { className: 'seller-star', 'aria-hidden': 'true' });
    const el = h('button', { type: 'button' }, [h('span', { className: 'seller-flag' }, [createCountryFlag(first.id, { size: 'sm' }), mark]), name, shift, star]);
    el.addEventListener('click', () => o.press() && o.onPrefer(good, row.id, !row.preferred));
    return {
      el,
      update(next: SellerChoice, full: boolean) {
        row = next;
        el.className = `seller-choice is-${next.status}`;
        el.disabled = full && !next.preferred;
        el.setAttribute('aria-pressed', String(next.preferred));
        const note = el.disabled ? 'İki yıldız dolu: önce birini kaldır' : next.note;
        el.title = note;
        setText(mark, next.status === 'open' ? '' : STATUS_ICONS[next.status]);
        const [now, then] = [formatShare(next.now), formatShare(next.then)];
        setText(shift, now === then || el.disabled ? now : `${now} → ${then}`);
        setText(star, next.preferred ? '★' : '☆');
        el.setAttribute('aria-label', `${next.name}: ${shift.textContent}, ${el.disabled ? 'iki yıldız dolu, önce birini kaldır' : next.note}${next.preferred ? ', yıldızlı' : ''}`);
      },
    };
  };
  const count = h('span', { className: 'supply-need' });
  const list = h('div', { className: 'seller-list' });
  const sellersEl = h('div', { className: 'action-view' }, [
    h('h4', { className: 'action-title' }, [h('span', { className: 'seller-star', 'aria-hidden': 'true', text: '★' }), h('span', { text: 'Satıcılar' }), count]),
    h('p', { className: 'supply-cost', text: 'Yıldız, satıcının payını artırır. Yeni pay birkaç ayda yerleşir.' }),
    list,
    backButton(),
  ]);
  let rows = new Map<string, ReturnType<typeof createRow>>();

  const steps = createSteps('Yerli üretim');
  const chips = h('div', { className: 'chip-row' });
  let shownChips = '';
  const fill = h('i', { className: 'domestic-fill' });
  const progress = h('div', { className: 'domestic-bar', role: 'img' }, [fill]);
  const note = h('p', { className: 'supply-cost' });
  const start = h('button', { className: 'btn-primary', type: 'button', text: 'Başlat' });
  start.addEventListener('click', () => o.press() && o.onDomestic(good));
  const domesticBack = backButton();
  const domesticEl = h('div', { className: 'action-view' }, [
    h('h4', { className: 'action-title' }, [createIcon('home'), h('span', { text: 'Yerli üretim' }), steps.el]),
    chips,
    progress,
    note,
    h('div', { className: 'action-choice' }, [domesticBack, start]),
  ]);

  return {
    sellers: {
      el: sellersEl,
      update(state, id) {
        const found = sellerChoices(state, id, good);
        const stars = found.filter((c) => c.preferred).length;
        setText(count, `${stars}/${MAX_PREFERRED}`);
        const next: typeof rows = new Map();
        for (const c of found) {
          const row = rows.get(c.id) ?? createRow(c);
          row.update(c, stars >= MAX_PREFERRED);
          next.set(c.id, row);
        }
        rows = next;
        syncChildren(list, [...rows.values()].map((r) => r.el));
      },
    },
    domestic: {
      el: domesticEl,
      update(state, id) {
        const v = domesticView(state, id, good);
        const mine = v.running?.good === good ? v.running : null;
        steps.update({ done: v.done, total: v.steps });
        const facts: Chip[] = mine || v.gain <= 0
          ? []
          : [
              { icon: GOOD_ICONS[good], text: `−${(v.gain * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} puan`, tone: 'good' },
              { icon: 'money', text: formatMoneyShort(v.cost), tone: 'cost' },
              { icon: 'later', text: `${DOMESTIC_DAYS / 365} yıl`, tone: 'plain' },
            ];
        const key = JSON.stringify(facts);
        if (key !== shownChips) {
          shownChips = key;
          chips.replaceChildren(...facts.map(createChip));
        }
        chips.hidden = facts.length === 0;
        progress.hidden = !mine;
        if (mine && document.activeElement === start) domesticBack.focus({ preventScroll: true }); // düğme kaybolunca klavye pencerede kalsın
        start.hidden = mine !== null;
        start.disabled = v.block !== null;
        if (mine) {
          fill.style.setProperty('--fill', String(mine.progress));
          progress.setAttribute('aria-label', `Yerli üretim: ${formatShare(mine.progress)}`);
        }
        setText(note, mine ? `${formatShare(mine.progress)} · ${formatInt(mine.daysLeft)} gün` : (v.block ?? 'Dışa bağımlılık kalıcı olarak düşer. Bedel peşindir.'));
      },
    },
  };
}
