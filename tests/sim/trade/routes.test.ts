import { describe, expect, it } from 'vitest';
import { KNOWN_FLOWS, PRODUCTION, SELF_SUFFICIENCY } from '../../../src/data/trade';
import { warKey } from '../../../src/sim/military/war';
import { GOOD_IDS } from '../../../src/sim/trade/goods';
import { basinsOf, routeBetween } from '../../../src/sim/trade/routes';
import type { GameState, War } from '../../../src/sim/types';
import { realWorld } from '../../realWorld';

const g = realWorld();
const atWar = (s: GameState, ...pairs: [string, string][]): GameState => ({
  ...s,
  wars: Object.fromEntries(pairs.map(([a, b]) => [warKey(a, b), { attacker: a, defender: b, since: 0 } as War])),
});

describe('ticaret yolları', () => {
  it('komşular doğrudan karadan ticaret yapar', () => {
    expect(routeBetween(g, 'TUR', 'IRQ')).toMatchObject({ land: true, via: null, straits: [] });
  });

  it('tek ara ülke varsa kara yolu onun üzerinden geçer; savaşta sıradaki ara ülkeye, sonra denize döner', () => {
    expect(routeBetween(g, 'TUR', 'RUS')).toMatchObject({ land: true, via: 'AZE', straits: [] });
    expect(routeBetween(atWar(g, ['TUR', 'AZE']), 'TUR', 'RUS')).toMatchObject({ land: true, via: 'GEO' });
    expect(routeBetween(atWar(g, ['TUR', 'AZE'], ['RUS', 'GEO']), 'TUR', 'RUS')).toMatchObject({ land: false, via: null, straits: [] });
  });

  it('deniz yolu en kısa havzalardan geçer ve geçitleri sırasıyla bildirir', () => {
    expect([...routeBetween(g, 'JPN', 'QAT')!.straits].sort()).toEqual(['hormuz', 'malacca']);
    expect(routeBetween(g, 'ROU', 'BRA')!.straits).toEqual(['bosphorus', 'gibraltar']);
    const suez = routeBetween(g, 'DEU', 'SAU')!.straits;
    expect(suez).toContain('suez');
    expect(suez).not.toContain('panama');
  });

  it('kıyısız ülke komşusunun limanını, komşuları da kıyısızsa onların komşusununkini kullanır', () => {
    const chad = routeBetween(g, 'TCD', 'USA')!;
    expect(chad.land).toBe(false);
    expect(g.neighbors.TCD).toContain(chad.via);
    expect(routeBetween(g, 'LIE', 'USA')).not.toBeNull();
  });

  it('iki taraf da kıyısızsa savaş, iki limanın hangisinde olursa olsun yolu değiştirir', () => {
    const peace = routeBetween(g, 'HUN', 'KAZ')!; // Kazakistan'ın limanı Rusya
    const war = routeBetween(atWar(g, ['HUN', 'RUS']), 'HUN', 'KAZ')!;
    expect(war.cost).toBeGreaterThan(peace.cost);
  });

  it('kendisine ve haritada olmayana yol yoktur', () => {
    expect(routeBetween(g, 'TUR', 'TUR')).toBeNull();
    expect(routeBetween(g, 'TUR', 'ZZZ')).toBeNull();
  });
});

describe('ticaret verisi', () => {
  it('her kıyı ülkesinin havzası, her ülkenin en az bir enerji satıcısına yolu vardır', () => {
    const sellers = Object.keys(PRODUCTION.energy);
    const noBasin = Object.values(g.countries).filter((c) => c.coastal && basinsOf(g, c.id).length === 0).map((c) => c.id);
    const cutOff = Object.keys(g.countries).filter((id) => !sellers.some((s) => routeBetween(g, id, s)));
    expect({ noBasin, cutOff }).toEqual({ noBasin: [], cutOff: [] });
  });

  it('tablolardaki her kimlik gerçek veride vardır, öz yeterlilikler 0–1 içindedir', () => {
    const ids = new Set<string>();
    for (const good of GOOD_IDS) {
      for (const id in PRODUCTION[good]) ids.add(id);
      for (const id in SELF_SUFFICIENCY[good]) {
        ids.add(id);
        expect(SELF_SUFFICIENCY[good][id]).toBeGreaterThanOrEqual(0);
        expect(SELF_SUFFICIENCY[good][id]).toBeLessThanOrEqual(1);
      }
    }
    for (const key in KNOWN_FLOWS) for (const id of key.split('>')) ids.add(id);
    expect([...ids].filter((id) => !g.countries[id])).toEqual([]);
  });

  it('ilhak edilen bölgenin denizi sahibine geçer', () => {
    expect(basinsOf(g, 'TUR')).not.toContain('gulf');
    expect(basinsOf({ ...g, annexed: { ...g.annexed, IRQ: 'TUR' } }, 'TUR')).toContain('gulf');
  });
});
