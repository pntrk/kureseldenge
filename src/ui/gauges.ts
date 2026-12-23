import type { Chip, IconId, Tone } from '../game/indicators';
import { relationLabel } from '../sim/diplomacy/relations';
import { h } from './dom';
import { createIcon, ICONS } from './icons';
import { createRange } from './range';

export interface RingView {
  fill: number; // 0–1
  text: string;
  tone: Tone;
  trend?: -1 | 0 | 1;
}

const TREND = { up: { sign: '▲', word: ', yükseliyor' }, down: { sign: '▼', word: ', düşüyor' }, flat: { sign: '', word: '' } };
const trendOf = (trend = 0) => (trend > 0 ? TREND.up : trend < 0 ? TREND.down : TREND.flat);

const setText = (node: HTMLElement, text: string) => {
  if (node.textContent !== text) node.textContent = text;
};
const setTone = (el: HTMLElement, tone: string) => {
  if (el.classList.contains(tone)) return;
  for (const c of [...el.classList]) if (c.startsWith('tone-')) el.classList.remove(c);
  el.classList.add(tone);
};
const setAttr = (el: HTMLElement, name: string, value: string) => {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
};
const setVar = (el: HTMLElement, name: string, value: string) => {
  if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
};

const FLOAT_MS = 1500;

/** 0–100 arası bir durum: dolan halka, değer ve yön. Basılınca açıklaması açılır. */
export function createRing(icon: IconId, label: string): { el: HTMLButtonElement; update(v: RingView): void; bump(delta: number, good: boolean): void } {
  const value = h('strong', { className: 'ring-value' });
  const trend = h('span', { className: 'ring-trend' });
  const el = h('button', { className: 'ring', type: 'button' }, [
    h('span', { className: 'ring-dial' }, [createIcon(icon)]),
    h('span', { className: 'ring-text' }, [h('span', { className: 'ring-num' }, [value, trend]), h('small', { className: 'ring-label', text: label })]),
  ]);
  return {
    el,
    update(v) {
      const t = trendOf(v.trend);
      setText(value, v.text);
      setText(trend, t.sign);
      setTone(el, `tone-${v.tone}`);
      setVar(el, '--fill', String(Number.isFinite(v.fill) ? Math.min(1, Math.max(0, v.fill)) : 0));
      setAttr(el, 'aria-label', `${label}: ${v.text}${t.word}`);
    },
    /** Belirgin değişim halkadan yükselip söner. */
    bump(delta, good) {
      el.querySelector('.ring-float')?.remove();
      const float = h('span', { className: `ring-float ${good ? 'pos' : 'neg'}`, 'aria-hidden': 'true', text: `${delta > 0 ? '+' : '−'}${Math.abs(delta)}` });
      el.append(float);
      setTimeout(() => float.remove(), FLOAT_MS);
    },
  };
}

const SEGMENTS = 10;

/** Bir gücün büyüklüğü: on bölme ve tek kelime. */
export function createSegmentBar(icon: IconId, label: string): { el: HTMLElement; update(v: { segments: number; word: string; tone: Tone }): void } {
  const segs = Array.from({ length: SEGMENTS }, () => h('i', { className: 'seg' }));
  const word = h('em', { className: 'bar-word' });
  const el = h('div', { className: 'power-bar', role: 'img', title: label }, [createIcon(icon), h('span', { className: 'segs' }, segs), word]);
  return {
    el,
    update(v) {
      segs.forEach((s, i) => s.classList.toggle('on', i < v.segments));
      setText(word, v.word);
      setTone(el, `tone-${v.tone}`);
      setAttr(el, 'aria-label', `${label}: ${SEGMENTS} üzerinden ${v.segments}, ${v.word}`);
    },
  };
}

/** Etki ya da bedel rozeti. */
export function createChip(chip: Chip): HTMLElement {
  const name = `${ICONS[chip.icon].label} ${chip.text}`;
  return h('span', { className: `chip chip-${chip.tone}`, role: 'img', title: ICONS[chip.icon].label, 'aria-label': name }, [createIcon(chip.icon), chip.text]);
}

/** −100 (düşman) ile +100 (dost) arasındaki yer. */
export function createRelationGauge(): { el: HTMLElement; update(value: number): void } {
  const text = h('strong', { className: 'relation-value' });
  const el = h('div', { className: 'relation-gauge', role: 'img' }, [
    h('span', { className: 'relation-track' }, [h('i', { className: 'relation-pin' })]),
    h('span', { className: 'relation-row' }, [createIcon('war'), text, createIcon('relation')]),
  ]);
  return {
    el,
    update(value) {
      const shown = Math.round(value);
      const sign = shown > 0 ? '+' : shown < 0 ? '−' : '';
      setText(text, `${sign}${Math.abs(shown)} · ${relationLabel(value)}`);
      setTone(el, `tone-${value > 10 ? 'good' : value < -10 ? 'bad' : 'mid'}`);
      setVar(el, '--at', `${Math.min(100, Math.max(0, (shown + 100) / 2))}%`);
      setAttr(el, 'aria-label', `İlişki ${text.textContent}`);
    },
  };
}

/** Az sayıda adımın kaçının tamamlandığı. */
export function createSteps(label: string): { el: HTMLElement; update(v: { done: number; total: number }): void } {
  const el = h('span', { className: 'steps', role: 'img', title: label });
  return {
    el,
    update({ done, total }) {
      while (el.childElementCount > total) el.lastElementChild!.remove();
      while (el.childElementCount < total) el.append(h('i', { className: 'step' }));
      [...el.children].forEach((s, i) => s.classList.toggle('on', i < done));
      setAttr(el, 'aria-label', `${label}: ${done}/${total}`);
    },
  };
}

/** Cephenin yeri: ortası denge, sağı senin lehine. */
export function createFrontBar(): { el: HTMLElement; update(v: { advantage: number; text: string; redLine?: number | null }): void } {
  const line = h('i', { className: 'front-line' });
  const text = h('strong', { className: 'front-text' });
  const el = h('div', { className: 'front-bar', role: 'img' }, [h('span', { className: 'front-track' }, [h('i', { className: 'front-fill' }), h('i', { className: 'front-pin' }), line]), text]);
  return {
    el,
    update(v) {
      const at = Math.min(100, Math.max(0, 50 + v.advantage / 2));
      setText(text, v.text);
      setTone(el, `tone-${v.advantage > 0.5 ? 'good' : v.advantage < -0.5 ? 'bad' : 'mid'}`);
      setVar(el, '--at', `${at}%`);
      setVar(el, '--from', `${Math.min(50, at)}%`);
      setVar(el, '--span', `${Math.abs(at - 50)}%`);
      const red = v.redLine ?? null;
      line.hidden = red === null;
      if (red !== null) setVar(el, '--line', `${50 + red / 2}%`);
      setAttr(el, 'aria-label', `Cephe: ${v.text}${red === null ? '' : `, nükleer kırmızı çizgi %${red}`}`);
    },
  };
}

export interface BatteryView {
  stock: number;
  target: number;
  text: string;
  tone: Tone;
  editable: boolean; // hedef çizgisi çekilebilir
}

/** Stok pili: dolu bölüm eldeki gün, çizgi hedef. Çizgi çekilince hedef değişir. */
export function createBattery(o: { icon: IconId; label: string; max: number; step: number; onTarget(days: number): void }): {
  el: HTMLElement;
  input: HTMLInputElement;
  update(v: BatteryView): void;
} {
  const share = (x: number) => String(Math.min(1, Math.max(0, x / o.max)));
  const text = h('strong', { className: 'battery-text' });
  const place = (days: number) => {
    setVar(el, '--target', share(days));
    setAttr(input, 'aria-valuetext', `${days} gün`);
  };
  const { input, set } = createRange({
    name: `stock-${o.icon}`,
    min: 0,
    max: o.max,
    step: o.step,
    onInput(days) {
      place(days);
      o.onTarget(days);
    },
    onSet: (days) => place(days),
  });
  input.setAttribute('aria-label', `${o.label} stok hedefi`);
  const line = h('i', { className: 'battery-line' });
  const el = h('div', { className: 'battery' }, [h('i', { className: 'battery-fill' }), line, text, input]);
  return {
    el,
    input,
    update(v) {
      setText(text, v.text);
      setTone(el, `tone-${v.tone}`);
      setVar(el, '--fill', share(v.stock));
      input.hidden = line.hidden = !v.editable;
      set(v.target);
    },
  };
}
