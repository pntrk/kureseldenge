import { describe, expect, it } from 'vitest';
import { adviseFor } from '../../src/game/advisor';
import { adjustRelation, getRelation, treatyKey } from '../../src/sim/diplomacy/relations';
import { createGame } from '../../src/sim/game';
import { declareWar } from '../../src/sim/military/war';
import { stepTrade } from '../../src/sim/trade/flow';
import type { Country, GameState, IncomingProposal } from '../../src/sim/types';
import { makeCountry } from '../helpers';
import { realWorld } from '../realWorld';
import { sanction, setSupply, tradeWorld } from '../sim/trade/world';

const world = () =>
  createGame(
    [makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' }), makeCountry({ id: 'BGR', name: 'Bulgaristan' })],
    'TUR',
    { TUR: ['GRC', 'BGR'], GRC: ['TUR'], BGR: ['TUR'] },
  );
const patch = (g: GameState, id: string, c: Partial<Country>): GameState => ({ ...g, countries: { ...g.countries, [id]: { ...g.countries[id], ...c } } });
const busy = (g: GameState): GameState => patch(g, 'TUR', { research: [{ techId: 'mil_infantry', progress: 0, cost: 100 }] });
const find = (g: GameState, id: string) => adviseFor(g, 10).find((a) => a.id === id);
const proposal: IncomingProposal = { id: 'p1', from: 'GRC', kind: 'treaty', treatyType: 'trade', createdDay: 0, expiresDay: 30, summary: 'Ticaret' } as IncomingProposal;

describe('danışmanın tedarik uyarıları', () => {
  const at = (s: GameState, id: string, relation: number) => adjustRelation(s, 'TUR', id, relation - getRelation(s, 'TUR', id));
  const base = () => at(at(at(setSupply(tradeWorld(), 'TUR', { energy: { shares: { IRQ: 0.6, RUS: 0.4 } }, industry: { self: 1, shares: {} }, chips: { self: 1, shares: {} }, food: { self: 1, shares: {} } }), 'IRQ', 30), 'RUS', 30), 'GEO', 30);
  const ids = (g: GameState) => adviseFor(g, Infinity).map((a) => a.id).filter((id) => /^(reliance|lowstock|route)-/.test(id));

  it('tek satıcı, düşük stok ve riskli yol; hepsi Ticaret penceresini açar', () => {
    expect(ids(base())).toEqual([]);
    const cold = at(base(), 'IRQ', 5);
    expect(find(cold, 'reliance-energy')).toMatchObject({ severity: 'warning', action: { kind: 'trade', tab: 'supply' }, text: expect.stringContaining('%43') });
    expect(find(at(setSupply(base(), 'TUR', { energy: { stock: 12 } }), 'RUS', -30), 'lowstock-energy')).toMatchObject({ severity: 'warning', text: expect.stringContaining('12 gün') });
    const inland = { ...realWorld(), playerId: 'LSO' };
    const lso = setSupply(inland, 'LSO', { energy: { self: 0.28, stock: 60, target: 60, shares: { SAU: 1 } }, industry: { self: 1, shares: {} }, chips: { self: 1, shares: {} }, food: { self: 1, shares: {} } });
    const tense = adjustRelation(adjustRelation(lso, 'LSO', 'SAU', 40), 'LSO', 'ZAF', -30 - getRelation(lso, 'LSO', 'ZAF'));
    expect(find(tense, 'route-energy')).toMatchObject({ severity: 'warning', text: expect.stringContaining('ile ilişki gergin') });
  });

  it('aynı anda en çok biri konuşur; yaklaşan seçimi ve tehlikeli komşuyu ekrandan itmez', () => {
    const cold = at(at(setSupply(base(), 'TUR', { energy: { stock: 12 } }), 'IRQ', -30), 'RUS', -30);
    expect(ids(cold)).toEqual(['reliance-energy']);
    const voting = patch(patch(at(cold, 'GEO', -60), 'GEO', { troops: 4_000_000, forces: { ...cold.countries.GEO.forces, infantry: 4_000_000 } }), 'TUR', { nextElection: cold.day + 10, support: 41 });
    expect(adviseFor(voting).map((a) => a.id)).toEqual(['threat-GEO', 'election', 'reliance-energy']);
  });

  it('kesinti varken yalnız kesinti uyarısı konuşur', () => {
    const cut = stepTrade({ ...sanction(at(at(base(), 'IRQ', -30), 'GEO', -30), 'IRQ', 'TUR'), day: 1 });
    expect(find(cut, 'supply-energy')).toBeDefined();
    expect(ids(cut)).toEqual([]);
  });
});

describe('danışman', () => {
  it('kaybedilen savaş kritik öneri verir ve askeri sekmeye götürür', () => {
    const g = declareWar(patch(world(), 'GRC', { troops: 2_000_000, forces: { ...world().countries.GRC.forces, infantry: 2_000_000 } }), 'GRC', 'TUR');
    expect(find(g, 'war-losing')).toMatchObject({ severity: 'critical', action: { kind: 'tab', tab: 'military' } });
  });

  it('istikrar 35 altındaysa kritik, ekonomi sekmesi', () => {
    expect(find(patch(world(), 'TUR', { stability: 30 }), 'stability')).toMatchObject({ severity: 'critical', action: { kind: 'tab', tab: 'economy' } });
    expect(find(world(), 'stability')).toBeUndefined();
  });

  it('borç GSYİH’nın %90’ını aşınca ya da hazine boşken borç varken uyarır', () => {
    const g = world();
    expect(find(patch(g, 'TUR', { debt: g.countries.TUR.gdp * 0.95 }), 'debt')?.severity).toBe('warning');
    expect(find(patch(g, 'TUR', { treasury: 0, debt: g.countries.TUR.gdp * 0.3 }), 'debt')?.severity).toBe('warning');
    expect(find(g, 'debt')).toBeUndefined();
  });

  it('sana düşman ve senden güçlü komşu için uyarır, o ülkeye götürür', () => {
    const strong = patch(world(), 'GRC', { troops: 2_000_000, forces: { ...world().countries.GRC.forces, infantry: 2_000_000 } });
    expect(find(adjustRelation(strong, 'TUR', 'GRC', -60), 'threat-GRC')).toMatchObject({ severity: 'warning', action: { kind: 'country', id: 'GRC' } });
    expect(find(adjustRelation(world(), 'TUR', 'GRC', -60), 'threat-GRC')).toBeUndefined();
  });

  it('90 gün içinde seçim varken destek 45 altındaysa uyarır', () => {
    const g = world();
    expect(find(patch(g, 'TUR', { nextElection: g.day + 60, support: 40 }), 'election')?.severity).toBe('warning');
    expect(find(patch(g, 'TUR', { nextElection: g.day + 200, support: 40 }), 'election')).toBeUndefined();
  });

  it('fırsatlar: bekleyen teklif, boş Ar-Ge yuvası, ticaret anlaşması olmayan dost ülke', () => {
    const g = world();
    expect(find({ ...g, incomingProposals: [proposal] }, 'proposals')).toMatchObject({ severity: 'opportunity', action: { kind: 'tab', tab: 'diplomacy' } });
    expect(find(g, 'research')).toMatchObject({ severity: 'opportunity', action: { kind: 'tab', tab: 'tech' } });
    expect(find(busy(g), 'research')).toBeUndefined();
    const friendly = adjustRelation(g, 'TUR', 'BGR', 50);
    expect(find(friendly, 'trade-BGR')).toMatchObject({ severity: 'opportunity', action: { kind: 'country', id: 'BGR' } });
    const traded = { ...friendly, treaties: { [treatyKey('trade', 'BGR', 'TUR')]: { type: 'trade' as const, a: 'BGR', b: 'TUR', since: 0 } } };
    expect(find(traded, 'trade-BGR')).toBeUndefined();
  });

  it('kesik mal: 15 günün altında kritik, üstünde uyarı; %5 altı kesinti öneri değildir', () => {
    const cut = stepTrade({ ...sanction(tradeWorld(), 'IRQ', 'TUR'), day: 1 });
    const stock = (days: number) => setSupply(cut, 'TUR', { energy: { stock: days * 0.5 } });
    expect(find(stock(80), 'supply-energy')).toMatchObject({ severity: 'warning', action: { kind: 'trade', tab: 'supply' } });
    expect(find(stock(8), 'supply-energy')?.severity).toBe('critical');
    expect(find(stock(0), 'supply-energy')?.severity).toBe('critical');
    expect(find(tradeWorld(), 'supply-energy')).toBeUndefined();
    const small = setSupply(tradeWorld(), 'TUR', { energy: { shares: { IRQ: 0.05, RUS: 0.95 } } });
    expect(find(stepTrade({ ...sanction(small, 'IRQ', 'TUR'), day: 1 }), 'supply-energy')).toBeUndefined();
  });

  it('kesinti bugün kalktıysa ertesi günü beklemeden öneri düşer', () => {
    const cut = stepTrade({ ...sanction(tradeWorld(), 'IRQ', 'TUR'), day: 1 });
    expect(find(cut, 'supply-energy')).toBeDefined();
    expect(find({ ...cut, sanctions: {} }, 'supply-energy')).toBeUndefined();
  });

  it('en büyük dost ticareti reddedecekse sıradaki kabul edecek ülke önerilir', () => {
    const friends = adjustRelation(adjustRelation(patch(world(), 'GRC', { gdp: 5e12 }), 'TUR', 'GRC', 60), 'TUR', 'BGR', 60);
    expect(find(friends, 'trade-GRC')).toBeDefined();
    const refused = sanction(friends, 'GRC', 'TUR');
    expect(find(refused, 'trade-GRC')).toBeUndefined();
    expect(find(refused, 'trade-BGR')).toBeDefined();
    expect(find(patch(refused, 'TUR', { diplomaticCapital: 0 }), 'trade-BGR')).toBeDefined(); // sermaye eksiği karşı tarafın cevabı değildir
  });

  it('bir zafer yolunda ilerleme %75’i geçince bilgi verir, hedeflere götürür', () => {
    const g = patch(world(), 'TUR', { gdp: world().countries.TUR.gdp * 2 });
    const near = { ...g, victory: { ...g.victory!, streaks: { economic: 200, peace: 0 } } };
    expect(find(near, 'victory-economic')).toMatchObject({ severity: 'info', action: { kind: 'goals' } });
    expect(find(g, 'victory-economic')).toBeUndefined();
  });

  it('önem sırasıyla en fazla üç öneri; oyuncusuz durumda boş', () => {
    const g = adjustRelation({ ...patch(world(), 'TUR', { stability: 30, nextElection: 30, support: 40 }), incomingProposals: [proposal] }, 'TUR', 'BGR', 50);
    const top = adviseFor(g);
    expect(top).toHaveLength(3);
    expect(top.map((a) => a.severity)).toEqual(['critical', 'warning', 'opportunity']);
    expect(adviseFor(createGame([makeCountry({ id: 'TUR' })], null))).toEqual([]);
  });
});
