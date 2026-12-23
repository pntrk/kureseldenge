import { armyGap, armyGrowth, armyJobs, booksOf, COVER, coverOf, FUND_CAP, itemCost, leanBlock, retireBlock, retireCount, type ArmyItem } from '../sim/military/armyBudget';
import { modelDef } from '../sim/military/models';
import { UNITS } from '../sim/military/units';
import type { Country, GameState, UnitType } from '../sim/types';
import { formatDecimal, formatInt, formatMoneyShort } from '../ui/format';
import type { Chip } from './indicators';
import type { GameNotice } from './notifications';

const NOTED = 0.05; // karşılanan giderin payı; bundan küçük açık haber olmaz
const EDGES = [NOTED, 0.5];
export const RAISE = 0.01; // "Ordu payı" düğmesinin adımı
const MAX_SHARE = 0.3;

const playerOf = (state: GameState): Country | undefined => state.countries[state.playerId ?? ''];
const yearly = (x: number): string => `${formatMoneyShort(x)}/yıl`;

export interface ArmyCostRow {
  id: ArmyItem;
  unit: UnitType;
  name: string;
  count: number;
  each: number; // adet başına yıllık gider
  total: number;
  cut: { count: number; saves: number; block: string | null };
}
export interface ArmyCostView {
  pay: number;
  upkeep: number;
  cover: number;
  gap: number;
  fund: number;
  fundCap: number;
  tone: 'good' | 'bad' | 'plain';
  text: string;
  lean: boolean;
  leanBlock: string | null;
  raise: { amount: number; cost: number; block: string | null };
  effects: Chip[];
  rows: ArmyCostRow[];
}

/** Oyuncunun ordusunun yıllık gideri, bütçedeki yeri ve birliklere dağılımı. */
export function armyCostView(state: GameState): ArmyCostView | null {
  const me = playerOf(state);
  if (!me) return null;
  const { pay, upkeep, fund, lean } = booksOf(me);
  const gap = armyGap(me);
  const fundCap = FUND_CAP * me.gdp * me.spending.military;
  const row = (id: ArmyItem, unit: UnitType, name: string, count: number): ArmyCostRow => {
    const each = itemCost(state, me.id, id);
    const n = retireCount(me, id);
    return { id, unit, name, count: Math.floor(count), each, total: each * count, cut: { count: n, saves: n * each, block: retireBlock(state, me.id, id) } };
  };
  const models = Object.entries(me.inventory).flatMap(([id, n]) => {
    const def = modelDef(id, state.customModels);
    return def && n >= 1 ? [row(id, def.branch, def.name, n)] : [];
  });
  const text =
    gap > 0
      ? `Ordu, bütçedeki payını yılda ${formatMoneyShort(gap)} aşıyor. Fark her gün hazineden çıkıyor.`
      : gap < 0
        ? fund >= fundCap * 0.999
          ? 'Bütçedeki pay ordudan fazla, ödenek de dolu: üretime harcama zamanı.'
          : `Bütçedeki paydan yılda ${formatMoneyShort(-gap)} artıyor, üretim ödeneğinde birikiyor.`
        : 'Gider bütçedeki paya denk. Yeni birlik alırsan fark hazineden çıkar.';
  const percent = (x: number) => `%${formatDecimal(Math.abs(x) * 100)}`;
  const jobs = armyJobs(me);
  return {
    pay,
    upkeep,
    cover: coverOf(me),
    gap,
    fund,
    fundCap,
    tone: gap > 0 ? 'bad' : gap < 0 ? 'good' : 'plain',
    text,
    lean,
    leanBlock: leanBlock(state, me.id),
    raise: { amount: RAISE * me.gdp * COVER, cost: RAISE * me.gdp, block: me.spending.military >= MAX_SHARE - 1e-9 ? 'En üst sınırda' : null },
    effects: [
      ...armyGrowth(me).filter((r) => Math.abs(r.amount) >= 0.00005).map((r): Chip => ({ icon: r.amount > 0 ? 'industry' : 'people', text: `${r.label}: büyüme ${r.amount > 0 ? '+' : '−'}${percent(r.amount)}`, tone: r.amount > 0 ? 'good' : 'bad' })),
      ...(jobs <= -0.05 ? [{ icon: 'jobs', text: `işsizlik −${formatDecimal(-jobs)} puan`, tone: 'good' } as Chip] : []),
    ],
    rows: [...(me.forces.infantry >= 1 ? [row('infantry', 'infantry', UNITS.infantry.short, me.forces.infantry)] : []), ...models].sort((a, b) => b.total - a.total),
  };
}

/** Ordu panelindeki "Gider" karosunun notu. */
export function armyCostNote(state: GameState): string {
  const me = playerOf(state);
  if (!me) return '';
  const gap = armyGap(me);
  if (gap > 0) return `açık ${yearly(gap)}`;
  const { fund } = booksOf(me);
  return fund >= 1e6 ? `ödenek ${formatMoneyShort(fund)}` : 'bütçeye sığıyor';
}

/** Üretim ekranının satırı: birimin yıllık gideri, bütçedeki yer ve harcanacak ödenek. */
export function upkeepLine(state: GameState, item: ArmyItem): string {
  const me = playerOf(state);
  if (!me) return '';
  const { fund } = booksOf(me);
  const each = `Yıllık gideri ${item === 'infantry' ? 'asker' : 'adet'} başına ${formatMoneyShort(itemCost(state, me.id, item))}`;
  let room = -armyGap(me);
  for (const r of state.recruitment) if (r.countryId === me.id) room -= r.count * itemCost(state, me.id, r.modelId ?? 'infantry');
  const fits = Math.floor(room / itemCost(state, me.id, item));
  return `${each}${fits >= 1 ? ` · bütçede ${formatInt(fits)} ${item === 'infantry' ? 'askerlik' : 'adetlik'} yer var` : ' · hazineden çıkar'}${fund >= 1e6 ? ` · ödenek ${formatMoneyShort(fund)}, önce o harcanır` : ''}`;
}

/** Açığın karşılanan gidere oranı. */
export const armyStrain = (state: GameState): number => {
  const me = playerOf(state);
  return me ? Math.max(0, armyGap(me)) / Math.max(coverOf(me), 1) : 0;
};

/** Ordu gideri bütçedeki payını aşınca ve açık büyüyünce bir kez haber verir. */
export function armyCostNotices(prev: GameState, next: GameState): GameNotice[] {
  if (prev.playerId !== next.playerId || !prev.countries[prev.playerId ?? '']?.army) return [];
  const [was, is] = [armyStrain(prev), armyStrain(next)];
  if (!EDGES.some((e) => was < e && is >= e)) return [];
  return [{ id: `army-cost@${next.day}`, tone: 'alert', title: 'Ordu bütçesini aştı', text: `Maaş ve bakım yılda ${formatMoneyShort(armyGap(playerOf(next)!))} hazineden çıkıyor. Ordu panelindeki Gider karosundan bakımı kıs ya da eski birlikleri azalt.` }];
}
