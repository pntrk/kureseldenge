import { describe, expect, it } from 'vitest';
import { cutCause, cutNote } from '../../../src/sim/trade/cuts';
import { detourNeed, tradeGrowth, tradeHit } from '../../../src/sim/trade/effects';
import { needCut, stepTrade, substitution } from '../../../src/sim/trade/flow';
import { GOOD_IDS } from '../../../src/sim/trade/goods';
import { needFrom, refreshShares, targetShares } from '../../../src/sim/trade/network';
import { supplyRows } from '../../../src/sim/trade/view';
import type { GameState } from '../../../src/sim/types';
import { realWorld } from '../../realWorld';
import { annex } from '../../../src/sim/military/combat';
import { close, restrict, sanction, seal, setSupply, war } from './world';

const g = realWorld();
const day = (s: GameState): GameState => stepTrade({ ...s, day: s.day + 1 });
const open = (s: GameState): GameState => ({ ...s, trade: { ...s.trade!, closures: {}, blockades: {} } });

describe('kapalı geçitte akış', () => {
  it('yolu yalnız geçitten geçen satıcı kesilir; nedeni geçidin adıdır, çip kesilmez', () => {
    const s = day(close(g, 'hormuz', 'IRN'));
    const energy = s.trade!.supply.JPN.energy;
    expect(energy.shares.QAT).toBeGreaterThan(0);
    expect(energy.blocked).toContain('QAT');
    expect(energy.blocked).not.toContain('AUS');
    expect(cutCause(s, 'QAT', 'JPN', 'energy')).toBe('strait');
    expect(cutNote(s, 'QAT', 'JPN', 'energy')).toBe('Hürmüz kapalı');
    expect(cutCause(s, 'QAT', 'JPN', 'chips')).toBeNull();
    expect(s.trade!.supply.QAT.chips.cut).toBe(0);
    expect(s.trade!.supply.QAT.food.cut).toBeGreaterThan(0.5);
    expect(day(open(s)).trade!.supply.JPN.energy.cut).toBe(0);
  });

  it('abluka alımı da satışı da keser; nedeni ablukadır', () => {
    const s = day(seal(g, 'USA', 'AUS'));
    expect(s.trade!.supply.AUS.industry.cut).toBeGreaterThan(0.9);
    expect(cutCause(s, 'AUS', 'JPN', 'energy')).toBe('blockade');
    expect(cutNote(s, 'AUS', 'JPN', 'energy')).toBe('abluka');
    expect(s.trade!.supply.JPN.energy.blocked).toContain('AUS');
    expect(s.trade!.losses.AUS.energy!.lost).toBeGreaterThan(0.9);
  });

  it('savaş, yaptırım ve kısıtlama nedeni geçitten önce gelir', () => {
    const s = war(close(g, 'hormuz', 'IRN'), 'JPN', 'QAT');
    expect(cutCause(s, 'QAT', 'JPN', 'energy')).toBe('war');
    expect(cutNote(s, 'QAT', 'JPN', 'energy')).toBe('savaş');
    expect(cutNote(g, 'QAT', 'JPN', 'energy')).toBeNull();
  });

  it('günlük adımın dizini, her çifti tek tek sormakla aynı sonucu verir', () => {
    let s: GameState = close(close(g, 'hormuz', 'IRN'), 'bosphorus', 'TUR');
    s = close(close(s, 'suez', 'EGY', { DEU: 'war', IND: 'peace' }), 'malacca', 'SGP', { CHN: 'war' });
    s = seal(seal(seal(s, 'USA', 'ROU'), 'USA', 'KEN'), 'CHN', 'JPN');
    s = day(war(war(war(s, 'TUR', 'GEO'), 'HUN', 'HRV'), 'RUS', 'KAZ'));
    const wrong: string[] = [];
    let cuts = 0;
    for (const buyer in s.countries) {
      for (const good of GOOD_IDS) {
        const { self, shares, blocked } = s.trade!.supply[buyer][good];
        if (self >= 1) continue;
        for (const seller in shares) {
          const slow = cutCause(s, seller, buyer, good) !== null;
          if (slow) cuts++;
          if (slow !== blocked.includes(seller)) wrong.push(`${seller}>${buyer}:${good}`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(cuts).toBeGreaterThan(300);
  });
});

describe('uzayan yol', () => {
  const suez = day(close({ ...g, playerId: 'YEM' }, 'suez', 'EGY'));

  it('arz kesilmez; yolu uzayan ihtiyaç kadar taşıma bedeli yazılır', () => {
    const newCuts = Object.keys(suez.countries).filter((id) => GOOD_IDS.some((good) => needCut(suez, id, good) > needCut(g, id, good)));
    expect(newCuts).toEqual([]);
    const need = detourNeed(suez, 'YEM');
    expect(need).toBeGreaterThan(0.4);
    expect(tradeHit(suez, 'YEM')).toBe(true);
    expect(tradeGrowth(suez, 'YEM')).toEqual([{ label: 'Uzayan yol: Süveyş kapalı', amount: -0.005 * need }]);
  });

  it('geçit açılınca bedel ertesi gün biter', () => {
    const after = day(open(suez));
    expect(after.trade).not.toHaveProperty('detours');
    expect(detourNeed(after, 'YEM')).toBe(0);
    expect(tradeHit(after, 'YEM')).toBe(false);
  });

  it('yolu hiç kalmayan ya da başka nedenle kesik pay uzayan yola sayılmaz', () => {
    const s = day(close(g, 'hormuz', 'IRN'));
    expect(detourNeed(s, 'QAT')).toBe(0);
    const cutToo = day(close(war({ ...g, playerId: 'YEM' }, 'YEM', 'FRA'), 'suez', 'EGY'));
    const french = GOOD_IDS.reduce((sum, good) => sum + (good === 'chips' ? 0 : needFrom(cutToo, 'YEM', 'FRA', good)), 0);
    expect(french).toBeGreaterThan(0);
    expect(detourNeed(cutToo, 'YEM')).toBeCloseTo(detourNeed(suez, 'YEM') - french, 6);
  });

  it('paylar kapalı geçidin satıcısını bırakır, dolaşan satıcıyı uzaklığıyla tartar', () => {
    const shut = close(g, 'hormuz', 'IRN');
    expect(targetShares(shut, 'JPN', 'energy').QAT).toBeUndefined();
    expect(targetShares(shut, 'JPN', 'energy').AUS).toBeGreaterThan(targetShares(g, 'JPN', 'energy').AUS);
    expect(targetShares(shut, 'QAT', 'chips')).toEqual(targetShares(g, 'QAT', 'chips'));
    const slow = close(g, 'suez', 'EGY');
    expect(targetShares(slow, 'DEU', 'energy').SAU ?? 0).toBeLessThan(targetShares(g, 'DEU', 'energy').SAU);
    const supply = shut.trade!.supply.JPN.energy;
    expect(refreshShares(shut, 'JPN', 'energy', { ...supply, blocked: ['QAT'], adapt: 1 }).shares.QAT).toBeLessThan(supply.shares.QAT);
  });

  it('tedarikçi satırı kapalı geçidi ve uzayan yolu yazar', () => {
    const hormuz = day(close({ ...g, playerId: 'JPN' }, 'hormuz', 'IRN'));
    const saudi = supplyRows(hormuz, 'JPN').find((r) => r.good === 'energy')!.suppliers.find((s) => s.id === 'QAT')!;
    expect(saudi).toMatchObject({ route: 'Hürmüz, Malakka', status: 'cut', note: 'Hürmüz kapalı' });
    const longer = supplyRows(suez, 'YEM').flatMap((r) => r.suppliers).filter((s) => s.route.includes('uzayan yol'));
    expect(longer.length).toBeGreaterThan(0);
    expect(longer.every((s) => s.status !== 'cut')).toBe(true);
  });
});

it('elde hiç açık satıcı kalmayınca değerler sınırda kalır', () => {
  let s = seal(setSupply(g, 'JPN', { energy: { stock: 1 }, food: { stock: 1 }, industry: { stock: 1 } }), 'USA', 'JPN');
  for (let i = 0; i < 5; i++) s = day(s);
  const { energy } = s.trade!.supply.JPN;
  expect(energy.cut).toBe(1);
  expect(substitution(energy)).toBe(0);
  expect(energy.stock).toBe(0);
});

it('kayıttan yüklenen oyun süren oyunla her gün aynı sonucu verir: saklanan dizinler sonucu değiştirmez', () => {
  const lift = (s: GameState): GameState => ({ ...s, wars: {}, sanctions: {} });
  const events: Record<number, (s: GameState) => GameState> = {
    2: (s) => war(s, 'RUS', 'KAZ'), // Kazakistan üzerinden geçen yollar da kapanır
    4: (s) => close(s, 'hormuz', 'IRN'),
    6: (s) => sanction(s, 'USA', 'DEU'),
    7: (s) => sanction(s, 'USA', 'CHN'), // yaptırım listesi büyür
    8: (s) => seal(s, 'USA', 'JPN'),
    10: (s) => annex(s, 'RUS', 'KAZ'),
    12: (s) => restrict(s, 'AUS', 'IND', 'energy'),
    14: (s) => war(s, 'DEU', 'AUT'),
    16: open,
    18: lift,
    20: (s) => close(s, 'bosphorus', 'TUR', { RUS: 'peace' }),
  };
  const days: { before: GameState; after: GameState }[] = [];
  let s = g;
  for (let n = 1; n <= 40; n++) {
    const before = { ...(events[n]?.(s) ?? s), day: s.day + 1 };
    s = stepTrade(before);
    days.push({ before, after: s });
  }
  // Süren oyun kesintisiz işledikten sonra: araya giren başka adım onun sakladıklarını silerdi
  for (const { before, after } of days) expect(stepTrade(JSON.parse(JSON.stringify(before)) as GameState).trade, `${after.day}. gün`).toEqual(after.trade);
  expect(days[5].after.trade!.supply.USA.industry.blocked).toEqual(['DEU']);
  expect(days[6].after.trade!.supply.USA.industry.blocked).toEqual(['CHN', 'DEU']);
  const cuts = days.map(({ after }) => Object.values(after.trade!.supply).filter((goods) => GOOD_IDS.some((good) => goods[good].cut > 0)).length);
  expect(new Set(cuts).size).toBeGreaterThan(6); // olaylar gerçekten akışı değiştirdi
});
