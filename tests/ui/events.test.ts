// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/game';
import { createDecisionDialog } from '../../src/ui/decisionDialog';
import { makeCountry } from '../helpers';

describe('karar penceresi', () => {
  it('olay adını, ülkeyi ve tüm seçenekleri gösterir; seçim bildirilir', () => {
    const g = { ...createGame([makeCountry({ id: 'TUR', name: 'Türkiye' })], 'TUR'), pendingDecision: { kind: 'earthquake' as const, countryId: 'TUR', otherId: null, day: 0 } };
    const chosen: number[] = [];
    const el = createDecisionDialog(g, (o) => chosen.push(o));
    expect(el.textContent).toContain('Deprem');
    expect(el.textContent).toContain('Türkiye');
    const buttons = [...el.querySelectorAll('button')];
    expect(buttons).toHaveLength(3);
    buttons[1].click();
    expect(chosen).toEqual([1]);
  });

  it('karşı tarafı olan olayda karşı ülke adı yazılır', () => {
    const g = createGame([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' })], 'TUR');
    const el = createDecisionDialog({ ...g, pendingDecision: { kind: 'border', countryId: 'TUR', otherId: 'GRC', day: 0 } }, () => {});
    expect(el.textContent).toContain('Yunanistan');
  });
});
