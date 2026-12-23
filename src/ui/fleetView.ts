import { fleetRows, type FleetRow } from '../game/fleet';
import { UNITS } from '../sim/military/units';
import type { GameState, ModelId } from '../sim/types';
import { h } from './dom';
import { formatInt, formatMoneyShort } from './format';
import { createIcon } from './icons';
import { createPressGuard } from './pressGuard';

/** Ordu panelinin "Filo" görünümü: eldeki modeller, yedek parça hazırlıkları ve modernizasyon. */
export function createFleetView(o: { onModernize(model: ModelId): void; onClose(): void; now?: () => number }): { el: HTMLElement; update(state: GameState): void } {
  const guard = createPressGuard(o.now);
  const list = h('div', { className: 'fleet-list' });
  const back = h('button', { className: 'btn-secondary', type: 'button', text: 'Geri' });
  back.addEventListener('click', () => guard.accept() && o.onClose());
  const el = h('div', { className: 'fleet-view' }, [
    h('h4', { className: 'action-title' }, [createIcon('forge'), 'Filo']),
    h('p', { className: 'hint', text: 'Dışarıdan alınan silahın yedek parçası satıcısından gelir: bağ koparsa hazırlığı, onunla gücü düşer.' }),
    list,
    h('div', { className: 'panel-foot' }, [back]),
  ]);
  let shown = '';

  const card = (r: FleetRow): HTMLElement => {
    const { state, note, cost } = r.upgrade;
    const act = h('button', { className: 'btn-secondary fleet-act', type: 'button', 'data-key': r.id }, ['Modernize et', h('small', { text: formatMoneyShort(cost) })]);
    act.disabled = state === 'locked';
    act.addEventListener('click', () => guard.accept() && o.onModernize(r.id));
    return h('div', { className: `fleet-card is-${r.tone}` }, [
      h('div', { className: 'fleet-head' }, [h('strong', { text: `${formatInt(r.count)} ${r.name}` }), h('span', { className: 'hint', text: `${r.generation}. nesil` })]),
      h('div', { className: 'fleet-ready', role: 'img', 'aria-label': `Hazırlık yüzde ${r.ready}` }, [h('span', { className: 'fleet-track' }, [h('i', { style: `width:${r.ready}%` })]), h('span', { className: 'mono', text: `%${r.ready}` })]),
      ...(r.why ? [h('p', { className: 'part-note', text: r.why })] : []),
      h('div', { className: 'fleet-foot' }, [h('span', { className: `hint${state === 'done' ? ' pos' : ''}`, text: note }), ...(state === 'ready' || state === 'locked' ? [act] : [])]),
    ]);
  };

  return {
    el,
    update(state) {
      const rows = fleetRows(state);
      const key = JSON.stringify(rows.map((r) => ({ ...r, upgrade: { ...r.upgrade, cost: formatMoneyShort(r.upgrade.cost) } })));
      if (key === shown) return;
      shown = key;
      const focus = list.contains(document.activeElement) ? document.activeElement!.getAttribute('data-key') : null;
      const out: HTMLElement[] = [];
      rows.forEach((r, i) => {
        if (r.branch !== rows[i - 1]?.branch) out.push(h('h5', { className: 'fleet-branch', text: UNITS[r.branch].short }));
        out.push(card(r));
      });
      list.replaceChildren(...(out.length > 0 ? out : [h('p', { className: 'hint', text: 'Araç, uçak, gemi ya da SİHA yok.' })]));
      if (focus) (list.querySelector<HTMLElement>(`[data-key="${focus}"]`) ?? back).focus({ preventScroll: true });
    },
  };
}
