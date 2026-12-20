// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { ownerOf } from '../../src/map/renderer';
import { createGame } from '../../src/sim/game';
import { declareWar, warKey } from '../../src/sim/military/war';
import { createGameOver, showGameOver } from '../../src/ui/gameOver';
import { createMilitaryPanel } from '../../src/ui/militaryPanel';
import { makeCountry } from '../helpers';

const setup = () => {
  const calls: string[] = [];
  const g = createGame(
    [makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' }), makeCountry({ id: 'JPN', name: 'Japonya' })],
    'TUR',
    { TUR: ['GRC'], GRC: ['TUR'], JPN: [] },
  );
  const panel = createMilitaryPanel({
    onRecruit: (n) => calls.push(`recruit:${n}`),
    onDeploy: (t, d) => calls.push(`deploy:${t}:${d}`),
    onDeclareWar: (t) => calls.push(`war:${t}`),
    onPeace: (t) => {
      calls.push(`peace:${t}`);
      return { accepted: false, score: -5, threshold: 0, reasons: [{ label: 'Cephe durumu', amount: -5 }] };
    },
  });
  const button = (text: string) => [...panel.el.querySelectorAll('button')].find((b) => b.textContent === text);
  return { calls, g, panel, button };
};

describe('askeri panel', () => {
  it('ordu özeti, asker toplama ve cephe düğmeleri', () => {
    const { calls, g, panel, button } = setup();
    panel.update(g, null);
    expect(panel.el.textContent).toContain('Asker: 400.000');
    expect(panel.el.textContent).toContain('Yunanistan: 0 asker');
    button('+50.000')!.click();
    button('+')!.click();
    expect(calls).toEqual(['recruit:50000', 'deploy:GRC:40000']);
  });

  it('ilk yıl barış koruması gösterilir, sonra kaybolur', () => {
    const { g, panel } = setup();
    panel.update(g, null);
    expect(panel.el.textContent).toContain('Barış koruması');
    expect(panel.el.textContent).toContain('1 Ocak 2026');
    panel.update({ ...g, day: 365 }, null);
    expect(panel.el.textContent).not.toContain('Barış koruması');
  });

  it('asker toplama düğmesi sınıra takılan siparişin gerçek maliyetini gösterir', () => {
    const { panel } = setup();
    const tiny = createGame([makeCountry({ id: 'TUR', name: 'Türkiye', population: 2e6, gdp: 2e10, troops: 10_000 })], 'TUR', { TUR: [] });
    panel.update(tiny, null);
    expect(panel.el.textContent).toContain('en fazla 20.000 asker');
  });

  it('savaş ilanı iki adımlı onay ister', () => {
    const { calls, g, panel, button } = setup();
    panel.update(g, 'GRC');
    button('Savaş ilan et')!.click();
    expect(calls).toEqual([]);
    button('Vazgeç')!.click();
    button('Savaş ilan et')!.click();
    button('Emin misin? Evet, savaş ilan et')!.click();
    expect(calls).toEqual(['war:GRC']);
  });

  it('onay adımında ilk düğme Vazgeç’tir (çift tıklama yanlışlıkla savaş ilan ettirmez)', () => {
    const { g, panel, button } = setup();
    panel.update(g, 'GRC');
    button('Savaş ilan et')!.click();
    expect(panel.el.querySelector('.actions button')!.textContent).toBe('Vazgeç');
  });

  it('kabul edilen barış sonucu savaş bittikten sonra da gösterilir (seçili ülkede ve kendi görünümünde)', () => {
    for (const view of ['GRC', null] as const) {
      const g = createGame([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' })], 'TUR', { TUR: ['GRC'], GRC: ['TUR'] });
      let current = declareWar(g, 'GRC', 'TUR');
      const panel = createMilitaryPanel({
        onRecruit: () => {},
        onDeploy: () => {},
        onDeclareWar: () => {},
        onPeace: () => {
          current = { ...current, wars: {} };
          panel.update(current, view);
          return { accepted: true, score: 5, threshold: 0, reasons: [{ label: 'Savaş süresi', amount: 5 }] };
        },
      });
      panel.update(current, view);
      [...panel.el.querySelectorAll('button')].find((b) => b.textContent === 'Barış öner')!.click();
      expect(panel.el.textContent).toContain('Barış: Kabul edildi');
    }
  });

  it('komşu olmayana savaş düğmesi yok, nedeni yazılı', () => {
    const { g, panel, button } = setup();
    panel.update(g, 'JPN');
    expect(button('Savaş ilan et')).toBeUndefined();
    expect(panel.el.textContent).toContain('Ortak sınırınız yok');
  });

  it('savaşta cephe durumu ve barış sonucu gösterilir', () => {
    const { calls, g, panel, button } = setup();
    const w = declareWar(g, 'GRC', 'TUR');
    panel.update({ ...w, wars: { [warKey('GRC', 'TUR')]: { ...w.wars[warKey('GRC', 'TUR')], control: 35 } } }, 'GRC');
    expect(panel.el.textContent).toContain('%35 aleyhine');
    button('Barış öner')!.click();
    expect(calls).toEqual(['peace:GRC']);
    expect(panel.el.textContent).toContain('Reddedildi');
  });

  it('yapı değişmezse düğmeler korunur', () => {
    const { g, panel, button } = setup();
    panel.update(g, null);
    const b = button('+10.000');
    panel.update({ ...g, day: 3, countries: { ...g.countries, TUR: { ...g.countries.TUR, troops: 410_000 } } }, null);
    expect(button('+10.000')).toBe(b);
    expect(panel.el.textContent).toContain('Asker: 410.000');
  });

  it('oyuncu ilhak edilmişse panel çökmez', () => {
    const { g, panel } = setup();
    const { TUR: _gone, ...rest } = g.countries;
    expect(() => panel.update({ ...g, countries: rest }, null)).not.toThrow();
  });
});

describe('harita sahibi ve oyun sonu', () => {
  it('oyun sonu arka planı kilitler', () => {
    const root = document.createElement('div');
    const game = document.createElement('div');
    root.append(game);
    showGameOver(root, game, 'Ülken X tarafından ilhak edildi', () => {});
    expect(game.hasAttribute('inert')).toBe(true);
    expect(root.textContent).toContain('ilhak edildi');
  });

  it('ownerOf ve oyun sonu ekranı', () => {
    const g = createGame([makeCountry({ id: 'A' })], 'A');
    expect(ownerOf({ ...g, annexed: { B: 'A' } }, 'B')).toBe('A');
    expect(ownerOf(g, 'A')).toBe('A');
    let restarted = false;
    const el = createGameOver('Ülken Yunanistan tarafından ilhak edildi', () => (restarted = true));
    expect(el.textContent).toContain('ilhak edildi');
    [...el.querySelectorAll('button')].find((b) => b.textContent === 'Yeni oyun')!.click();
    expect(restarted).toBe(true);
  });
});
