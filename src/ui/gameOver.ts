import { h } from './dom';

export function createGameOver(text: string, onRestart: () => void): HTMLElement {
  const restart = h('button', { text: 'Yeni oyun' });
  restart.addEventListener('click', onRestart);
  return h('div', { className: 'overlay game-over' }, [h('div', { className: 'dialog' }, [h('h2', { text: 'Oyun bitti' }), h('p', { text }), restart])]);
}

/** Oyun sonu ekranını gösterir ve arka plandaki oyunu etkileşime kapatır. */
export function showGameOver(root: HTMLElement, game: HTMLElement, text: string, onRestart: () => void): void {
  game.setAttribute('inert', '');
  root.append(createGameOver(text, onRestart));
}
