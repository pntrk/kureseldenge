import type { Insets } from '../map/viewport';

/** Haritanın üstünde duran parçaların her kenarda kapattığı pay; gizli ve boyutsuz parça sayılmaz. */
export function measureInsets(area: HTMLElement, parts: { el: HTMLElement; side: keyof Insets }[]): Insets {
  const a = area.getBoundingClientRect();
  const out: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const { el, side } of parts) {
    const r = el.getBoundingClientRect();
    if (el.hidden || r.width === 0 || r.height === 0) continue;
    const covered = { top: r.bottom - a.top, right: a.right - r.left, bottom: a.bottom - r.top, left: r.right - a.left }[side];
    out[side] = Math.max(out[side], Math.round(covered));
  }
  return out;
}
