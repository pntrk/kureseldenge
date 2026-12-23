import { canProduce, productionCost, productionDays } from '../sim/military/parts';
import { recruitableCount, unitBuildDays, unitCost } from '../sim/military/recruit';
import { UNITS } from '../sim/military/units';
import { UNIT_TYPES, type Country, type GameState, type ModelId, type UnitType } from '../sim/types';
import { formatInt, formatMoneyShort } from '../ui/format';
import { armsMoney } from '../sim/military/fund';
import { speedNote } from './materials';
import { partWord } from './parts';
import { ready, type Look, type Tile } from './tiles';

export type OrderCommand = { kind: 'order'; unit: UnitType; count: number; model?: ModelId };
export type PickUnit = { kind: 'pickUnit'; unit: UnitType };

interface Block {
  note: string;
  hint: string;
}

/** Kuvvetin tamamını kapatan engel. */
function unitBlock(state: GameState, me: Country, unit: UnitType): Block | null {
  if (UNITS[unit].coastalOnly && !me.coastal) return { note: 'kıyı gerekir', hint: 'Denize kıyısı olmayan ülke donanma kuramaz' };
  if ((me.demilitarizedUntil ?? 0) > state.day && unit !== 'infantry') return { note: 'yalnız piyade', hint: 'Silahsızlandırma sürerken yalnız piyade eğitilebilir' };
  return null;
}

const lock = <C>(look: Look<C>, block: Block | null): Tile<C> => (block ? { ...ready(look), state: 'locked', effects: [], ...block } : ready(look));

/** Birinci adım: beş kuvvet. */
export function unitTiles(state: GameState): Tile<PickUnit>[] {
  const me = state.countries[state.playerId ?? ''];
  if (!me) return [];
  return UNIT_TYPES.map((unit) =>
    lock<PickUnit>({ id: unit, icon: unit, label: UNITS[unit].short, note: `${formatInt(Math.floor(me.forces[unit] ?? 0))} ${UNITS[unit].unitLabel}`, hint: UNITS[unit].role, command: { kind: 'pickUnit', unit } }, unitBlock(state, me, unit)),
  );
}

/** Son adım: üç sipariş boyu. Bedel, sınıra takılan siparişte gerçek adede göredir. */
export function orderTiles(state: GameState, unit: UnitType, model?: ModelId): Tile<OrderCommand>[] {
  const me = state.countries[state.playerId ?? ''];
  if (!me) return [];
  const { orderSizes, unitLabel } = UNITS[unit];
  const price = model ? productionCost(state, me.id, model) : unitCost(me, unit);
  const days = model ? productionDays(state, me.id, model) : unitBuildDays(me, unit);
  const missing = model ? canProduce(state, me.id, model).missing : undefined;
  const slow = speedNote(state, unit, model);
  const block = unitBlock(state, me, unit) ?? (missing ? { note: `${partWord(missing)} yok`, hint: 'Parçayı satan ülke yok: model satırına bas, çaresini gör' } : null);
  return orderSizes.map((count) => {
    const real = recruitableCount(state, me.id, count, model ?? unit);
    const short: Block | null =
      block ?? (real > 0 ? null : armsMoney(me) < price ? { note: 'hazine yetersiz', hint: `Tek birim ${formatMoneyShort(price)}` } : { note: 'asker yetersiz', hint: 'Ordu nüfusun en çok yüzde 5’i, tek sipariş yüzde 1’i olabilir' });
    return lock<OrderCommand>(
      {
        id: `order-${count}`,
        icon: unit,
        label: `+${formatInt(count)} ${unitLabel}`,
        cost: { icon: 'money', text: formatMoneyShort((real || count) * price), tone: 'cost' },
        effects: [{ icon: 'later', text: `${slow ? Math.ceil(days / slow.speed) : days} gün`, tone: slow ? 'bad' : 'plain' }],
        note: real < count ? `en çok ${formatInt(real)}` : '',
        hint: real < count ? 'Hazine ya da asker sınırı' : 'Sipariş ver',
        command: { kind: 'order', unit, count, ...(model ? { model } : {}) },
      },
      short,
    );
  });
}
