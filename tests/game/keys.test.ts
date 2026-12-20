// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { isTextEntry } from '../../src/game/keys';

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
