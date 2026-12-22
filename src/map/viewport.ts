/** Haritanın üstünde duran parçaların kapattığı kenar payları (piksel). */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

const MIN_VISIBLE = 120;

/** Hesaba katılacak paylar: bir yönde görünür alan kalmıyorsa o yönün payı yok sayılır. */
export function usable([w, h]: [number, number], i: Insets): Insets {
  const across = w - i.left - i.right >= MIN_VISIBLE;
  const down = h - i.top - i.bottom >= MIN_VISIBLE;
  return { left: across ? i.left : 0, right: across ? i.right : 0, top: down ? i.top : 0, bottom: down ? i.bottom : 0 };
}

const limit = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Haritanın kenarı görünür alanın içine giremez: pay kadar kaydırılabilir, ötesi boşluk olurdu. */
export function clampView(k: number, x: number, y: number, size: [number, number], insets: Insets): [number, number] {
  const [w, h] = size;
  const i = usable(size, insets);
  return [limit(x, w - i.right - w * k, i.left), limit(y, h - i.bottom - h * k, i.top)];
}

/** `point` (harita koordinatı) görünür alanın ortasına gelecek kaydırma; haritanın kenarında sınırda durur. */
export function centerOn(point: [number, number], k: number, size: [number, number], insets: Insets): [number, number] {
  const [w, h] = size;
  const i = usable(size, insets);
  const [cx, cy] = [(i.left + w - i.right) / 2, (i.top + h - i.bottom) / 2];
  return clampView(k, cx - point[0] * k, cy - point[1] * k, size, insets);
}
