import { tx } from '../i18n';

/** Sezon takvimi: motorun bir günü sezonun bir saatidir. 1440 adım = 60 gün. */
const DAY = 24;
export const SEASON_DAYS = 60;
export const SEASON_STEPS = SEASON_DAYS * DAY;

/** Bir sürenin oyuncuya gösterilen hali: 20 → "20 saat", 60 → "2 gün 12 saat", 200 → "8 gün". */
export function zaman(steps: number): string {
  const n = Math.max(1, Math.round(steps));
  if (n < DAY) return tx`${n} saat`;
  if (n >= 5 * DAY || n % DAY === 0) return tx`${Math.round(n / DAY)} gün`;
  return tx`${Math.floor(n / DAY)} gün ${n % DAY} saat`;
}

/** Motorun günü sezonun kaçıncı günüdür. */
export const gunNo = (step: number): number => Math.min(SEASON_DAYS, 1 + Math.floor(Math.max(0, step) / DAY));
