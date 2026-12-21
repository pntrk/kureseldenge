import type { HistorySample } from '../game/history';
import type { GameState, VictoryPath } from '../sim/types';
import { VICTORY_NAMES, victoryProgress } from '../sim/victory';
import { h } from './dom';
import { formatDate } from './format';

export interface GoalsModal {
  el: HTMLElement;
  update(state: GameState, history: HistorySample[]): void;
}

/** Zafer ekranında gösterilen, kazanılan yolu anlatan kısa metin. */
export const VICTORY_SUMMARY: Record<VictoryPath, string> = {
  economic: 'Dünya ekonomisindeki payını hedefe çıkarıp bir yıl boyunca korudun.',
  hegemony: 'Üç ülkeyi topraklarına kattın ya da kendine bağladın; bölgende rakipsizsin.',
  peace: 'On ülkeyle kurduğun anlaşma ağını bir yıl boyunca savaşsız sürdürdün.',
};

/** Zafer yolları penceresi; açıkken her gün `update` ile yenilenir. */
export function createGoalsModal(state: GameState, history: HistorySample[], opts: { onClose(): void }): GoalsModal {
  const banner = h('div', { className: 'goals-victory-banner' });
  const cards = h('div', { className: 'goal-cards' });
  const close = h('button', { className: 'btn-subtle', text: 'Kapat' });
  close.addEventListener('click', () => opts.onClose());
  const dialog = h('div', { className: 'dialog goals-dialog', role: 'dialog', 'aria-label': 'Hedefler' }, [
    h('div', { className: 'dialog-head' }, [
      h('div', {}, [
        h('h2', { text: 'Hedefler' }),
        h('p', { className: 'hint', text: 'Üç yoldan birini tamamlayan oyunu kazanır; zaferden sonra oynamaya devam edebilirsin. Kısayol: H' }),
      ]),
      close,
    ]),
    banner,
    cards,
  ]);
  const overlay = h('div', { className: 'overlay goals-overlay' }, [dialog]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) opts.onClose();
  });

  const update = (s: GameState, _history: HistorySample[]) => {
    const achieved = s.victory?.achieved ?? null;
    banner.hidden = !achieved;
    banner.textContent = achieved ? `Zafer: ${VICTORY_NAMES[achieved.path]} · ${formatDate(achieved.day)}` : '';
    cards.replaceChildren(
      ...victoryProgress(s).map((p) => {
        const value = Math.round(p.progress * 100);
        const won = achieved?.path === p.path;
        const status = won ? 'Tamamlandı' : p.met ? 'Koruma sürüyor' : value > 0 ? 'İlerliyor' : 'Başlamadı';
        return h('article', { className: `goal-card${won ? ' is-won' : ''}${p.met && !won ? ' is-met' : ''}` }, [
          h('div', { className: 'goal-card-head' }, [h('h3', { text: p.name }), h('span', { className: 'goal-status', text: status })]),
          h('p', { className: 'hint goal-rule', text: p.rule }),
          h(
            'div',
            {
              className: 'goal-bar',
              role: 'progressbar',
              'aria-label': `${p.name} ilerlemesi`,
              'aria-valuemin': 0,
              'aria-valuemax': 100,
              'aria-valuenow': value,
            },
            [h('div', { className: 'goal-bar-fill', style: `width: ${value}%` })],
          ),
          h('p', { className: 'goal-detail mono', text: p.detail }),
        ]);
      }),
    );
  };
  update(state, history);
  return { el: overlay, update };
}
