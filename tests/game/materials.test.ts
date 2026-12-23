import { describe, expect, it } from 'vitest';
import { materialRows, mineralsSlow, speedNote, stockView } from '../../src/game/materials';
import { noticesBetween } from '../../src/game/notifications';
import { outcomeOf } from '../../src/game/outcome';
import { orderTiles } from '../../src/game/production';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { setDefenseStock, stepMaterials } from '../../src/sim/military/materials';
import { orderModel } from '../../src/sim/military/recruit';
import { realStart } from '../realStart';

const start = realStart('TUR');
const cut = imposeSanction(start, 'CHN', 'TUR');

describe('malzeme göstergeleri', () => {
  it('kesinti yokken not yoktur; Çin kesince neden ve hız yazılır', () => {
    expect(speedNote(start, 'armor', 'altay')).toBeNull();
    expect(speedNote(cut, 'armor', 'altay')!.text).toBe('Kritik mineral eksik (Çin): hız %73');
    expect(speedNote(cut, 'infantry')).toBeNull();
    expect(materialRows(cut, 'armor', 'altay').map((r) => [r.id, r.missing > 0])).toEqual([['industry', false], ['energy', false], ['chips', false], ['minerals', true]]);
  });

  it('sipariş karosunun günü bugünkü hıza göredir', () => {
    const days = (s: typeof start) => parseInt(orderTiles(s, 'armor', 'altay')[0].effects[0].text, 10);
    expect(days(cut)).toBe(Math.ceil(days(start) / 0.73));
    expect(orderTiles(cut, 'armor', 'altay')[0].effects[0].tone).toBe('bad');
  });

  it('süren ileri sipariş yavaşlayınca bir kez bildirilir', () => {
    const s = orderModel(start, 'TUR', 'altay', 10);
    const slow = stepMaterials(imposeSanction(s, 'CHN', 'TUR'));
    expect([mineralsSlow(s), mineralsSlow(slow)]).toEqual([false, true]);
    expect(noticesBetween(s, slow).find((n) => n.title === 'İleri üretim yavaşladı')).toMatchObject({ countryId: 'CHN', tone: 'alert' });
    expect(noticesBetween(slow, stepMaterials(slow))).toEqual([]);
  });

  it('Çin’e yaptırım özeti mineral bedelini yazar', () => {
    expect(outcomeOf(start, { kind: 'sanction', target: 'CHN' }).notes.join()).toContain('Kritik mineral azalır');
    expect(outcomeOf(start, { kind: 'sanction', target: 'KAZ' }).notes.join()).not.toContain('Kritik mineral');
  });

  it('stok seçenekleri', () => {
    expect(stockView(start)).toMatchObject({ days: 0, choices: [{ target: 0, chosen: true }, { target: 90, chosen: false }, { target: 180, chosen: false }] });
    expect(stockView(setDefenseStock(start, 'TUR', 180))!.choices.find((c) => c.chosen)!.label).toBe('180 gün');
  });
});
