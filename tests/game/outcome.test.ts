import { describe, expect, it } from 'vitest';
import type { Chip } from '../../src/game/indicators';
import { outcomeOf } from '../../src/game/outcome';
import { powerText } from '../../src/game/shortReason';
import { runTile } from '../../src/game/tileCommands';
import { sendEnvoy } from '../../src/sim/diplomacy/actions';
import { capitalCostFor } from '../../src/sim/diplomacy/geopolitics';
import { adjustRelation, getRelation, guaranteeKey } from '../../src/sim/diplomacy/relations';
import { grantTreatyDirect } from '../../src/sim/diplomacy/treaties';
import { createGame } from '../../src/sim/game';
import { strength } from '../../src/sim/military/forces';
import { declareWar } from '../../src/sim/military/war';
import { sanctionImpact } from '../../src/sim/trade/view';
import type { Country, GameState } from '../../src/sim/types';
import { makeCountry } from '../helpers';
import { seal, setSupply, tradeWorld, war as tradeWar } from '../sim/trade/world';

const IDS = ['TUR', 'GRC', 'BGR', 'ITA', 'ESP', 'FRA', 'USA'];
const patch = (g: GameState, id: string, c: Partial<Country>): GameState => ({ ...g, countries: { ...g.countries, [id]: { ...g.countries[id], ...c } } });
const base = patch({ ...createGame(IDS.map((id) => makeCountry({ id, name: id, terrain: 'plains', gdp: id === 'USA' ? 2e13 : 4e11 })), 'TUR', { TUR: ['GRC', 'BGR'], GRC: ['TUR'], BGR: ['TUR'] }), blocs: {} }, 'TUR', { stability: 60, credibility: 80, threat: 0 });
const chip = (chips: Chip[], icon: string) => chips.find((c) => c.icon === icon)?.text;
const war = { kind: 'war', target: 'GRC' } as const;

describe('onay özeti', () => {
  it('ikinci abluka gücü böler: düşecek olan ilk abluka özette yazar', () => {
    const world = setSupply(tradeWorld(), 'TUR', {});
    const ships = (id: string, navy: number) => ({ ...world.countries[id], coastal: true, forces: { ...world.countries[id].forces, navy } });
    const countries = { ...world.countries, TUR: ships('TUR', 300), IRQ: ships('IRQ', 120), GEO: ships('GEO', 10) };
    const first = seal(tradeWar(tradeWar({ ...world, countries }, 'TUR', 'IRQ'), 'TUR', 'GEO'), 'TUR', 'IRQ');
    expect(outcomeOf(first, { kind: 'blockade', target: 'GEO' }).dropped).toEqual(['Abluka (IRQ)']);
    const strong = { ...first, countries: { ...first.countries, IRQ: ships('IRQ', 5) } };
    expect(outcomeOf(strong, { kind: 'blockade', target: 'GEO' }).dropped).toEqual([]);
    expect(outcomeOf(first, { kind: 'liftBlockade', target: 'IRQ' }).dropped).toEqual([]);
  });

  it('savaş: gerçekleşenle aynıdır; bozulan paktın bedeli ve savaşa girecek müttefik yazar', () => {
    const g = grantTreatyDirect(grantTreatyDirect(base, 'TUR', 'GRC', 'nonAggression'), 'GRC', 'BGR', 'alliance');
    const o = outcomeOf(g, war);
    const after = declareWar(g, 'TUR', 'GRC');
    expect(o.headings).toEqual(['Kazanç', 'Kayıp']);
    expect(o.enemies).toEqual(['BGR']);
    expect(o.dropped).toEqual(['Saldırmazlık']);
    expect(o.losses).toContainEqual({ icon: 'stability', text: '−10', tone: 'bad' });
    expect(o.losses).toContainEqual({ icon: 'credibility', text: `−${g.countries.TUR.credibility - after.countries.TUR.credibility}`, tone: 'bad' });
    expect(chip(o.losses, 'threat')).toBe(`+${after.countries.TUR.threat - g.countries.TUR.threat}`);
    expect(chip(o.losses, 'relation')).toBe(`−${getRelation(g, 'TUR', 'GRC') - getRelation(after, 'TUR', 'GRC')}`);
    expect(o.angry.map((a) => a.id)).toContain('ITA'); // söz bozmak bütün ilişkileri düşürür
    expect(o.angry.map((a) => a.id)).not.toContain('BGR'); // savaşa giren ayrıca sayılmaz
  });

  it('garantör, hami ve koalisyon üyeleri de savaşa girecekler arasındadır', () => {
    const guaranteed = { ...base, guarantees: { [guaranteeKey('ITA', 'GRC')]: { guarantor: 'ITA', target: 'GRC', since: 0 } } };
    expect(outcomeOf(guaranteed, war).enemies).toEqual(['ITA']);
    expect(outcomeOf(patch(base, 'GRC', { overlordId: 'ESP' }), war).enemies).toEqual(['ESP']);
    const coalition = { ...base, coalitions: { TUR: { targetId: 'TUR', members: ['FRA', 'USA'], formedDay: 0, lastInterventionDay: 0 } } };
    const expected = Object.values(declareWar(coalition, 'TUR', 'GRC').wars).map((w) => w.defender).filter((id) => id !== 'GRC').sort();
    expect(expected).toEqual(['FRA', 'USA']);
    expect(outcomeOf(coalition, war).enemies).toEqual(expected);
  });

  it('geçidi zorla açana savaşta pakt cezası yazmaz', () => {
    const g = grantTreatyDirect(base, 'TUR', 'GRC', 'nonAggression');
    const forced = { ...g, trade: { ...g.trade!, forced: { bosporus: { strait: 'bosporus', by: 'GRC', against: 'TUR', until: 90 } } } } as unknown as GameState;
    const o = outcomeOf(forced, war);
    expect(chip(o.losses, 'stability')).toBeUndefined();
    expect(chip(o.losses, 'credibility')).toBeUndefined();
  });

  it('savaş notları: arazi, ilhak tehdidi ve koalisyon eşiği', () => {
    const o = outcomeOf(patch(patch(base, 'GRC', { terrain: 'mountain' }), 'TUR', { threat: 50 }), war);
    expect(o.notes).toHaveLength(3);
    expect(o.notes[0]).toContain('%26');
    expect(o.notes[0]).not.toContain('Denizaşırı');
    const sea = (id: string) => ({ coastal: true, forces: { ...base.countries[id].forces, navy: 20 } });
    expect(outcomeOf(patch(patch(base, 'TUR', sea('TUR')), 'ITA', sea('ITA')), { kind: 'war', target: 'ITA' }).notes[0]).toContain('Denizaşırı');
    expect(o.notes[1]).toMatch(/ilhak.*tehdit/i);
    expect(o.notes[2]).toContain('oalisyon');
    expect(chip(o.gains, 'army')).toBe(powerText(strength(base.countries.TUR), strength(base.countries.GRC)));
  });

  it('ittifak: ordu kazanç, yükümlülük ve sermaye kayıp', () => {
    const g = adjustRelation(base, 'TUR', 'GRC', 90);
    const o = outcomeOf(g, { kind: 'treaty', target: 'GRC', type: 'alliance' });
    expect(chip(o.gains, 'army')).toBe('▲');
    expect(chip(o.losses, 'war')).toBe('Yükümlülük');
    expect(chip(o.losses, 'capital')).toBe(`−${capitalCostFor(g, 'alliance')}`);
    expect(o.notes.join(' ')).toContain('Savaş çağrısı');
  });

  it('yaptırım altındaki ülkeyle ticaret: cezalandıracak büyük güç bayrağıyla ve adıyla', () => {
    const g = { ...adjustRelation(base, 'TUR', 'GRC', 90), sanctions: { 'USA>GRC': { by: 'USA', target: 'GRC', since: 0 } } };
    const o = outcomeOf(g, { kind: 'treaty', target: 'GRC', type: 'trade' });
    expect(o.angry.map((a) => a.id)).toEqual(['USA']);
    expect(o.notes[0]).toBe('USA ikincil yaptırım uygular');
    expect(chip(o.gains, 'money')).toBe('▲');
    expect(o.gains.filter((c) => c.icon === 'relation')).toHaveLength(1); // sayısı bilinen etkinin oku yinelenmez
  });

  it('tepki listesi en çok altı, büyük düşüş önde; fazlası sayılır', () => {
    const many = createGame(['TUR', 'GRC', ...'ABCDEFGHI'].map((id) => makeCountry({ id, name: id })), 'TUR', { TUR: ['GRC'], GRC: ['TUR'] });
    const o = outcomeOf(grantTreatyDirect(many, 'TUR', 'GRC', 'nonAggression'), war);
    expect(o.angry).toHaveLength(6);
    expect(o.angryTotal).toBe(9);
    expect([...o.angry].sort((a, b) => a.delta - b.delta)).toEqual(o.angry);
  });

  it('yaptırım: iki tarafın kaybı ve bozulacak anlaşmalar', () => {
    const g = grantTreatyDirect(tradeWorld(), 'TUR', 'IRQ', 'trade');
    const o = outcomeOf(g, { kind: 'sanction', target: 'IRQ' });
    const impact = sanctionImpact(g, 'TUR', 'IRQ');
    expect(o.headings).toEqual(['Onlara', 'Sana']);
    expect(impact.ours[0].label).toBe('Enerji');
    expect(o.losses.some((c) => c.icon === 'supply' && c.text.startsWith('Enerji %36'))).toBe(true);
    expect(o.gains.length).toBeGreaterThan(0);
    expect(chip(o.losses, 'relation')).toBe('−30');
    expect(o.dropped).toEqual(['Ticaret']);
    expect(outcomeOf({ ...g, sanctions: { 'IRQ>TUR': { by: 'IRQ', target: 'TUR', since: 0 } } }, { kind: 'sanction', target: 'IRQ' }).notes[0]).toContain('zaten kesik');
  });

  it('yaptırımın rozetleri açığı ve satış kaybını yazar; ticaret yoksa bunu söyler', () => {
    const none = { energy: { shares: {} }, food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } };
    const s = setSupply(tradeWorld(), 'IRQ', { energy: { self: 1, shares: {} }, food: { self: 0.5, shares: { TUR: 0.6, DEU: 0.4 } }, industry: { self: 0.6, shares: { DEU: 1 } }, chips: { self: 0, shares: { TUR: 0.004, DEU: 0.996 } } });
    const only = setSupply(s, 'TUR', { food: { shares: {} }, industry: { shares: {} }, chips: { shares: {} } });
    // Irak enerji satışının %61'ini (× %1 × 0,75), Türkiye çip satışının tümünü (%1) ve gıda satışının %91'ini (× %4 × 0,75) yitirir
    const o = outcomeOf(only, { kind: 'sanction', target: 'IRQ' });
    expect(o.gains.map((c) => c.text)).toEqual(['Gıda %30', 'Yılda −%0,5']);
    expect(o.losses.map((c) => c.text).slice(0, 2)).toEqual(['Enerji %36', 'Yılda −%3,7']);
    let empty = tradeWorld(none);
    for (const id of ['DEU', 'IRQ', 'RUS', 'GEO', 'TUR']) empty = setSupply(empty, id, none);
    expect(outcomeOf(empty, { kind: 'sanction', target: 'GEO' }).notes).toEqual(['Aranızda kayda değer ticaret yok']);
  });

  it('iptal: ilişki ve itibar kaybı, giden yararlar; öteki geri almalar da kaybını söyler', () => {
    const g = sendEnvoy(grantTreatyDirect(base, 'TUR', 'GRC', 'alliance'), 'TUR', 'GRC').state;
    const o = outcomeOf(g, { kind: 'cancelTreaty', target: 'GRC', type: 'alliance' });
    expect(chip(o.losses, 'relation')).toBe('−20');
    expect(chip(o.losses, 'credibility')).toMatch(/^−\d+$/);
    expect(chip(o.losses, 'army')).toBe('▼');
    expect(chip(o.gains, 'war')).toBe('Yükümlülük biter');
    expect(o.dropped).toEqual([]);
    expect(outcomeOf(g, { kind: 'recallEnvoy', target: 'GRC' }).notes[0]).toContain('ermaye geri gelmez');
  });

  it('savaş ortak savunma bloğunu ve hedefe verilen garantiyi de bozar', () => {
    const nato = { id: 'nato', name: 'NATO', short: 'NATO', kind: 'defense' as const, leaderId: 'USA', members: ['USA', 'TUR', 'GRC', 'ITA'], formedDay: 0 };
    const g: GameState = { ...base, blocs: { nato }, guarantees: { [guaranteeKey('TUR', 'GRC')]: { guarantor: 'TUR', target: 'GRC', since: 0 } } };
    expect(declareWar(g, 'TUR', 'GRC').blocs.nato?.members ?? []).not.toContain('TUR');
    expect(outcomeOf(g, war).dropped).toEqual(['NATO üyeliği', 'Garanti']);
    expect(outcomeOf(g, { kind: 'revokeGuarantee', target: 'GRC' }).dropped).toEqual([]);
  });

  it('hedef dışındaki ülkeyle bozulan anlaşma ülkenin adıyla yazar', () => {
    // GRC'nin müttefiki BGR savaşa girer; onunla ticaret de biter
    const g = grantTreatyDirect(grantTreatyDirect(base, 'GRC', 'BGR', 'alliance'), 'TUR', 'BGR', 'trade');
    expect(outcomeOf(g, war)).toMatchObject({ enemies: ['BGR'], dropped: ['Ticaret (BGR)'] });
  });

  it('silah satışı ordu kaybı yazmaz: satıcının birlikleri azalmaz', () => {
    const sale = { kind: 'sellArms', target: 'GRC', unit: 'armor' } as const;
    const g = adjustRelation(base, 'TUR', 'GRC', 60);
    const after = runTile(g, sale);
    expect(after.ok).toBe(true);
    expect(after.state.countries.TUR.forces).toEqual(g.countries.TUR.forces);
    expect(chip(outcomeOf(g, sale).losses, 'army')).toBeUndefined();
  });

  it('nota ve ültimatom hedefin kaybını kazanç sütununda gösterir', () => {
    expect(chip(outcomeOf(base, { kind: 'note', target: 'GRC' }).gains, 'stability')).toMatch(/^Onlara −/);
    const strong = patch(base, 'TUR', { troops: 4e6, forces: { ...base.countries.TUR.forces, infantry: 4e6, armor: 50_000 } });
    const o = outcomeOf(strong, { kind: 'ultimatum', target: 'GRC', demand: 'reparations' });
    expect(o.gains.filter((c) => c.icon === 'money').length).toBeGreaterThan(0);
    expect(chip(o.losses, 'threat')).toMatch(/^\+/);
  });

  it('hesap durumu değiştirmez ve komutun sonucuyla aynı duruma dayanır', () => {
    const copy = structuredClone(base);
    outcomeOf(base, war);
    expect(base).toEqual(copy);
    expect(runTile(base, war).ok).toBe(true);
  });
});
