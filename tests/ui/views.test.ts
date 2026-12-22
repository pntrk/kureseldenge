// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { h } from '../../src/ui/dom';
import { createViews } from '../../src/ui/views';

const setup = () => {
  const make = (...names: string[]) => h('div', {}, names.map((text) => h('button', { text })));
  const seen: string[] = [];
  const views = createViews({ ana: make('Aç', 'Öteki'), liste: make('Geri', 'Seç'), onay: make('Vazgeç', 'Onayla') }, 'ana', (v) => seen.push(v));
  const outside = h('button', { text: 'Dışarı' });
  document.body.replaceChildren(views.el, outside);
  const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === text)!;
  const shown = () => [...views.el.children].filter((x) => !(x as HTMLElement).hidden).map((x) => x.firstElementChild!.textContent);
  return { views, seen, outside, button, shown };
};

describe('panel alt görünümleri', () => {
  it('açılınca odak ilk düğmeye, geri dönünce açan düğmeye gider; ana görünümde back false', () => {
    const t = setup();
    expect(t.shown()).toEqual(['Aç']);
    t.button('Öteki').focus();
    t.views.show('liste');
    expect(t.shown()).toEqual(['Geri']);
    expect(document.activeElement).toBe(t.button('Geri'));
    t.button('Seç').focus();
    t.views.show('onay');
    expect(t.views.back()).toBe(true);
    expect(t.views.current).toBe('liste');
    expect(document.activeElement).toBe(t.button('Seç'));
    expect(t.views.back()).toBe(true);
    expect(document.activeElement).toBe(t.button('Öteki'));
    expect(t.views.back()).toBe(false);
    expect(t.seen).toEqual(['liste', 'onay', 'liste', 'ana']);
  });

  it('açan düğme kalktıysa odak görünümün ilk düğmesine düşer', () => {
    const t = setup();
    t.button('Öteki').focus();
    t.views.show('liste');
    t.button('Öteki').remove();
    t.views.back();
    expect(document.activeElement).toBe(t.button('Aç'));
  });

  it('odak dışarıdaysa taşınmaz; ana görünümü istemek geçmişi siler', () => {
    const t = setup();
    t.outside.focus();
    t.views.show('liste');
    t.views.show('onay');
    t.views.show('ana');
    expect(document.activeElement).toBe(t.outside);
    expect(t.shown()).toEqual(['Aç']);
    expect(t.views.back()).toBe(false);
  });
});
