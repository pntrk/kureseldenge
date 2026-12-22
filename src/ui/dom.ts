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

/** Çocukları verilen sıraya getirir; yerinde duranlara dokunmaz (odak, kaydırma ve yerleşim korunur). */
export function syncChildren(parent: Element, nodes: readonly Node[]): void {
  const keep = new Set(nodes);
  for (const child of [...parent.childNodes]) if (!keep.has(child)) child.remove();
  let at = parent.firstChild;
  for (const node of nodes) {
    if (node === at) at = at.nextSibling;
    else parent.insertBefore(node, at);
  }
}

/** `inside` dışına basılınca `close` çağrılır; dönen fonksiyon dinlemeyi bırakır. */
export function onOutsidePress(inside: (target: Node) => boolean, close: () => void): () => void {
  const onPress = (e: Event) => {
    if (e.target instanceof Node && !inside(e.target)) close();
  };
  document.addEventListener('pointerdown', onPress, true);
  return () => document.removeEventListener('pointerdown', onPress, true);
}
