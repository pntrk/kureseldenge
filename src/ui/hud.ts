import type { AdviceAction } from '../game/advisor';
import { gaugeStory } from '../game/causes';
import type { FinderGoal } from '../game/finder';
import type { HistorySample } from '../game/history';
import { playerGauges, type Gauge, type GaugeId, type MenuId } from '../game/indicators';
import type { Speed } from '../game/loop';
import type { GameState } from '../sim/types';
import { h, onOutsidePress, syncChildren } from './dom';
import { createFinder } from './finder';
import { formatDate, monthShare, formatShortDate } from './format';
import { createGaugePop } from './gaugePop';
import { createRing } from './gauges';
import { createIcon, ICONS } from './icons';

const SPEEDS: [Speed, string][] = [
  [0, 'Duraklat (Boşluk)'],
  [1, '1x'],
  [2, '2x'],
  [4, '4x'],
];

/** 0–100 puanlı halkalar: bir günde en az `JOLT` değişirse farkı gösterilir. */
const SCORED: ReadonlySet<GaugeId> = new Set(['stability', 'support', 'capital', 'credibility', 'threat', 'exhaustion']);
const WORSE_UP: ReadonlySet<GaugeId> = new Set(['threat', 'exhaustion']);
const JOLT = 2;

export interface HudHandlers {
  onSpeed(s: Speed): void;
  /** Sıradaki önemli ana sar; sararken basılırsa durur. */
  onSkip?(): void;
  /** Aramada seçilen yer; göstergeler burada açılır, buraya gelmez. */
  onFind(goal: Exclude<FinderGoal, { kind: 'gauge' | 'fill' }>): void;
  onRankings(): void;
  onSettings(): void;
  /** Halkanın açıklamasındaki düğme: ilgili panel ya da pencere. */
  onOpen(id: MenuId): void;
  /** Halkanın kutusundaki çare. */
  onRemedy(action: AdviceAction): void;
  /** Bir halkanın kutusu açıldı. */
  onGauge?(id: GaugeId): void;
  /** Bul'dan bir halka seçildi (öteki seçimler `onFind`e gider). */
  onGoal?(): void;
  /** Telefondaki "⋯" düğmesi. */
  onMenu(): void;
}

export function createHud(handlers: HudHandlers): {
  el: HTMLElement;
  update(state: GameState, speed: Speed, held?: boolean, seen?: { history: readonly HistorySample[]; selected: string | null }): void; // held: olay penceresi açık, seçili hız bekliyor
  focusSearch(): void;
  /** Açık açıklama ya da arama kutusunu kapatır; kapattıysa `true`. */
  closePopover(): boolean;
} {
  const dateLong = h('span', { className: 'hud-date-long' });
  const dateShort = h('span', { className: 'hud-date-short' });
  const buttons = SPEEDS.map(([speed, label]) => {
    const b = h('button', { className: 'hud-speed-btn', type: 'button', title: speed === 0 ? label : `${label} hız` }, speed === 0 ? [createIcon('pause')] : [label]);
    if (speed === 0) b.setAttribute('aria-label', 'Duraklat');
    b.addEventListener('click', () => handlers.onSpeed(speed));
    return { b, speed };
  });
  const skip = h('button', { className: 'hud-speed-btn hud-skip', type: 'button', title: 'Önemli bir şey olana kadar sar (N)', 'aria-label': 'Sıradaki ana sar', 'aria-pressed': 'false' }, [createIcon('skip')]);
  skip.addEventListener('click', () => handlers.onSkip?.());
  const speedGroup = h('div', { className: 'hud-speed', role: 'group', 'aria-label': 'Simülasyon hızı' }, [...buttons.map((x) => x.b), skip]);

  const iconButton = (icon: 'ranking' | 'settings' | 'menu', title: string, className: string, onClick: () => void) => {
    const b = h('button', { className, type: 'button', title, 'aria-label': ICONS[icon].label }, [createIcon(icon)]);
    b.addEventListener('click', onClick);
    return b;
  };
  const search = createFinder((goal) => {
    if (goal.kind === 'gauge') {
      openPop(goal.id);
      handlers.onGoal?.();
    }
    else if (goal.kind !== 'fill') handlers.onFind(goal);
  });
  const gauges = h('div', { className: 'hud-gauges' });
  const pop = createGaugePop({
    onOpen(id) {
      closePop();
      handlers.onOpen(id);
    },
    onRemedy(action) {
      closePop();
      handlers.onRemedy(action);
    },
  });

  const date = h('span', { className: 'hud-date' }, [dateLong, dateShort]);
  const el = h('header', { className: 'hud' }, [
    h('div', { className: 'hud-box hud-time' }, [date, speedGroup]),
    gauges,
    h('div', { className: 'hud-box hud-tools' }, [
      iconButton('ranking', 'Küresel güç sıralaması', 'icon-btn', () => handlers.onRankings()),
      iconButton('settings', 'Kayıt, görüntü ve ses (Esc)', 'icon-btn', () => handlers.onSettings()),
    ]),
    search.button,
    iconButton('menu', 'Menü', 'icon-btn hud-more', () => handlers.onMenu()),
    search.el,
    pop.el,
  ]);
  gauges.classList.add('hud-box');

  const rings = new Map<GaugeId, ReturnType<typeof createRing>>();
  const scores = new Map<GaugeId, number>();
  let openId: GaugeId | null = null;
  let latest: Gauge[] = [];
  let last: { state: GameState; history: readonly HistorySample[] } | null = null;
  const tell = (g: Gauge) => last && pop.update(g, gaugeStory(last.state, last.history, g));
  let stopWatch = () => {};

  function ringOf(g: Gauge): ReturnType<typeof createRing> {
    let ring = rings.get(g.id);
    if (!ring) {
      ring = createRing(g.icon, g.label);
      ring.el.title = g.label;
      ring.el.setAttribute('aria-expanded', 'false');
      ring.el.addEventListener('click', () => (openId === g.id ? closePop() : openPop(g.id)));
      rings.set(g.id, ring);
    }
    return ring;
  }
  function closePop(): boolean {
    if (openId === null) return false;
    rings.get(openId)?.el.setAttribute('aria-expanded', 'false');
    openId = null;
    pop.el.hidden = true;
    stopWatch();
    return true;
  }
  function openPop(id: GaugeId): void {
    const g = latest.find((x) => x.id === id);
    if (!g) return;
    closePop();
    openId = id;
    const ring = ringOf(g).el;
    ring.setAttribute('aria-expanded', 'true');
    tell(g);
    pop.el.hidden = false;
    handlers.onGauge?.(id);
    // Kutu halkanın altında durur ve üst çubuğun dışına taşmaz
    const [bar, at] = [el.getBoundingClientRect(), ring.getBoundingClientRect()];
    const left = at.left - bar.left + at.width / 2 - pop.el.offsetWidth / 2;
    pop.el.style.left = `${Math.round(Math.max(0, Math.min(left, bar.width - pop.el.offsetWidth)))}px`;
    stopWatch = onOutsidePress((t) => pop.el.contains(t) || [...rings.values()].some((r) => r.el.contains(t)), closePop);
  }

  return {
    el,
    focusSearch: search.open,
    closePopover: () => closePop() || search.close(),
    update(state, speed, held = false, seen = { history: [], selected: null }) {
      search.setState(state, seen.selected);
      last = { state, history: seen.history };
      dateLong.textContent = formatDate(state.day);
      dateShort.textContent = formatShortDate(state.day);
      for (const { b, speed: s } of buttons) b.classList.toggle('active', s === speed);
      skip.classList.toggle('active', speed === 16);
      skip.setAttribute('aria-pressed', String(speed === 16));
      date.style.setProperty('--month', monthShare(state.day).toFixed(3));
      speedGroup.classList.toggle('is-held', held);
      speedGroup.title = held ? 'Olay penceresi açık: kapanınca oyun bu hızdan sürer' : '';
      latest = playerGauges(state);
      gauges.hidden = latest.length === 0;
      syncChildren(gauges, latest.map((g) => {
        const ring = ringOf(g);
        ring.update(g);
        const score = SCORED.has(g.id) ? Math.round(g.fill * 100) : 0;
        const delta = score - (scores.get(g.id) ?? score);
        scores.set(g.id, score);
        if (Math.abs(delta) >= JOLT) ring.bump(delta, delta > 0 !== WORSE_UP.has(g.id));
        return ring.el;
      }));
      if (openId === null) return;
      const open = latest.find((g) => g.id === openId);
      if (open) tell(open);
      else closePop();
    },
  };
}
