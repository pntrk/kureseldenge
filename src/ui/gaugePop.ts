import type { AdviceAction } from '../game/advisor';
import type { GaugeStory } from '../game/causes';
import type { Gauge, MenuId } from '../game/indicators';
import { h } from './dom';
import { createIcon } from './icons';
import { MENU } from './sideMenu';

const SVG_NS = 'http://www.w3.org/2000/svg';
const [W, H] = [240, 44];

/** Son 90 günün çizgisi; açılırken soldan sağa çizilir. */
function pastLine(values: readonly number[]): SVGElement {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const span = Math.max(high - low, Math.abs(high) * 0.02, 1e-9); // düz seyir dalgalı görünmesin
  const mid = (low + high) / 2;
  const points = values.map((v, i) => `${((i / (values.length - 1)) * (W - 6) + 3).toFixed(1)},${(H / 2 - ((v - mid) / span) * (H - 10)).toFixed(1)}`);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'gauge-past');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Son 90 gün');
  const line = document.createElementNS(SVG_NS, 'polyline');
  line.setAttribute('points', points.join(' '));
  line.setAttribute('pathLength', '1');
  const dot = document.createElementNS(SVG_NS, 'circle');
  const [x, y] = points[points.length - 1].split(',');
  dot.setAttribute('cx', x);
  dot.setAttribute('cy', y);
  dot.setAttribute('r', '3');
  svg.append(line, dot);
  return svg;
}

/** Halkanın kutusu: değer, son 90 gün, nedenler, gidişat ve basınca ilgili yere götüren çareler. */
export function createGaugePop(o: { onOpen(id: MenuId): void; onRemedy(action: AdviceAction): void }): { el: HTMLElement; update(g: Gauge, story: GaugeStory): void } {
  const icon = h('span', { className: 'gauge-pop-icon' });
  const label = h('span');
  const value = h('strong');
  const hint = h('p');
  const chart = h('div', { className: 'gauge-chart' });
  const heading = h('h4');
  const reasons = h('ul');
  const outlook = h('p', { className: 'gauge-outlook' });
  const remedies = h('div', { className: 'gauge-remedies' });
  const waysHeading = h('h4', { text: 'Ne yapabilirsin?' });
  const goLabel = h('span');
  const go = h('button', { className: 'btn-secondary gauge-pop-go', type: 'button' }, [goLabel, createIcon('chevron')]);
  const el = h('div', { className: 'gauge-pop', role: 'dialog', 'aria-label': 'Gösterge açıklaması' }, [h('header', {}, [icon, label, value]), hint, chart, heading, reasons, outlook, waysHeading, remedies, go]);
  el.hidden = true;
  let shown: Gauge | null = null;
  const keys = { lines: '', remedies: '', past: '' };
  go.addEventListener('click', () => shown && o.onOpen(shown.panel));

  return {
    el,
    update(g, story) {
      const moved = shown?.id !== g.id;
      if (moved) icon.replaceChildren(createIcon(g.icon));
      shown = g;
      label.textContent = g.label;
      value.textContent = g.text;
      value.className = `tone-${g.tone}`;
      hint.textContent = g.hint;
      goLabel.textContent = MENU.find((m) => m.id === g.panel)!.label;
      heading.textContent = story.heading;
      outlook.textContent = story.outlook;
      outlook.hidden = story.outlook === '';

      const lines = JSON.stringify(story.lines);
      if (lines !== keys.lines) {
        keys.lines = lines;
        reasons.replaceChildren(...story.lines.map((l) => h('li', {}, [h('span', { text: l.label }), h('span', { className: l.good ? 'pos' : 'neg', text: l.text })])));
      }
      reasons.hidden = heading.hidden = story.lines.length === 0;

      const past = JSON.stringify([g.id, story.past]);
      if (past !== keys.past) {
        keys.past = past;
        chart.classList.toggle('is-fresh', moved); // çizilme canlandırması yalnız açılışta
        chart.replaceChildren(...(story.past.length > 1 ? [pastLine(story.past)] : []));
      }
      chart.hidden = story.past.length < 2;

      waysHeading.hidden = story.remedies.length === 0;
      const ways = JSON.stringify(story.remedies);
      if (ways === keys.remedies) return; // düğmeler yerinde kalsın: odak ve basış kaybolmasın
      keys.remedies = ways;
      remedies.replaceChildren(
        ...story.remedies.map((r) => {
          const b = h('button', { className: 'gauge-remedy', type: 'button' }, [createIcon(r.icon), h('span', { text: r.label }), createIcon('chevron')]);
          b.addEventListener('click', () => o.onRemedy(r.action));
          return b;
        }),
      );
    },
  };
}
