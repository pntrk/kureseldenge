import { h } from './dom';

/** Kaydırıcı: oyuncu tutarken ya da odaktayken `set` onu oynatmaz; bırakınca son bildirilen değer yazılır. */
export function createRange(o: { name: string; min: number; max: number; step: number; onInput(value: number): void; onSet?(value: number): void }): {
  input: HTMLInputElement;
  set(value: number): void;
} {
  const input = h('input', { type: 'range', name: o.name, min: o.min, max: o.max, step: o.step });
  let latest = Number(input.value);
  let pointer = false;
  const write = (held = pointer || document.activeElement === input) => {
    if (held) return;
    if (input.value !== String(latest)) input.value = String(latest);
    o.onSet?.(Number(input.value));
  };
  const release = () => {
    pointer = false;
    write(false);
  };
  input.addEventListener('pointerdown', () => (pointer = true));
  for (const type of ['pointerup', 'pointercancel', 'blur']) input.addEventListener(type, release);
  input.addEventListener('input', () => o.onInput(Number(input.value)));
  return {
    input,
    set(value) {
      latest = value;
      write();
    },
  };
}
