/** Küçük DOM yardımcısı: etiket, sınıf ve metin/çocuklarla öğe oluşturur. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { className?: string; text?: string } & Record<string, unknown> = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  const { className, text, ...rest } = props;
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  for (const [k, v] of Object.entries(rest)) el.setAttribute(k, String(v));
  el.append(...children);
  return el;
}

/** İçerik yenilenirken odağı aynı `data-key` taşıyan düğmede tutar. */
export function keepFocus(root: HTMLElement, render: () => void): void {
  const active = document.activeElement;
  const key = active instanceof HTMLElement && root.contains(active) ? active.dataset.key : undefined;
  render();
  if (key) [...root.querySelectorAll<HTMLElement>('[data-key]')].find((b) => b.dataset.key === key)?.focus();
}
