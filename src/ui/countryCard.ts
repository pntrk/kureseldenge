import { computeRankings } from '../game/history';
import { countryBars, type IconId, type PanelId, type PowerBar } from '../game/indicators';
import { getRelation } from '../sim/diplomacy/relations';
import { REGIME_LABELS } from '../sim/identity';
import type { GameState } from '../sim/types';
import { h, syncChildren } from './dom';
import { createCountryFlag } from './emblems';
import { createRelationGauge, createSegmentBar } from './gauges';
import { createIcon } from './icons';

/** Sağdaki ülke kartı: kimlik, altı güç çubuğu; başka ülkede ilişki göstergesi. Bugünkü ayrıntı satırları "Ayrıntı" ile açılır. */
export function createCountryCard(o: { details: HTMLElement; onClose(): void; onDetails(open: boolean): void; onOpen(id: PanelId): void }): {
  el: HTMLElement;
  update(state: GameState, id: string): void;
  readonly detailsOpen: boolean;
} {
  const flag = h('span', { className: 'card-flag' });
  const name = h('h2');
  const regime = h('small');
  const rank = h('span', { className: 'card-rank', title: 'Dünya güç sırası' });
  const closeBtn = h('button', { className: 'icon-btn card-close', type: 'button', title: 'Ülkene dön (Esc)', 'aria-label': 'Kartı kapat' }, [createIcon('close')]);
  closeBtn.addEventListener('click', () => o.onClose());

  const relation = createRelationGauge();
  const barBox = h('div', { className: 'card-bars' });
  const bars = new Map<PowerBar['id'], ReturnType<typeof createSegmentBar>>();

  const link = (icon: IconId, text: string, id: PanelId) => {
    const b = h('button', { className: 'btn-secondary', type: 'button' }, [createIcon(icon), text]);
    b.addEventListener('click', () => o.onOpen(id));
    return b;
  };
  const links = h('div', { className: 'card-links' }, [link('relation', 'Diplomasi', 'diplomacy'), link('army', 'Ordu', 'military')]);

  const detailsBtn = h('button', { className: 'btn-secondary card-details', type: 'button', 'aria-expanded': 'false' }, ['Ayrıntı', createIcon('chevron')]);
  o.details.hidden = true;
  detailsBtn.addEventListener('click', () => {
    o.details.hidden = !o.details.hidden;
    detailsBtn.setAttribute('aria-expanded', String(!o.details.hidden));
    o.onDetails(!o.details.hidden);
  });

  const el = h('section', { className: 'country-card' }, [
    h('header', { className: 'card-head' }, [flag, h('div', { className: 'card-name' }, [name, regime]), rank, closeBtn]),
    relation.el,
    barBox,
    links,
    detailsBtn,
    o.details,
  ]);
  let shownId = '';

  return {
    el,
    get detailsOpen() {
      return !o.details.hidden;
    },
    update(state, id) {
      const c = state.countries[id];
      if (!c) return;
      if (shownId !== id) {
        shownId = id;
        flag.replaceChildren(createCountryFlag(id, { size: 'lg', name: c.name }));
      }
      name.textContent = c.name;
      regime.textContent = REGIME_LABELS[c.regime];
      rank.textContent = `#${computeRankings(state).find((r) => r.id === id)!.powerRank}`;
      const own = id === state.playerId;
      for (const x of [closeBtn, relation.el, links]) x.hidden = own;
      if (!own && state.playerId) relation.update(getRelation(state, state.playerId, id));
      syncChildren(barBox, countryBars(state, id).map((b) => {
        let bar = bars.get(b.id);
        if (!bar) bars.set(b.id, (bar = createSegmentBar(b.icon, b.label)));
        bar.update(b);
        return bar.el;
      }));
    },
  };
}
