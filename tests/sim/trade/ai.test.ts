import { describe, expect, it } from 'vitest';
import { militaryAction, runAi, topCountriesByGdp } from '../../../src/sim/ai';
import { getRelation, isSanctioning, adjustRelation } from '../../../src/sim/diplomacy/relations';
import { isAtWar } from '../../../src/sim/military/war';
import { relianceOn, restrictionBalance } from '../../../src/sim/trade/restrictions';
import { domesticCost, exposures } from '../../../src/sim/trade/selfReliance';
import { hasTreaty } from '../../../src/sim/diplomacy/relations';
import type { Country, GameState } from '../../../src/sim/types';
import { setSupply, tradeWorld } from './world';

const at = (s: GameState, a: string, b: string, relation: number) => adjustRelation(s, a, b, relation - getRelation(s, a, b));
const patch = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
const base: GameState = { ...tradeWorld(), difficulty: 'standard', personalities: {}, ambitions: { active: {}, rest: { IRQ: 9999, RUS: 9999, DEU: 9999, GEO: 9999 } } }; // hedefsiz: yalnız tepkiler sınanır
/** Gürcistan enerjisinin %35'ini (0,7 × 0,5) Rusya'dan alır; bağımsız olanı hepsini Irak'tan. */
const reliant = setSupply(base, 'GEO', { energy: { self: 0.3, shares: { RUS: 0.5, IRQ: 0.5 } } });
const free = setSupply(base, 'GEO', { energy: { self: 0.3, shares: { IRQ: 1 } }, food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } });

describe('tedarikçisine karşı temkin', () => {
  it('relianceOn dört malın en yükseğini verir', () => {
    expect(relianceOn(reliant, 'GEO', 'RUS')).toBeCloseTo(0.35, 6);
    expect(relianceOn(free, 'GEO', 'RUS')).toBe(0);
    expect(relianceOn({ ...reliant, trade: undefined }, 'GEO', 'RUS')).toBe(0);
  });

  it('yaptırım eşiği bağımlı ülkede 15 puan sertleşir', () => {
    expect(isSanctioning(runAi(at(free, 'GEO', 'RUS', -55), 'GEO'), 'GEO', 'RUS')).toBe(true);
    expect(isSanctioning(runAi(at(reliant, 'GEO', 'RUS', -55), 'GEO'), 'GEO', 'RUS')).toBe(false);
    expect(isSanctioning(runAi(at(reliant, 'GEO', 'RUS', -70), 'GEO'), 'GEO', 'RUS')).toBe(true);
  });

  it('kara savaşı eşiği bağımlı komşuda 15 puan sertleşir', () => {
    const strong = (s: GameState) => patch({ ...s, ambitions: undefined }, 'GEO', { stability: 90, troops: 4_000_000, forces: { infantry: 4_000_000, armor: 9000, air: 3000, navy: 0, drones: 5000 } });
    const attacks = (s: GameState, relation: number) => {
      const w = at(strong(s), 'GEO', 'RUS', relation);
      return isAtWar(militaryAction(w, 'GEO', topCountriesByGdp(w)), 'GEO', 'RUS');
    };
    expect(attacks(free, -75)).toBe(true);
    expect(attacks(reliant, -75)).toBe(false);
    expect(attacks(reliant, -90)).toBe(true);
  });

  it('denizaşırı savaş eşiği de bağımlı ülkede 15 puan sertleşir', () => {
    const fleet = { infantry: 4_000_000, armor: 9000, air: 3000, navy: 300, drones: 5000 };
    const attacks = (shares: Record<string, number>, relation: number) => {
      let w = patch(patch(base, 'DEU', { coastal: true, stability: 90, troops: 4_000_000, forces: fleet }), 'IRQ', { coastal: true });
      w = at(setSupply(w, 'DEU', { energy: { self: 0.3, shares }, food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } }), 'DEU', 'IRQ', relation);
      return isAtWar(militaryAction(w, 'DEU', ['IRQ']), 'DEU', 'IRQ');
    };
    expect(attacks({ RUS: 1 }, -80)).toBe(true);
    expect(attacks({ IRQ: 0.5, RUS: 0.5 }, -80)).toBe(false);
    expect(attacks({ IRQ: 0.5, RUS: 0.5 }, -95)).toBe(true);
  });
});

describe('ihracatı koz olarak kullanma', () => {
  /** Rusya'nın asıl enerji müşterisi Türkiye; Gürcistan küçük ve tümüyle ona bağlı. */
  const small = at(setSupply(patch(patch(base, 'RUS', { exports: ['oil', 'gas'] }), 'GEO', { gdp: 1e10 }), 'GEO', { energy: { self: 0.3, shares: { RUS: 1 } } }), 'RUS', 'GEO', -45);
  const key = 'RUS>GEO:energy';

  it('bağımlı, küçük ve düşman komşusuna 180 günlük enerji kısıtlaması koyar', () => {
    const { own, theirs } = restrictionBalance(small, 'RUS', 'GEO', 'energy');
    expect(theirs).toBeCloseTo(0.07, 6);
    expect(own).toBeLessThan(0.005);
    const s = runAi({ ...small, day: 10 }, 'RUS');
    expect(s.trade!.restrictions).toEqual({ [key]: { by: 'RUS', target: 'GEO', good: 'energy', since: 10, until: 190 } });
    expect(isSanctioning(s, 'RUS', 'GEO')).toBe(false);
  });

  it('kendi kaybı karşı tarafınkinin yarısını buluyorsa koymaz', () => {
    let only = setSupply(patch(small, 'GEO', { gdp: 1e12 }), 'TUR', { energy: { shares: { IRQ: 1 } } });
    only = setSupply(only, 'DEU', { energy: { shares: { IRQ: 1 } } });
    const { own, theirs } = restrictionBalance(only, 'RUS', 'GEO', 'energy');
    expect(own).toBeCloseTo(0.04, 6);
    expect(own).toBeGreaterThanOrEqual(theirs / 2);
    expect(runAi(only, 'RUS').trade!.restrictions).not.toHaveProperty(key);
  });

  it('ilişki −40 üstündeyken ya da pay küçükken koymaz', () => {
    expect(runAi(at(small, 'RUS', 'GEO', -35), 'RUS').trade!.restrictions).toEqual({});
    const minor = setSupply(small, 'GEO', { energy: { self: 0.3, shares: { RUS: 0.2, IRQ: 0.8 } } });
    expect(runAi(minor, 'RUS').trade!.restrictions).not.toHaveProperty(key);
  });

  it('aynı ülkeye bir yıl dolmadan yinelemez', () => {
    const over = (s: GameState, day: number) => at({ ...s, day, trade: { ...s.trade!, restrictions: {} } }, 'RUS', 'GEO', -45);
    const first = runAi({ ...small, day: 10 }, 'RUS');
    expect(runAi(over(first, 374), 'RUS').trade!.restrictions).toEqual({});
    expect(runAi(over(first, 375), 'RUS').trade!.restrictions).toHaveProperty(key);
  });

  it('oyuncuya ilk yıl dolmadan uygulanmaz', () => {
    const s = at(base, 'IRQ', 'TUR', -45); // Türkiye oyuncu; enerjisinin %36'sı Irak'tan
    expect(runAi({ ...s, day: 364 }, 'IRQ').trade!.restrictions).toEqual({});
    expect(runAi({ ...s, day: 365 }, 'IRQ').trade!.restrictions).toHaveProperty('IRQ>TUR:energy');
  });
});

describe('tek satıcıya bağımlılığı azaltma', () => {
  const calm = { food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } };
  /** Gürcistan enerjisinin %70'ini dışarıdan, bunun yarıdan fazlasını Rusya'dan alır. */
  const world = (relation: number, energy: object = {}, treasury = 1e11) => {
    const s = setSupply(base, 'GEO', { energy: { self: 0.3, shares: { RUS: 0.65, IRQ: 0.25, DEU: 0.1 }, ...energy }, ...calm });
    return at(patch(s, 'GEO', { treasury, gdp: 1e12 }), 'GEO', 'RUS', relation);
  };
  const target = (s: GameState) => runAi(s, 'GEO').trade!.supply.GEO.energy.target;

  it('risk: pay %40, ihtiyaç %5 ve ilişki 10 eşiğiyle ölçülür', () => {
    expect(exposures(world(5), 'GEO')).toEqual([{ good: 'energy', seller: 'RUS', share: 0.65, need: expect.closeTo(0.455, 6) }]);
    expect(exposures(world(15), 'GEO')).toEqual([]);
    expect(exposures(world(5, { shares: { RUS: 0.4, IRQ: 0.35, DEU: 0.25 } }), 'GEO')).toEqual([]);
    expect(exposures(world(5, { self: 0.94 }), 'GEO')).toEqual([]);
    expect(exposures({ ...world(5), trade: undefined }, 'GEO')).toEqual([]);
  });

  it('riskli malda stok hedefini 90 güne çıkarır; parası yetmiyorsa çıkarmaz', () => {
    expect(target(world(5))).toBe(90);
    expect(target(world(15))).toBe(45);
    expect(target(world(5, {}, 1e6))).toBe(45);
  });

  it('risk geçince hedef başlangıca döner; arada kalan ilişkide ve kesintide beklenir', () => {
    expect(target(world(25, { target: 90 }))).toBe(45);
    expect(target(world(15, { target: 90 }))).toBe(90);
    expect(target(world(5, { target: 90, shares: { RUS: 0.25, IRQ: 0.25, DEU: 0.25, TUR: 0.25 } }))).toBe(45);
    expect(target(world(25, { target: 90, blocked: ['IRQ'], cut: 0.25 }))).toBe(90);
  });

  it('hazinesi bedelin üç katını aşınca yerli üretime başlar', () => {
    const cost = domesticCost(world(5), 'GEO');
    expect(runAi(world(5, {}, 3.2 * cost), 'GEO').trade!.programs).toMatchObject({ GEO: { good: 'energy' } });
    expect(runAi(world(5, {}, 2.8 * cost), 'GEO').trade!.programs).toBeUndefined();
    expect(runAi(world(15), 'GEO').trade!.programs).toBeUndefined();
    expect(runAi(world(5, { self: 0.6 }), 'GEO').trade!.programs).toBeUndefined(); // ondan gelen ihtiyaç %26: temkin eşiğinin altında
  });

  it('ticaret anlaşmasını önce o malın öteki satıcısıyla arar', () => {
    const signed = (energy: object = {}) => {
      const s = runAi(at(at(world(5, energy), 'GEO', 'DEU', 35), 'GEO', 'IRQ', 25), 'GEO');
      return ['DEU', 'IRQ'].filter((id) => hasTreaty(s, 'GEO', id, 'trade'));
    };
    expect(signed({ shares: { RUS: 0.39, IRQ: 0.31, DEU: 0.3 } })).toEqual(['DEU']);
    expect(signed()).toEqual(['IRQ']);
  });

  it('oyuncunun stokuna ve hazinesine dokunmaz', () => {
    const s = at(setSupply(base, 'TUR', { energy: { self: 0.3, shares: { RUS: 0.65, IRQ: 0.35 } } }), 'TUR', 'RUS', 5);
    expect(runAi(s, 'TUR')).toBe(s);
  });
});
