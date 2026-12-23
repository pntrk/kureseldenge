import { describe, expect, it } from 'vitest';
import { SANCTION_LOSS_LABEL } from '../../../src/sim/diplomacy/effects';
import { stepEconomy } from '../../../src/sim/economy';
import { tick } from '../../../src/sim/game';
import { fuelSupplyFactor } from '../../../src/sim/military/strategy';
import { stepPrograms } from '../../../src/sim/military/programs';
import { supportTarget } from '../../../src/sim/politics';
import { stepResearch } from '../../../src/sim/tech/engine';
import { stepMaterials } from '../../../src/sim/military/materials';
import { chipSpeed, foodSupportDrag, importUnemployment, tradeGrowth, tradeStability } from '../../../src/sim/trade/effects';
import type { DefenseProgram, GameState, GoodId, Reason } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';
import { sanction, setSupply, tradeWorld } from './world';

const named = (s: GameState): GameState => ({ ...s, countries: { ...s.countries, IRQ: { ...s.countries.IRQ, name: 'Irak' } } });
/** Türkiye'nin bir malı Irak'tan yarı yarıya kesik; `stock` 0 ise eksiklik = bağımlılık × 0,375. */
const cutWorld = (good: GoodId, self: number, stock: number): GameState =>
  sanction(named(setSupply(tradeWorld(), 'TUR', { [good]: { self, shares: { IRQ: 0.5, RUS: 0.5 }, blocked: ['IRQ'], cut: 0.5, adapt: 0, stock } })), 'TUR', 'IRQ');
const total = (reasons: Reason[]) => reasons.reduce((s, r) => s + r.amount, 0);

describe('kesintinin etkileri', () => {
  it('stok varken yalnız yeniden yönlendirme bedeli ödenir; neden satıcıyı ve sebebi söyler', () => {
    const reasons = tradeGrowth(cutWorld('energy', 0.28, 40), 'TUR');
    expect(reasons).toHaveLength(1);
    expect(reasons[0].label).toBe('Enerji kesintisi: Irak, yaptırım');
    expect(reasons[0].amount).toBeCloseTo(-0.0018, 6);
  });

  it('stok bitince enerji eksiği büyümeyi, sanayi eksiği büyümeyi ve işsizliği vurur', () => {
    const s = cutWorld('energy', 0.28, 0); // eksik: 0,72 × 0,5 × 0,75 = 0,27
    expect(total(tradeGrowth(s, 'TUR'))).toBeCloseTo(-0.0288, 6);
    const i = cutWorld('industry', 0.2, 0); // eksik: 0,8 × 0,375 = 0,3
    expect(total(tradeGrowth(i, 'TUR'))).toBeCloseTo(-(0.04 * 0.3 + 0.005 * 0.4), 6);
    expect(importUnemployment(i, 'TUR')).toBeCloseTo(3, 6);
    expect(importUnemployment(s, 'TUR')).toBe(0);
  });

  it('gıda eksiği istikrarı ve halk desteğini düşürür', () => {
    const s = cutWorld('food', 0.2, 0);
    expect(tradeStability(s, 'TUR')).toEqual([{ label: 'Gıda kesintisi: Irak, yaptırım', amount: expect.closeTo(0.02 * -60 * 0.3, 6) }]);
    expect(foodSupportDrag(s, 'TUR')).toBeCloseTo(-12, 6);
    expect(supportTarget(s, 'TUR')).toBeCloseTo(supportTarget({ ...s, trade: undefined }, 'TUR') - 12, 6);
    expect(tradeStability(cutWorld('energy', 0.28, 0), 'TUR')).toEqual([]);
  });

  it('enerji eksiği cephe yakıtını düşürür, alt sınır korunur', () => {
    const s = cutWorld('energy', 0.28, 0);
    const calm = { ...s, trade: undefined };
    expect(fuelSupplyFactor(calm, 'TUR') - fuelSupplyFactor(s, 'TUR')).toBeCloseTo(0.135, 6);
    const dire = setSupply(s, 'TUR', { energy: { self: 0, shares: { IRQ: 1 }, cut: 1 } });
    expect(fuelSupplyFactor({ ...dire, energyPrice: 2 }, 'TUR')).toBe(0.45);
  });

  it('ağı olmayan ya da kesintisi olmayan ülkede etki yoktur', () => {
    for (const s of [tradeWorld(), { ...tradeWorld(), trade: undefined }]) {
      expect(tradeGrowth(s, 'TUR')).toEqual([]);
      expect(tradeStability(s, 'TUR')).toEqual([]);
      expect([foodSupportDrag(s, 'TUR'), importUnemployment(s, 'TUR'), chipSpeed(s, 'TUR')]).toEqual([0, 0, 1]);
      expect(stepMaterials(s)).toBe(s);
    }
  });
});

describe('satıcının kaybı ve sınır', () => {
  const seller = (exports: ('oil' | 'agriculture')[], lost = 0.4): GameState => {
    const s = tradeWorld();
    return { ...s, countries: { ...s.countries, IRQ: { ...s.countries.IRQ, exports } }, trade: { ...s.trade!, losses: { IRQ: { energy: { lost, adapt: 0 } } } } };
  };

  it('ana ihracat kalemiyse dört kat acıtır', () => {
    expect(total(tradeGrowth(seller(['oil']), 'IRQ'))).toBeCloseTo(-0.012, 6);
    expect(total(tradeGrowth(seller(['agriculture']), 'IRQ'))).toBeCloseTo(-0.003, 6);
  });

  it('yaptırım, kesinti ve satıcı kaybının toplamı yılda en çok %6', () => {
    const s = setSupply(cutWorld('energy', 0, 0), 'TUR', {
      energy: { self: 0, shares: { IRQ: 1 }, cut: 1 },
      industry: { self: 0, shares: { IRQ: 1 }, blocked: ['IRQ'], cut: 1, stock: 0 },
    });
    expect(total(tradeGrowth(s, 'TUR'))).toBeCloseTo(-0.06, 6);
    const capped = tradeGrowth(s, 'TUR', -0.0225);
    expect(total(capped)).toBeCloseTo(-0.0375, 6);
    expect(capped.every((r) => r.amount < 0)).toBe(true);
  });
});

describe('çip eksikliği', () => {
  // eksik: 1 × 1 × 1 (tek satıcı kesik) × 0,5 bağımlılık
  const s = setSupply(cutWorld('chips', 0.5, 0), 'TUR', { chips: { shares: { IRQ: 1 }, cut: 1 } });

  it('hızı eksikliğin 0,6 katı kadar düşürür', () => {
    expect(chipSpeed(s, 'TUR')).toBeCloseTo(0.7);
  });

  it('araştırma yavaşlar', () => {
    const research = [{ techId: 'infra_logistics' as never, progress: 0, cost: 1000 }];
    const g = { ...s, countries: { ...s.countries, TUR: { ...s.countries.TUR, research } } };
    const progress = (x: GameState) => stepResearch(x).countries.TUR.research[0].progress;
    expect(progress(g) / progress({ ...g, trade: undefined })).toBeCloseTo(0.7);
  });

  it('3. ve 4. nesil programlar yavaşlar ve o gün daha az harcar, 2. nesil etkilenmez', () => {
    const program = (generation: 2 | 3): DefenseProgram => ({ id: `p${generation}`, kind: 'new', branch: 'armor', generation, trait: 'armored', name: 'X', progress: 0, totalDays: 100, dailyCost: 1e6, totalCost: 1e8 });
    const run = (generation: 2 | 3) => {
      const g = { ...s, countries: { ...s.countries, TUR: { ...s.countries.TUR, programs: [program(generation)] } } };
      const next = stepPrograms(g).countries.TUR;
      return { progress: next.programs[0].progress, spent: g.countries.TUR.treasury - next.treasury };
    };
    expect(run(3).progress).toBeCloseTo(0.7);
    expect(run(3).spent).toBeCloseTo(0.7e6, 0);
    expect(run(2)).toEqual({ progress: 1, spent: 1e6 });
  });

  it('3. nesil yerli siparişin teslimi 10 günde 3 gün kayar; piyade, eski nesil ve ithalat kaymaz', () => {
    const order = (unitType: 'infantry' | 'armor', source: 'domestic' | 'import', modelId?: string) => ({ countryId: 'TUR', unitType, modelId, count: 1, arrives: 50, source });
    const custom = (id: string, generation: 1 | 3) => ({ id, name: id, branch: 'armor' as const, generation, origins: ['TUR'], traits: [], requires: null, exportable: true });
    let g: GameState = {
      ...s,
      customModels: { NEW: custom('NEW', 3) as never, OLD: custom('OLD', 1) as never },
      recruitment: [order('armor', 'domestic', 'NEW'), order('armor', 'domestic', 'OLD'), order('infantry', 'domestic'), order('armor', 'import', 'NEW')],
    };
    for (let i = 0; i < 10; i++) g = stepMaterials(g);
    expect(g.recruitment.map((r) => Math.round(r.arrives * 100) / 100)).toEqual([53, 50, 50, 50]);
  });
});

describe('günlük adım', () => {
  it('oyuncunun dökümünde kesinti nedeni ve sanayi eksiği görünür', () => {
    const next = tick(cutWorld('industry', 0.2, 0));
    const reasons = (stat: string) => next.lastChanges.find((c) => c.stat === stat)!.reasons.map((r) => r.label);
    expect(reasons('gdp')).toContain('Sanayi ürünü kesintisi: Irak, yaptırım');
    expect(reasons('unemployment')).toContain('Sanayi girdisi eksiği');
  });

  it('oyuncu ve yapay zekâ yolu aynı sonucu verir', () => {
    const s = cutWorld('industry', 0.2, 0);
    const me = s.countries.TUR;
    const args = [tradeGrowth(s, 'TUR'), tradeStability(s, 'TUR')] as const;
    const mods = { taxBonus: 0, interestCut: 0, importUnemployment: importUnemployment(s, 'TUR') };
    const [player, ai] = [true, false].map((full) => stepEconomy(me, ...args, full, mods).next);
    expect(player.gdp).toBeCloseTo(ai.gdp, 2);
    expect(player.unemployment).toBeCloseTo(ai.unemployment, 8);
    expect(ai.unemployment).toBeGreaterThan(stepEconomy(makeCountry({ ...me }), [], [], false).next.unemployment);
    // yapay zekâ ülkelerinde etiket kısa tutulur
    expect(tradeGrowth({ ...s, playerId: 'RUS' }, 'TUR')[0].label).toBe('Sanayi ürünü');
  });

  it('yaptırım nedeninin etiketi ticaret toplamında kullanılan sabittir', () => {
    expect(SANCTION_LOSS_LABEL).toBe('Maruz kalınan yaptırımlar');
  });
});
