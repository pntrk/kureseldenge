import type { EventNotice } from '../game/notifications';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate } from './format';
import { createSceneBanner, sceneForEvent } from './visualAssets';

/** Seçenek sunmayan olayın bilgi penceresi: okunup kapatılana dek oyun bekler. */
export function createEventNotice(notice: EventNotice, onClose: () => void): HTMLElement {
  const close = h('button', { className: 'btn-primary event-notice-close', text: 'Devam et' });
  close.addEventListener('click', onClose);
  return h('div', { className: 'overlay decision event-notice' }, [
    h('div', { className: 'dialog decision-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': notice.label }, [
      createSceneBanner({
        scene: sceneForEvent(notice.kind),
        compact: true,
        className: 'modal-scene-banner',
        leftNode: createCountryFlag(notice.countryId, { size: 'lg', name: notice.countryName }),
        kicker: formatDate(notice.day),
        title: `${notice.label}: ${notice.countryName}`,
      }),
      h('p', { className: 'decision-desc', text: notice.description }),
      ...(notice.effects ? [h('p', { className: 'event-notice-effects' }, [h('strong', { text: 'Etkisi: ' }), notice.effects])] : []),
      h('div', { className: 'decision-options' }, [close]),
    ]),
  ]);
}
