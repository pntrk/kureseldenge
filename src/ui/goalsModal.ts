import { samplePlayer, type HistorySample } from '../game/history';
import type { GameState, VictoryPath, YearReport } from '../sim/types';
import type { IconId } from '../game/indicators';
import { VICTORY_NAMES, victoryProgress, type VictoryProgress } from '../sim/victory';
import { createWants } from './ambitionRow';
import { createDetails } from './details';
import { h, syncChildren } from './dom';
import { formatDate, formatInt, formatMoney } from './format';
import { createIcon } from './icons';
import { createLineChart, type ChartPoint } from './lineChart';
import { createPriorityCards, type PriorityActions } from './priorityCards';
import { createReportCard } from './yearReport';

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
  peace: 'On yeni ortakla kurduğun anlaşma ağını bir yıl boyunca savaşsız sürdürdün.',
};

const PATH_ICONS: Record<VictoryPath, IconId> = { economic: 'growth', hegemony: 'vassal', peace: 'pact' };

/** Bir zafer yolunun halkası; basınca kuralı açılır. */
function createGoal(path: VictoryPath): { el: HTMLElement; update(p: VictoryProgress, won: boolean): void } {
  const value = h('strong', { className: 'goal-value' });
  const dial = h('span', { className: 'goal-dial', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 }, [createIcon(PATH_ICONS[path]), value]);
  const name = h('span', { className: 'goal-name' });
  const ring = h('button', { className: 'goal-ring', type: 'button', 'aria-expanded': 'false' }, [dial, name]);
  const status = h('span', { className: 'goal-status' });
  const facts = h('div', { className: 'goal-facts' });
  const rule = h('p', { className: 'goal-rule hint' });
  rule.hidden = true;
  ring.addEventListener('click', () => {
    rule.hidden = !rule.hidden;
    ring.setAttribute('aria-expanded', String(!rule.hidden));
  });
  const el = h('article', { 'data-path': path }, [ring, status, facts, rule]);
  let shown = '';
  return {
    el,
    update(p, won) {
      const percent = Math.round(p.progress * 100);
      const parts = p.detail.split(' · ').filter((part) => p.met || !part.startsWith('Koruma'));
      const word = won ? 'Tamamlandı' : p.met ? 'Koruma sürüyor' : percent > 0 ? 'İlerliyor' : 'Başlamadı';
      const sig = JSON.stringify([percent, parts, word]);
      if (sig === shown) return;
      shown = sig;
      el.className = `goal${won ? ' is-won' : p.met ? ' is-met' : ''}`;
      name.textContent = p.name;
      value.textContent = won ? '✓' : `%${percent}`;
      dial.style.setProperty('--fill', String(percent / 100));
      dial.setAttribute('aria-valuenow', String(percent));
      dial.setAttribute('aria-label', `${p.name} ilerlemesi`);
      ring.setAttribute('aria-label', `${p.name}: %${percent}, ${word}. Kuralı göster`);
      status.textContent = word;
      facts.replaceChildren(...parts.map((text) => h('span', { text })));
      rule.textContent = p.rule;
    },
  };
}

/** Öncelikler ve zafer yolları penceresi; açıkken her gün `update` ile yenilenir. */
export function createGoalsModal(state: GameState, history: HistorySample[], opts: { onClose(): void; onCountry?(id: string): void; onReport?(report: YearReport): void } & Partial<PriorityActions>): GoalsModal {
  const banner = h('div', { className: 'goals-victory-banner' });
  const goals = new Map<VictoryPath, ReturnType<typeof createGoal>>();
  const rings = h('div', { className: 'goals' });
  const close = h('button', { className: 'btn-subtle', text: 'Kapat' });
  close.addEventListener('click', () => opts.onClose());
  const cards = createPriorityCards(opts.onHow && opts.onSwap ? { onHow: opts.onHow, onSwap: opts.onSwap } : null);
  const priorities = h('section', { className: 'priorities' }, [h('h3', { text: 'Ulusal öncelikler' }), cards.el]);
  const reports = createReportCard((r) => opts.onReport?.(r));
  const wants = createWants((id) => opts.onCountry?.(id));
  let last = { state, history };
  let trendSig = '';
  const more = createDetails((body) => {
    const { state: s, history } = last;
    const now = samplePlayer(s);
    const series = now && (history.length === 0 || now.day > history[history.length - 1].day) ? [...history, now] : history;
    const sig = `${series.length}:${series[series.length - 1]?.day ?? -1}`;
    if (body.hasChildNodes() && sig === trendSig) return; // günlük yenilemede grafikler yalnız veri değişince yeniden çizilir
    trendSig = sig;
    body.replaceChildren(
      h(
        'div',
        { className: 'goal-trends' },
        METRICS.map((m) => {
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
      ),
    );
  });
  const dialog = h('div', { className: 'dialog goals-dialog', role: 'dialog', 'aria-label': 'Hedefler' }, [
    h('div', { className: 'dialog-head' }, [h('h2', { text: 'Hedefler' }), close]),
    banner,
    priorities,
    reports.el,
    h('div', { className: 'goals-head' }, [h('h3', { text: 'Zafer yolları' }), h('p', { className: 'hint', text: 'Birini tamamlayan kazanır.' })]),
    rings,
    wants.el,
    more.button,
    more.body,
  ]);
  const overlay = h('div', { className: 'overlay goals-overlay' }, [dialog]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) opts.onClose();
  });

  const update = (s: GameState, history: HistorySample[]) => {
    last = { state: s, history };
    const achieved = s.victory?.achieved ?? null;
    banner.hidden = !achieved;
    banner.textContent = achieved ? `Zafer: ${VICTORY_NAMES[achieved.path]} · ${formatDate(achieved.day)}` : '';
    const paths = victoryProgress(s).sort((a, b) => b.progress - a.progress); // sıralama kararlıdır: eşitlikte bugünkü sıra
    const nodes = paths.map((p) => {
      let goal = goals.get(p.path);
      if (!goal) goals.set(p.path, (goal = createGoal(p.path)));
      goal.update(p, achieved?.path === p.path);
      return goal.el;
    });
    const focused = document.activeElement;
    syncChildren(rings, nodes);
    if (focused instanceof HTMLElement && rings.contains(focused)) focused.focus(); // yer değiştiren halka odağını yitirmesin
    priorities.hidden = !s.priorities?.active.length;
    cards.update(s);
    reports.update(s);
    wants.update(s);
    more.update();
  };
  update(state, history);
  return { el: overlay, update };
}
