import { describe, expect, it } from 'vitest';
import { militaryAction, topCountriesByGdp } from '../../../src/sim/ai';
import { chooseAmbition } from '../../../src/sim/ambition/engine';
import { measure, warTemper } from '../../../src/sim/ambition/measure';
import { evaluateUltimatum } from '../../../src/sim/diplomacy/actions';
import { grantTreatyDirect } from '../../../src/sim/diplomacy/treaties';
import { applyEvent } from '../../../src/sim/events/apply';
import { createGame } from '../../../src/sim/game';
import { annex } from '../../../src/sim/military/combat';
import { isAtWar } from '../../../src/sim/military/war';
import { ARSENALS, createNuclear, restoreNuclear } from '../../../src/sim/nuclear/catalog';
import { dares, isArmed, shieldOf, UMBRELLA_RATIO, warheadsOf } from '../../../src/sim/nuclear/shield';
import type { GameState } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';
import { at, patch, withAmbition } from '../ambition/world';
import { arm, nuclearWorld, withProgram } from './world';

const guarantee = (s: GameState, guarantor: string, target: string): GameState => ({ ...s, guarantees: { ...s.guarantees, [`${guarantor}>${target}`]: { guarantor, target, since: 0 } } });
const bloc = (s: GameState, members: string[]): GameState => ({ ...s, blocs: { ...s.blocs, sav: { id: 'sav', name: 'Savunma', short: 'SAV', kind: 'defense', members } as unknown as GameState['blocs'][string] } });

describe('nükleer tablo', () => {
  it('dokuz ülke silahla başlar, İran bilinen bir programla; olmayan ülke yazılmaz', () => {
    expect(Object.keys(ARSENALS).sort()).toEqual(['CHN', 'FRA', 'GBR', 'IND', 'ISR', 'PAK', 'PRK', 'RUS', 'USA']);
    const s = createGame([makeCountry({ id: 'RUS' }), makeCountry({ id: 'IRN' }), makeCountry({ id: 'TUR' })], 'TUR', {}, {}, {}, 1, 'standard', { personalities: true });
    expect(isArmed(s, 'RUS')).toBe(true);
    expect(warheadsOf(s, 'RUS')).toBe(5459);
    expect(warheadsOf(s, 'TUR')).toBe(0);
    expect(Object.keys(s.nuclear!.arms)).toEqual(['RUS']);
    expect(s.nuclear!.programs).toEqual({ IRN: { since: 0, progress: 0.35, known: true } });
  });

  it('tutumlar kapalıysa nükleer kural yoktur', () => {
    const s = createGame([makeCountry({ id: 'RUS' })], null, {}, {}, {}, 1);
    expect(s.nuclear).toBeUndefined();
    expect(isArmed(s, 'RUS')).toBe(false);
    expect(dares(s, 'TUR', 'RUS')).toBe(1);
  });
});

describe('kalkan', () => {
  const s = arm(nuclearWorld(), 'GUC');

  it('kendi silahı, müttefik, garantör, bağlı olunan güç ve savunma bloğu korur', () => {
    expect(shieldOf(s, 'GUC')).toEqual({ by: 'GUC', own: true });
    expect(shieldOf(s, 'ZAY')).toBeNull();
    const umbrella = { by: 'GUC', own: false };
    expect(shieldOf(grantTreatyDirect(s, 'GUC', 'ZAY', 'alliance'), 'ZAY', 'MER')).toEqual(umbrella);
    expect(shieldOf(guarantee(s, 'GUC', 'ZAY'), 'ZAY', 'MER')).toEqual(umbrella);
    expect(shieldOf(patch(s, 'ZAY', { overlordId: 'GUC' }), 'ZAY', 'MER')).toEqual(umbrella);
    expect(shieldOf(bloc(s, ['GUC', 'ZAY']), 'ZAY', 'MER')).toEqual(umbrella);
  });

  it('tehdidin kendisi, müttefiki ya da blok ortağı koruyucu sayılmaz', () => {
    const allied = grantTreatyDirect(s, 'GUC', 'ZAY', 'alliance');
    expect(shieldOf(allied, 'ZAY', 'GUC')).toBeNull();
    expect(shieldOf(grantTreatyDirect(allied, 'GUC', 'MER', 'alliance'), 'ZAY', 'MER')).toBeNull();
    expect(shieldOf(bloc(s, ['GUC', 'ZAY', 'MER']), 'ZAY', 'MER')).toBeNull();
  });

  it('birden çok koruyucudan envanteri büyük olan yazılır', () => {
    const two = arm(s, 'UZK');
    const more = { ...two, nuclear: { ...two.nuclear!, arms: { ...two.nuclear!.arms, UZK: { base: 900, since: 0 } } } };
    expect(shieldOf(guarantee(guarantee(more, 'GUC', 'ZAY'), 'UZK', 'ZAY'), 'ZAY')!.by).toBe('UZK');
  });

  it('caydırma: silahlıya sonsuz, şemsiyeye 1,5 kat, silahlı saldırgana da aynı', () => {
    expect(dares(s, 'MER', 'GUC')).toBe(Infinity);
    expect(dares(s, 'MER', 'ZAY')).toBe(1);
    expect(dares(guarantee(s, 'GUC', 'ZAY'), 'MER', 'ZAY')).toBe(UMBRELLA_RATIO);
    expect(dares(arm(s, 'MER'), 'MER', 'GUC')).toBe(Infinity);
  });
});

describe('yapay zekânın savaş kapıları', () => {
  const hated = at(nuclearWorld(), 'MER', 'ZAY', -95);
  const attacks = (s: GameState, a = 'MER', b = 'ZAY') => isAtWar(militaryAction(s, a, topCountriesByGdp(s)), a, b);

  it('silahsız komşuya saldırır, silahlıya saldırmaz', () => {
    expect(attacks(hated)).toBe(true);
    expect(attacks(arm(hated, 'ZAY'))).toBe(false);
  });

  it('şemsiye altındakine saldırmak için daha büyük üstünlük ister', () => {
    expect(warTemper(guarantee(arm(hated, 'UZK'), 'UZK', 'ZAY'), 'MER', 'ZAY').ratio).toBeCloseTo(warTemper(hated, 'MER', 'ZAY').ratio * UMBRELLA_RATIO, 9);
  });

  it('denizden de saldırmaz', () => {
    const fleet = (s: GameState): GameState => ({ ...s, neighbors: { ...s.neighbors, GUC: [], ZAY: [] } });
    const sea = ['GUC', 'ZAY'].reduce<GameState>((s, id) => patch(s, id, { coastal: true, forces: { ...s.countries[id].forces, navy: id === 'GUC' ? 400 : 2 } }), fleet(at(nuclearWorld(), 'GUC', 'ZAY', -99)));
    expect(attacks(sea, 'GUC', 'ZAY')).toBe(true);
    expect(attacks(arm(sea, 'ZAY'), 'GUC', 'ZAY')).toBe(false);
  });

  it('sınır olayı silahlı ülkeye karşı savaşa tırmanmaz', () => {
    const border = (s: GameState) => isAtWar(applyEvent(s, 'border', 'MER', 'ZAY', 0), 'MER', 'ZAY');
    expect(border(hated)).toBe(true);
    expect(border(arm(hated, 'ZAY'))).toBe(false);
  });

  it('koalisyon silahlı saldırgana savaş açmaz', () => {
    const base = patch(nuclearWorld(), 'ZAY', { threat: 95 });
    const s: GameState = {
      ...base,
      day: 400,
      coalitions: { ZAY: { targetId: 'ZAY', members: ['MER', 'GUC'], formedDay: 1, lastInterventionDay: -999 } as never },
      wars: { 'UZK|ZAY': { attacker: 'ZAY', defender: 'UZK', since: 390, control: 0, kind: 'land', attackerStance: 'balanced', defenderStance: 'balanced', attackerCasualties: 0, defenderCasualties: 0 } },
    };
    expect(attacks(s)).toBe(true);
    expect(attacks(arm(s, 'ZAY'))).toBe(false);
  });

  it('silahlı ülke boyun eğdirilecek hedef seçilmez; hedefi silahlanan vazgeçer', () => {
    const s = at(nuclearWorld(), 'MER', 'ZAY', -62);
    expect(chooseAmbition(s, 'MER')?.kind).toBe('dominate');
    expect(chooseAmbition(arm(s, 'ZAY'), 'MER')?.kind).not.toBe('dominate');
    const driven = withAmbition(s, 'MER', { kind: 'dominate', target: 'ZAY' });
    const a = driven.ambitions!.active.MER;
    expect(measure(driven, 'MER', a).void).toBe(false);
    expect(measure(arm(driven, 'ZAY'), 'MER', a).void).toBe(true);
  });

  it('kalkanı olan korunmak istemez; şemsiye korunma hedefini bitirir', () => {
    const s = withAmbition(at(nuclearWorld(), 'ZAY', 'MER', -60), 'ZAY', { kind: 'shelter', target: 'MER' });
    expect(chooseAmbition(s, 'ZAY')?.kind).toBe('shelter');
    expect(measure(s, 'ZAY', s.ambitions!.active.ZAY).done).toBe(false);
    const covered = guarantee(arm(s, 'UZK'), 'UZK', 'ZAY');
    expect(measure(covered, 'ZAY', s.ambitions!.active.ZAY)).toMatchObject({ done: true, progress: 1 });
    expect(chooseAmbition(covered, 'ZAY')?.kind).not.toBe('shelter');
  });

  it('silahlı ülke ültimatomla uydu yapılamaz', () => {
    const s = patch(nuclearWorld(), 'OYN', { diplomaticCapital: 100 });
    const arming = arm(s, 'ZAY');
    expect(evaluateUltimatum(s, 'OYN', 'ZAY', 'vassalize').blocked).toBeFalsy();
    expect(evaluateUltimatum(arming, 'OYN', 'ZAY', 'vassalize')).toMatchObject({ blocked: true, reasons: [{ label: 'Nükleer güç uydu olmaz' }] });
    expect(evaluateUltimatum(arming, 'OYN', 'ZAY', 'openTrade').blocked).toBeFalsy();
  });
});

describe('kayıt', () => {
  it('ilhak edilenin silahı ve programı haritadan düşer', () => {
    const s = annex(withProgram(arm(nuclearWorld(), 'ZAY'), 'ZAY'), 'MER', 'ZAY');
    expect(s.nuclear).toMatchObject({ arms: {}, programs: {} });
  });

  it('eski kayıtta tablo kurulur; bozuk alanlar atılır', () => {
    const game = createGame([makeCountry({ id: 'RUS' }), makeCountry({ id: 'TUR' })], 'TUR', {}, {}, {}, 1, 'standard', { personalities: true });
    const load = (nuclear: unknown) => restoreNuclear(nuclear, game);
    expect(load(undefined)).toEqual(createNuclear(game));
    expect(load({ arms: { RUS: { base: 'x' }, YOK: { base: 3, since: 0 }, TUR: { base: 8, since: 5 } }, programs: { RUS: { since: 1, progress: 9 }, TUR: { since: 1, progress: 0.5 } }, strikes: 7, fallout: 'a' })).toEqual({ arms: { TUR: { base: 8, since: 5 } }, programs: {}, strikes: {} });
  });

  it('envanter yılda altı artar, sonradan silahlananda en çok iki yüz', () => {
    const s = nuclearWorld();
    const late: GameState = { ...s, day: 1000 + 365 * 3, nuclear: { ...s.nuclear!, arms: { ZAY: { base: 8, since: 1000 } } } };
    expect(warheadsOf(late, 'ZAY')).toBe(26);
    expect(warheadsOf({ ...late, day: 1e6 }, 'ZAY')).toBe(200);
  });
});
