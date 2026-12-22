// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { firstHandled, isShortcut, isTextEntry } from '../../src/game/keys';

describe('isTextEntry', () => {
  it('kaydırıcı ve düğme metin girişi değildir; arama kutusu ve textarea öyledir', () => {
    const input = (type: string) => Object.assign(document.createElement('input'), { type });
    expect(isTextEntry(input('range'))).toBe(false);
    expect(isTextEntry(document.createElement('button'))).toBe(false);
    expect(isTextEntry(null)).toBe(false);
    expect(isTextEntry(input('search'))).toBe(true);
    expect(isTextEntry(input('text'))).toBe(true);
    expect(isTextEntry(document.createElement('textarea'))).toBe(true);
  });
});

describe('kısayol tuşları', () => {
  it('Ctrl, Cmd ya da Alt basılıyken tuş tarayıcınındır; Shift oyunu engellemez', () => {
    const key = (init: KeyboardEventInit = {}) => new KeyboardEvent('keydown', { key: 'd', ...init });
    expect(isShortcut(key())).toBe(true);
    expect(isShortcut(key({ shiftKey: true }))).toBe(true);
    for (const held of ['ctrlKey', 'metaKey', 'altKey']) expect(isShortcut(key({ [held]: true }))).toBe(false);
  });
});

describe('Esc sırası', () => {
  it('ilk işi olan adım kapanır, sonrakiler çağrılmaz', () => {
    const last = vi.fn(() => true);
    expect(firstHandled([() => false, () => true, last])).toBe(true);
    expect(last).not.toHaveBeenCalled();
    expect(firstHandled([() => false, () => false])).toBe(false);
  });
});
