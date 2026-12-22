import { describe, expect, it } from 'vitest';
import { tick } from '../../../src/sim/game';
import { noteTradeAlerts } from '../../../src/sim/trade/alerts';
import { setStockTarget, stepTrade } from '../../../src/sim/trade/flow';
import { importValue } from '../../../src/sim/trade/network';
import type { GameState } from '../../../src/sim/types';
import { realWorld } from '../../realWorld';
import { close, restrict, sanction, seal, setSupply, tradeWorld, war } from './world';

const step = (s: GameState, day = s.day + 1): GameState => {
  const before = { ...s, day };
  return noteTradeAlerts(before, stepTrade(before));
};
const texts = (s: GameState) => s.log.map((l) => l.text);

/** Yalnız enerjide dışa bağımlı Türkiye. */
const energyOnly = (energy = {}) => tradeWorld({ ...(Object.keys(energy).length > 0 ? { energy } : {}), food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } });

describe('tedarik uyarıları', () => {
  it('ihtiyacın %5inden fazlası yeni kesilince günlük ve uyarı yazılır, ertesi gün yinelenmez', () => {
    const s = step(war(energyOnly(), 'TUR', 'RUS'));
    expect(s.trade!.alerts).toEqual({ 'cut:energy:RUS': { day: 1, shown: 1 } });
    expect(texts(s).at(-1)).toMatch(/^Enerji kesintisi: RUS ile savaş yüzünden ihtiyacının %36 kadarı kesildi\. Stok yaklaşık \d+ gün yeter\.$/);
    const next = step(s);
    expect(next.trade!.alerts).toEqual(s.trade!.alerts);
    expect(texts(next)).toEqual(texts(s));
  });

  it('nedenler metinde ayrılır', () => {
    expect(texts(step(sanction(energyOnly(), 'IRQ', 'TUR'))).at(-1)).toContain('IRQ ile aradaki yaptırım yüzünden');
    expect(texts(step(restrict(energyOnly(), 'IRQ', 'TUR', 'energy'))).at(-1)).toContain('IRQ satışını kısıtladığı için');
    const world = { ...realWorld('JPN'), day: 0 };
    const text = (s: GameState) => texts(step(s)).find((t) => t.startsWith('Enerji kesintisi'));
    expect(text(close(world, 'hormuz', 'IRN'))).toContain('Hürmüz kapandığı için');
    expect(text(seal(world, 'USA', 'JPN'))).toContain('abluka yüzünden');
  });

  it('%5 ve altı kesinti ile başka ülkenin kesintisi uyarmaz', () => {
    const small = energyOnly({ self: 0.28, shares: { IRQ: 0.06, RUS: 0.94 } }); // 0,72 × 0,06 = %4,3
    expect(step(sanction(small, 'TUR', 'IRQ')).trade!.alerts).toEqual({});
    const other = setSupply(energyOnly(), 'GEO', { energy: { self: 0, shares: { RUS: 1 } } });
    expect(step(sanction(other, 'GEO', 'RUS')).trade!.alerts).toEqual({});
  });

  it('aynı neden 90 gün içinde yalnız gününü yeniler, sonra yeniden pencere günü yazar', () => {
    const at = (s: GameState, day: number) => step(war(step({ ...s, wars: {} }, day - 1), 'TUR', 'RUS'), day);
    const first = step(war(energyOnly(), 'TUR', 'RUS'));
    expect(at(first, 61).trade!.alerts['cut:energy:RUS']).toEqual({ day: 61, shown: 1 });
    expect(at(first, 91).trade!.alerts['cut:energy:RUS']).toEqual({ day: 91, shown: 1 });
    expect(at(first, 92).trade!.alerts['cut:energy:RUS']).toEqual({ day: 92, shown: 92 });
  });

  it('adım adım büyüyen kesinti, toplamı %5i aşınca bir kez uyarır', () => {
    const three = { self: 0, shares: { IRQ: 0.04, DEU: 0.03, RUS: 0.93 } };
    const one = step(sanction(energyOnly(three), 'TUR', 'IRQ'));
    expect(one.trade!.alerts).toEqual({});
    const two = step(sanction(one, 'TUR', 'DEU'));
    expect(two.trade!.alerts).toEqual({ 'cut:energy:DEU': { day: 2, shown: 2 } });
    expect(texts(two).at(-1)).toContain('DEU ile aradaki yaptırım yüzünden ihtiyacının %3 kadarı kesildi; toplam kesinti %7.');
    expect(step(two).trade!.alerts).toEqual(two.trade!.alerts);
  });

  it('stok bedeli hazine değişiminin nedenleri arasında yazar', () => {
    const s = setStockTarget(energyOnly(), 'TUR', 'energy', 180);
    const next = tick(s);
    const change = next.lastChanges.find((c) => c.stat === 'treasury')!;
    const cost = change.reasons.find((r) => r.label === 'Stok doldurma ve tutma')!;
    expect(cost.amount).toBeCloseTo(-importValue(s, 'TUR', 'energy') / 365, 0);
    expect(change.delta).toBeCloseTo(next.countries.TUR.treasury - s.countries.TUR.treasury, 0);
    expect(tick(energyOnly()).lastChanges.flatMap((c) => c.reasons).some((r) => r.label === cost.label)).toBe(false);
  });

  it('stok bitince ayrı uyarı ve etkisi yazılır', () => {
    let s = step(war(energyOnly(), 'TUR', 'RUS'));
    s = step(setSupply(s, 'TUR', { energy: { stock: 0.1 } }));
    expect(s.trade!.alerts['stock:energy']).toEqual({ day: 2, shown: 2 });
    expect(texts(s).at(-1)).toMatch(/^Enerji stoğu tükendi: ihtiyacının %27 kadarı karşılanamıyor; büyüme yılda −%2,9/);
    expect(texts(step(s))).toEqual(texts(s));
  });

  it('günlük adım uyarıyı kendisi yazar', () => {
    expect(tick(war(energyOnly(), 'TUR', 'RUS')).trade!.alerts).toHaveProperty(['cut:energy:RUS']);
  });
});
