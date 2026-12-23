import { playerGauges, type Gauge, type GaugeId, type MenuId } from '../game/indicators';
import type { Speed } from '../game/loop';
import type { GameState } from '../sim/types';
import { countryMatches } from './countrySearch';
import { h, onOutsidePress, syncChildren } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate, formatMoney, formatShortDate, signedStat } from './format';
import { createRing } from './gauges';
import { createIcon, ICONS } from './icons';
import { MENU } from './sideMenu';

const SPEEDS: [Speed, string][] = [
  [0, 'Duraklat (Boşluk)'],
  [1, '1x'],
  [2, '2x'],
  [4, '4x'],
];

export interface HudHandlers {
  onSpeed(s: Speed): void;
  onJumpCountry(id: string): void;
  onRankings(): void;
  onSettings(): void;
  /** Halkanın açıklamasındaki düğme: ilgili panel ya da pencere. */
  onOpen(id: MenuId): void;
  /** Telefondaki "⋯" düğmesi. */
  onMenu(): void;
}

const MAX_MATCHES = 8;

/** Ülke arama kutusu: simgeyle ya da "/" ile açılır, seçince ve vazgeçince kapanır. */
function createSearch(onPick: (id: string) => void): { el: HTMLElement; button: HTMLButtonElement; open(): void; close(): boolean; setState(state: GameState): void } {
  const button = h('button', { className: 'icon-btn hud-search-btn', type: 'button', title: 'Ülke ara (/)', 'aria-label': 'Ülke ara', 'aria-expanded': 'false' }, [createIcon('search')]);
  const input = h('input', { type: 'search', className: 'hud-search-input', placeholder: 'Ülke ara', 'aria-label': 'Haritada ülke bul' });
  const results = h('ul', { className: 'hud-search-results' });
  const el = h('div', { className: 'hud-search' }, [input, results]);
  el.hidden = true;
  let state: GameState | null = null;
  let matches: { id: string; name: string; gdp: number }[] = [];
  let stopWatch = () => {};

  function close(): boolean {
    if (el.hidden) return false;
    el.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    input.blur();
    stopWatch();
    return true;
  }
  function open(): void {
    input.value = '';
    list();
    if (el.hidden) stopWatch = onOutsidePress((t) => el.contains(t) || button.contains(t), close);
    el.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    input.focus();
  }
  function pick(id: string): void {
    close();
    onPick(id);
  }
  function list(): void {
    const q = input.value.trim();
    matches = q && state
      ? Object.values(state.countries)
          .filter((c) => countryMatches(c, q))
          .sort((a, b) => b.gdp - a.gdp)
          .slice(0, MAX_MATCHES)
          .map((c) => ({ id: c.id, name: c.name, gdp: c.gdp }))
      : [];
    results.hidden = !q;
    results.replaceChildren(
      ...matches.map((m) => {
        const li = h('li', {}, [
          h('span', { className: 'flag-inline-row' }, [createCountryFlag(m.id, { size: 'xs', name: m.name }), h('span', { text: m.name })]),
          h('span', { className: 'hud-search-sub', text: formatMoney(m.gdp) }),
        ]);
        li.addEventListener('click', () => pick(m.id));
        return li;
      }),
      ...(q && matches.length === 0 ? [h('li', { className: 'hud-search-empty', text: 'Eşleşen ülke yok' })] : []),
    );
  }

  button.addEventListener('click', () => (el.hidden ? open() : close()));
  input.addEventListener('input', list);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && matches.length > 0) {
      e.preventDefault();
      pick(matches[0].id);
    } else if (e.key === 'Escape') close();
  });
  return { el, button, open, close, setState: (s) => (state = s) };
}

/** Halkanın açıklama kutusu: değer, anlamı, en etkili nedenler ve ilgili yere giden düğme. */
function createGaugePop(onOpen: (id: MenuId) => void): { el: HTMLElement; update(g: Gauge): void } {
  const icon = h('span', { className: 'gauge-pop-icon' });
  const label = h('span');
  const value = h('strong');
  const hint = h('p');
  const reasons = h('ul');
  const goLabel = h('span');
  const go = h('button', { className: 'btn-secondary', type: 'button' }, [goLabel, createIcon('chevron')]);
  const el = h('div', { className: 'gauge-pop', role: 'dialog', 'aria-label': 'Gösterge açıklaması' }, [h('header', {}, [icon, label, value]), hint, reasons, go]);
  el.hidden = true;
  let shown: Gauge | null = null;
  let reasonKey = '';
  go.addEventListener('click', () => shown && onOpen(shown.panel));
  return {
    el,
    update(g) {
      if (shown?.id !== g.id) icon.replaceChildren(createIcon(g.icon));
      shown = g;
      label.textContent = g.label;
      value.textContent = g.text;
      value.className = `tone-${g.tone}`;
      hint.textContent = g.hint;
      goLabel.textContent = MENU.find((m) => m.id === g.panel)!.label;
      const lines = g.id === 'stability' || g.id === 'treasury' ? g.reasons.map((r) => ({ label: r.label, amount: signedStat(g.id as 'stability' | 'treasury', r.amount), good: r.amount > 0 })) : [];
      const key = JSON.stringify(lines);
      if (key === reasonKey) return;
      reasonKey = key;
      reasons.hidden = lines.length === 0;
      reasons.replaceChildren(...lines.map((l) => h('li', {}, [h('span', { text: l.label }), h('span', { className: l.good ? 'pos' : 'neg', text: l.amount })])));
    },
  };
}

export function createHud(handlers: HudHandlers): {
  el: HTMLElement;
  update(state: GameState, speed: Speed, held?: boolean): void; // held: olay penceresi açık, seçili hız bekliyor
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
  const speedGroup = h('div', { className: 'hud-speed', role: 'group', 'aria-label': 'Simülasyon hızı' }, buttons.map((x) => x.b));

  const iconButton = (icon: 'ranking' | 'settings' | 'menu', title: string, className: string, onClick: () => void) => {
    const b = h('button', { className, type: 'button', title, 'aria-label': ICONS[icon].label }, [createIcon(icon)]);
    b.addEventListener('click', onClick);
    return b;
  };
  const search = createSearch(handlers.onJumpCountry);
  const gauges = h('div', { className: 'hud-gauges' });
  const pop = createGaugePop((id) => {
    closePop();
    handlers.onOpen(id);
  });

  const el = h('header', { className: 'hud' }, [
    h('div', { className: 'hud-box hud-time' }, [h('span', { className: 'hud-date' }, [dateLong, dateShort]), speedGroup]),
    gauges,
    h('div', { className: 'hud-box hud-tools' }, [
      search.button,
      iconButton('ranking', 'Küresel güç sıralaması', 'icon-btn', () => handlers.onRankings()),
      iconButton('settings', 'Kayıt, görüntü ve ses (Esc)', 'icon-btn', () => handlers.onSettings()),
    ]),
    iconButton('menu', 'Menü', 'icon-btn hud-more', () => handlers.onMenu()),
    search.el,
    pop.el,
  ]);
  gauges.classList.add('hud-box');

  const rings = new Map<GaugeId, ReturnType<typeof createRing>>();
  let openId: GaugeId | null = null;
  let latest: Gauge[] = [];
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
    pop.update(g);
    pop.el.hidden = false;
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
    update(state, speed, held = false) {
      search.setState(state);
      dateLong.textContent = formatDate(state.day);
      dateShort.textContent = formatShortDate(state.day);
      for (const { b, speed: s } of buttons) b.classList.toggle('active', s === speed);
      speedGroup.classList.toggle('is-held', held);
      speedGroup.title = held ? 'Olay penceresi açık: kapanınca oyun bu hızdan sürer' : '';
      latest = playerGauges(state);
      gauges.hidden = latest.length === 0;
      syncChildren(gauges, latest.map((g) => {
        const ring = ringOf(g);
        ring.update(g);
        return ring.el;
      }));
      if (openId === null) return;
      const open = latest.find((g) => g.id === openId);
      if (open) pop.update(open);
      else closePop();
    },
  };
}
