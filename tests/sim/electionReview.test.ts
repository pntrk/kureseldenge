// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { adviseFor } from '../../src/game/advisor';
import { shownShare } from '../../src/game/elections';
import { getRelation } from '../../src/sim/diplomacy/relations';
import { electionShare, gratitude, settleElections } from '../../src/sim/elections/engine';
import { callBlock, endorse, endorseBlock, restoreElections, stepElections } from '../../src/sim/elections/player';
import { EVENTS } from '../../src/sim/events/catalog';
import type { Country, GameState, War } from '../../src/sim/types';
import { quiet, realStart } from '../realStart';

const patch = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
const war = Object.values(realStart('TUR').wars)[0];
const base = quiet({ ...realStart('TUR'), day: 1000 });
const fight = (s: GameState, attacker: string, defender: string, kind: War['kind']): GameState => ({ ...s, wars: { [[attacker, defender].sort().join('|')]: { ...war, attacker, defender, kind } } });
const ready = (p: Partial<Country> = {}) => patch(base, 'TUR', { nextElection: 1600, stability: 60, support: 55, diplomaticCapital: 80, ...p });
const greek = patch(ready(), 'GRC', { nextElection: 1100, support: 50 });

describe('seçim incelemesinin bulguları', () => {
  it('erken seçim bilerek kaybedilip desteği sıfırlamak için çağrılamaz', () => {
    expect(callBlock(ready())).toBeNull();
    expect(callBlock(ready({ support: 15 }))).toBe('Destek 40’ın altında');
  });
  it('taraf tutma sandıktan 30 gün önce kapanır', () => {
    expect(endorseBlock(patch(greek, 'GRC', { nextElection: 1030 }), 'GRC')).toBeNull();
    expect(endorseBlock(patch(greek, 'GRC', { nextElection: 1029 }), 'GRC')).toBe('Kampanya bitti');
  });
  it('farklı biten seçimin kazananı az minnet duyar', () => {
    expect([gratitude({ share: 54, needed: 45 }), gratitude({ share: 60, needed: 45 }), gratitude({ share: 30, needed: 45 })]).toEqual([15, 5, 5]);
    const s = endorse(greek, 'GRC', 1);
    const after = settleElections(s, [{ id: 'GRC', day: 1100, share: 70, needed: 45, won: true }]);
    expect(getRelation(after, 'TUR', 'GRC') - getRelation(s, 'TUR', 'GRC')).toBe(5);
  });
  it('savunma savaşında yaklaşan seçim ne uyarılır ne olay çıkarır', () => {
    const s = fight(patch(base, 'TUR', { nextElection: 1060, support: 38 }), 'GRC', 'TUR', 'land');
    expect(adviseFor(s).some((a) => a.id === 'election')).toBe(false);
    const fra = patch(base, 'FRA', { nextElection: 1090 });
    expect(EVENTS.electionPromises.eligible(fra, 'FRA')).toBe(true);
    expect(EVENTS.electionPromises.eligible(fight(fra, 'RUS', 'FRA', 'land'), 'FRA')).toBe(false);
  });
  it('savaşılan ülkede taraf tutulamaz, eski kayıt düşer', () => {
    expect(endorseBlock(fight(greek, 'TUR', 'GRC', 'naval'), 'GRC')).toBe('Savaştasınız');
    expect(stepElections(fight(endorse(greek, 'GRC', 1), 'TUR', 'GRC', 'naval')).elections!.backed).toEqual({});
  });
  it('oy 0–100 arasındadır; kaybedilen seçimin yazılan oyu eşiğin altındadır', () => {
    for (let day = 0; day < 60; day++) {
      const s = { ...base, day };
      expect(electionShare(s, 'TUR', 99.5)).toBeLessThanOrEqual(100);
      expect(electionShare(s, 'TUR', 0.5)).toBeGreaterThanOrEqual(0);
    }
    expect(shownShare({ share: 39.8, needed: 40, won: false })).toBe(39);
    expect(shownShare({ share: 40.2, needed: 40, won: true })).toBe(40);
  });
  it('son seçimi bilinmeyen ülkede bir yıl kuralı takvimden sayılır', () => {
    const usa = quiet(realStart('USA'));
    expect(callBlock(patch(usa, 'USA', { support: 60, stability: 70, diplomaticCapital: 90 }))).toMatch(/gün sonra$/);
  });
  it('hükümet krizi seçim vaat etmez; bozuk tutum kayıttan düşer', () => {
    expect(EVENTS.govCrisis.options[0].label).not.toContain('seçim');
    const past = [{ id: 'GRC', day: 5, share: 40, needed: 45, won: false, temper: 'foo' }];
    expect(restoreElections({ backed: {}, past }, base)!.past[0]).not.toHaveProperty('temper');
  });
});
