import { describe, expect, it } from 'vitest';
import { eventToast, newOffers, stopsGame } from '../../src/game/interrupts';
import type { EventNotice } from '../../src/game/notifications';
import type { GameState } from '../../src/sim/types';
import { realStart } from '../realStart';

const notice = (kind: EventNotice['kind'], effects = 'büyüme +%1'): EventNotice => ({ kind, countryId: 'P', countryName: 'Oyuncu', day: 1, label: 'Başlık', description: 'Açıklama', effects });

describe('yeni teklif', () => {
  it('gelen teklif bir kez duyurulur', () => {
    const g = realStart('TUR');
    const p = { id: 'x', from: 'DEU', kind: 'treaty', treatyType: 'trade', createdDay: 0, expiresDay: 60, summary: 'Ticaret teklifi' } as const;
    const next: GameState = { ...g, incomingProposals: [p] };
    expect(newOffers(g, next)).toEqual([p]);
    expect(newOffers(next, { ...next })).toEqual([]);
  });
});

describe('oyunu durduran olaylar', () => {
  it('önemli düzeyde yalnız darbe ve nükleer felaket; hepsi düzeyinde her olay durdurur', () => {
    const kinds = ['coup', 'nuclearDisaster', 'boom', 'goodHarvest', 'tradeCut', 'stockOut', 'strikeWave'] as const;
    expect(kinds.filter((k) => stopsGame(k, 'important'))).toEqual(['coup', 'nuclearDisaster']);
    expect(kinds.filter((k) => stopsGame(k, 'all'))).toEqual([...kinds]);
  });

  it('durdurmayan olay bildirimi: iyi haber iyi, kötü haber uyarı tonunda, etkisi yazılı', () => {
    expect(eventToast(notice('boom'))).toMatchObject({ tone: 'good', title: 'Başlık', text: 'büyüme +%1' });
    for (const k of ['tradeCut', 'stockOut', 'strikeWave', 'touristFlight', 'brainDrain'] as const) expect(eventToast(notice(k)).tone).toBe('alert');
    expect(eventToast(notice('boom', '')).text).toBe('Açıklama');
    expect(eventToast(notice('tradeCut', 'Enerji satırı\nGıda satırı')).text).toBe('Enerji satırı (+1)');
  });
});
