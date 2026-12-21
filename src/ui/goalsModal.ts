import { samplePlayer, type HistorySample } from '../game/history';
import type { GameState, VictoryPath } from '../sim/types';
import { VICTORY_NAMES, victoryProgress } from '../sim/victory';
import { h } from './dom';
import { formatDate, formatInt, formatMoney } from './format';
import { createLineChart, type ChartPoint } from './lineChart';

type Metric = { title: string; pick(s: HistorySample): number | undefined; format(v: number): string; color: string };
const pctText = (v: number) => `%${(v * 100).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`;
const METRICS: Metric[] = [
  { title: 'GSYİH', pick: (s) => s.gdp, format: formatMoney, color: '#e5a93c' },
  { title: 'Dünya payı', pick: (s) => s.worldShare, format: pctText, color: '#d9b85c' },
  { title: 'İstikrar', pick: (s) => s.stability, format: (v) => v.toLocaleString('tr-TR', { maximumFractionDigits: 1 }), color: '#4b94d6' },
  { title: 'Askerî güç', pick: (s) => s.strength, format: formatInt, color: '#c0605a' },
  { title: 'Borç', pick: (s) => s.debt, format: formatMoney, color: '#b07ad0' },
  { title: 'Hazine', pick: (s) => s.treasury, format: formatMoney, color: '#4caf7d' },
];
const shortDate = (day: number) => formatDate(day);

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
  const trends = h('div', { className: 'goal-trends' });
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
    h('h3', { className: 'goals-section-title', text: 'Gidişat' }),
    trends,
  ]);
  const overlay = h('div', { className: 'overlay goals-overlay' }, [dialog]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) opts.onClose();
  });

  let trendSig = '';
  const renderTrends = (s: GameState, history: HistorySample[]) => {
    const now = samplePlayer(s);
    const series = now && (history.length === 0 || now.day > history[history.length - 1].day) ? [...history, now] : history;
    const sig = `${series.length}:${series[series.length - 1]?.day ?? -1}`;
    if (sig === trendSig) return; // günlük yenilemede grafikler yalnız veri değişince yeniden çizilir
    trendSig = sig;
    trends.replaceChildren(
      ...METRICS.map((m) => {
        const points: ChartPoint[] = [];
        for (const sample of series) {
          const y = m.pick(sample);
          if (typeof y === 'number' && Number.isFinite(y)) points.push({ x: sample.day, y });
        }
        return h('figure', { className: 'goal-trend' }, [
          h('figcaption', { text: m.title }),
          createLineChart(points, { label: m.title, formatY: m.format, formatX: shortDate, color: m.color }),
        ]);
      }),
    );
  };

  const update = (s: GameState, history: HistorySample[]) => {
    renderTrends(s, history);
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
