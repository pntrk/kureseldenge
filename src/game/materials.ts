import { MINERAL_SOURCES, materialShortage, materialsFor, mineralCuts, mineralShortage, orderSpeed, stockYearCost, STOCK_TARGETS, type MaterialId } from '../sim/military/materials';
import { modelDef } from '../sim/military/models';
import { mainCut } from '../sim/trade/view';
import type { DefenseStock, GameState, ModelId, UnitType } from '../sim/types';
import { formatMoneyShort } from '../ui/format';
import type { IconId } from './indicators';
import { GOOD_ICONS } from './supply';

const NAMES: Record<MaterialId, string> = { industry: 'Sanayi ürünü', energy: 'Enerji', food: 'Gıda', chips: 'Çip', minerals: 'Kritik mineral' };
const NOTABLE = 0.02;
const KEY_SOURCE = 0.15; // kısıtlaması tek başına fark yaratan üretici

export const materialIcon = (m: MaterialId): IconId => (m === 'minerals' ? 'minerals' : GOOD_ICONS[m]);

export interface MaterialRow {
  id: MaterialId;
  icon: IconId;
  label: string;
  missing: number; // 0–1
  note: string; // eksikse kimin yüzünden
}

const generationOf = (state: GameState, model?: ModelId): number => (model ? (modelDef(model, state.customModels)?.generation ?? 1) : 1);
const nameOf = (state: GameState, id: string) => state.countries[id]?.name ?? id;

/** Eksiğin nedeni: hangi satıcı kesik. */
function causeOf(state: GameState, m: MaterialId): string {
  const me = state.playerId!;
  if (m === 'minerals') return mineralCuts(state, me).slice(0, 2).map((id) => nameOf(state, id)).join(', ');
  const cut = mainCut(state, me, m);
  return cut ? nameOf(state, cut.seller) : '';
}

/** Hattın malzemeleri ve bugünkü eksikleri. */
export function materialRows(state: GameState, unit: UnitType, model?: ModelId): MaterialRow[] {
  const me = state.playerId ?? '';
  if (!state.countries[me]) return [];
  return materialsFor(unit, generationOf(state, model)).map((id) => {
    const missing = materialShortage(state, me, id);
    return { id, icon: materialIcon(id), label: NAMES[id], missing: missing < NOTABLE ? 0 : missing, note: missing < NOTABLE ? '' : causeOf(state, id) };
  });
}

/** Hattın hızı 1'in altındaysa nedeni: "Kritik mineral eksik: hız %73". */
export function speedNote(state: GameState, unit: UnitType, model?: ModelId): { speed: number; text: string } | null {
  const me = state.playerId ?? '';
  if (!state.countries[me]) return null;
  const { speed, short } = orderSpeed(state, me, unit, generationOf(state, model));
  if (!short || Math.round(speed * 100) >= 100) return null;
  const cause = causeOf(state, short);
  return { speed, text: `${NAMES[short]} eksik${cause ? ` (${cause})` : ''}: hız %${Math.round(speed * 100)}` };
}

export interface StockChoice {
  target: 0 | DefenseStock['target'];
  label: string;
  cost: string;
  chosen: boolean;
}

/** Savunma stoku seçenekleri ve bugünkü doluluk. */
export function stockView(state: GameState): { days: number; choices: StockChoice[] } | null {
  const me = state.countries[state.playerId ?? ''];
  if (!me) return null;
  const now = me.defenseStock?.target ?? 0;
  return {
    days: Math.floor(me.defenseStock?.days ?? 0),
    choices: ([0, ...STOCK_TARGETS] as const).map((target) => ({ target, label: target === 0 ? 'Yok' : `${target} gün`, cost: target === 0 ? 'bedelsiz' : `yılda ${formatMoneyShort(stockYearCost(state, me.id, target))}`, chosen: target === now })),
  };
}

/** Oyuncunun süren ileri siparişlerini yavaşlatan mineral kesintisi. */
export function mineralsSlow(state: GameState): boolean {
  const me = state.playerId;
  return me !== null && state.recruitment.some((r) => r.countryId === me && r.source !== 'import' && !r.waiting && orderSpeed(state, me, r.unitType, generationOf(state, r.modelId)).short === 'minerals');
}

export const mineralCause = (state: GameState): string => mineralCuts(state, state.playerId!)[0] ?? '';

/** Kararın mineral akışına etkisi. */
export function mineralNote(before: GameState, after: GameState): string | null {
  const me = before.playerId ?? '';
  const [was, is] = [before, after].map((s) => (s.countries[me] ? mineralShortage(s, me) : 0));
  const stocked = (before.countries[me]?.defenseStock?.days ?? 0) > 0;
  return is > was + NOTABLE ? `Kritik mineral azalır: ${stocked ? 'stok bitince ' : ''}3. ve 4. nesil üretim %${Math.round(100 - 60 * is)} hızla sürer` : null;
}

/** Satışını kıstığında karşı tarafın ileri silah üretimini yavaşlatan ülke misin? */
export const holdsMinerals = (id: string): boolean => (MINERAL_SOURCES[id] ?? 0) > KEY_SOURCE;
