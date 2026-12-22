import { describe, expect, it } from 'vitest';
import { advanceDays } from '../../../src/sim/game';
import { cutCause, needCut, setStockTarget, shortage, stepTrade, substitution, unsettledCountries } from '../../../src/sim/trade/flow';
import { GOOD_IDS, GOODS } from '../../../src/sim/trade/goods';
import { importValue } from '../../../src/sim/trade/network';
import type { GameState } from '../../../src/sim/types';
import { restrict, sanction, setSupply, tradeWorld, war } from './world';

const energy = (s: GameState) => s.trade!.supply.TUR.energy;
const days = (s: GameState, n: number): GameState => {
  for (let i = 0; i < n; i++) s = stepTrade({ ...s, day: s.day + 1 });
  return s;
};
const world = tradeWorld();

describe('kesinti', () => {
  it.each([
    ['alıcının yaptırımı', sanction(world, 'TUR', 'IRQ'), 'sanction'],
    ['satıcının yaptırımı', sanction(world, 'IRQ', 'TUR'), 'sanction'],
    ['savaş', war(world, 'TUR', 'IRQ'), 'war'],
    ['ihracat kısıtlaması', restrict(world, 'IRQ', 'TUR', 'energy'), 'restriction'],
  ] as const)('%s akışı keser', (_label, state, cause) => {
    const s = days(state, 1);
    expect(cutCause(s, 'IRQ', 'TUR', 'energy')).toBe(cause);
    expect(energy(s)).toMatchObject({ blocked: ['IRQ'], cut: 0.5 });
    expect(needCut(s, 'TUR', 'energy')).toBeCloseTo(0.36);
    expect(energy(s).stock).toBeCloseTo(44.625, 1);
    expect(shortage(s, 'TUR', 'energy')).toBe(0);
  });

  it('savaş nedeni yaptırımın, yaptırım kısıtlamanın önündedir', () => {
    const s = restrict(sanction(world, 'TUR', 'IRQ'), 'IRQ', 'TUR', 'energy');
    expect(cutCause(s, 'IRQ', 'TUR', 'energy')).toBe('sanction');
    expect(cutCause(war(s, 'TUR', 'IRQ'), 'IRQ', 'TUR', 'energy')).toBe('war');
  });

  it('kısıtlama yalnız o malı ve o yönü keser', () => {
    const s = restrict(world, 'IRQ', 'TUR', 'energy');
    expect(cutCause(s, 'IRQ', 'TUR', 'food')).toBeNull();
    expect(cutCause(s, 'TUR', 'IRQ', 'energy')).toBeNull();
    expect(cutCause(s, 'RUS', 'TUR', 'energy')).toBeNull();
  });

  it('tedarikçiye giden tek yol savaşla kapanırsa akış kesilir, savaş bitince açılır', () => {
    // Kazakistan kıyısızdır ve bu dünyada tek komşusu Rusya'dır: ihracatı Rusya'nın limanından çıkar
    let s: GameState = { ...world, countries: { ...world.countries, KAZ: { ...world.countries.RUS, id: 'KAZ' } }, neighbors: { ...world.neighbors, KAZ: ['RUS'], RUS: ['GEO', 'KAZ'] } };
    s = setSupply(s, 'TUR', { energy: { shares: { KAZ: 1 } } });
    expect(energy(days(s, 1)).cut).toBe(0);
    const closed = days(war(s, 'KAZ', 'RUS'), 1);
    expect(cutCause(closed, 'KAZ', 'TUR', 'energy')).toBe('route');
    expect(energy(closed)).toMatchObject({ blocked: ['KAZ'], cut: 1 });
    expect(energy(days({ ...closed, wars: {} }, 1)).cut).toBe(0);
  });
});

describe('telafi', () => {
  it('180 günde %25\'ten %80\'e çıkar', () => {
    const s = days(sanction(world, 'TUR', 'IRQ'), 1);
    expect(substitution(energy(s))).toBeCloseTo(0.25, 1);
    const later = days(s, 179);
    expect(energy(later).adapt).toBe(1);
    expect(substitution(energy(later))).toBeCloseTo(0.8);
  });

  it('kesinti büyürse telafi oranla geriler', () => {
    const s = setSupply(world, 'TUR', { energy: { shares: { IRQ: 0.2, RUS: 0.6, DEU: 0.2 }, blocked: ['IRQ'], cut: 0.2, adapt: 0.6 } });
    const next = days(sanction(sanction(s, 'TUR', 'IRQ'), 'TUR', 'DEU'), 1);
    expect(energy(next).cut).toBeCloseTo(0.4);
    expect(energy(next).adapt).toBeCloseTo(0.3 + 1 / 180);
  });

  it('kesinti bitince sıfırlanır; kesik pay eriyip bitince kesinti de biter', () => {
    const s = days(sanction(world, 'TUR', 'IRQ'), 60);
    expect(energy(days({ ...s, sanctions: {} }, 1))).toMatchObject({ cut: 0, adapt: 0, blocked: [] });
    const melted = days(s, 900);
    expect(energy(melted).shares.IRQ).toBeUndefined();
    expect(energy(melted)).toMatchObject({ cut: 0, adapt: 0, blocked: [] });
  });
});

describe('stok ve kıtlık', () => {
  it('stok varken kıtlık yoktur; bitince ihtiyacın telafi edilemeyen payı kadardır', () => {
    const s = days(sanction(setSupply(world, 'TUR', { energy: { stock: 0 } }), 'TUR', 'IRQ'), 1);
    expect(energy(s).stock).toBe(0);
    expect(shortage(s, 'TUR', 'energy')).toBeCloseTo(0.72 * 0.5 * (1 - substitution(energy(s))));
    const after = days({ ...s, sanctions: {} }, 1);
    expect(shortage(after, 'TUR', 'energy')).toBe(0);
    expect(energy(after).stock).toBeCloseTo(0.25);
    expect(energy(days(after, 400)).stock).toBe(45);
  });

  it('bütün tedarikçiler kesikse telafi yoktur, stok 45 günde biter, değerler sınır içinde kalır', () => {
    let s = sanction(sanction(world, 'TUR', 'IRQ'), 'TUR', 'RUS');
    for (let i = 0; i < 300; i++) {
      s = days(s, 1);
      if (i === 44) {
        expect(energy(s).stock).toBe(0);
        expect(shortage(s, 'TUR', 'energy')).toBeCloseTo(0.72);
      }
      const g = energy(s);
      for (const v of [g.cut, g.adapt, substitution(g), needCut(s, 'TUR', 'energy'), shortage(s, 'TUR', 'energy'), ...Object.values(g.shares)]) {
        expect(Number.isFinite(v) && v >= 0 && v <= 1).toBe(true);
      }
      expect(g.stock).toBeGreaterThanOrEqual(0);
    }
    expect(substitution(energy(s))).toBe(0);
  });

  it('tedarikçisi olmayan malda ve ağı olmayan oyunda kesinti işlemez', () => {
    const s = days(sanction(setSupply(world, 'TUR', { chips: { shares: {} } }), 'TUR', 'IRQ'), 60);
    expect(needCut(s, 'TUR', 'chips')).toBe(0);
    expect(shortage(s, 'TUR', 'chips')).toBe(0);
    const { trade: _t, ...old } = world;
    expect(stepTrade(old)).toBe(old);
    expect(needCut(old, 'TUR', 'energy')).toBe(0);
  });

  it('yükseltilen stok hedefi hazineden ödenerek günde bir gün dolar', () => {
    const s = setStockTarget(world, 'TUR', 'energy', 90);
    const next = days(s, 1);
    const daily = importValue(s, 'TUR', 'energy') / 365;
    expect(energy(next).stock).toBe(46);
    expect(s.countries.TUR.treasury - next.countries.TUR.treasury).toBeCloseTo(daily, 0);
    const full = days(s, 60);
    expect(energy(full).stock).toBe(90);
    // dolduktan sonra yalnız tutma bedeli ödenir: fazla stok değerinin yılda %2'si
    const held = days(full, 1);
    expect(full.countries.TUR.treasury - held.countries.TUR.treasury).toBeCloseTo((0.02 * 45 * daily) / 365, 0);
  });

  it('hedef 0–180 arasına kırpılır; düşünce fazla stok satılmaz', () => {
    expect(energy(setStockTarget(world, 'TUR', 'energy', 200)).target).toBe(180);
    expect(energy(setStockTarget(world, 'TUR', 'energy', -5)).target).toBe(0);
    expect(energy(setStockTarget(world, 'TUR', 'energy', 60.4)).target).toBe(60);
    expect(energy(days(setStockTarget(world, 'TUR', 'energy', 10), 5)).stock).toBe(45);
  });

  it('hedefin üstünde kalan stok bedelsizdir ve kullanıldıkça azalır; başlangıç düzeyinin altına inmez', () => {
    const over = setSupply(world, 'TUR', { energy: { stock: 100, target: 45 } });
    const next = days(over, 10);
    expect(energy(next).stock).toBe(90);
    expect(next.countries).toBe(over.countries); // bedel yok
    expect(energy(days(over, 80)).stock).toBe(45);
    // hedef de başlangıcın üstündeyse yalnız hedefe kadarki bölümün tutma bedeli ödenir
    const held = days(setSupply(world, 'TUR', { energy: { stock: 100, target: 60 } }), 1);
    const daily = importValue(world, 'TUR', 'energy') / 365;
    expect(world.countries.TUR.treasury - held.countries.TUR.treasury).toBeCloseTo((0.02 * 15 * daily) / 365, 0);
    // kesintide fazla stok boşa gitmez
    const cut = days(sanction(over, 'TUR', 'IRQ'), 1);
    expect(energy(cut).stock).toBeCloseTo(100 - 0.5 * 0.75, 1);
  });

  it('küçük kesinti stok doldurmayı durdurmaz; ithalatın %10u kesilince dolum durur', () => {
    const mix = (IRQ: number) => setSupply(world, 'TUR', { energy: { shares: { IRQ, RUS: 1 - IRQ } } });
    const after = (IRQ: number, n: number) => energy(days(setStockTarget(sanction(mix(IRQ), 'TUR', 'IRQ'), 'TUR', 'energy', 90), n)).stock;
    expect(after(0.01, 10)).toBeGreaterThan(53);
    expect(after(0.01, 80)).toBe(90);
    expect(after(0.05, 10)).toBeGreaterThan(49);
    expect(after(0.1, 10)).toBeLessThan(45);
    // hedefe dokunmayanda küçük kesinti stoku eritmez, eksik stok da dolar
    const calm = sanction(mix(0.01), 'TUR', 'IRQ');
    expect(energy(days(calm, 30)).stock).toBe(45);
    expect(energy(days(setSupply(calm, 'TUR', { energy: { stock: 20 } }), 10)).stock).toBeGreaterThan(22);
    // stok biterken damla damla dolum eksikliği gizlemez
    const dry = days(setSupply(sanction(mix(0.095), 'TUR', 'IRQ'), 'TUR', { energy: { stock: 0 } }), 1);
    expect(shortage(dry, 'TUR', 'energy')).toBeGreaterThan(0);
  });

  it('hazine yetmezse doldurma durur, borç yazılmaz', () => {
    const poor = { ...world, countries: { ...world.countries, TUR: { ...world.countries.TUR, treasury: 0 } } };
    const next = days(setStockTarget(poor, 'TUR', 'energy', 90), 10);
    expect(energy(next).stock).toBe(45);
    expect(next.countries.TUR).toMatchObject({ treasury: 0, debt: world.countries.TUR.debt });
  });
});

describe('satıcının kaybı', () => {
  it('kesilen ihracat payı satıcıya kayıp olarak yazılır, bitince silinir', () => {
    const flow = importValue(world, 'TUR', 'energy') * 0.5;
    const s: GameState = { ...world, day: 1, trade: { ...world.trade!, exports: { ...world.trade!.exports, energy: { ...world.trade!.exports.energy, IRQ: flow / 0.4 } } } };
    const next = days(sanction(s, 'TUR', 'IRQ'), 1);
    expect(next.trade!.losses.IRQ.energy!.lost).toBeCloseTo(0.4);
    expect(next.trade!.losses.IRQ.energy!.adapt).toBeCloseTo(1 / 180);
    expect(next.trade!.losses.RUS).toBeUndefined();
    expect(days({ ...next, sanctions: {} }, 1).trade!.losses).toEqual({});
  });
});

describe('günlük adım', () => {
  it('barışta hiçbir şey değişmez, etkilenmeyen ülkenin kaydı aynı nesne kalır', () => {
    const s = days(world, 60);
    expect(energy(s)).toMatchObject({ stock: 45, cut: 0, adapt: 0, blocked: [] });
    expect(s.countries).toBe(world.countries);
    const cut = days(sanction(world, 'TUR', 'IRQ'), 1);
    expect(cut.trade!.supply.GEO).toBe(world.trade!.supply.GEO);
  });

  it('oyuncunun payları her ay, yapay zekâ ülkelerinki yılda iki kez yenilenir', () => {
    // hedeften uzak bir başlangıç: her yenileme görünür bir değişiklik yapar
    let s = setSupply(setSupply(world, 'TUR', { industry: { shares: { RUS: 1 } } }), 'GEO', { industry: { shares: { RUS: 1 } } });
    const count = { TUR: 0, GEO: 0 };
    for (let i = 0; i < 180; i++) {
      const next = days(s, 1);
      for (const id of ['TUR', 'GEO'] as const) if (next.trade!.supply[id].industry !== s.trade!.supply[id].industry) count[id]++;
      s = next;
    }
    expect(count).toEqual({ TUR: 6, GEO: 1 });
  });

  it('oyun günü ticaret adımını da işler ve aynı durumdan hep aynı sonuç çıkar', () => {
    const s = sanction(world, 'TUR', 'IRQ');
    const [a, b] = [advanceDays(s, 100), advanceDays(s, 100)];
    expect(energy(a).cut).toBeGreaterThan(0);
    expect(energy(a).stock).toBeLessThan(45);
    expect(a.trade).toEqual(b.trade);
    for (const good of GOOD_IDS) expect(a.trade!.supply.TUR[good].target).toBe(GOODS[good].startStock);
  });
});

describe('hedefinde bekleyen yapay zekâ ülkesi', () => {
  const full = setSupply({ ...world, countries: { ...world.countries, DEU: { ...world.countries.DEU, treasury: 1e12 } } }, 'DEU', { energy: { self: 0.3, shares: { RUS: 1 }, stock: 90, target: 90 } });

  it('her gün işlenmez, tutma bedelini yenileme gününde toplu öder', () => {
    expect(unsettledCountries(full.trade!.supply).has('DEU')).toBe(false);
    const s = days(full, 180);
    expect(s.trade!.supply.DEU.energy.stock).toBe(90);
    const paid = 1e12 - s.countries.DEU.treasury;
    expect(paid).toBeCloseTo((0.02 * 45 * (importValue(full, 'DEU', 'energy') / 365) * 180) / 365, -3);
  });

  it('dolarken her gün işlenir, dolunca durulur', () => {
    const filling = setSupply(full, 'DEU', { energy: { stock: 80 } });
    expect(unsettledCountries(filling.trade!.supply).has('DEU')).toBe(true);
    const s = days(filling, 12);
    expect(s.trade!.supply.DEU.energy.stock).toBe(90);
    expect(unsettledCountries(s.trade!.supply).has('DEU')).toBe(false);
  });
});
