import { adjustRelation, getRelation } from '../../../src/sim/diplomacy/relations';
import { createGame } from '../../../src/sim/game';
import type { Ambition, Country, GameState, PersonalityId } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';

/** Beş ülkelik dünya: MER ortada, ZAY zayıf, GUC güçlü, UZK uzakta, OYN oyuncu. */
export function ambitionWorld(personality: PersonalityId = 'balanced'): GameState {
  const c = (id: string, gdp: number, troops: number, extra: Partial<Country> = {}) => makeCountry({ id, name: id, gdp, troops, stability: 70, support: 60, ...extra });
  const s = createGame(
    [c('MER', 1e12, 400_000), c('ZAY', 1e11, 60_000), c('GUC', 5e12, 2_000_000), c('UZK', 3e12, 1_500_000), c('OYN', 2e12, 800_000)],
    'OYN',
    { MER: ['ZAY', 'GUC'], ZAY: ['MER'], GUC: ['MER', 'UZK'], UZK: ['GUC', 'OYN'], OYN: ['UZK'] },
  );
  return { ...s, trade: undefined, blocs: {}, personalities: { MER: personality, ZAY: personality, GUC: personality, UZK: personality } };
}

export const at = (s: GameState, a: string, b: string, relation: number): GameState => adjustRelation(s, a, b, relation - getRelation(s, a, b));
export const patch = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
export const withAmbition = (s: GameState, id: string, a: Partial<Ambition> & Pick<Ambition, 'kind' | 'target'>): GameState => ({
  ...s,
  ambitions: { rest: {}, ...s.ambitions, active: { ...s.ambitions?.active, [id]: { since: s.day, base: 0, ...a } } },
});
