import { describe, expect, it } from 'vitest';
import { dailyBudget, yearlyBudget } from '../../../src/game/budget';
import { deficitShare } from '../../../src/sim/finance/books';
import { setSpending } from '../../../src/sim/actions';
import { tick } from '../../../src/sim/game';
import { armyGap, armyGrowth, armyJobs, armyShortfall, leanBlock, booksOf, COVER, FUND_CAP, itemCost, retire, retireBlock, setLean, stepArmyBudget } from '../../../src/sim/military/armyBudget';
import { payForArms } from '../../../src/sim/military/fund';
import { armyTooDear, tendArmy } from '../../../src/sim/military/fleetAi';
import { annex } from '../../../src/sim/military/combat';
import { pursueAmbition } from '../../../src/sim/ambition/conduct';
import { modelUnitCost } from '../../../src/sim/military/models';
import { modernize, modernizeCost, readyTarget } from '../../../src/sim/military/upkeep';
import { addToInventory } from '../../../src/sim/military/inventory';
import { orderModel, orderUnits, recruitableCount, unitCost } from '../../../src/sim/military/recruit';
import { declareWar } from '../../../src/sim/military/war';
import type { Country, GameState } from '../../../src/sim/types';
import { realStart } from '../../realStart';

const start = realStart('TUR');
const put = (s: GameState, id: string, over: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...over } } });
const refresh = (s: GameState): GameState => stepArmyBudget({ ...s, day: 30 });
const more = (s: GameState, n: number, id = 'TUR'): GameState => ({ ...s, countries: { ...s.countries, [id]: addToInventory(s.countries[id], 'altay', n) } });
const budget = (c: Country) => c.gdp * c.spending.military;

describe('ordunun yıllık gideri', () => {
  it('başlangıçta her ülkenin ordusu savunma bütçesinin payına sığar', () => {
    for (const id of ['TUR', 'USA', 'EGY', 'DEU', 'UKR']) {
      const b = booksOf(start.countries[id]);
      expect(b.pay + b.upkeep).toBeCloseTo(COVER * budget(start.countries[id]), -4);
      expect(armyGap(start.countries[id]) / budget(start.countries[id])).toBeCloseTo(0, 6);
    }
  });

  it('küçük ordulu zengin ülkede birim gideri sınırlıdır, artan pay ödeneğe gider', () => {
    for (const id of Object.keys(start.countries)) expect(booksOf(start.countries[id]).rate).toBeLessThanOrEqual(10);
    expect(armyGap(start.countries.EST)).toBeLessThanOrEqual(0);
  });

  it('yeni tank gideri artırır, fark hazineden çıkar', () => {
    const big = refresh(more(start, 1000));
    const gap = armyGap(big.countries.TUR);
    expect(gap).toBeCloseTo(1000 * itemCost(big, 'TUR', 'altay'), -5);
    const [a, b] = [tick({ ...start, day: 31 }), tick({ ...big, day: 31 })];
    const paid = a.countries.TUR.treasury - a.countries.TUR.debt - (b.countries.TUR.treasury - b.countries.TUR.debt);
    expect(paid / (gap / 365)).toBeCloseTo(1, 1);
    expect(b.lastChanges.find((x) => x.stat === 'treasury')!.reasons.some((r) => r.label === 'Ordu açığı' && r.amount < 0)).toBe(true);
  });

  it('bütçe hesapları açığı görür', () => {
    const big = refresh(more(start, 1000));
    expect(yearlyBudget(big, 'TUR').parts.army).toBeCloseTo(armyGap(big.countries.TUR), 0);
    expect(dailyBudget(big, 'TUR').net).toBeLessThan(dailyBudget(start, 'TUR').net);
    expect(deficitShare(big, 'TUR') - deficitShare(start, 'TUR')).toBeCloseTo(armyGap(big.countries.TUR) / big.countries.TUR.gdp, 6);
  });

  it('boş hazinede açık borca yazılır', () => {
    const big = put(refresh(more(start, 3000)), 'TUR', { treasury: 0 });
    expect(tick({ ...big, day: 31 }).countries.TUR.debt).toBeGreaterThan(big.countries.TUR.debt);
  });

  it('savaş araç bakımını artırır, maaşı artırmaz', () => {
    const war = refresh(declareWar(start, 'TUR', 'GRC'));
    const [calm, hot] = [booksOf(refresh(start).countries.TUR), booksOf(war.countries.TUR)];
    expect(hot.upkeep / calm.upkeep).toBeCloseTo(1.25, 5);
    expect(hot.pay).toBeCloseTo(calm.pay, 0);
  });

  it('defteri olmayan eski kayıt bugünkü ordusuyla dengede başlar', () => {
    const old = put(more(start, 2000), 'TUR', { army: undefined });
    expect(armyGap(refresh(old).countries.TUR) / budget(old.countries.TUR)).toBeCloseTo(0, 6);
  });

  it('ordusu olmayan ülke çökmez', () => {
    const none = refresh(put(start, 'TUR', { forces: { infantry: 0, armor: 0, air: 0, navy: 0, drones: 0 }, inventory: {}, troops: 0, army: undefined }));
    const b = booksOf(none.countries.TUR);
    expect(b.pay + b.upkeep).toBe(0);
    expect(Number.isFinite(b.rate) && b.rate > 0).toBe(true);
  });
});

describe('üretim ödeneği', () => {
  it('ordu payı artınca birikir, sınırda durur', () => {
    let s = setSpending(start, 'TUR', 'military', start.countries.TUR.spending.military + 0.02);
    s = stepArmyBudget({ ...s, day: 1 });
    const one = booksOf(s.countries.TUR).fund;
    expect(one).toBeCloseTo((0.02 * COVER * s.countries.TUR.gdp) / 365, -4);
    for (let d = 2; d < 800; d++) s = stepArmyBudget({ ...s, day: d });
    expect(booksOf(s.countries.TUR).fund).toBeCloseTo(FUND_CAP * budget(s.countries.TUR), -5);
  });

  it('sipariş ve modernizasyon önce ödenekten ödenir', () => {
    const c = start.countries.TUR;
    const rich = put(start, 'TUR', { army: { ...booksOf(c), fund: 1e9 } });
    const cost = orderUnits(start, 'TUR', 'infantry', 10_000);
    const spent = c.treasury - cost.countries.TUR.treasury;
    const paid = orderUnits(rich, 'TUR', 'infantry', 10_000).countries.TUR;
    expect(paid.treasury + booksOf(paid).fund).toBeCloseTo(c.treasury + 1e9 - spent, -2);
    expect(booksOf(paid).fund).toBeCloseTo(Math.max(0, 1e9 - spent), -2);
    const modern = modernize(put(rich, 'TUR', { treasury: 1e12, army: { ...booksOf(c), fund: 1e9 } }), 'TUR', 'm60t');
    expect(1e12 + 1e9 - modern.countries.TUR.treasury - booksOf(modern.countries.TUR).fund).toBeCloseTo(modernizeCost(rich, 'TUR', 'm60t'), -3);
  });

  it('hazine boşken ödenek kadar sipariş verilebilir', () => {
    const c = start.countries.TUR;
    const s = put(start, 'TUR', { treasury: 0, army: { ...booksOf(c), fund: 5000 * unitCost(c) + 1 } });
    expect(recruitableCount(s, 'TUR', 10_000)).toBe(5000);
    expect(payForArms(s.countries.TUR, 1e12).treasury).toBe(0);
  });
});

describe('ekonomiye etkisi', () => {
  it('süren yerli üretim iş ve büyüme getirir, piyade eğitimi getirmez', () => {
    const rich = put(start, 'TUR', { treasury: 1e13 });
    const made = refresh(orderModel(rich, 'TUR', 'tb2', 400));
    expect(armyGrowth(made.countries.TUR)).toEqual([{ label: 'Savunma sanayii', amount: expect.any(Number) }]);
    expect(armyGrowth(made.countries.TUR)[0].amount).toBeGreaterThan(0);
    expect(armyGrowth(made.countries.TUR)[0].amount).toBeLessThanOrEqual(0.004);
    expect(armyJobs(made.countries.TUR)).toBeLessThan(0);
    expect(armyGrowth(refresh(orderUnits(rich, 'TUR', 'infantry', 10_000)).countries.TUR)).toEqual([]);
  });

  it('nüfustan çekilen asker büyümeyi düşürür; başlangıç ordusu düşürmez', () => {
    const c = start.countries.TUR;
    expect(armyGrowth(refresh(start).countries.TUR)).toEqual([]);
    const extra = c.population * 0.01;
    const drafted = put(start, 'TUR', { forces: { ...c.forces, infantry: c.forces.infantry + extra }, troops: c.troops + extra });
    expect(armyGrowth(drafted.countries.TUR)).toEqual([{ label: 'Silah altındaki nüfus', amount: expect.closeTo(-0.004, 6) }]);
  });
});

describe('tasarruf', () => {
  it('kısık bakım araç giderini %40 düşürür, hazırlık hedefini 15 puan indirir', () => {
    const lean = setLean(start, 'TUR', true);
    expect(booksOf(lean.countries.TUR).upkeep / booksOf(refresh(start).countries.TUR).upkeep).toBeCloseTo(0.6, 5);
    expect(readyTarget(lean, 'TUR', 'altay').target).toBeCloseTo(readyTarget(start, 'TUR', 'altay').target - 0.15);
    expect(readyTarget(setLean(lean, 'TUR', false), 'TUR', 'altay').target).toBe(readyTarget(start, 'TUR', 'altay').target);
  });

  it('azaltılan model hurda parası bırakır, gider iner; ordu grupları elde olandan fazlasını tutmaz', () => {
    const c = start.countries.TUR;
    const had = c.inventory.m60t;
    const s = retire(start, 'TUR', 'm60t');
    const now = s.countries.TUR;
    expect(now.inventory.m60t).toBeCloseTo(had - Math.ceil(had * 0.1), 5);
    expect(now.forces.armor).toBeCloseTo(c.forces.armor - Math.ceil(had * 0.1), 5);
    expect(now.treasury - c.treasury).toBeCloseTo(Math.ceil(had * 0.1) * modelUnitCost(c, 'm60t') * 0.05, -2);
    expect(booksOf(now).upkeep).toBeLessThan(booksOf(c).upkeep);
    let all = start;
    for (let i = 0; i < 20; i++) all = retire(all, 'TUR', 'infantry');
    const grouped = all.armyGroups.filter((g) => g.ownerId === 'TUR').reduce((n, g) => n + g.forces.infantry, 0);
    expect(grouped).toBeLessThanOrEqual(all.countries.TUR.forces.infantry + 1);
    expect(booksOf(all.countries.TUR).pay).toBeLessThan(0.2 * booksOf(c).pay);
  });

  it('savaşta birlik azaltılamaz', () => {
    const war = declareWar(start, 'TUR', 'GRC');
    expect(retireBlock(war, 'TUR', 'infantry')).toBe('Savaşta olmaz');
    expect(retire(war, 'TUR', 'infantry')).toBe(war);
    expect(retireBlock(start, 'TUR', 'leopard-yok')).toBe('Elde yok');
  });
});

describe('inceleme', () => {
  it('savunma payı sıfır olan ya da yok sayılacak kadar küçük ülke de ilk gün açık vermez, sonra büyüyen ordu gider yazar', () => {
    for (const id of Object.keys(start.countries)) expect(armyShortfall(start.countries[id]) / start.countries[id].gdp).toBeCloseTo(0, 6);
    expect(armyTooDear(start, 'PAN')).toBe(false);
    const c = start.countries.PAN;
    const more = refresh(put(start, 'PAN', { forces: { ...c.forces, infantry: c.forces.infantry * 2 } }));
    expect(armyShortfall(more.countries.PAN)).toBeGreaterThan(0);
  });

  it('bakım art arda kısılıp açılamaz: tam bakıma her an dönülür, yeniden kısmak 90 gün bekler', () => {
    const lean = setLean(start, 'TUR', true);
    const full = setLean({ ...lean, day: 5 }, 'TUR', false);
    expect(booksOf(full.countries.TUR).lean).toBe(false);
    expect(leanBlock({ ...full, day: 50 }, 'TUR')).toBe('45 gün sonra');
    expect(setLean({ ...full, day: 50 }, 'TUR', true).countries.TUR).toBe(full.countries.TUR);
    expect(booksOf(setLean({ ...full, day: 95 }, 'TUR', true).countries.TUR).lean).toBe(true);
    expect(leanBlock(start, 'TUR')).toBeNull();
  });

  it('ilhak var olan orduyu ucuzlatmaz', () => {
    const b = refresh(start).countries.DEU.army!;
    const after = refresh(annex(start, 'DEU', 'EGY')).countries.DEU;
    expect(after.army!.pay / b.pay).toBeCloseTo(1, 2);
    expect(after.army!.upkeep / b.upkeep).toBeGreaterThan(0.98);
    expect(armyGrowth(after)).toEqual([]);
  });

  it('büyümeye yatıran ülke ordusunu açıkta bırakacak kadar kesmez', () => {
    let s: GameState = { ...start, ambitions: { ...start.ambitions!, active: { KOR: { kind: 'surpass', target: 'JPN', since: 0, until: 9999 } as never } } };
    for (let i = 0; i < 20; i++) s = stepArmyBudget({ ...pursueAmbition(s, 'KOR'), day: 30 });
    expect(armyShortfall(s.countries.KOR) / (booksOf(s.countries.KOR).pay + booksOf(s.countries.KOR).upkeep)).toBeLessThan(0.1);
  });

  it('parası bol yapay zekâ kısık bakımda kalmaz, sınırda gidip gelmez', () => {
    const c = start.countries.DEU;
    const over = refresh(put(setLean(start, 'DEU', true), 'DEU', { forces: { ...c.forces, infantry: c.forces.infantry * 2 } }));
    const full = armyShortfall(setLean(over, 'DEU', false).countries.DEU);
    expect(booksOf(tendArmy(put(over, 'DEU', { treasury: 3 * full }), 'DEU').countries.DEU).lean).toBe(false);
    expect(booksOf(tendArmy(put(over, 'DEU', { treasury: 1.2 * full }), 'DEU').countries.DEU).lean).toBe(true);
  });
});

describe('yapay zekâ', () => {
  it('yoldaki siparişin giderini de sayar: küçük ülke bütçesini aşacak ordu kurmaz', () => {
    expect(armyTooDear(start, 'EST')).toBe(false);
    const order = { countryId: 'EST', unitType: 'air' as const, modelId: 'generic-air', count: 200, arrives: 120, startedDay: 0, source: 'domestic' as const };
    expect(armyTooDear({ ...start, recruitment: [order] }, 'EST')).toBe(true);
    expect(armyTooDear({ ...start, recruitment: [{ ...order, countryId: 'LVA' }] }, 'EST')).toBe(false);
  });

  it('parası yetmeyen bakımı kısar, hazinesi boşalan piyade azaltır, düzelince eskiye döner', () => {
    const c = start.countries.DEU;
    const over = refresh(put(start, 'DEU', { treasury: 0, forces: { ...c.forces, infantry: c.forces.infantry * 6 } }));
    const cut = tendArmy(over, 'DEU');
    expect(booksOf(cut.countries.DEU).lean).toBe(true);
    expect(cut.countries.DEU.forces.infantry).toBeLessThan(over.countries.DEU.forces.infantry);
    const fine = tendArmy(refresh(put(setLean(start, 'DEU', true), 'DEU', {})), 'DEU');
    expect(booksOf(fine.countries.DEU).lean).toBeFalsy();
    expect(tendArmy(start, 'DEU')).toBe(start);
  });
});
