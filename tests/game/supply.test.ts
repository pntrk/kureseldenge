import { describe, expect, it } from 'vitest';
import { batteryOf } from '../../src/game/supply';
import type { SupplierRow, SupplyRow } from '../../src/sim/trade/view';

const supplier = (id: string, need: number, status: SupplierRow['status'] = 'open'): SupplierRow => ({ id, name: `Ülke ${id}`, need, route: 'kara', status, note: { open: 'açık', risk: 'ilişki gergin', cut: 'yaptırım' }[status] });
const row = (x: Partial<SupplyRow> = {}): SupplyRow => ({
  good: 'energy', label: 'Enerji', need: 0.4, stock: 45, target: 45, startStock: 45, daysLeft: null, cutNeed: 0, shortage: 0, suppliers: [], other: 0, fillCost: 0, holdCost: 0, filling: true, ...x,
});
const face = (x: Partial<SupplyRow>) => {
  const b = batteryOf(row(x));
  return [b.text, b.tone, b.editable];
};

describe('stok pili', () => {
  it('kendine yeten, kesintisiz, kesik ve biten stok', () => {
    expect(face({ need: 0 })).toEqual(['Yeterli', 'good', false]);
    expect(face({})).toEqual(['45 gün', 'good', true]);
    expect(face({ stock: 80, target: 90 })).toEqual(['80 gün', 'mid', true]);
    expect(face({ stock: 81.5, target: 90 })).toEqual(['82 gün', 'good', true]);
    expect(face({ cutNeed: 0.2, daysLeft: 12.7 })).toEqual(['12 gün kaldı', 'bad', true]);
    expect(face({ cutNeed: 0.2, daysLeft: 15 })).toEqual(['15 gün kaldı', 'mid', true]);
    expect(face({ cutNeed: 0.001, daysLeft: 45_000 })).toEqual(['999+ gün kaldı', 'mid', true]);
    expect(face({ cutNeed: 0.2, shortage: 0.1, stock: 0, daysLeft: 0 })).toEqual(['Bitti', 'bad', true]);
  });

  it('dış payın tonu %20 ve %50 eşiklerinden gelir', () => {
    expect([0, 0.19, 0.2, 0.5, 0.51].map((need) => batteryOf(row({ need })).needTone)).toEqual(['good', 'good', 'mid', 'mid', 'bad']);
  });

  it('kesik tedarikçi altıncıysa bile öne geçer, sonra pay sırası', () => {
    const { flags } = batteryOf(row({ suppliers: [supplier('A', 0.3), supplier('B', 0.1, 'risk'), supplier('C', 0.05), supplier('D', 0.04), supplier('E', 0.03), supplier('F', 0.02, 'cut')] }));
    expect(flags.map((f) => f.id)).toEqual(['F', 'A', 'B', 'C', 'D', 'E']);
    expect(flags[0]).toMatchObject({ status: 'cut', text: '%2', hint: 'Ülke F: %2 · kara · yaptırım' });
  });

  it('bedel: bedelsiz düzeyde "Bedelsiz", üstünde doldurma ve yıllık tutma', () => {
    expect(batteryOf(row())).toMatchObject({ cost: 'Bedelsiz', costly: false });
    const b = batteryOf(row({ target: 90, holdCost: 2e9, fillCost: 5e8 }));
    expect(b.costly).toBe(true);
    expect(b.cost).toMatch(/^Doldurma .+ · yılda .+$/);
  });
});
