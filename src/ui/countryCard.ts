import { computeRankings } from '../game/history';
import { shieldBadge } from '../game/deterrence';
import { countryBars, type PowerBar } from '../game/indicators';
import { partsFromText } from '../game/parts';
import { powerText } from '../game/shortReason';
import type { TileCommand } from '../game/tiles';
import { getRelation } from '../sim/diplomacy/relations';
import { REGIME_LABELS } from '../sim/identity';
import { strength } from '../sim/military/forces';
import type { GameState } from '../sim/types';
import { createCountryActions } from './countryActions';
import { h, syncChildren } from './dom';
import { createCountryFlag } from './emblems';
import { createRelationGauge, createSegmentBar } from './gauges';
import { createIcon } from './icons';

/** Sağdaki ülke kartı. Kendi ülkende altı güç çubuğu; başka ülkede ilişki, güç karşılaştırması ve eylem karoları. Sayılar "Ayrıntı" ile açılır. */
export function createCountryCard(o: { details: HTMLElement; onClose(): void; onDetails(open: boolean): void; onCommand(c: TileCommand): void; now?: () => number }): {
  el: HTMLElement;
  update(state: GameState, id: string): void;
  /** Açık alt görünümü (bütün eylemler, nedenler, özet) kapatır; yoksa `false`. */
  back(): boolean;
  /** Seçili ülkenin niyet görünümünü açar. */
  openAmbition(): void;
  /** Seçili ülkedeki bir eylemi özetiyle açar. */
  openAct(tile: string): void;
  readonly detailsOpen: boolean;
} {
  const flag = h('span', { className: 'card-flag' });
  const name = h('h2');
  const regime = h('small');
  const rank = h('span', { className: 'card-rank', title: 'Dünya güç sırası' });
  const power = h('span', { className: 'card-power', title: 'Ordusunun seninkine oranı' });
  const shield = h('span', { className: 'card-shield', role: 'img' });
  let shieldKey = '';
  const closeBtn = h('button', { className: 'icon-btn card-close', type: 'button', title: 'Ülkene dön (Esc)', 'aria-label': 'Kartı kapat' }, [createIcon('close')]);
  closeBtn.addEventListener('click', () => o.onClose());

  const relation = createRelationGauge();
  const parts = h('p', { className: 'card-parts' });
  const barBox = h('div', { className: 'card-bars' });
  const bars = new Map<PowerBar['id'], ReturnType<typeof createSegmentBar>>();

  const detailsBtn = h('button', { className: 'btn-secondary card-details', type: 'button', 'aria-expanded': 'false' }, ['Ayrıntı', createIcon('chevron')]);
  o.details.hidden = true;
  detailsBtn.addEventListener('click', () => {
    o.details.hidden = !o.details.hidden;
    detailsBtn.setAttribute('aria-expanded', String(!o.details.hidden));
    o.onDetails(!o.details.hidden);
  });

  const actions = createCountryActions({
    onCommand: o.onCommand,
    ...(o.now ? { now: o.now } : {}),
    onView: (main) => {
      el.classList.toggle('is-sub', !main);
      foot.hidden = !main;
      relation.el.hidden = !main;
      if (!main) parts.hidden = true;
    },
  });
  const foot = h('div', { className: 'card-foot' }, [actions.more, detailsBtn]);
  const el = h('section', { className: 'country-card' }, [
    h('header', { className: 'card-head' }, [flag, h('div', { className: 'card-name' }, [name, h('div', { className: 'card-sub' }, [regime, power, shield])]), rank, closeBtn]),
    relation.el,
    parts,
    actions.row,
    barBox,
    actions.el,
    foot,
    o.details,
  ]);
  let shownId = '';

  return {
    el,
    back: actions.back,
    openAmbition: actions.openAmbition,
    openAct: actions.openAct,
    get detailsOpen() {
      return !o.details.hidden;
    },
    update(state, id) {
      const c = state.countries[id];
      if (!c) return;
      if (shownId !== id) {
        shownId = id;
        el.classList.remove('is-new');
        void el.offsetWidth; // çubukların dolması her ülkede yeniden oynar
        el.classList.add('is-new');
        flag.replaceChildren(createCountryFlag(id, { size: 'lg', name: c.name }));
      }
      name.textContent = c.name;
      regime.textContent = REGIME_LABELS[c.regime];
      const me = state.playerId ? state.countries[state.playerId] : undefined;
      const own = id === state.playerId;
      const versus = !own && me ? powerText(strength(me, state.customModels), strength(c, state.customModels)) : null;
      rank.hidden = !own;
      power.hidden = own;
      if (own) rank.textContent = `#${computeRankings(state).find((r) => r.id === id)!.powerRank}`;
      else if (versus && power.textContent !== versus) power.replaceChildren(createIcon('army'), versus);
      const badge = shieldBadge(state, id);
      const key = JSON.stringify(badge);
      if (key !== shieldKey) {
        shieldKey = key;
        shield.hidden = !badge;
        shield.className = `card-shield${badge?.tone === 'bad' ? ' is-armed' : ''}`;
        shield.title = badge?.label ?? '';
        shield.setAttribute('aria-label', badge?.label ?? '');
        shield.replaceChildren(...(badge ? [createIcon(badge.icon), ...(badge.by ? [createCountryFlag(badge.by, { size: 'sm' })] : []), badge.text] : []));
      }
      actions.update(state, id);
      closeBtn.hidden = own;
      relation.el.hidden = own || !me || el.classList.contains('is-sub');
      if (!own && me) relation.update(getRelation(state, me.id, id));
      const from = own ? null : partsFromText(state, id);
      parts.hidden = !from || el.classList.contains('is-sub');
      if (from && parts.textContent !== from) parts.replaceChildren(createIcon('forge'), from);
      barBox.hidden = !own;
      if (!own) return;
      syncChildren(barBox, countryBars(state, id).map((b) => {
        let bar = bars.get(b.id);
        if (!bar) bars.set(b.id, (bar = createSegmentBar(b.icon, b.label)));
        bar.update(b);
        return bar.el;
      }));
    },
  };
}
