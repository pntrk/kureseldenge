// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { showGameOver } from '../../src/ui/gameOver';

const setup = () => {
  const root = document.createElement('div');
  const game = document.createElement('div');
  root.append(game);
  return { root, game };
};

describe('oyun sonu ekranı', () => {
  it('zaferde "Oynamaya devam et" kaplamayı kaldırır ve oyunu yeniden etkileşime açar', () => {
    const { root, game } = setup();
    let continued = 0;
    showGameOver(root, game, 'Kazandın', () => {}, { outcome: 'victory', countryName: 'Türkiye', day: 400, victoryName: 'Ekonomik Yükseliş' }, () => continued++);
    expect(game.hasAttribute('inert')).toBe(true);
    expect(root.textContent).toContain('Zafer: Ekonomik Yükseliş');
    expect([...root.querySelectorAll('button')].some((b) => b.textContent === 'Ana menüye dön')).toBe(true);
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Oynamaya devam et')!.click();
    expect(continued).toBe(1);
    expect(root.querySelector('.game-over')).toBeNull();
    expect(game.hasAttribute('inert')).toBe(false);
  });

  it('yenilgide devam düğmesi yoktur', () => {
    const { root, game } = setup();
    showGameOver(root, game, 'Ülken yok', () => {}, { outcome: 'defeat', day: 10 });
    expect([...root.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Yeni oyun']);
  });

  const press = (target: EventTarget, key: string) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  const mount = () => {
    const root = document.createElement('div');
    const game = document.createElement('div');
    root.append(game);
    document.body.append(root);
    const seen: string[] = [];
    const handler = (e: KeyboardEvent) => seen.push(e.key);
    window.addEventListener('keydown', handler);
    return { root, game, seen, done: () => { window.removeEventListener('keydown', handler); root.remove(); } };
  };

  it('zafer ekranı açıkken oyun kısayolları arka plana ulaşmaz; devam edince yeniden çalışır', () => {
    const { root, game, seen, done } = mount();
    let resumed = 0;
    showGameOver(root, game, 'Zafer', () => {}, { outcome: 'victory', victoryName: 'Hegemonya' }, () => resumed++);
    for (const key of [' ', 'h', 'Escape', 'o']) press(document.body, key);
    const keep = [...root.querySelectorAll('button')].find((b) => b.textContent === 'Oynamaya devam et')!;
    press(keep, 'h');
    press(document.body, 'F11');
    expect(seen).toEqual(['F11']);
    keep.click();
    expect(resumed).toBe(1);
    expect(game.hasAttribute('inert')).toBe(false);
    press(document.body, 'h');
    expect(seen).toEqual(['F11', 'h']);
    done();
  });

  it('ana menüye dönünce kaplama kalkar ve kısayol engeli de kalkar', () => {
    const { root, game, seen, done } = mount();
    showGameOver(root, game, 'Zafer', () => root.replaceChildren(), { outcome: 'victory', victoryName: 'Barış Mimarı' }, () => {});
    press(document.body, 't');
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Ana menüye dön')!.click();
    press(document.body, 't');
    expect(seen).toEqual(['t']);
    done();
  });
});
