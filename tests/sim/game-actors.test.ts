import { describe, expect, it } from 'vitest';
import { aiActorsToday, createGame } from '../../src/sim/game';
import { makeCountry } from '../helpers';

describe('yapay zekâ günleri', () => {
  it('bir ülke haritadan kalkınca diğerlerinin karar günleri kaymaz', () => {
    const g = createGame(['AAA', 'BBB', 'CCC', 'DDD', 'EEE'].map((id) => makeCountry({ id })), null);
    const { BBB: _gone, ...rest } = g.countries;
    const without = { ...g, countries: rest };
    for (let day = 0; day < 30; day++) {
      expect(aiActorsToday(without, day)).toEqual(aiActorsToday(g, day).filter((id) => id !== 'BBB'));
    }
    const all = Array.from({ length: 30 }, (_, d) => aiActorsToday(g, d)).flat().sort();
    expect(all).toEqual(['AAA', 'BBB', 'CCC', 'DDD', 'EEE']); // her ülke 30 günde tam bir kez
  });
});
