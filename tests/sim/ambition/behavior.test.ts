import { describe, expect, it } from 'vitest';
import { militaryAction, runAi, topCountriesByGdp } from '../../../src/sim/ai';
import { chooseAmbition } from '../../../src/sim/ambition/engine';
import { pursueAmbition } from '../../../src/sim/ambition/conduct';
import { measure, warTemper } from '../../../src/sim/ambition/measure';
import { ambitionKnown } from '../../../src/sim/ambition/player';
import { enqueueIncomingProposal, pickIncomingOfferForPlayer } from '../../../src/sim/diplomacy/actions';
import { getRelation, hasTreaty, isGuaranteeing } from '../../../src/sim/diplomacy/relations';
import { grantTreatyDirect } from '../../../src/sim/diplomacy/treaties';
import { strength } from '../../../src/sim/military/forces';
import { attackOdds } from '../../../src/sim/military/odds';
import { isAtWar } from '../../../src/sim/military/war';
import type { Ambition, Country, GameState } from '../../../src/sim/types';
import { setSupply, tradeWorld } from '../trade/world';
import { ambitionWorld, at, patch, withAmbition } from './world';

const run = (s: GameState, id = 'MER') => runAi(s, id);
/** Aynı dünyanın hedefi olan ve olmayan (dinlenen) ikizleri. */
const twins = (s: GameState, id: string, a: Partial<Ambition> & Pick<Ambition, 'kind' | 'target'>): [GameState, GameState] => [withAmbition(s, id, a), { ...s, ambitions: { active: {}, rest: { [id]: 9999 } } }];

describe('boyun eğdirmek', () => {
  const [driven, idle] = twins(at(ambitionWorld(), 'MER', 'ZAY', -62), 'MER', { kind: 'dominate', target: 'ZAY' });
  const attacks = (s: GameState) => isAtWar(militaryAction(s, 'MER', topCountriesByGdp(s)), 'MER', 'ZAY');
  const exposedOn = (exposed: number, day: number) => ({ ...withAmbition(driven, 'MER', { kind: 'dominate', target: 'ZAY', exposed }), day });

  it('hedefteki komşuya karşı savaş eşiği gevşer', () => {
    expect(attacks(idle)).toBe(false); // −62: tutumun −70 eşiğine inmedi
    expect(attacks(driven)).toBe(true);
  });

  it('hedefi bu olmayan ülke, hedeflerin olduğu dünyada eskisinden temkinlidir', () => {
    const angry = (s: GameState, relation: number) => attacks(at(s, 'MER', 'ZAY', relation));
    expect(angry({ ...idle, ambitions: undefined }, -75)).toBe(true);
    expect(angry(idle, -75)).toBe(false);
    expect(angry(idle, -79)).toBe(true);
    expect(warTemper(idle, 'MER', 'ZAY')).toEqual({ hate: -78, ratio: 3 * 1.2 });
    expect(warTemper(driven, 'MER', 'ZAY')).toEqual({ hate: -58, ratio: 3 * 0.88 });
    expect(warTemper({ ...idle, ambitions: undefined }, 'MER', 'ZAY')).toEqual({ hate: -70, ratio: 3 });
  });

  it('ifşa edilen bir yıl boyunca tersine çekinir', () => {
    expect(attacks(exposedOn(0, 364))).toBe(false);
    expect(attacks(exposedOn(0, 365))).toBe(true);
    expect(attacks(at(exposedOn(0, 100), 'MER', 'ZAY', -75))).toBe(false); // hedefsizken savaşacağı öfkede bile
  });

  it('ateşkes altındaki komşuyu hedef almaz; savaşı ateşkesle biten hedefinden vazgeçer', () => {
    const truce = (s: GameState, until: number): GameState => ({ ...s, truces: { ...s.truces, 'MER|ZAY': until } });
    expect(chooseAmbition(idle, 'MER')?.kind).toBe('dominate');
    expect(chooseAmbition(truce(idle, idle.day + 1), 'MER')?.kind).not.toBe('dominate');
    expect(chooseAmbition(truce(idle, idle.day), 'MER')?.kind).toBe('dominate');
    expect(measure(driven, 'MER', driven.ambitions!.active.MER).void).toBe(false);
    expect(measure(truce(driven, driven.day + 1), 'MER', driven.ambitions!.active.MER).void).toBe(true);
  });

  it('gücü yetmiyorsa hedefi için silahlanır; yetiyorsa ya da hedefi yoksa silahlanmaz', () => {
    const rich = (s: GameState) => patch(s, 'MER', { treasury: 5e10 });
    const orders = (s: GameState) => militaryAction(s, 'MER', topCountriesByGdp(s)).recruitment.length;
    const half = (f: Country['forces']) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Math.round(v * 0.6)])) as unknown as Country['forces'];
    const strong = (s: GameState) => patch(rich(s), 'ZAY', { forces: half(s.countries.MER.forces) });
    const calm = (s: GameState) => at(s, 'MER', 'ZAY', -40); // komşu tehdidi sayılmayacak kadar
    expect(attackOdds(strong(driven), 'MER', 'ZAY')).toBeLessThan(warTemper(driven, 'MER', 'ZAY').ratio);
    expect(orders(calm(strong(idle)))).toBe(0);
    expect(orders(calm(strong(driven)))).toBeGreaterThan(0);
    expect(orders(calm(rich(driven)))).toBe(0);
  });

  it('gerilimi her turda tırmandırır', () => {
    const cool = (s: GameState) => at(s, 'MER', 'ZAY', -30);
    expect(getRelation(run(cool(driven)), 'MER', 'ZAY')).toBeCloseTo(-35, 6);
    expect(getRelation(run(cool(idle)), 'MER', 'ZAY')).toBeCloseTo(-30, 6);
  });
});

describe('garantinin caydırıcılığı', () => {
  it('yapay zekâ saldırmadan önce garantörleri de hesaba katar: komşuysa tam, uzaksa yarı', () => {
    const s = ambitionWorld();
    const odds = (guarantor: string, x = s) => attackOdds({ ...x, guarantees: { [`${guarantor}>ZAY`]: { guarantor, target: 'ZAY', since: 0 } } }, 'MER', 'ZAY');
    const power = (id: string) => strength(s.countries[id], s.customModels);
    expect(attackOdds(s, 'MER', 'ZAY')).toBeCloseTo(power('MER') / power('ZAY'), 6);
    expect(odds('GUC')).toBeCloseTo(power('MER') / (power('ZAY') + power('GUC')), 6);
    expect(odds('UZK')).toBeCloseTo(power('MER') / (power('ZAY') + power('UZK') / 2), 6);
    expect(odds('GUC', grantTreatyDirect(s, 'MER', 'GUC', 'alliance'))).toBeCloseTo(power('MER') / power('ZAY'), 6);
    expect(odds('GUC', grantTreatyDirect(s, 'ZAY', 'GUC', 'alliance'))).toBeCloseTo(power('MER') / (power('ZAY') + power('GUC')), 6); // iki kez sayılmaz
  });
});

describe('bloklar', () => {
  const bloc = (s: GameState, kind: 'defense' | 'economic', members: string[]): GameState => ({ ...s, blocs: { B: { id: 'B', name: 'B', short: 'B', kind, leaderId: members[0], members, foundedDay: 0 } as never } });
  const hateful = at(ambitionWorld(), 'MER', 'ZAY', -95);
  const attacks = (s: GameState) => isAtWar(militaryAction(s, 'MER', topCountriesByGdp(s)), 'MER', 'ZAY');

  it('ülke, blok ortağına ne kadar kızsa da savaş açmaz ve onu gözüne kestirmez', () => {
    expect(attacks(hateful)).toBe(true);
    expect(attacks(bloc(hateful, 'economic', ['MER', 'ZAY']))).toBe(false);
    const greedy = { ...hateful, personalities: { ...hateful.personalities, MER: 'expansionist' as const } };
    expect(chooseAmbition(greedy, 'MER')?.kind).toBe('dominate');
    expect(chooseAmbition(bloc(greedy, 'economic', ['MER', 'ZAY']), 'MER')?.kind).not.toBe('dominate');
  });

  it('hedefin savunma bloğundan savaşa girecek dört ülke de hesaba katılır', () => {
    const power = (id: string) => strength(hateful.countries[id], hateful.customModels);
    const guarded = bloc(hateful, 'defense', ['UZK', 'ZAY']);
    expect(attackOdds(guarded, 'MER', 'ZAY')).toBeCloseTo(power('MER') / (power('ZAY') + power('UZK') / 2), 6);
    expect(attacks(guarded)).toBe(false);
    expect(attackOdds(bloc(hateful, 'economic', ['UZK', 'ZAY']), 'MER', 'ZAY')).toBeCloseTo(power('MER') / power('ZAY'), 6);
  });
});

describe('çevrelemek', () => {
  it('rakibin soğuk komşusuna garanti verir; hedefsizken vermez', () => {
    const base = at(at(at(ambitionWorld(), 'UZK', 'GUC', -20), 'UZK', 'MER', 8), 'MER', 'GUC', -20);
    const [driven, idle] = twins(base, 'UZK', { kind: 'contain', target: 'GUC' });
    expect(isGuaranteeing(run(driven, 'UZK'), 'UZK', 'MER')).toBe(true);
    expect(isGuaranteeing(run(idle, 'UZK'), 'UZK', 'MER')).toBe(false);
    const cold = pursueAmbition(at(driven, 'UZK', 'MER', 2), 'UZK');
    expect(isGuaranteeing(cold, 'UZK', 'MER')).toBe(false);
    expect(getRelation(cold, 'UZK', 'MER')).toBeCloseTo(5, 6); // önce yanaşır
  });
});

describe('korunmak', () => {
  const world = at(at(ambitionWorld(), 'MER', 'GUC', -60), 'MER', 'UZK', 30);
  it('güçlü bir dost garantör olur', () => {
    const [driven, idle] = twins(patch(world, 'UZK', { gdp: 5e12, forces: { ...world.countries.GUC.forces } }), 'MER', { kind: 'shelter', target: 'GUC' });
    expect(isGuaranteeing(run(driven), 'UZK', 'MER')).toBe(true);
    expect(isGuaranteeing(run(idle), 'UZK', 'MER')).toBe(false);
  });

  it('tehdidin dostu ya da arası soğuk olan garantör olmaz', () => {
    const strong = patch(world, 'UZK', { gdp: 5e12, forces: { ...world.countries.GUC.forces } });
    const [driven] = twins(strong, 'MER', { kind: 'shelter', target: 'GUC' });
    expect(isGuaranteeing(run(grantTreatyDirect(driven, 'UZK', 'GUC', 'alliance')), 'UZK', 'MER')).toBe(false);
    expect(isGuaranteeing(run(at(driven, 'MER', 'UZK', 5)), 'UZK', 'MER')).toBe(false);
  });

  it('en uygun koruyucu oyuncuysa ondan ister', () => {
    let s = patch(ambitionWorld(), 'OYN', { gdp: 5e12, forces: { ...ambitionWorld().countries.GUC.forces } });
    s = at(at(at(s, 'MER', 'GUC', -60), 'MER', 'UZK', -10), 'MER', 'OYN', 30);
    const asked = run({ ...withAmbition(s, 'MER', { kind: 'shelter', target: 'GUC' }), day: 30 });
    expect(asked.incomingProposals).toEqual([expect.objectContaining({ from: 'MER', kind: 'protect', summary: 'Koruma isteği' })]);
    expect(run(asked).incomingProposals).toHaveLength(1);
  });
});

describe('ekonomik hedefler', () => {
  it('öne geçmek isteyen askerî harcamayı altyapıya kaydırır; savaşta kaydırmaz', () => {
    const world = ambitionWorld();
    const small = patch(world, 'MER', { army: { ...world.countries.MER.army!, pay: 0 } }); // gideri payının altında kalan ordu
    const [tight] = twins(world, 'MER', { kind: 'surpass', target: 'OYN', base: 0.5 });
    expect(run(tight).countries.MER.spending.military).toBe(0.02); // ordusunu parasız bırakmaz
    const [driven, idle] = twins(small, 'MER', { kind: 'surpass', target: 'OYN', base: 0.5 });
    expect(run(driven).countries.MER.spending).toMatchObject({ military: 0.015, infrastructure: 0.045 });
    expect(run(idle).countries.MER.spending).toMatchObject({ military: 0.02, infrastructure: 0.04 });
    expect(run(patch(driven, 'MER', { spending: { ...driven.countries.MER.spending, military: 0.01 } })).countries.MER.spending.military).toBe(0.01);
    const war = { attacker: 'GUC', defender: 'MER', since: 0, control: 0, kind: 'land' as const, attackerStance: 'balanced' as const, defenderStance: 'balanced' as const, attackerCasualties: 0, defenderCasualties: 0 };
    expect(run({ ...driven, wars: { 'GUC|MER': war } }).countries.MER.spending.military).toBe(0.02);
  });

  it('kendine yetmek isteyen yerli üretime %30 beklemeden başlar', () => {
    const base: GameState = { ...tradeWorld(), personalities: {} };
    let s = setSupply(base, 'GEO', { energy: { self: 0.5, shares: { RUS: 0.52, IRQ: 0.48 } }, food: { self: 1, shares: {} }, industry: { self: 1, shares: {} }, chips: { self: 1, shares: {} } });
    s = at(patch(s, 'GEO', { treasury: 1e11 }), 'GEO', 'RUS', -20);
    const [driven, idle] = twins(s, 'GEO', { kind: 'selfRely', target: 'RUS', good: 'energy', base: 0.3 });
    expect(run(driven, 'GEO').trade!.programs?.GEO?.good).toBe('energy');
    expect(run(idle, 'GEO').trade!.programs?.GEO).toBeUndefined();
  });

  it('dost çemberi arayan iki ticaret ortağına daha yer açar', () => {
    let s = at(ambitionWorld(), 'MER', 'ZAY', 36);
    const filler = Array.from({ length: 7 }, (_, i) => `D${i}`);
    for (const id of filler) s = { ...s, countries: { ...s.countries, [id]: { ...s.countries.UZK, id, name: id } } };
    for (const id of filler) s = grantTreatyDirect(s, 'MER', id, 'trade');
    const [driven, idle] = twins(grantTreatyDirect(s, 'MER', 'ZAY', 'nonAggression'), 'MER', { kind: 'circle', target: null, base: 0 });
    expect(hasTreaty(run(idle), 'MER', 'ZAY', 'trade')).toBe(false);
    expect(hasTreaty(run(driven), 'MER', 'ZAY', 'trade')).toBe(true);
  });

  it('dost çemberi arayan önce bölgesiyle anlaşır', () => {
    const s = at(at({ ...ambitionWorld(), neighbors: { ...ambitionWorld().neighbors, MER: ['ZAY'], ZAY: ['MER'], GUC: ['UZK'] } }, 'MER', 'ZAY', 36), 'MER', 'UZK', 38);
    const signed = (x: GameState) => Object.values(run(x).treaties).filter((t) => t.type === 'trade').map((t) => (t.a === 'MER' ? t.b : t.a));
    const nap = (x: GameState) => ({ ...x, treaties: { ...grantTreatyDirect(x, 'MER', 'ZAY', 'nonAggression').treaties } });
    const [driven, idle] = twins(nap(s), 'MER', { kind: 'circle', target: null, base: 0 });
    expect(signed(idle)).toEqual(['UZK']);
    expect(signed(driven)).toEqual(['ZAY']);
  });
});

describe('oyuncuya giden teklif', () => {
  it('çevreleyen güç, rakibine karşı oyuncuya önce ittifak önerir ve nedenini yazar', () => {
    const s = { ...at(at(at(ambitionWorld(), 'UZK', 'GUC', -40), 'OYN', 'GUC', -40), 'OYN', 'UZK', 70), day: 60 };
    const [driven, idle] = twins(s, 'UZK', { kind: 'contain', target: 'GUC' });
    const offer = pickIncomingOfferForPlayer(driven, 'UZK')!;
    expect(offer).toMatchObject({ treatyType: 'alliance', summary: expect.stringContaining('GUC tehdidine karşı') });
    expect(ambitionKnown(driven, 'UZK')).toBe(false);
    expect(ambitionKnown(enqueueIncomingProposal(driven, offer), 'UZK')).toBe(true); // nedenini söyleyen niyetini de söylemiştir
    expect(pickIncomingOfferForPlayer(idle, 'UZK')?.treatyType).not.toBe('alliance');
  });
});
