import { describe, expect, it } from 'vitest';
import { adviseFor } from '../../src/game/advisor';
import { adjustRelation, treatyKey } from '../../src/sim/diplomacy/relations';
import { createGame } from '../../src/sim/game';
import { declareWar } from '../../src/sim/military/war';
import type { Country, GameState, IncomingProposal } from '../../src/sim/types';
import { makeCountry } from '../helpers';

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
