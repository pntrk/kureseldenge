/** Telefon düzeninin tek kaynağı: bu genişliğin altında mobil kabuk kullanılır. */
export const MOBILE_QUERY = '(max-width: 760px)';

const query = (win: Window): MediaQueryList | null => (typeof win.matchMedia === 'function' ? win.matchMedia(MOBILE_QUERY) : null);

export function isMobileLayout(win: Window = window): boolean {
  return query(win)?.matches ?? false;
}

/** Telefon/masaüstü geçişlerini bildirir; dönen fonksiyon dinlemeyi bırakır. */
export function watchLayout(cb: (mobile: boolean) => void, win: Window = window): () => void {
  const mql = query(win);
  if (!mql) return () => {};
  const listener = (e: { matches: boolean }) => cb(e.matches);
  mql.addEventListener('change', listener);
  return () => mql.removeEventListener('change', listener);
}

/** Bu genişliğin altında ülke kartı ile çekmece yan yana sığmaz (shell.css ile aynı sınır). */
const NARROW_QUERY = '(max-width: 1180px)';

export function isNarrowDesktop(win: Window = window): boolean {
  return !isMobileLayout(win) && typeof win.matchMedia === 'function' && win.matchMedia(NARROW_QUERY).matches;
}
