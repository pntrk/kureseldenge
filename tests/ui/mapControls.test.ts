// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { MAP_MODES } from '../../src/map/renderer';
import type { GameState } from '../../src/sim/types';
import { createMapControls, MAIN_MODES } from '../../src/ui/mapControls';
import { ambitionWorld, withAmbition } from '../sim/ambition/world';

const setup = () => {
  const modes: string[] = [];
  const c = createMapControls({ onMode: (m) => modes.push(m), onZoomIn() {}, onZoomOut() {}, onResetView() {}, onFocusPlayer() {} });
  const root = document.createElement('div');
  root.append(...c.elements);
  const keys = () => [...root.querySelectorAll<HTMLElement>('.map-mode-btn')].filter((b) => !b.hidden).map((b) => b.title.match(/\((\d)\)/)![1]).sort().join('');
  return { c, root, modes, keys, more: root.querySelector<HTMLButtonElement>('.map-more')!, legend: root.querySelector<HTMLElement>('.map-legend')! };
};

describe('harita sütunu', () => {
  it('on katman, 1–9 ve 0 tuşlarıyla; Ticaret dokuzuncu, Niyetler sonuncudur', () => {
    const { root, modes, keys, more } = setup();
    more.click();
    expect(keys()).toBe('0123456789');
    root.querySelector<HTMLButtonElement>('.map-mode-btn[title$="(9)"]')!.click();
    expect(modes).toEqual(['trade']);
    expect(MAP_MODES.find((m) => m.key === '9')).toMatchObject({ id: 'trade', label: 'Ticaret' });
    expect(MAP_MODES.at(-1)).toEqual({ id: 'intents', label: 'Niyetler', key: '0' });
  });

  it('dört ana mod görünür, düğme altısını açar; ek mod seçiliyse kapalıyken de görünür', () => {
    const { c, keys, more } = setup();
    expect(MAIN_MODES).toEqual(['political', 'alliances', 'military', 'trade']);
    expect(keys()).toBe('1469');
    expect(more.getAttribute('aria-expanded')).toBe('false');
    more.click();
    expect(keys()).toBe('0123456789');
    more.click();
    c.setMode('tech');
    expect(keys()).toBe('14679');
    c.setMode('political');
    expect(keys()).toBe('1469');
  });

  it('açıklama Siyasi modda yalnız bütün modlar açıkken görünür', () => {
    const { c, more, legend } = setup();
    expect(legend.hidden).toBe(true);
    more.click();
    expect(legend.hidden).toBe(false);
    more.click();
    c.setMode('military');
    expect(legend.hidden).toBe(false);
  });

  it('telefonda mod listesi açıkken siyasi haritanın açıklaması da görünür', () => {
    const { c, legend } = setup();
    c.setListOpen(true);
    expect(legend.hidden).toBe(false);
    expect(legend.textContent).not.toBe('');
    c.setListOpen(false);
    expect(legend.hidden).toBe(true);
  });

  it('Niyetler açıklaması altı türü ve gizliyi adıyla yazar; ipucu yalnız bu modda niyeti söyler', () => {
    const { c, root, legend } = setup();
    c.setMode('intents');
    expect([...legend.querySelectorAll('.map-legend-item')].map((x) => x.textContent)).toEqual(['Boyun eğdirmek', 'Çevrelemek', 'Korunmak', 'Öne geçmek', 'Kendine yetmek', 'Dost çemberi', 'Gizli']);
    const tip = (s: GameState) => {
      c.updateTooltip(s, { countryId: 'MER', rawId: 'MER', x: 0, y: 0 }, 900, 500);
      return root.querySelector('.map-tooltip')!.textContent!;
    };
    const secret = withAmbition(ambitionWorld(), 'MER', { kind: 'dominate', target: 'ZAY' });
    expect(tip(secret)).toContain('Niyeti gizli');
    expect(tip(secret)).not.toContain('ZAY');
    expect(tip(withAmbition(secret, 'MER', { kind: 'dominate', target: 'ZAY', known: true }))).toContain('Boyun eğdirmek: ZAY');
    c.setMode('political');
    expect(tip(secret)).not.toContain('Niyeti');
  });

  it('Ticaret açıklaması yol türlerini ve dört geçit işaretini adıyla yazar', () => {
    const { c, legend } = setup();
    c.setMode('trade');
    expect(legend.querySelector('.map-legend-gradient')).not.toBeNull();
    expect(legend.textContent).toContain('%30');
    const labels = [...legend.querySelectorAll('.map-legend-item')].map((x) => x.textContent);
    for (const label of ['Açık yol', 'Kesik yol (kesikli)', 'Açık', 'Bazılarına kapalı', 'Kapalı', 'Donanmayla açık']) expect(labels).toContain(label);
  });
});
