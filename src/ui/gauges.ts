import type { Chip, IconId, Tone } from '../game/indicators';
import { relationLabel } from '../sim/diplomacy/relations';
import { h } from './dom';
import { createIcon, ICONS } from './icons';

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

/** 0–100 arası bir durum: dolan halka, değer ve yön. Basılınca açıklaması açılır. */
export function createRing(icon: IconId, label: string): { el: HTMLButtonElement; update(v: RingView): void } {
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
