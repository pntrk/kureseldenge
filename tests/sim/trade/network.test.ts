import { describe, expect, it } from 'vitest';
import { getRelation, treatyKey } from '../../../src/sim/diplomacy/relations';
import { createGame } from '../../../src/sim/game';
import { annex } from '../../../src/sim/military/combat';
import { GOOD_IDS, GOODS } from '../../../src/sim/trade/goods';
import { dependency, exportTotals, importValue, productionOf, refreshShares, targetShares } from '../../../src/sim/trade/network';
import type { GameState, GoodSupply, TreatyType } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';
import { realWorld } from '../../realWorld';

const g = realWorld();
const energy = (s: GameState, id: string) => s.trade!.supply[id].energy;
const top = (s: GameState, id: string, n = 5) => Object.entries(energy(s, id).shares).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
const sum = (shares: Record<string, number>) => Object.values(shares).reduce((a, b) => a + b, 0);
const withEnergy = (s: GameState, id: string, patch: Partial<GoodSupply>): GameState => ({
  ...s,
  trade: { ...s.trade!, supply: { ...s.trade!.supply, [id]: { ...s.trade!.supply[id], energy: { ...energy(s, id), ...patch } } } },
});
const withTreaty = (s: GameState, a: string, b: string, type: TreatyType): GameState => ({
  ...s,
  treaties: { ...s.treaties, [treatyKey(type, a, b)]: { type, a: a < b ? a : b, b: a < b ? b : a, since: 0 } },
});

describe('tedarik ağının kurulması', () => {
  it('her ülke ve malda paylar tutarlı, stoklar başlangıçta', () => {
    for (const id in g.countries) {
      for (const good of GOOD_IDS) {
        const s = g.trade!.supply[id][good];
        const values = Object.values(s.shares);
        expect(values.length).toBeLessThanOrEqual(16);
        expect(values.every((v) => v > 0 && v <= 1)).toBe(true);
        if (values.length > 0) expect(sum(s.shares)).toBeCloseTo(1, 3);
        else expect(dependency(g, id, good)).toBe(0);
        expect(s.shares[id]).toBeUndefined();
        expect(s).toMatchObject({ stock: GOODS[good].startStock, target: GOODS[good].startStock, blocked: [], cut: 0, adapt: 0 });
      }
    }
  });

  it('Türkiye enerjide en çok Rusya\'ya, sonra Irak ve Azerbaycan\'a bağımlıdır', () => {
    expect(top(g, 'TUR')[0]).toBe('RUS');
    expect(top(g, 'TUR')).toEqual(expect.arrayContaining(['IRQ', 'AZE']));
    expect(dependency(g, 'TUR', 'energy')).toBeCloseTo(0.72);
    expect(importValue(g, 'TUR', 'energy')).toBeCloseTo(0.06 * 0.72 * g.countries.TUR.gdp, -3);
  });

  // Kaba 2023–24 sıralamaları; resmî istatistik değildir.
  it.each(
    Object.entries({
      CHN: 'RUS SAU IRQ AUS MYS IDN QAT TKM', JPN: 'SAU ARE AUS QAT KWT USA IDN', DEU: 'NOR USA NLD KAZ GBR', IND: 'RUS IRQ SAU ARE IDN USA AUS QAT',
      GBR: 'NOR USA QAT NLD', FRA: 'USA NOR DZA KAZ NGA SAU QAT', ITA: 'DZA AZE LBY KAZ IRQ SAU USA QAT', KOR: 'SAU USA AUS ARE QAT IRQ KWT',
      ESP: 'DZA USA NGA BRA MEX', TUR: 'RUS IRQ AZE KAZ IRN SAU', NLD: 'USA NOR SAU KAZ NGA GBR IRQ', POL: 'NOR SAU USA KAZ',
    }),
  )('%s: gerçekte önde gelen enerji tedarikçilerinden en az ikisi ilk beştedir', (id, real) => {
    expect(top(g, id).filter((x) => real.split(' ').includes(x)).length).toBeGreaterThanOrEqual(2);
  });

  it('Japonya enerjisinin yarıya yakınını Körfez\'den alır', () => {
    const gulf = ['SAU', 'ARE', 'QAT', 'KWT', 'IRQ', 'OMN'].reduce((s, id) => s + (energy(g, 'JPN').shares[id] ?? 0), 0);
    expect(gulf).toBeGreaterThanOrEqual(0.45);
  });

  it('üretim tablosunda olmayan kimliklerle ağ kurulmaz', () => {
    const ids = ['K000', 'K001', 'K002'];
    const small = createGame(ids.map((id) => makeCountry({ id })), 'K000', { K000: ['K001'], K001: ['K000', 'K002'], K002: ['K001'] });
    for (const id of ids) for (const good of GOOD_IDS) expect(small.trade!.supply[id][good].shares).toEqual({});
  });

  it('satıcının ihracat toplamı alıcılarındaki paylardan gelir', () => {
    let expected = 0;
    for (const id in g.countries) expected += importValue(g, id, 'energy') * (energy(g, id).shares.IRQ ?? 0);
    expect(exportTotals(g).energy.IRQ).toBeCloseTo(expected, -3);
    expect(g.trade!.exports.energy.IRQ).toBeCloseTo(expected, -3);
  });
});

describe('payların yenilenmesi', () => {
  it('ticaret anlaşması ve enerji paktı ortağın hedef payını büyütür', () => {
    const base = targetShares(g, 'TUR', 'energy').AZE;
    const trade = targetShares(withTreaty(g, 'TUR', 'AZE', 'trade'), 'TUR', 'energy').AZE;
    const pact = targetShares(withTreaty(g, 'TUR', 'AZE', 'energyPact'), 'TUR', 'energy').AZE;
    expect(trade).toBeGreaterThan(base * 1.2);
    expect(pact).toBeGreaterThan(trade);
    // enerji paktı yalnız enerjiyi etkiler
    expect(targetShares(withTreaty(g, 'TUR', 'USA', 'energyPact'), 'TUR', 'chips')).toEqual(targetShares(g, 'TUR', 'chips'));
  });

  it('yaptırımlı ya da savaşılan ülke hedef paya giremez', () => {
    const s: GameState = { ...g, sanctions: { 'TUR>RUS': { by: 'TUR', target: 'RUS', since: 0 } } };
    expect(targetShares(s, 'TUR', 'energy').RUS).toBeUndefined();
    expect(targetShares(s, 'RUS', 'industry').TUR).toBeUndefined();
  });

  it('bir yenilemede pay, hedefle farkının en çok üçte biri kadar kayar', () => {
    const s = withTreaty({ ...g, relations: { ...g.relations, 'AZE|TUR': 90, 'RUS|TUR': -80 } }, 'TUR', 'AZE', 'energyPact');
    expect(getRelation(s, 'TUR', 'RUS')).toBe(-80);
    const before = energy(s, 'TUR');
    const after = refreshShares(s, 'TUR', 'energy', before);
    const target = targetShares(s, 'TUR', 'energy');
    for (const id of new Set([...Object.keys(before.shares), ...Object.keys(after.shares), ...Object.keys(target)])) {
      const [was, is, goal] = [before.shares[id] ?? 0, after.shares[id] ?? 0, target[id] ?? 0];
      expect(Math.abs(is - was)).toBeLessThanOrEqual(Math.abs(goal - was) / 3 + 0.002);
    }
    expect(after.shares.AZE).toBeGreaterThan(before.shares.AZE);
    expect(after.shares.RUS).toBeLessThan(before.shares.RUS);
    expect(sum(after.shares)).toBeCloseTo(1, 3);
  });

  it('üç aylık yenileme, hedef değişmezse art arda üç aylık yenilemeyle aynı yere varır', () => {
    const s = withTreaty(g, 'TUR', 'AZE', 'energyPact');
    let monthly = energy(s, 'TUR');
    for (let i = 0; i < 3; i++) monthly = refreshShares(s, 'TUR', 'energy', monthly);
    const quarterly = refreshShares(s, 'TUR', 'energy', energy(s, 'TUR'), 3);
    for (const id in monthly.shares) expect(quarterly.shares[id] ?? 0).toBeCloseTo(monthly.shares[id], 2);
  });

  it('kesik tedarikçinin payı telafi tamamlanana dek yerinde kalır, sonra kayar', () => {
    const was = energy(g, 'TUR').shares.IRQ;
    const half = refreshShares(g, 'TUR', 'energy', { ...energy(g, 'TUR'), blocked: ['IRQ'], cut: was, adapt: 0.5 });
    expect(half.shares.IRQ).toBeCloseTo(was, 3);
    const full = refreshShares(g, 'TUR', 'energy', { ...energy(g, 'TUR'), blocked: ['IRQ'], cut: was, adapt: 1 });
    expect(full.shares.IRQ).toBeCloseTo((was * 2) / 3, 3);
    expect(sum(full.shares)).toBeCloseTo(1, 3);
  });

  it('açık satıcı kalmadıysa paylar değişmez', () => {
    const only: GoodSupply = { ...energy(g, 'TUR'), shares: { IRQ: 1 }, blocked: ['IRQ'], cut: 1, adapt: 1 };
    const alone = { ...g, countries: { TUR: g.countries.TUR, IRQ: g.countries.IRQ } };
    expect(refreshShares(alone, 'TUR', 'energy', only)).toBe(only);
  });
});

describe('ilhak', () => {
  const mentions = (s: GameState, id: string): string[] => {
    const t = s.trade!;
    const out: string[] = [];
    if (t.supply[id]) out.push('supply');
    for (const c in t.supply) for (const good of GOOD_IDS) if (id in t.supply[c][good].shares || t.supply[c][good].blocked.includes(id)) out.push(`${c}.${good}`);
    for (const good of GOOD_IDS) if (id in t.exports[good]) out.push(`exports.${good}`);
    if (t.losses[id]) out.push('losses');
    for (const [k, r] of Object.entries(t.restrictions)) if (r.by === id || r.target === id || k.includes(id)) out.push(k);
    for (const k in t.alerts) if (k.includes(id)) out.push(k);
    return out;
  };

  it.each([
    ['barışta', {}],
    ['kesinti sürerken', { blocked: ['IRQ'], cut: 0.13, adapt: 0.4 }],
  ])('oyuncu tedarikçisini ilhak edince üretimi, stoku ve payları ona geçer (%s)', (_label, patch) => {
    let s = withEnergy(g, 'TUR', patch);
    s = {
      ...s,
      trade: {
        ...s.trade!,
        losses: { IRQ: { energy: { lost: 0.3, adapt: 0.1 } } },
        restrictions: { 'IRQ>JOR:energy': { by: 'IRQ', target: 'JOR', good: 'energy', since: 0, until: null } },
        alerts: { 'cut:energy:IRQ': { day: 3, shown: 3 } },
      },
    };
    const was = energy(s, 'DEU').shares;
    const next = annex(s, 'TUR', 'IRQ');
    expect(mentions(next, 'IRQ')).toEqual([]);
    expect(dependency(next, 'TUR', 'energy')).toBeLessThan(dependency(s, 'TUR', 'energy'));
    expect(productionOf(next, 'TUR', 'energy')).toBe(6);
    expect(energy(next, 'DEU').shares.TUR ?? 0).toBeCloseTo((was.TUR ?? 0) + (was.IRQ ?? 0), 6);
    expect(energy(next, 'TUR').shares.TUR).toBeUndefined();
    expect(energy(next, 'TUR')).toMatchObject({ blocked: [], cut: 0, adapt: 0 });
    const left = Object.values(energy(next, 'TUR').shares);
    if (left.length > 0) expect(left.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 3);
    expect(energy(next, 'TUR').stock).toBeGreaterThanOrEqual(energy(s, 'TUR').stock);
    expect(energy(next, 'TUR').stock).toBeLessThanOrEqual(180);
  });

  it('üçüncü bir ülke ilhak ederse pay ona geçer', () => {
    const was = energy(g, 'TUR').shares;
    const next = annex(g, 'IRN', 'IRQ');
    expect(energy(next, 'TUR').shares.IRN).toBeCloseTo((was.IRN ?? 0) + was.IRQ, 6);
    expect(mentions(next, 'IRQ')).toEqual([]);
  });
});
