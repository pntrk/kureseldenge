const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'number', 'password', 'tel', 'url']);

/** Boşluk tuşunun metin yazmak için kullanıldığı öğeler: bunlarda oyun kısayolları çalışmaz. */
export function isTextEntry(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) return TEXT_INPUT_TYPES.has(target.type);
  return target instanceof HTMLElement && target.isContentEditable === true;
}

/** Ctrl, Cmd ya da Alt basılıyken tuş tarayıcınındır (Ctrl+D yer imi gibi): oyun işlemez. */
export const isShortcut = (e: KeyboardEvent): boolean => !(e.ctrlKey || e.metaKey || e.altKey);

/** Adımları sırayla dener; ilk işi olan adımda durur ve `true` döner (Esc: en üstteki açık şey kapanır). */
export function firstHandled(steps: readonly (() => boolean)[]): boolean {
  return steps.some((step) => step());
}
