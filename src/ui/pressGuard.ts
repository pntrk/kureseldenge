/** Yeni gelen ya da yeri değişen parça, bir basıştan sonra da bütün parçalar bu süre tıklama almaz: çift tıklama ikinci bir iş yapmasın. */
export const SETTLE_MS = 400;

/** `since`: basılan parçanın ekrana ya da bugünkü yerine geldiği an. Basış geçerliyse kaydedilir. */
export function createPressGuard(now: () => number = () => performance.now()): { accept(since?: number): boolean } {
  let pressed = -Infinity;
  return {
    accept(since = -Infinity) {
      const t = now();
      if (t - Math.max(since, pressed) < SETTLE_MS) return false;
      pressed = t;
      return true;
    },
  };
}
