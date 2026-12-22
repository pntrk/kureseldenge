import { describe, expect, it } from 'vitest';
import { adjustRelation, getRelation } from '../../../src/sim/diplomacy/relations';
import { imposeSanction } from '../../../src/sim/diplomacy/treaties';
import { cutCause } from '../../../src/sim/trade/cuts';
import { needCut, setStockTarget, stepTrade, substitution } from '../../../src/sim/trade/flow';
import { GOOD_IDS, sellerWeight } from '../../../src/sim/trade/goods';
import { dependency, importValue, needFrom } from '../../../src/sim/trade/network';
import { routeBetween } from '../../../src/sim/trade/routes';
import { domesticCost, setPreferred, startDomestic } from '../../../src/sim/trade/selfReliance';
import { blockadeRows, closureImpact, dependentRows, domesticView, mutualDependency, routeRisk, sanctionImpact, sellerChoices, straitRows, straitStatus, straitTargets, supplyRisks, supplyRows, type GoodNeed } from '../../../src/sim/trade/view';
import { closeStrait, forceOpen, seaPower, setBlockade } from '../../../src/sim/trade/straits';
import { capitalCostFor } from '../../../src/sim/diplomacy/geopolitics';
import { energyTarget } from '../../../src/sim/energy';
import type { GameState, GoodId, StraitId } from '../../../src/sim/types';
import { realWorld } from '../../realWorld';
import { close, restrict, sanction, seal, setSupply, tradeWorld, war } from './world';

const day = (s: GameState): GameState => stepTrade({ ...s, day: s.day + 1 });
const row = (s: GameState, good: GoodId) => supplyRows(s, 'TUR').find((r) => r.good === good)!;
const supplier = (s: GameState, good: GoodId, id: string) => row(s, good).suppliers.find((x) => x.id === id)!;

describe('yaptırım önizlemesi', () => {
  const world = realWorld();
  it.each(['RUS', 'IRQ', 'DEU'])('TUR → %s: gösterilen açık, yaptırımdan sonraki gerçek kesintiye eşittir', (target) => {
    const impact = sanctionImpact(world, 'TUR', target);
    const before = day(world);
    const after = day(imposeSanction(world, 'TUR', target));
    const real = (id: string, good: GoodId) => needCut(after, id, good) - needCut(before, id, good);
    const shown = (list: GoodNeed[], good: GoodId) => list.find((x) => x.good === good)?.need ?? 0;
    let total = 0;
    for (const good of GOOD_IDS) {
      expect(shown(impact.theirs, good)).toBeCloseTo(real(target, good), 9);
      expect(shown(impact.ours, good)).toBeCloseTo(real('TUR', good), 9);
      total += real('TUR', good);
    }
    expect(total).toBeGreaterThan(0);
  });

  it('zaten kesik olan pay yeni açık sayılmaz', () => {
    const s = tradeWorld();
    expect(sanctionImpact(s, 'TUR', 'IRQ').ours.find((x) => x.good === 'energy')!.need).toBeCloseTo(0.36, 9);
    expect(sanctionImpact(restrict(s, 'IRQ', 'TUR', 'energy'), 'TUR', 'IRQ').ours.some((x) => x.good === 'energy')).toBe(false);
    expect(sanctionImpact(war(s, 'TUR', 'IRQ'), 'TUR', 'IRQ')).toMatchObject({ theirs: [], ours: [], theirLoss: 0, ourLoss: 0 });
  });
});

describe('satıcı seçimi ve yerli üretim görünümü', () => {
  it('yazılan pay, yıldızdan sonra gerçekleşen paydır', () => {
    const g = realWorld();
    const before = sellerChoices(g, 'TUR', 'energy');
    expect(before.length).toBe(8);
    const pick = before.find((c) => c.id === 'AZE')!;
    expect(pick).toMatchObject({ preferred: false, status: 'open', now: needFrom(g, 'TUR', 'AZE', 'energy') });
    expect(pick.then).toBeGreaterThan(pick.now);
    let s = setPreferred(g, 'TUR', 'energy', 'AZE', true);
    expect(sellerChoices(s, 'TUR', 'energy')).toHaveLength(8); // yıldız listeyi kısaltmaz
    expect(sellerChoices(s, 'TUR', 'energy').find((c) => c.id === 'AZE')).toMatchObject({ preferred: true, then: pick.then });
    for (let i = 0; i < 720; i++) s = day(s);
    expect(needFrom(s, 'TUR', 'AZE', 'energy')).toBeCloseTo(pick.then, 2);
  });

  it('kesinti varken yazılan pay da tutar: kesik pay yerinde durur', () => {
    let s = day(sanction(realWorld(), 'TUR', 'RUS'));
    const pick = sellerChoices(s, 'TUR', 'energy').find((c) => c.id === 'AZE')!;
    s = setPreferred(s, 'TUR', 'energy', 'AZE', true);
    for (let i = 0; i < 170; i++) s = day(s);
    expect(Math.abs(needFrom(s, 'TUR', 'AZE', 'energy') - pick.then)).toBeLessThan(0.02);
  });

  it('yerli üretim: bedel, adımlar, engel ve ilerleme', () => {
    const g = tradeWorld();
    const s: GameState = { ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, treasury: 1e12 } } };
    expect(domesticView(s, 'TUR', 'energy')).toEqual({ cost: domesticCost(s, 'TUR'), gain: 0.05, done: 0, steps: 5, block: null, running: null });
    expect(domesticView(s, 'TUR', 'chips').steps).toBe(3);
    const running = { ...startDomestic(s, 'TUR', 'energy'), day: 73 };
    expect(domesticView(running, 'TUR', 'energy').running).toEqual({ good: 'energy', progress: 0.2, daysLeft: 292 });
    expect(domesticView(running, 'TUR', 'food').block).toBe('Enerji programı sürüyor');
  });
});

describe('tedarik riskleri', () => {
  const at = (s: GameState, a: string, b: string, relation: number) => adjustRelation(s, a, b, relation - getRelation(s, a, b));
  const risks = (s: GameState) => {
    const { reliance, low, route } = supplyRisks(s, s.playerId!);
    return { reliance: reliance && [reliance.row.good, reliance.seller.id], low: low?.good ?? null, route: route && [route.row.good, route.note] };
  };
  const quiet = { food: { self: 1, shares: {} }, industry: { self: 1, shares: {} }, chips: { self: 1, shares: {} } };
  /** Türkiye'nin enerjisi: %72 dış; Irak kara komşusu, Rusya'ya yol Gürcistan'dan. */
  const world = (energy: object = {}) => at(at(at(setSupply(tradeWorld(), 'TUR', { energy: { shares: { IRQ: 0.6, RUS: 0.4 }, ...energy }, ...quiet }), 'TUR', 'IRQ', 30), 'TUR', 'RUS', 30), 'TUR', 'GEO', 30);

  /** Lesotho'nun denize tek çıkışı Güney Afrika: orası kapanınca yol kalmaz. */
  const landlocked = (relation: number, shares: Record<string, number> = { SAU: 0.6, RUS: 0.4 }) => {
    const g = setSupply({ ...realWorld(), playerId: 'LSO' }, 'LSO', { energy: { self: 0.28, stock: 60, target: 60, shares }, ...quiet });
    return at(Object.keys(shares).reduce((s, id) => at(s, 'LSO', id, 30), g), 'LSO', 'ZAF', relation);
  };

  it('tek ara ülkeyle gerginlik yolu riskli yapar; satıcının satırında nedeni yazar', () => {
    const note = `${realWorld().countries.ZAF.name} ile ilişki gergin`;
    expect(routeRisk(landlocked(0), 'LSO', 'SAU', 'energy')).toBeNull();
    const tense = landlocked(-26);
    expect(routeRisk(tense, 'LSO', 'SAU', 'energy')).toEqual({ note, strait: null });
    expect(supplyRows(tense, 'LSO')[0].suppliers.find((s) => s.id === 'SAU')).toMatchObject({ status: 'risk', note });
    expect(risks(tense).route).toEqual(['energy', note]);
    expect(risks(landlocked(-26, { ZAF: 0.87, SAU: 0.13 })).route).toBeNull(); // ihtiyacın %10'undan azı
    expect(cutCause(war(tense, 'ZAF', 'LSO'), 'SAU', 'LSO', 'energy')).not.toBeNull(); // korkulan olunca gerçekten kesilir
  });

  it('dolaşılabilen ülke ve geçit risk sayılmaz: korkulan olsa da mal gelir', () => {
    const tense = at(world(), 'TUR', 'GEO', -60); // Rusya'dan deniz yolu da var
    expect(routeRisk(tense, 'TUR', 'RUS', 'energy')).toBeNull();
    expect(supplier(tense, 'energy', 'RUS').status).toBe('open');
    expect(cutCause(war(tense, 'TUR', 'GEO'), 'RUS', 'TUR', 'energy')).toBeNull();
    const g = realWorld();
    expect(routeBetween(g, 'DEU', 'SAU', 'energy')!.straits).toContain('suez');
    const egypt = at(g, 'DEU', 'EGY', -60);
    expect(routeRisk(egypt, 'DEU', 'SAU', 'energy')).toBeNull();
    expect(cutCause(close(egypt, 'suez', 'EGY'), 'SAU', 'DEU', 'energy')).toBeNull();
  });

  it('geçidi kapatabilecek üst güçle gerginlik de risktir', () => {
    const g = at(at(realWorld(), 'JPN', 'IRN', 10), 'JPN', 'OMN', 10);
    const vassal = at({ ...g, countries: { ...g.countries, OMN: { ...g.countries.OMN, overlordId: 'RUS' } } }, 'JPN', 'RUS', -60);
    expect(routeRisk(vassal, 'JPN', 'QAT', 'energy')).toEqual({ note: `Hürmüz: ${g.countries.RUS.name} ile ilişki gergin`, strait: 'hormuz' });
  });

  it('önlemini alan oyuncuya söylenmez: yıldız, yüksek stok hedefi ya da süren program', () => {
    const cold = at(world(), 'TUR', 'IRQ', 5);
    expect(risks(cold).reliance).toEqual(['energy', 'IRQ']);
    expect(risks(setPreferred(cold, 'TUR', 'energy', 'RUS', true)).reliance).toBeNull();
    expect(risks(setPreferred(cold, 'TUR', 'energy', 'IRQ', true)).reliance).toBeNull(); // bilerek seçti
    expect(risks(setSupply(cold, 'TUR', { energy: { target: 90 } })).reliance).toBeNull();
    expect(risks(setSupply(cold, 'TUR', { energy: { target: 60 } })).reliance).not.toBeNull();
    const rich = { ...cold, countries: { ...cold.countries, TUR: { ...cold.countries.TUR, treasury: 1e12 } } };
    expect(risks(startDomestic(rich, 'TUR', 'energy')).reliance).toBeNull();
    expect(risks(startDomestic(rich, 'TUR', 'food')).reliance).not.toBeNull();
    expect(risks(setSupply(landlocked(-26), 'LSO', { energy: { target: 90 } })).route).toBeNull();
  });

  it('geçidi denetleyenle gerginlik ya da onun yenilgisi risktir; çipte ve kendi geçidinde değildir', () => {
    const g = realWorld();
    const name = g.countries.IRN.name;
    const calm = at(at(g, 'JPN', 'IRN', 10), 'JPN', 'OMN', 10);
    expect(routeRisk(calm, 'JPN', 'QAT', 'energy')?.strait).not.toBe('hormuz');
    const tense = at(calm, 'JPN', 'IRN', -30);
    expect(routeRisk(tense, 'JPN', 'QAT', 'energy')).toEqual({ note: `Hürmüz: ${name} ile ilişki gergin`, strait: 'hormuz' });
    expect(routeRisk(tense, 'JPN', 'QAT', 'chips')).toBeNull();
    const fight = (control: number) => {
      const s = war(calm, 'USA', 'IRN');
      return { ...s, wars: Object.fromEntries(Object.entries(s.wars).map(([k, w]) => [k, { ...w, control }])) };
    };
    expect(routeRisk(fight(30), 'JPN', 'QAT', 'energy')).toEqual({ note: `Hürmüz: ${name} savaşı kaybediyor`, strait: 'hormuz' });
    expect(routeRisk(fight(20), 'JPN', 'QAT', 'energy')?.strait).not.toBe('hormuz');
    expect(routeRisk(tense, 'IRN', 'QAT', 'energy')).toBeNull();
  });

  it('tek satıcı: ihtiyacın %40 üstü ve ilişki 10 altı', () => {
    expect(risks(at(world(), 'TUR', 'IRQ', 9)).reliance).toEqual(['energy', 'IRQ']);
    expect(risks(at(world(), 'TUR', 'IRQ', 11)).reliance).toBeNull();
    expect(risks(at(world({ self: 0.4 }), 'TUR', 'IRQ', 9)).reliance).toBeNull();
  });

  it('düşük stok: 30 günün ve hedefin altı; oyuncunun seçtiği düşük hedefte susar', () => {
    const risky = (energy: object) => at(world(energy), 'TUR', 'RUS', -30);
    expect(risks(risky({ stock: 29 })).low).toBe('energy');
    expect(risks(risky({ stock: 30 })).low).toBeNull();
    expect(risks(risky({ stock: 10, target: 10 })).low).toBeNull();
    expect(risks(risky({ stock: 5, self: 0.96 })).low).toBeNull();
    expect(risks(world({ stock: 5 })).low).toBeNull(); // satıcıların hepsi güvende: stok kendiliğinden dolar
  });

  it('kesik malda ve kendine yeten ülkede üçü de susar', () => {
    const cut = day(sanction(at(at(world({ stock: 20 }), 'TUR', 'IRQ', -30), 'TUR', 'GEO', -30), 'IRQ', 'TUR'));
    expect(risks(cut)).toEqual({ reliance: null, low: null, route: null });
    expect(risks(setSupply(world(), 'TUR', { energy: { self: 1, shares: {} } }))).toEqual({ reliance: null, low: null, route: null });
    expect(supplyRisks({ ...world(), trade: undefined }, 'TUR')).toEqual({ reliance: null, low: null, route: null });
  });
});

describe('tedarik satırları', () => {
  it('dört malı sabit sırada verir; tedarikçi payları ile kalan bağımlılığa tamamlanır', () => {
    const s = realWorld();
    const rows = supplyRows(s, 'TUR');
    expect(rows.map((r) => r.good)).toEqual([...GOOD_IDS]);
    for (const r of rows) {
      expect(r.need).toBeCloseTo(dependency(s, 'TUR', r.good), 9);
      expect(r.suppliers.length).toBeLessThanOrEqual(6);
      expect(r.suppliers.reduce((sum, x) => sum + x.need, 0) + r.other).toBeCloseTo(r.need, 3);
      expect(r.suppliers.map((x) => x.need)).toEqual([...r.suppliers.map((x) => x.need)].sort((a, b) => b - a));
      expect(r.daysLeft).toBeNull();
    }
  });

  it('durum ve yol: açık, ilişki gergin, kesik (nedeniyle)', () => {
    const s = tradeWorld();
    expect(supplier(s, 'energy', 'IRQ')).toMatchObject({ name: 'IRQ', need: 0.36, route: 'kara', status: 'open', note: 'açık' });
    expect(supplier(s, 'energy', 'RUS').route).toBe('kara (GEO)');
    const tense = adjustRelation(s, 'TUR', 'IRQ', -26 - getRelation(s, 'TUR', 'IRQ'));
    expect(supplier(tense, 'energy', 'IRQ')).toMatchObject({ status: 'risk', note: 'ilişki gergin' });
    expect(supplier(day(sanction(tense, 'TUR', 'IRQ')), 'energy', 'IRQ')).toMatchObject({ status: 'cut', note: 'yaptırım' });
    expect(supplier(day(war(s, 'TUR', 'IRQ')), 'energy', 'IRQ')).toMatchObject({ status: 'cut', note: 'savaş' });
  });

  it('deniz yolunda geçitler, kıyısız ortakta liman ülkesi yazar', () => {
    const s = realWorld();
    const routes = supplyRows(s, 'JPN').flatMap((r) => r.suppliers.map((x) => `${x.id}:${x.route}`));
    expect(routes).toContain('SAU:Hürmüz, Malakka');
    expect(routes.some((r) => r.endsWith(':deniz'))).toBe(true);
  });

  it('stokun kaç gün yeteceği yalnız kesintide verilir', () => {
    const cut = setSupply(tradeWorld(), 'TUR', { energy: { stock: 45, target: 45, blocked: ['IRQ'], cut: 0.5, adapt: 0 } });
    expect(row(cut, 'energy')).toMatchObject({ stock: 45, target: 45, daysLeft: 120, cutNeed: 0.36, shortage: 0 });
    const empty = setSupply(cut, 'TUR', { energy: { stock: 0 } });
    expect(row(empty, 'energy').daysLeft).toBe(0);
    expect(row(empty, 'energy').shortage).toBeCloseTo(0.27, 9);
  });

  it('stok hedefinin doldurma ve yıllık tutma bedeli yalnız başlangıç stokunun üstü içindir', () => {
    const s = tradeWorld();
    const oneDay = importValue(s, 'TUR', 'energy') / 365;
    expect(row(s, 'energy')).toMatchObject({ fillCost: 0, holdCost: 0 });
    const more = row(setStockTarget(s, 'TUR', 'energy', 90), 'energy');
    expect(more.fillCost).toBeCloseTo(45 * oneDay, 0);
    expect(more.holdCost).toBeCloseTo(0.02 * 45 * oneDay, 0);
    expect(row(setStockTarget(s, 'TUR', 'energy', 10), 'energy')).toMatchObject({ fillCost: 0, holdCost: 0 });
  });

  it('ağ yoksa boş döner', () => {
    const s = { ...tradeWorld(), trade: undefined };
    expect(supplyRows(s, 'TUR')).toEqual([]);
    expect(dependentRows(s, 'TUR')).toEqual([]);
    expect(sanctionImpact(s, 'TUR', 'IRQ')).toMatchObject({ theirs: [], ours: [], theirLoss: 0, ourLoss: 0 });
    expect(mutualDependency(s, 'TUR', 'IRQ')).toEqual({ aOnB: null, bOnA: null });
  });
});

describe('bana bağımlı olanlar', () => {
  it('ihtiyaca göre azalan sıralı, en çok max satır, %1 altı yok', () => {
    const s = realWorld();
    const rows = dependentRows(s, 'RUS');
    expect(rows).toHaveLength(20);
    expect(rows.map((r) => r.need)).toEqual([...rows.map((r) => r.need)].sort((a, b) => b - a));
    for (const r of rows) {
      expect(r.need).toBeGreaterThanOrEqual(0.01);
      expect(r.exportShare).toBeGreaterThan(0);
      expect(r.exportShare).toBeLessThanOrEqual(1);
    }
    expect(dependentRows(s, 'RUS', 5)).toEqual(rows.slice(0, 5));
  });

  it('kısıtlanan alıcının payı erise de satırı kalır: kısıtlama kaldırılabilsin', () => {
    const s = restrict(setSupply({ ...tradeWorld(), playerId: 'IRQ' }, 'TUR', { energy: { shares: { RUS: 1 } } }), 'IRQ', 'TUR', 'energy');
    expect(dependentRows(s, 'IRQ').find((r) => r.id === 'TUR')).toMatchObject({ good: 'energy', need: 0, restricted: true, cause: 'restriction', block: null });
  });

  it('konamayacak kısıtlamanın nedeni satırda yazar', () => {
    const s: GameState = { ...tradeWorld(), playerId: 'IRQ' };
    const find = (x: GameState) => dependentRows(x, 'IRQ').find((r) => r.id === 'TUR' && r.good === 'energy')!;
    expect(find(s)).toMatchObject({ need: 0.36, restricted: false, cause: null, block: null });
    expect(find(sanction(s, 'TUR', 'IRQ'))).toMatchObject({ cause: 'sanction', block: expect.stringContaining('yaptırım') });
  });
});

describe('yaptırımın satış kaybı', () => {
  it('önizlemedeki kayıp ilk günkü gerçek kayıpla aynıdır (gerçek dünya, iki yön)', () => {
    const s = realWorld();
    for (const target of ['GRC', 'RUS', 'DEU', 'AZE']) {
      const { ourLoss, theirLoss } = sanctionImpact(s, 'TUR', target);
      const next = day(sanction(s, 'TUR', target));
      const lost = (id: string) =>
        GOOD_IDS.reduce((sum, good) => {
          const l = next.trade!.losses[id]?.[good];
          return sum + (l ? sellerWeight(s.countries[id], good) * l.lost * (1 - substitution({ cut: l.lost, adapt: 0 })) : 0);
        }, 0);
      expect(ourLoss).toBeCloseTo(lost('TUR'), 4);
      expect(theirLoss).toBeCloseTo(lost(target), 4);
    }
    expect(sanctionImpact(s, 'TUR', 'GRC').ourLoss).toBeGreaterThan(0.0005);
  });

  it('akış zaten kesikse yeni açık ve kayıp yoktur', () => {
    expect(sanctionImpact(sanction(tradeWorld(), 'IRQ', 'TUR'), 'TUR', 'IRQ')).toEqual({ theirs: [], ours: [], theirLoss: 0, ourLoss: 0, cutAlready: true });
  });
});

describe('karşılıklı bağımlılık', () => {
  it('her yönde en yüksek malı verir; kayda değer değilse null', () => {
    const s = setSupply(tradeWorld({ food: { self: 0.9, shares: { IRQ: 1 } } }), 'IRQ', { energy: { self: 1, shares: {} }, food: { shares: {} }, chips: { shares: {} }, industry: { self: 0.6, shares: { TUR: 0.01, DEU: 0.99 } } });
    const m = mutualDependency(s, 'TUR', 'IRQ');
    expect(m.aOnB).toMatchObject({ good: 'energy', label: 'Enerji' });
    expect(m.aOnB!.need).toBeCloseTo(0.36, 9);
    expect(m.bOnA).toBeNull();
  });
});

describe('geçit özetleri', () => {
  const world: GameState = { ...realWorld(), day: 100 };
  const strait = (s: GameState, id: string) => straitRows(s, 'TUR').find((r) => r.strait === id)!;

  it.each([
    ['bosphorus', 'TUR', world],
    ['bosphorus', 'TUR', { ...world, countries: { ...world.countries, TUR: { ...world.countries.TUR, credibility: 10, threat: 95 } }, relations: { ...world.relations, 'BGR|TUR': -95 } }],
    ['suez', 'EGY', { ...world, playerId: 'EGY' }],
    ['hormuz', 'OMN', { ...close(world, 'hormuz', 'IRN'), playerId: 'OMN' }],
  ] as [StraitId, string, GameState][])('%s (%s): önizleme, uygulanan kapatmayla aynıdır', (id, by, state) => {
    const impact = closureImpact(state, id, by);
    const after = closeStrait(state, id, by, null);
    const losses = Object.keys(state.countries)
      .map((c) => ({ id: c, loss: getRelation(state, by, c) - getRelation(after, by, c) }))
      .filter((x) => x.loss > 0)
      .sort((a, b) => b.loss - a.loss || (a.id < b.id ? -1 : 1));
    expect(losses.length).toBeGreaterThan(5);
    expect(impact.countries).toBe(losses.length);
    expect(impact.worst.map(({ id: c, loss }) => ({ id: c, loss }))).toEqual(losses.slice(0, 5));
    const [a, b] = [state.countries[by], after.countries[by]];
    expect(impact.credibility).toBe((b.credibility ?? 75) - (a.credibility ?? 75));
    expect(impact.threat).toBe((b.threat ?? 0) - (a.threat ?? 0));
    expect(impact.price).toBeCloseTo(energyTarget(after) - energyTarget(state), 9);
    expect(impact.start).toBe((a.diplomaticCapital ?? 100) - (b.diplomaticCapital ?? 100));
    expect(impact.hold).toBe(capitalCostFor(state, 'holdStrait'));
  });

  it('yedi geçit sabit sırada; Türkiye yalnız Boğazları denetler', () => {
    const rows = straitRows(world, 'TUR');
    expect(rows.map((r) => r.name)).toEqual(['Türk Boğazları', 'Hürmüz', 'Süveyş', 'Babülmendep', 'Malakka', 'Cebelitarık', 'Panama']);
    expect(rows.filter((r) => r.mine).map((r) => r.strait)).toEqual(['bosphorus']);
    expect(rows[1].controllers.map((c) => c.name)).toEqual([world.countries.IRN.name, world.countries.OMN.name]);
    expect(rows.every((r) => r.status === 'open' && r.note === 'açık' && !r.shut && !r.against && r.targets.length === 0)).toBe(true);
    expect(rows[1].need).toBeGreaterThan(0);
    expect(rows[1].good).not.toBeNull();
  });

  it('dört durumun notu', () => {
    const iran = world.countries.IRN.name;
    const limited = close(world, 'hormuz', 'IRN', { IRQ: 'war', JPN: 'peace' });
    expect(strait(limited, 'hormuz')).toMatchObject({ status: 'limited', note: `${world.countries.IRQ.name}, ${world.countries.JPN.name} gemilerine kapalı`, against: false });
    const many = close(world, 'hormuz', 'IRN', { IRQ: 'war', JPN: 'peace', KOR: 'peace', IND: 'peace', CHN: 'peace' });
    expect(strait(many, 'hormuz').note).toMatch(/^[^,]+, [^,]+, [^,]+ ve 2 ülkenin gemilerine kapalı$/);
    expect(strait(close(world, 'hormuz', 'IRN', { TUR: 'war', JPN: 'peace' }), 'hormuz')).toMatchObject({ status: 'limited', note: `sana kapalı (${iran})`, against: true });
    const shut = close(limited, 'hormuz', 'OMN');
    expect(strait(shut, 'hormuz')).toMatchObject({ status: 'closed', note: `herkese kapalı (${world.countries.OMN.name})`, against: true });
    const navy = { ...shut.countries.TUR, forces: { ...shut.countries.TUR.forces, navy: 100000 } };
    const forced = forceOpen({ ...shut, countries: { ...shut.countries, TUR: navy } }, 'hormuz', 'TUR');
    expect(straitStatus(forced, 'hormuz')).toBe('forced');
    expect(strait(forced, 'hormuz').note).toBe(`${world.countries.TUR.name} açık tutuyor (90 gün)`);
    const mine = close(world, 'bosphorus', 'TUR', { RUS: 'war', BGR: 'peace' });
    expect(strait(mine, 'bosphorus').targets).toEqual([
      { id: 'BGR', name: world.countries.BGR.name, war: false },
      { id: 'RUS', name: world.countries.RUS.name, war: true },
    ]);
    expect(strait(closeStrait(world, 'bosphorus', 'TUR', null), 'bosphorus')).toMatchObject({ shut: true, against: false, closeBlock: 'Geçit zaten kapalı' });
  });

  it('hedef listesi önce düşmanları, sonra ihtiyaca göre muhtaçları verir', () => {
    const list = straitTargets(war(world, 'TUR', 'JPN'), 'bosphorus', 'TUR');
    expect(list[0]).toMatchObject({ id: 'JPN', war: true });
    const rest = list.slice(1);
    expect(rest.every((t) => !t.war && t.need >= 0.005)).toBe(true);
    expect(rest.map((t) => t.need)).toEqual([...rest.map((t) => t.need)].sort((a, b) => b - a));
    expect(list.some((t) => t.id === 'TUR')).toBe(false);
  });

  it('abluka satırları düşmanları ve seni ablukaya alanları verir', () => {
    expect(blockadeRows(world, 'TUR')).toEqual([]);
    const fighting = war(war(world, 'TUR', 'GRC'), 'TUR', 'ARM');
    const rows = blockadeRows(fighting, 'TUR');
    expect(rows.map((r) => r.id)).toEqual(['ARM', 'GRC']);
    expect(rows[0]).toMatchObject({ on: false, against: false, block: 'Hedefin kıyısı yok' });
    expect(rows[1].ratio).toBeCloseTo(seaPower(world, 'TUR') / seaPower(world, 'GRC'), 9);
    const weak = { ...fighting.countries.GRC, forces: { ...fighting.countries.GRC.forces, navy: 1 } };
    const on = setBlockade({ ...fighting, countries: { ...fighting.countries, GRC: weak } }, 'TUR', 'GRC', true);
    expect(blockadeRows(on, 'TUR')[1]).toMatchObject({ on: true, block: null });
    expect(blockadeRows(seal(fighting, 'GRC', 'TUR'), 'TUR')[1].against).toBe(true);
  });

  it('çip havadan gelir: tedarikçi satırında geçit yazılmaz', () => {
    const chips = supplyRows(world, 'DEU').find((r) => r.good === 'chips')!.suppliers;
    expect(chips.map((s) => s.route).every((r) => r === 'hava' || r.startsWith('kara'))).toBe(true);
    expect(chips.some((s) => s.route === 'hava')).toBe(true);
  });
});
