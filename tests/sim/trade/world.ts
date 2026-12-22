import { createGame } from '../../../src/sim/game';
import { exportTotals } from '../../../src/sim/trade/network';
import type { GameState, GoodId, GoodSupply, StraitClosure, StraitId, War } from '../../../src/sim/types';
import { warKey } from '../../../src/sim/military/war';
import { makeCountry } from '../../helpers';

const WAR: Omit<War, 'attacker' | 'defender' | 'since'> = { control: 0, kind: 'land', attackerStance: 'balanced', defenderStance: 'balanced', attackerCasualties: 0, defenderCasualties: 0 };

/** Gerçek kimlikli küçük dünya: Türkiye enerjisinin yarısını Irak'tan, yarısını Rusya'dan alır. */
export function tradeWorld(patch: Partial<Record<GoodId, Partial<GoodSupply>>> = {}): GameState {
  const ids = ['TUR', 'IRQ', 'RUS', 'DEU', 'GEO'];
  const state = createGame(
    ids.map((id) => makeCountry({ id, name: id })),
    'TUR',
    { TUR: ['GEO', 'IRQ'], IRQ: ['TUR'], GEO: ['RUS', 'TUR'], RUS: ['GEO'], DEU: [] },
  );
  return setSupply(state, 'TUR', { energy: { self: 0.28, shares: { IRQ: 0.5, RUS: 0.5 } }, ...patch });
}

export function setSupply(state: GameState, id: string, patch: Partial<Record<GoodId, Partial<GoodSupply>>>): GameState {
  const goods = { ...state.trade!.supply[id] };
  for (const good of Object.keys(patch) as GoodId[]) goods[good] = { ...goods[good], ...patch[good] };
  const next = { ...state, trade: { ...state.trade!, supply: { ...state.trade!.supply, [id]: goods } } };
  return { ...next, trade: { ...next.trade, exports: exportTotals(next) } };
}

export const sanction = (state: GameState, by: string, target: string): GameState => ({
  ...state,
  sanctions: { ...state.sanctions, [`${by}>${target}`]: { by, target, since: state.day } },
});

export const war = (state: GameState, a: string, b: string): GameState => ({
  ...state,
  wars: { ...state.wars, [warKey(a, b)]: { ...WAR, attacker: a, defender: b, since: state.day } },
});

export const restrict = (state: GameState, by: string, target: string, good: GoodId, until: number | null = null): GameState => ({
  ...state,
  trade: { ...state.trade!, restrictions: { ...state.trade!.restrictions, [`${by}>${target}:${good}`]: { by, target, good, since: state.day, until } } },
});

/** Geçidi doğrudan kapalı yazar (bedelsiz); `targets` verilmezse herkese. */
export const close = (state: GameState, strait: StraitId, by: string, targets: StraitClosure['targets'] = null): GameState => ({
  ...state,
  trade: { ...state.trade!, closures: { ...state.trade!.closures, [`${strait}:${by}`]: { strait, by, targets, since: state.day } } },
});

/** Ablukayı doğrudan yazar (savaş ve donanma aranmaz). */
export const seal = (state: GameState, by: string, target: string): GameState => ({
  ...state,
  trade: { ...state.trade!, blockades: { ...state.trade!.blockades, [`${by}>${target}`]: { by, target, since: state.day } } },
});
