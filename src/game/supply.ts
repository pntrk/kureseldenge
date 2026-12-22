import { STOCK_MAX } from '../sim/trade/goods';
import { SHORT_SUPPLY_DAYS, type SupplierRow, type SupplyRow } from '../sim/trade/view';
import type { GoodId } from '../sim/types';
import { formatInt, formatMoneyShort, formatShare } from '../ui/format';
import type { IconId, Tone } from './indicators';

export const GOOD_ICONS: Record<GoodId, IconId> = { energy: 'energy', food: 'food', industry: 'industry', chips: 'chips' };

const FULL_ENOUGH = 0.9; // stok hedefin bu kadarını bulduysa dolu sayılır
const NEED = { low: 0.2, high: 0.5 };
const MANY_DAYS = 999;

export interface SupplierFlag {
  id: string;
  name: string;
  text: string;
  status: SupplierRow['status'];
  hint: string;
  starred: boolean;
}

export interface Battery {
  text: string;
  tone: Tone;
  needTone: Tone;
  stock: number; // pilin dolu bölümü, gün
  editable: boolean;
  cost: string; // hedefin bedeli
  costly: boolean; // hedef bedelsiz düzeyin üstünde
  flags: SupplierFlag[]; // kesikler önde, sonra pay sırası
}

function charge(row: SupplyRow): { text: string; tone: Tone } {
  if (row.need <= 0) return { text: 'Yeterli', tone: 'good' };
  if (row.shortage > 0) return { text: 'Bitti', tone: 'bad' };
  if (row.cutNeed > 0 && row.daysLeft !== null) {
    const days = Math.floor(row.daysLeft);
    return { text: `${days > MANY_DAYS ? `${MANY_DAYS}+` : days} gün kaldı`, tone: days < SHORT_SUPPLY_DAYS ? 'bad' : 'mid' };
  }
  return { text: `${formatInt(row.stock)} gün`, tone: row.stock < row.target * FULL_ENOUGH ? 'mid' : 'good' };
}

/** Bir malın stok pili ve tedarikçi bayrakları. */
export function batteryOf(row: SupplyRow): Battery {
  const cut = (s: SupplierRow) => Number(s.status === 'cut');
  return {
    ...charge(row),
    needTone: row.need < NEED.low ? 'good' : row.need > NEED.high ? 'bad' : 'mid',
    stock: row.need <= 0 ? STOCK_MAX : row.shortage > 0 ? 0 : row.stock,
    editable: row.need > 0,
    cost: row.holdCost > 0 ? `Doldurma ${formatMoneyShort(row.fillCost)} · yılda ${formatMoneyShort(row.holdCost)}` : 'Bedelsiz',
    costly: row.holdCost > 0,
    flags: [...row.suppliers]
      .sort((a, b) => cut(b) - cut(a) || b.need - a.need)
      .map((s) => ({ id: s.id, name: s.name, text: formatShare(s.need), status: s.status, starred: s.preferred ?? false, hint: `${s.name}: ${formatShare(s.need)} · ${s.route} · ${s.note}${s.preferred ? ' · yıldızlı' : ''}` })),
  };
}
