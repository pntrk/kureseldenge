import { describe, expect, it } from 'vitest';
import { evaluateUltimatum, expireIncomingProposals, requestTechTransfer, respondToProposal } from '../../src/sim/diplomacy/actions';
import { evaluateArmsBuy } from '../../src/sim/diplomacy/arms';
import { adjustRelation, guaranteeKey, hasTreaty } from '../../src/sim/diplomacy/relations';
import { grantTreatyDirect, imposeSanction } from '../../src/sim/diplomacy/treaties';
import { applyEvent, eventOther } from '../../src/sim/events/apply';
import { EVENTS } from '../../src/sim/events/catalog';
import { createGame } from '../../src/sim/game';
import { annex } from '../../src/sim/military/combat';
import { stepCoalitionsAndProxyAid, truceUntil } from '../../src/sim/military/strategy';
import { manpowerTotal } from '../../src/sim/military/units';
import { canDeclareWar, declareWar, dropStaleWarCalls, isAtWar, NEGOTIATED_TRUCE_DAYS, proposePeace, respondToWarCall, warKey } from '../../src/sim/military/war';
import type { DiplomaticBloc, GameState } from '../../src/sim/types';
import { makeCountry } from '../helpers';

/** Herkes herkese komşu, oyuncu P. */
const world = (ids: string[]): GameState =>
  createGame(ids.map((id) => makeCountry({ id, name: `Ülke ${id}` })), 'P', Object.fromEntries(ids.map((id) => [id, ids.filter((x) => x !== id)])));
const patch = (g: GameState, id: string, p: Partial<GameState['countries'][string]>): GameState => ({
  ...g,
  countries: { ...g.countries, [id]: { ...g.countries[id], ...p } },
});

describe('barış ve ateşkes', () => {
  it('teklifle yapılan barış da ateşkes yazar: ertesi gün yeniden savaş açılamaz', () => {
    let g = declareWar(world(['P', 'A', 'B']), 'A', 'B');
    g = { ...g, day: 900 };
    const r = proposePeace(g, 'A', 'B');
    expect(r.result.accepted).toBe(true);
    expect(truceUntil(r.state, 'A', 'B')).toBe(900 + NEGOTIATED_TRUCE_DAYS);
    expect(canDeclareWar(r.state, 'A', 'B')).toContain('ateşkes');
  });
});

describe('sözünü çiğneyen saldırgan bedel öder', () => {
  it('müttefikine saldıran istikrar ve itibar kaybeder', () => {
    const g = grantTreatyDirect(world(['P', 'A', 'B']), 'P', 'A', 'alliance');
    const next = declareWar(g, 'P', 'A');
    expect(next.countries.P.stability).toBe(g.countries.P.stability - 10);
    expect(next.countries.P.credibility).toBeLessThan(g.countries.P.credibility);
    expect(next.log.some((e) => e.text.includes('İttifakı bozdun'))).toBe(true);
  });

  it('garanti verdiği ülkeye saldırınca garanti düşer ve aynı bedel ödenir', () => {
    const g0 = world(['P', 'A', 'B']);
    const g = { ...g0, guarantees: { [guaranteeKey('P', 'A')]: { guarantor: 'P', target: 'A', since: 0 } } };
    const next = declareWar(g, 'P', 'A');
    expect(next.guarantees).toEqual({});
    expect(next.countries.P.stability).toBe(g.countries.P.stability - 10);
  });

  it('kendi savunma bloğunun üyesine saldıran bloktan çıkar, kalan üyeler savunanı korur', () => {
    const bloc: DiplomaticBloc = { id: 'x', name: 'Pakt', short: 'PKT', kind: 'defense', leaderId: 'A', members: ['A', 'B', 'C'], formedDay: 0 };
    const next = declareWar({ ...world(['P', 'A', 'B', 'C']), blocs: { x: bloc } }, 'A', 'B');
    expect(next.blocs.x.members).toEqual(['B', 'C']);
    expect(next.blocs.x.leaderId).toBe('B');
    expect(isAtWar(next, 'A', 'C')).toBe(true);
  });
});

describe('oyuncu sorulmadan savaşa sokulmaz', () => {
  it('oyuncu kendiliğinden koalisyona yazılmaz ve onun adına yaptırım uygulanmaz', () => {
    let g = patch(world(['P', 'A', 'B', 'T']), 'T', { threat: 80 });
    for (const id of ['P', 'A', 'B']) g = adjustRelation(g, id, 'T', -60);
    const next = stepCoalitionsAndProxyAid({ ...g, day: 15 });
    expect(next.coalitions.T.members.sort()).toEqual(['A', 'B']);
    expect(Object.values(next.sanctions).some((s) => s.by === 'P')).toBe(false);
  });

  it('koalisyon müdahalesinde de müttefik oyuncuya sorulur', () => {
    const g = grantTreatyDirect(world(['P', 'A', 'T']), 'P', 'T', 'alliance');
    const next = declareWar(g, 'A', 'T', true);
    expect(isAtWar(next, 'A', 'P')).toBe(false);
    expect(next.pendingWarCall?.allyId).toBe('T');
  });

  it('aynı gün gelen ikinci çağrı sıraya girer, ilki yanıtlanınca sorulur', () => {
    let g = grantTreatyDirect(world(['P', 'A', 'B', 'X', 'Y']), 'P', 'X', 'alliance');
    g = grantTreatyDirect(g, 'P', 'Y', 'alliance');
    g = declareWar(declareWar(g, 'A', 'X'), 'B', 'Y');
    expect(isAtWar(g, 'B', 'P')).toBe(false);
    expect(g.pendingWarCall?.allyId).toBe('X');
    const second = respondToWarCall(g, false);
    expect(second.pendingWarCall?.allyId).toBe('Y');
    const done = respondToWarCall(second, true);
    expect(done.pendingWarCall).toBeNull();
    expect(isAtWar(done, 'B', 'P')).toBe(true);
  });

  it('sıradaki çağrının saldırganıyla zaten savaşa girildiyse yeniden sorulmaz', () => {
    let g = grantTreatyDirect(world(['P', 'A', 'X', 'Y']), 'P', 'X', 'alliance');
    g = grantTreatyDirect(g, 'P', 'Y', 'alliance');
    g = declareWar(declareWar(g, 'A', 'X'), 'A', 'Y');
    expect(respondToWarCall(g, true).pendingWarCall).toBeNull();
  });
});

describe('ilhak artık bırakmaz', () => {
  it('fetheden, yok olan ülkenin uydusu kalmaz; garantiler ve blok üyeliği temizlenir', () => {
    const bloc: DiplomaticBloc = { id: 'x', name: 'Pakt', short: 'PKT', kind: 'economic', leaderId: 'B', members: ['B', 'C', 'P'], formedDay: 0 };
    let g: GameState = patch(world(['P', 'A', 'B', 'C']), 'A', { overlordId: 'B' });
    g = { ...g, blocs: { x: bloc }, guarantees: { [guaranteeKey('C', 'B')]: { guarantor: 'C', target: 'B', since: 0 } } };
    const next = annex(g, 'A', 'B');
    expect(next.countries.A.overlordId).toBeNull();
    expect(next.guarantees).toEqual({});
    expect(next.blocs.x).toMatchObject({ leaderId: 'C', members: ['C', 'P'] });
  });

  it('kurbana saldıran başka ülkelerin müttefik savaşları da biter', () => {
    let g = grantTreatyDirect(world(['P', 'A', 'B', 'V', 'M']), 'V', 'M', 'alliance');
    g = declareWar(g, 'B', 'V');
    expect(isAtWar(g, 'B', 'M')).toBe(true);
    expect(warKey('B', 'M') in annex(g, 'A', 'V').wars).toBe(false);
  });
});

describe('olay mantığı', () => {
  it('darbe birlik kollarını gerçekten %20 azaltır', () => {
    const g = world(['P', 'A']);
    const c = applyEvent(g, 'coup', 'P', null, 0).countries.P;
    expect(c.forces.infantry).toBeCloseTo(g.countries.P.forces.infantry * 0.8);
    expect(c.troops).toBeCloseTo(manpowerTotal(c.forces));
  });

  it('savaşılan komşuyla sınır olayı, yakınlaşma ya da boru hattı çıkmaz', () => {
    let g = createGame([makeCountry({ id: 'P', exports: ['gas'] }), makeCountry({ id: 'A' })], 'P', { P: ['A'], A: ['P'] });
    g = declareWar(g, 'P', 'A');
    for (const kind of ['border', 'rapprochement', 'pipelineDeal'] as const) {
      expect(EVENTS[kind].eligible(g, 'P'), kind).toBe(false);
      expect(eventOther(g, kind, 'P', 1).otherId, kind).toBeNull();
    }
  });

  it('koalisyon krizi otoriter rejimde çıkmaz', () => {
    const g = world(['P', 'A']);
    expect(EVENTS.govCrisis.eligible(patch(g, 'P', { regime: 'authoritarian' }), 'P')).toBe(false);
    expect(EVENTS.govCrisis.eligible(patch(g, 'P', { regime: 'democracy' }), 'P')).toBe(true);
  });
});

describe('diplomasi ve teknoloji', () => {
  it('silahsızlandırılmış ülke silah ithal ederek kısıtı aşamaz', () => {
    const g = adjustRelation(patch(world(['P', 'A']), 'P', { treasury: 1e13, demilitarizedUntil: 500 }), 'P', 'A', 80);
    const r = evaluateArmsBuy(g, 'P', 'A', 'armor');
    expect(r).toMatchObject({ accepted: false, blocked: true });
    expect(r.reasons[0].label).toContain('Silahsızlandırma');
  });

  it('teknoloji transferi önkoşulu eksik teknolojiyi başlatmaz', () => {
    let g = patch(world(['P', 'A']), 'P', { treasury: 1e12 });
    g = adjustRelation(patch(g, 'A', { techs: ['mil_armor'] }), 'P', 'A', 80);
    const r = requestTechTransfer(g, 'P', 'A');
    expect(r.result.blocked).toBe(true);
    expect(r.state.countries.P.research).toEqual([]);
  });

  it('teknoloji transferi gerçekten hızlanan araştırmayı bildirir', () => {
    let g = patch(world(['P', 'A']), 'P', { treasury: 1e12, research: [{ techId: 'eco_digital', progress: 0, cost: 100 }] });
    g = adjustRelation(patch(g, 'A', { techs: ['mil_infantry'] }), 'P', 'A', 80);
    const r = requestTechTransfer(g, 'P', 'A');
    expect(r.state.countries.P.research[0].progress).toBeCloseTo(35);
    expect(r.state.log.at(-1)?.text).toContain('Dijital');
    expect(r.state.log.at(-1)?.text).not.toContain('Piyade');
  });

  it('araya yaptırım girince eski anlaşma teklifi kabul edilemez', () => {
    let g = world(['P', 'A']);
    g = { ...g, incomingProposals: [{ id: 'p1', from: 'A', kind: 'treaty', treatyType: 'trade', createdDay: 0, expiresDay: 60, summary: 'Ticaret' }] };
    const next = respondToProposal(imposeSanction(g, 'P', 'A'), 'p1', true);
    expect(hasTreaty(next, 'P', 'A', 'trade')).toBe(false);
    expect(next.incomingProposals).toEqual([]);
  });
});

describe('uydu ve çağrı tutarlılığı', () => {
  it('uydu, kendi efendisine karşı blok ya da ittifak savaşına çekilmez', () => {
    let g = grantTreatyDirect(world(['P', 'A', 'B', 'V']), 'B', 'V', 'alliance');
    g = patch(g, 'V', { overlordId: 'A' });
    const next = declareWar(g, 'A', 'B');
    expect(isAtWar(next, 'A', 'B')).toBe(true);
    expect(isAtWar(next, 'A', 'V')).toBe(false);
  });

  it('başkasının uydusu ya da kendi efendisi ültimatomla uydu yapılamaz', () => {
    const g = patch(world(['P', 'A', 'B']), 'A', { overlordId: 'B' });
    expect(evaluateUltimatum(g, 'P', 'A', 'vassalize').blocked).toBe(true);
    expect(evaluateUltimatum(patch(world(['P', 'A']), 'P', { overlordId: 'A' }), 'P', 'A', 'vassalize').blocked).toBe(true);
  });

  it('savaş aynı gün bittiyse çağrı sorulmadan düşer', () => {
    const g = declareWar(grantTreatyDirect(world(['P', 'A', 'X']), 'P', 'X', 'alliance'), 'A', 'X');
    expect(dropStaleWarCalls(g)).toBe(g);
    expect(dropStaleWarCalls({ ...g, wars: {} }).pendingWarCall).toBeNull();
  });

  it('geçersiz kalan teklif listeden düşer', () => {
    let g = world(['P', 'A']);
    g = { ...g, incomingProposals: [{ id: 'p1', from: 'A', kind: 'treaty', treatyType: 'trade', createdDay: 0, expiresDay: 60, summary: 'Ticaret' }] };
    expect(expireIncomingProposals(g)).toBe(g);
    expect(expireIncomingProposals(imposeSanction(g, 'P', 'A')).incomingProposals).toEqual([]);
  });
});

describe('olay seçenekleri gerçek sonucu söyler', () => {
  it.each([
    ['earthquake', 0, 'istikrar −2'],
    ['earthquake', 2, 'istikrar −5'],
    ['govCrisis', 0, 'istikrar −10'],
    ['govCrisis', 1, 'istikrar −5'],
    ['refugees', 0, 'istikrar −5'],
    ['refugees', 1, 'istikrar −10'],
    ['crisis', 1, 'istikrar −8'],
  ] as const)('%s, seçenek %i: %s', (kind, option, text) => {
    const g = world(['P', 'A']);
    const after = applyEvent(g, kind, 'P', 'A', option);
    expect(EVENTS[kind].options[option].label).toContain(text);
    expect(after.countries.P.stability - g.countries.P.stability).toBe(-Number(text.split('−')[1]));
  });
});
