import { describe, expect, it } from 'vitest';
import { capitalCostFor } from '../../../src/sim/diplomacy/geopolitics';
import { getRelation } from '../../../src/sim/diplomacy/relations';
import { declareWar } from '../../../src/sim/military/war';
import type { GameState } from '../../../src/sim/types';
import { openDraft, resolveDraft, stepUn } from '../../../src/sim/un/agenda';
import { unOf } from '../../../src/sim/un/council';
import { candidacyBlock, castVote, lobby, lobbyBlock, raiseBlock, raiseDraft, standForCouncil } from '../../../src/sim/un/player';
import { voteOf } from '../../../src/sim/un/vote';
import { realStart } from '../../realStart';

const war = (player: string): GameState => declareWar({ ...realStart(player), truces: {} }, 'ERI', 'DJI');
const capital = (s: GameState) => s.countries[s.playerId!].diplomaticCapital;
const poor = (s: GameState): GameState => ({ ...s, countries: { ...s.countries, [s.playerId!]: { ...s.countries[s.playerId!], diplomaticCapital: 2 } } });

describe('oyuncunun Konsey hamleleri', () => {
  const tur = war('TUR');

  it('tasarı getirir: sermaye düşer, mağdur saldırıya uğrayandır; masa doluyken ve nedensizken kilitlidir', () => {
    expect(raiseBlock(tur, 'ERI', 'condemn')).toBeNull();
    const s = raiseDraft(tur, 'ERI', 'condemn');
    expect(unOf(s).draft).toMatchObject({ kind: 'condemn', target: 'ERI', victim: 'DJI', by: 'TUR' });
    expect(capital(s)).toBe(capital(tur) - capitalCostFor(tur, 'unRaise'));
    expect(raiseBlock(s, 'ERI', 'ceasefire')).toBe('Masada tasarı var');
    expect(raiseDraft(s, 'ERI', 'ceasefire')).toBe(s);
    expect(raiseBlock(tur, 'DJI', 'condemn')).toBe('Nedeni yok');
    expect(raiseBlock(tur, 'TUR', 'condemn')).toBe('Kendi ülken');
    expect(raiseBlock(poor(tur), 'ERI', 'condemn')).toBe(`${capitalCostFor(tur, 'unRaise') - 2} sermaye eksik`);
  });

  it('oyuncunun getirdiği konuyu dünya yeniden getirmez', () => {
    const done = resolveDraft(raiseDraft({ ...tur, wars: { 'DJI|ERI': tur.wars['DJI|ERI'] }, nuclear: { ...tur.nuclear!, programs: {} } }, 'ERI', 'condemn'));
    let s = { ...done, un: { ...unOf(done), nextDay: 0 } };
    for (let d = 1; d <= 40; d++) s = stepUn({ ...s, day: d }) as typeof s;
    expect(unOf(s).draft).toBeNull();
    expect(unOf(s).past).toHaveLength(1);
  });

  it('getiren oyuncu evet, hedef olan oyuncu hayır demiş sayılır; seçimi bunu değiştirir', () => {
    const pak = raiseDraft(war('PAK'), 'ERI', 'condemn');
    expect(voteOf(pak, unOf(pak).draft!, 'PAK')).toBe('yes');
    expect(voteOf(castVote(pak, 'abstain'), unOf(castVote(pak, 'abstain')).draft!, 'PAK')).toBe('abstain');
    const against = openDraft(war('PAK'), 'SOM', 'condemn', 'PAK', 'IND');
    expect(voteOf(against, unOf(against).draft!, 'PAK')).toBe('no');
  });

  it('reddedilince aynı tasarı bir yıl kapalıdır', () => {
    const done = resolveDraft(raiseDraft(tur, 'ERI', 'condemn'));
    expect(raiseBlock({ ...done, day: done.day + 30 }, 'ERI', 'condemn')).toBe('Yakında oylandı');
    expect(raiseBlock({ ...done, day: done.day + 366 }, 'ERI', 'condemn')).toBeNull();
  });

  it('kulis üyenin oyunu çevirir; üye başına bir kez, soğuk üye dinlemez', () => {
    const s = openDraft(tur, 'SOM', 'condemn', 'ERI', 'DJI');
    const member = 'PAN';
    expect(lobbyBlock(s, member)).toBeNull();
    const once = lobby(s, member, -1);
    expect(capital(once)).toBe(capital(s) - capitalCostFor(s, 'unLobby'));
    expect(unOf(once).draft!.lobbied).toEqual({ PAN: -1 });
    expect(voteOf(once, unOf(once).draft!, member)).not.toBe('yes');
    expect(lobbyBlock(once, member)).toBe('Kulis yapıldı');
    expect(lobby(once, member, 1)).toBe(once);
    const cold = { ...s, relations: { ...s.relations, 'PAN|TUR': -50 } };
    expect(lobbyBlock(cold, member)).toBe('Seni dinlemez');
    expect(lobbyBlock(s, 'ERI')).toBe('Üye değil');
    expect(lobbyBlock(tur, member)).toBe('Tasarı yok');
    expect(lobbyBlock(poor(s), member)).toBe(`${capitalCostFor(tur, 'unLobby') - 2} sermaye eksik`);
  });

  it('getirenin ve hedefin oyu kulisle değişmez', () => {
    const s = openDraft(tur, 'SOM', 'condemn', 'PAK', 'IND');
    expect(lobbyBlock(s, 'SOM')).toBe('Kararı kesin');
    expect(lobbyBlock(s, 'PAK')).toBe('Kararı kesin');
  });

  it('üye olmayan oy veremez; üye oyunu değiştirebilir', () => {
    const s = openDraft(tur, 'SOM', 'condemn', 'ERI', 'DJI');
    expect(castVote(s, 'yes')).toBe(s);
    const pak = openDraft(war('PAK'), 'SOM', 'condemn', 'ERI', 'DJI');
    expect(unOf(castVote(castVote(pak, 'yes'), 'no')).draft!.myVote).toBe('no');
  });

  it('daimî oyuncunun hayırı vetodur; mağdurla arası açılır, itibarı düşer', () => {
    const s = castVote(openDraft(war('USA'), 'SOM', 'condemn', 'ERI', 'DJI'), 'no');
    const next = resolveDraft(s);
    expect(unOf(next).past[0]).toMatchObject({ outcome: 'vetoed', vetoes: ['USA'] });
    expect(getRelation(next, 'USA', 'DJI')).toBeCloseTo(getRelation(s, 'USA', 'DJI') - 10);
    expect(next.countries.USA.credibility).toBeCloseTo(s.countries.USA.credibility - 3);
  });

  it('adaylık: bir kez, üyeyken kapalı', () => {
    const s = standForCouncil(tur);
    expect(unOf(s).candidate).toBe(true);
    expect(capital(s)).toBe(capital(tur) - capitalCostFor(tur, 'unCandidacy'));
    expect(standForCouncil(s)).toBe(s);
    expect(candidacyBlock(s)).toBe('Adaysın');
    expect(candidacyBlock(war('PAK'))).toBe('Zaten üyesin');
    expect(candidacyBlock(war('CHN'))).toBe('Zaten üyesin');
  });
});
