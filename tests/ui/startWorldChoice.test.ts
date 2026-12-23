// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/game';
import type { StartWorld } from '../../src/sim/types';
import { createStartScreen, type WorldKind } from '../../src/ui/startScreen';
import { makeCountry } from '../helpers';

const countries = [makeCountry({ id: 'TUR', name: 'Türkiye', gdp: 1e12 }), makeCountry({ id: 'AZE', name: 'Azerbaycan' }), makeCountry({ id: 'ARM', name: 'Ermenistan', troops: 500_000 }), makeCountry({ id: 'CHL', name: 'Şili' })];
const world: StartWorld = { relations: { 'AZE|TUR': 80, 'ARM|TUR': -60 }, treaties: [['alliance', 'AZE', 'TUR']], sanctions: [], guarantees: [], wars: [], mobilized: { TUR: 900_000 }, threats: {}, elections: {}, support: {}, stability: { TUR: 37 }, personalities: {}, blocs: [] };

function screen() {
  const started: [string, WorldKind | undefined][] = [];
  let built = 0;
  const el = createStartScreen({
    countries,
    neighbors: { TUR: ['ARM', 'AZE'] },
    mapFeatures: [],
    latestSave: null,
    preview: () => (built++, createGame(countries, null, { TUR: ['ARM', 'AZE'] }, {}, {}, 1, 'realistic', { personalities: true, world })),
    onStart: (id, _difficulty, kind) => started.push([id, kind]),
    onResumeSave: () => {},
    onOpenSaves: () => {},
    onSources: () => {},
  });
  const button = (text: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === text)!;
  return { el, started, button, built: () => built };
}

describe('başlangıç dünyası seçimi', () => {
  it('gerçek dünya seçili gelir; dostlar ve rakipler bayraklarla görünür', () => {
    const { el, started, button } = screen();
    expect(button('Gerçek dünya (2025)').getAttribute('aria-pressed')).toBe('true');
    const rows = [...el.querySelectorAll('.brief-ties-row')].map((r) => r.getAttribute('aria-label'));
    expect(rows).toEqual(['Dostlar: Azerbaycan', 'Rakipler: Ermenistan', 'Komşular: Ermenistan, Azerbaycan']);
    el.querySelector<HTMLButtonElement>('.start-cta')!.click();
    expect(started).toEqual([['TUR', 'real']]);
  });

  it('özet seçili dünyanın sayılarını gösterir', () => {
    const { el, button } = screen();
    expect(el.querySelector('.briefing-grid')!.textContent).toContain('37,00 / 100');
    button('Karışık dünya').click();
    expect(el.querySelector('.briefing-grid')!.textContent).toContain('60,00 / 100');
  });

  it('karışık dünyada bağlar gizlenir ve seçim oyuna geçer', () => {
    const { el, started, button } = screen();
    button('Karışık dünya').click();
    expect(button('Karışık dünya').getAttribute('aria-pressed')).toBe('true');
    expect([...el.querySelectorAll('.brief-ties-row')].map((r) => r.getAttribute('aria-label'))).toEqual(['Komşular: Ermenistan, Azerbaycan']);
    el.querySelector<HTMLButtonElement>('.start-cta')!.click();
    expect(started).toEqual([['TUR', 'mixed']]);
  });

  it('listeden çift tıklama ve Enter da seçili dünyayı taşır; önizleme bir kez kurulur', () => {
    const { el, started, button, built } = screen();
    button('Karışık dünya').click();
    const sili = [...el.querySelectorAll<HTMLElement>('.start-country-list li')].find((li) => li.textContent!.includes('Şili'))!;
    sili.dispatchEvent(new MouseEvent('dblclick'));
    el.querySelector<HTMLInputElement>('input.start-search')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(started.map(([, kind]) => kind)).toEqual(['mixed', 'mixed']);
    button('Gerçek dünya (2025)').click();
    sili.click();
    expect(built()).toBe(1);
  });

  it('ordu sırası seçili dünyanın ordusuyla hesaplanır; seçim özetin başındadır', () => {
    const { el, button } = screen();
    const rank = () => el.querySelector('.briefing-ranks')!.textContent;
    expect(rank()).toContain('#1 Ordu');
    const body = [...el.querySelector('.start-briefing-body')!.children];
    expect(body.findIndex((x) => x.textContent!.includes('Karışık dünya'))).toBeLessThan(body.findIndex((x) => x.classList.contains('brief-ties')));
    button('Karışık dünya').click();
    expect(rank()).not.toContain('#1 Ordu');
  });

  it('dünya ve zorluk düğmesine basınca odak düğmede kalır', () => {
    const { el, button } = screen();
    document.body.replaceChildren(el);
    for (const label of ['Karışık dünya', 'Acımasız']) {
      const b = button(label);
      b.focus();
      b.click();
      expect(document.activeElement?.textContent).toBe(label);
    }
  });

  it('dokuzdan çok komşu "+N" ile söylenir', () => {
    const many = Array.from({ length: 12 }, (_, i) => makeCountry({ id: `N${i}`, name: `Komşu ${i}` }));
    const el = createStartScreen({ countries: [makeCountry({ id: 'TUR', name: 'Türkiye', gdp: 1e12 }), ...many], neighbors: { TUR: many.map((c) => c.id) }, mapFeatures: [], latestSave: null, onStart: () => {}, onResumeSave: () => {}, onOpenSaves: () => {}, onSources: () => {} });
    const row = [...el.querySelectorAll('.brief-ties-row')].at(-1)!;
    expect(row.querySelectorAll('.country-flag')).toHaveLength(9);
    expect(row.textContent).toContain('+3');
    expect(row.getAttribute('aria-label')).toContain('Komşu 11');
  });
});
