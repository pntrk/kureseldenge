import { describe, expect, it } from 'vitest';
import { eventToast, stopsGame } from '../../src/game/interrupts';
import type { EventNotice } from '../../src/game/notifications';

const notice = (kind: EventNotice['kind'], effects = 'büyüme +%1'): EventNotice => ({ kind, countryId: 'P', countryName: 'Oyuncu', day: 1, label: 'Başlık', description: 'Açıklama', effects });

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
