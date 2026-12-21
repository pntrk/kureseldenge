import { EVENTS } from '../sim/events/catalog';
import type { GameState } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate } from './format';
import { createSceneBanner, sceneForEvent } from './visualAssets';

/** Oyuncuya karar soran olay penceresi (oyun duraklatılmışken gösterilir). */
export function createDecisionDialog(state: GameState, onChoose: (option: number) => void): HTMLElement {
  const pending = state.pendingDecision;
  if (!pending) return h('div');
  const def = EVENTS[pending.kind];
  const name = (id: string) => state.countries[id]?.name ?? id;
  const scene = sceneForEvent(pending.kind);
  const buttons = def.options.map((o, i) => {
    const b = h('button', { className: 'decision-choice-btn', text: o.label });
    b.addEventListener('click', () => onChoose(i));
    return b;
  });

  const banner = createSceneBanner({
    scene,
    compact: true,
    className: 'modal-scene-banner',
    leftNode: createCountryFlag(pending.countryId, { size: 'lg', name: name(pending.countryId) }),
    kicker: formatDate(pending.day),
    title: `${def.label}: ${name(pending.countryId)}`,
  });

  const otherRow = pending.otherId
    ? [
        h('div', { className: 'decision-other-row' }, [
          h('span', { className: 'hint', text: 'İlgili ülke:' }),
          createCountryFlag(pending.otherId, { size: 'sm', name: name(pending.otherId) }),
          h('strong', { text: name(pending.otherId) }),
        ]),
      ]
    : [];

  return h('div', { className: 'overlay decision' }, [
    h('div', { className: 'dialog decision-dialog' }, [
      banner,
      h('p', { className: 'decision-desc', text: def.description }),
      ...otherRow,
      h('div', { className: 'decision-options' }, buttons),
    ]),
  ]);
}
