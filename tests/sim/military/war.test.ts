import { describe, expect, it } from 'vitest';
import { adjustRelation, getRelation, hasTreaty } from '../../../src/sim/diplomacy/relations';
import { proposeTreaty } from '../../../src/sim/diplomacy/treaties';
import { createGame } from '../../../src/sim/game';
import { annex } from '../../../src/sim/military/combat';
import { canChangeDoctrine, canDeclareWar, CONQUEST_REST_DAYS, conquestKey, declareWar, setDoctrine, setWarStance, evaluatePeace, isAtWar, proposePeace, warKey } from '../../../src/sim/military/war';
import { makeCountry } from '../../helpers';

const world = () => {
  const g = createGame(['A', 'B', 'C', 'D'].map((id) => makeCountry({ id, name: `Ülke ${id}` })), 'A', { A: ['B'], B: ['A', 'C'], C: ['B'], D: [] });
  return proposeTreaty(proposeTreaty(g, 'B', 'C', 'trade').state, 'B', 'D', 'trade').state;
};

describe('savaş ve barış', () => {
  it('komşuya savaş ilanı: anlaşmalar düşer, ilişki −50, savaş eklenir', () => {
    let g = proposeTreaty(world(), 'A', 'B', 'trade').state;
    g = declareWar(g, 'A', 'B');
    expect(isAtWar(g, 'B', 'A')).toBe(true);
    expect(hasTreaty(g, 'A', 'B', 'trade')).toBe(false);
    expect(getRelation(g, 'A', 'B')).toBe(-40);
    expect(g.wars[warKey('A', 'B')]).toEqual({
      attacker: 'A',
      defender: 'B',
      since: 0,
      control: 0,
      kind: 'land',
      attackerStance: 'balanced',
      defenderStance: 'defense',
      attackerCasualties: 0,
      defenderCasualties: 0,
    });
    expect(g.log.at(-1)?.text).toContain('savaş ilan ettin');
  });

  it('geçersiz savaş ilanları nedenleriyle reddedilir ve durum değişmez', () => {
    const g = world();
    expect(canDeclareWar(g, 'A', 'A')).toBe('Kendine savaş ilan edilemez');
    expect(canDeclareWar(g, 'A', 'XXX')).toBe('Bilinmeyen ülke');
    expect(canDeclareWar(g, 'A', 'C')).toBe('Ortak kara sınırı yok ve denizaşırı erişim mümkün değil');
    expect(declareWar(g, 'A', 'C')).toBe(g);
    expect(canDeclareWar(declareWar(g, 'A', 'B'), 'A', 'B')).toBe('Zaten savaştasınız');
  });

  it('denizaşırı savaş: iki taraf kıyıdaysa ve saldıranın en az 5 gemisi varsa', () => {
    const sea = (navy: number) =>
      createGame(
        [
          makeCountry({ id: 'A', coastal: true, forces: { infantry: 100_000, armor: 0, air: 0, navy, drones: 0 } }),
          makeCountry({ id: 'D', coastal: true }),
        ],
        'A',
        { A: [], D: [] },
      );
    expect(canDeclareWar(sea(4), 'A', 'D')).toBe('Denizaşırı harekât için en az 5 savaş gemisi gerekir');
    const g = declareWar(sea(5), 'A', 'D');
    expect(g.wars[warKey('A', 'D')].kind).toBe('naval');
    expect(g.log.at(-1)?.text).toContain('denizaşırı savaş ilan ettin');
  });

  it('savaş duruşu ve doktrin değişimi; doktrin 180 gün beklemeli', () => {
    let g = setWarStance(declareWar(world(), 'A', 'B'), 'B', 'A', 'assault');
    expect(g.wars[warKey('A', 'B')].defenderStance).toBe('assault');
    g = { ...g, day: 1000 };
    const before = g.countries.A.doctrine;
    const next = before === 'defense' ? 'maneuver' : 'defense';
    g = setDoctrine(g, 'A', next);
    expect(g.countries.A.doctrine).toBe(next);
    expect(canChangeDoctrine(g, 'A')).toBe(180);
    expect(setDoctrine(g, 'A', before)).toBe(g);
  });

  it('asıl savaş barışla ya da ilhakla bitince müttefik yan savaşları da biter', () => {
    const allied = () => {
      let g = adjustRelation(adjustRelation(world(), 'B', 'C', 50), 'B', 'D', 50);
      g = proposeTreaty(proposeTreaty(g, 'B', 'C', 'alliance').state, 'B', 'D', 'alliance').state;
      return declareWar(g, 'A', 'B');
    };
    const g = allied();
    expect(g.wars[warKey('A', 'D')].allyOf).toBe('B');
    expect(g.wars[warKey('A', 'B')].allyOf).toBeUndefined();
    // barış
    const old = { ...g, day: 2000 };
    const peace = proposePeace(old, 'A', 'B');
    expect(peace.result.accepted).toBe(true);
    expect(Object.keys(peace.state.wars)).toEqual([]);
    expect(peace.state.log.some((e) => e.text.includes('müttefik savaşı sona erdi'))).toBe(true);
    // ilhak: kazanan iki yıl dinlenir
    const won = annex(allied(), 'A', 'B');
    expect(Object.keys(won.wars)).toEqual([]);
    expect(won.cooldowns[conquestKey('A')]).toBe(CONQUEST_REST_DAYS);
  });

  it('savunanın müttefikleri savaşa girer (komşu olmasa da)', () => {
    let g = world();
    g = adjustRelation(adjustRelation(g, 'B', 'C', 50), 'B', 'D', 50);
    g = proposeTreaty(proposeTreaty(g, 'B', 'C', 'alliance').state, 'B', 'D', 'alliance').state;
    g = declareWar(g, 'A', 'B');
    expect(isAtWar(g, 'A', 'C')).toBe(true);
    expect(isAtWar(g, 'A', 'D')).toBe(true);
    expect(g.wars[warKey('A', 'C')].attacker).toBe('A');
  });

  it('savaşa giren müttefikin saldıranla anlaşmaları düşer; savaştakiler arasında anlaşma teklif edilemez', () => {
    let g = world();
    g = adjustRelation(adjustRelation(adjustRelation(g, 'B', 'C', 50), 'A', 'C', 30), 'A', 'B', 0);
    g = proposeTreaty(g, 'B', 'C', 'alliance').state;
    g = proposeTreaty(proposeTreaty(g, 'A', 'C', 'trade').state, 'A', 'C', 'nonAggression').state;
    g = declareWar(g, 'A', 'B');
    expect(isAtWar(g, 'A', 'C')).toBe(true);
    expect(hasTreaty(g, 'A', 'C', 'trade')).toBe(false);
    expect(hasTreaty(g, 'A', 'C', 'nonAggression')).toBe(false);
    const { state, result } = proposeTreaty(g, 'C', 'A', 'trade');
    expect(result.accepted).toBe(false);
    expect(result.reasons.map((r) => r.label)).toEqual(['Savaştasınız']);
    expect(state).toBe(g);
  });

  it('saldırmazlık paktını bozmak istikrar ve herkesle ilişki kaybettirir', () => {
    let g = adjustRelation(world(), 'A', 'B', 20);
    g = proposeTreaty(g, 'A', 'B', 'nonAggression').state;
    const before = g.countries.A.stability;
    g = declareWar(g, 'A', 'B');
    expect(g.countries.A.stability).toBe(before - 10);
    expect(getRelation(g, 'A', 'C')).toBe(-10);
  });

  it('uzayan savaşta "Savaş yorgunluğu" barışı kazanan için de kabul edilebilir kılar', () => {
    let g = adjustRelation(declareWar(world(), 'A', 'B'), 'A', 'B', -50); // ilişki −100
    g = { ...g, wars: { ...g.wars, [warKey('A', 'B')]: { ...g.wars[warKey('A', 'B')], control: 60 } } };
    expect(evaluatePeace(g, 'B', 'A').accepted).toBe(false); // A kazanıyor, savaş yeni
    const late = evaluatePeace({ ...g, day: 1095 }, 'B', 'A');
    expect(late.reasons.find((r) => r.label === 'Savaş yorgunluğu')?.amount).toBeCloseTo(730 / 30);
    expect(late.accepted).toBe(true);
    expect(evaluatePeace({ ...g, day: 200 }, 'B', 'A').reasons.find((r) => r.label === 'Savaş yorgunluğu')?.amount).toBe(0);
  });

  it('barış: kaybeden tarafın kabulü nedenleriyle', () => {
    let g = declareWar(world(), 'A', 'B');
    g = { ...g, wars: { ...g.wars, [warKey('A', 'B')]: { ...g.wars[warKey('A', 'B')], control: 60 } } };
    const toLoser = evaluatePeace(g, 'A', 'B');
    expect(toLoser.accepted).toBe(true);
    expect(toLoser.reasons.reduce((s, r) => s + r.amount, 0)).toBe(toLoser.score);
    const toWinner = evaluatePeace(g, 'B', 'A');
    expect(toWinner.accepted).toBe(false);
    const { state } = proposePeace(g, 'A', 'B');
    expect(isAtWar(state, 'A', 'B')).toBe(false);
    expect(state.log.at(-1)?.text).toContain('barış');
    expect(evaluatePeace(world(), 'A', 'B').reasons.map((r) => r.label)).toEqual(['Savaşta değilsiniz']);
  });
});
