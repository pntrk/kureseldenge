import { KEPT_CHIPS, pollOf, promiseView, shownShare } from '../game/elections';
import type { Chip } from '../game/indicators';
import { LOSS_STABILITY, RESET_SUPPORT, WIN_STABILITY, WIN_SUPPORT } from '../sim/politics';
import type { ElectionResult, GameState } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate } from './format';
import { createChip } from './gauges';
import { createIcon } from './icons';
import { createPoll } from './poll';

const WON: Chip[] = [{ icon: 'people', text: `+${WIN_SUPPORT}`, tone: 'good' }, { icon: 'stability', text: `+${WIN_STABILITY}`, tone: 'good' }];
const LOST: Chip[] = [{ icon: 'people', text: `= ${RESET_SUPPORT}`, tone: 'plain' }, { icon: 'stability', text: `−${Math.abs(LOSS_STABILITY)}`, tone: 'bad' }];

/** Oyuncunun seçim gecesi: çubuk dolar, sonuç ve değişenler. Oyun kapatılana dek bekler. */
export function createElectionNight(state: GameState, result: ElectionResult, onClose: () => void): HTMLElement {
  const me = state.countries[result.id];
  const { won } = result;
  const close = h('button', { type: 'button', className: 'btn-primary night-close', text: 'Devam et' });
  close.addEventListener('click', onClose);
  const title = won ? 'İktidarda kaldın' : 'İktidar değişti';
  const vow = won ? promiseView(state) : null;
  return h('div', { className: 'overlay decision night-overlay' }, [
    h('div', { className: 'dialog election-night', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Seçim gecesi: ${title}` }, [
      h('span', { className: 'night-when' }, [...(me ? [createCountryFlag(me.id, { size: 'sm', name: me.name })] : []), `Seçim gecesi · ${formatDate(result.day)}`]),
      h('div', { className: `night-score tone-${won ? 'good' : 'bad'}` }, [createIcon('election'), h('strong', { text: `%${shownShare(result)}` }), h('h2', { text: title })]),
      createPoll({ ...pollOf({ support: shownShare(result), regime: me?.regime ?? 'democracy' }), needed: result.needed, tone: won ? 'good' : 'bad', word: title }, { big: true, final: true }),
      h('div', { className: 'night-effects' }, (won ? WON : LOST).map(createChip)),
      ...(won ? [] : [h('p', { className: 'hint', text: 'Vergi ve harcamalar yeni hükümetin çizgisine çekildi. Yönetmeye sen devam ediyorsun.' })]),
      ...(vow ? [h('p', { className: 'night-vow' }, [createIcon(vow.icon), h('span', { text: `Sözün: ${vow.name}, ${vow.from} → ${vow.goal}` }), h('small', { text: `${vow.left} gün sonra bakılacak` }), ...KEPT_CHIPS.map(createChip)])] : []),
      close,
    ]),
  ]);
}
