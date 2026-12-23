import { armyCostView, type ArmyCostRow, type ArmyCostView } from '../game/armyCost';
import type { ArmyItem } from '../sim/military/armyBudget';
import type { GameState } from '../sim/types';
import { h } from './dom';
import { formatInt, formatMoneyShort } from './format';
import { createChip } from './gauges';
import { createIcon } from './icons';
import { createPressGuard } from './pressGuard';

/** Ordu panelinin "Gider" görünümü: maaş, bakım, bütçedeki pay ve tasarruf yolları. */
export function createArmyCostView(o: { onLean(lean: boolean): void; onRaise(): void; onRetire(item: ArmyItem): void; onClose(): void; now?: () => number }): { el: HTMLElement; update(state: GameState): void; reset(): void } {
  const guard = createPressGuard(o.now);
  const body = h('div', { className: 'army-cost' });
  let armed: ArmyItem | null = null; // ikinci dokunuşu bekleyen azaltma
  let last: GameState | null = null;
  let shown = '';

  const button = (key: string, className: string, content: (Node | string)[], run: () => void, props: Record<string, unknown> = {}) => {
    const b = h('button', { type: 'button', className, 'data-key': key, ...props }, content);
    b.addEventListener('click', () => guard.accept() && run());
    return b;
  };
  const back = button('back', 'btn-secondary', ['Geri'], o.onClose);
  const el = h('div', { className: 'army-cost-view' }, [h('h4', { className: 'action-title' }, [createIcon('money'), 'Ordu gideri']), body, h('div', { className: 'panel-foot' }, [back])]);

  function bar(v: ArmyCostView): HTMLElement {
    const top = Math.max(v.pay + v.upkeep, v.cover, 1);
    const part = (className: string, amount: number) => {
      const i = h('i', { className });
      i.style.width = `${((amount / top) * 100).toFixed(1)}%`;
      return i;
    };
    const mark = h('b', { className: 'cost-mark' });
    mark.style.left = `${((v.cover / top) * 100).toFixed(1)}%`;
    return h('div', { className: 'cost-bar', role: 'img', 'aria-label': `Yıllık maaş ${formatMoneyShort(v.pay)}, bakım ${formatMoneyShort(v.upkeep)}, bütçedeki pay ${formatMoneyShort(v.cover)}` }, [part('is-pay', v.pay), part('is-care', v.upkeep), mark]);
  }
  const key = (className: string, label: string, amount: number) => h('span', { className: `cost-key ${className}` }, [h('small', { text: label }), h('strong', { text: formatMoneyShort(amount) })]);

  function row(r: ArmyCostRow): HTMLElement {
    const ask = armed === r.id && !r.cut.block;
    return h('li', { className: 'cost-row' }, [
      createIcon(r.unit),
      h('span', { className: 'cost-name' }, [h('strong', { text: `${formatInt(r.count)} ${r.name}` }), h('small', { text: `${formatMoneyShort(r.total)}/yıl` })]),
      button(`cut-${r.id}`, `btn-secondary cost-cut${ask ? ' is-asking' : ''}`, r.cut.block ? [createIcon('lock'), r.cut.block] : [ask ? `Onayla: −${formatInt(r.cut.count)}` : '%10 azalt', h('small', { text: `yılda ${formatMoneyShort(r.cut.saves)} kalır` })], () => {
        if (armed !== r.id) {
          armed = r.id;
          return draw();
        }
        armed = null;
        o.onRetire(r.id);
        draw();
      }, { 'aria-label': `${r.name}: ${ask ? 'onayla, ' : ''}${formatInt(r.cut.count)} azalt, yılda ${formatMoneyShort(r.cut.saves)} kazan`, ...(r.cut.block ? { disabled: '' } : {}) }),
    ]);
  }

  function draw(): void {
    const v = last && armyCostView(last);
    if (!v) return;
    const money = (x: number) => formatMoneyShort(x);
    const next = JSON.stringify([armed, v.text, v.lean, v.leanBlock, v.raise.block, money(v.pay), money(v.upkeep), money(v.cover), money(v.fund), money(v.raise.amount), v.effects, v.rows.map((r) => [r.id, r.count, money(r.total), r.cut.block, r.cut.count, money(r.cut.saves)])]);
    if (next === shown) return;
    shown = next;
    const focus = body.contains(document.activeElement) ? document.activeElement!.getAttribute('data-key') : null;
    body.replaceChildren(
      bar(v),
      h('div', { className: 'cost-keys' }, [key('is-pay', 'Maaş', v.pay), key('is-care', 'Bakım', v.upkeep), key('is-cover', 'Bütçedeki pay', v.cover)]),
      h('p', { className: `cost-text tone-${v.tone}`, role: 'status', text: v.text }),
      ...(v.fund >= 1e6 ? [h('p', { className: 'hint', text: `Üretim ödeneği ${money(v.fund)}: sipariş ve modernizasyon önce bundan ödenir.` })] : []),
      ...(v.effects.length > 0 ? [h('div', { className: 'cost-effects' }, v.effects.map(createChip))] : []),
      h('div', { className: 'cost-levers' }, [
        button('lean', `btn-secondary${v.lean ? ' active' : ''}`, [v.lean ? 'Tam bakıma dön' : 'Bakımı kıs', h('small', { text: v.lean ? 'hazırlık toparlanır' : (v.leanBlock ?? 'bakım −%40, hazırlık −15') })], () => o.onLean(!v.lean), { 'aria-pressed': String(v.lean), ...(v.leanBlock ? { disabled: '' } : {}) }),
        button('raise', 'btn-secondary', ['Ordu payı +%1', h('small', { text: v.raise.block ?? `${money(v.raise.cost)} gider, ${money(v.raise.amount)} yer` })], o.onRaise, v.raise.block ? { disabled: '' } : {}),
      ]),
      h('ul', { className: 'clean-list cost-rows' }, v.rows.map(row)),
    );
    if (focus) (body.querySelector<HTMLElement>(`[data-key="${focus}"]:not(:disabled)`) ?? back).focus({ preventScroll: true });
  }

  return {
    el,
    update(state) {
      last = state;
      if (!el.hidden) draw();
    },
    reset() {
      armed = null;
      draw();
    },
  };
}
