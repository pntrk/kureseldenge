import { h } from './dom';
import { formatScore, roundParts } from './format';

/** Puan nedenleri; satırların toplamı ekrandaki puana tam uyar. */
export function reasonItems(reasons: readonly { label: string; amount: number }[]): HTMLElement[] {
  const shown = roundParts(reasons.map((r) => r.amount));
  return reasons.map((r, i) =>
    h('li', { className: 'reason-row' }, [
      h('span', { text: r.label }),
      h('span', { className: `mono ${shown[i] > 0 ? 'pos' : shown[i] < 0 ? 'neg' : ''}`, text: `${shown[i] > 0 ? '+' : ''}${formatScore(shown[i])}` }),
    ]),
  );
}
