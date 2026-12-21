import { describe, expect, it } from 'vitest';
import { isMobileLayout, MOBILE_QUERY, watchLayout } from '../../src/ui/layout';

function fakeWindow(matches: boolean) {
  const listeners: ((e: { matches: boolean }) => void)[] = [];
  let removed = 0;
  const mql = {
    matches,
    addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => listeners.push(fn),
    removeEventListener: () => removed++,
  };
  const queries: string[] = [];
  const win = { matchMedia: (q: string) => (queries.push(q), mql) } as unknown as Window;
  return { win, fire: (m: boolean) => listeners.forEach((l) => l({ matches: m })), removed: () => removed, queries };
}

describe('yerleşim algılama', () => {
  it('telefon sorgusunun sonucunu döndürür', () => {
    const f = fakeWindow(true);
    expect(isMobileLayout(f.win)).toBe(true);
    expect(f.queries).toEqual([MOBILE_QUERY]);
    expect(MOBILE_QUERY).toBe('(max-width: 760px)');
    expect(isMobileLayout(fakeWindow(false).win)).toBe(false);
  });

  it('değişimi bildirir ve dinlemeyi bırakabilir', () => {
    const f = fakeWindow(false);
    const seen: boolean[] = [];
    const stop = watchLayout((m) => seen.push(m), f.win);
    f.fire(true);
    expect(seen).toEqual([true]);
    stop();
    expect(f.removed()).toBe(1);
  });

  it('matchMedia yoksa masaüstü kabul eder', () => {
    const win = {} as Window;
    expect(isMobileLayout(win)).toBe(false);
    const seen: boolean[] = [];
    expect(() => watchLayout((m) => seen.push(m), win)()).not.toThrow();
    expect(seen).toEqual([]);
  });
});
