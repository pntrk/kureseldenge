import { h } from './dom';

export interface Views<V extends string> {
  el: HTMLElement;
  readonly current: V;
  /** Görünümü açar; ana görünüm istenirse geçmiş silinir. */
  show(v: V): void;
  /** Bir önceki görünüme döner; ana görünümdeyse `false`. */
  back(): boolean;
}

/** Bir panelin alt görünümleri. Odak içerideyse yeni görünümün ilk düğmesine, dönüşte onu açan öğeye geçer. */
export function createViews<V extends string>(views: Record<V, HTMLElement>, main: NoInfer<V>, onChange?: (v: V) => void): Views<V> {
  const el = h('div', { className: 'panel-views' }, Object.values<HTMLElement>(views));
  let current = main;
  let trail: { view: V; opener: HTMLElement | null }[] = [];

  const draw = () => {
    for (const id in views) views[id].hidden = id !== current;
  };
  function go(v: V, opener: HTMLElement | null): void {
    const focused = el.contains(document.activeElement);
    current = v;
    draw();
    onChange?.(v);
    if (!focused) return;
    const back = opener && views[v].contains(opener) ? opener : views[v].querySelector<HTMLElement>('button:not(:disabled)');
    back?.focus({ preventScroll: true });
    el.scrollIntoView?.({ block: 'nearest' });
  }
  draw();

  return {
    el,
    get current() {
      return current;
    },
    show(v) {
      if (v === current) return;
      if (v === main) {
        const opener = trail[0]?.opener ?? null;
        trail = [];
        go(v, opener);
        return;
      }
      const active = document.activeElement;
      trail.push({ view: current, opener: active instanceof HTMLElement && el.contains(active) ? active : null });
      go(v, null);
    },
    back() {
      const last = trail.pop();
      if (!last) return false;
      go(last.view, last.opener);
      return true;
    },
  };
}
