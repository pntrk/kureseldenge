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
});
