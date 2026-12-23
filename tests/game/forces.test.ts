import { describe, expect, it } from 'vitest';
import { armyAlerts, armyTiles, forceRows, frontRows } from '../../src/game/forces';
import { createGame } from '../../src/sim/game';
import { frontKey } from '../../src/sim/military/forces';
import { startProgram } from '../../src/sim/military/programs';
import { createOccupation } from '../../src/sim/military/strategy';
import { warKey } from '../../src/sim/military/war';
import type { Country, GameState, War } from '../../src/sim/types';
import { makeCountry } from '../helpers';

const IDS = ['TUR', 'GRC', 'BGR', 'SYR', 'JPN'];
const world = (me: Partial<Country> = {}): GameState => ({
  ...createGame(IDS.map((id) => makeCountry({ id, name: id, ...(id === 'TUR' ? me : {}) })), 'TUR', { TUR: ['GRC', 'BGR', 'SYR'], GRC: ['TUR'], BGR: ['TUR'], SYR: ['TUR'], JPN: [] }),
  day: 400,
});
const war = (attacker: string, defender: string, control: number, x: Partial<War> = {}): War => ({ attacker, defender, since: 380, control, kind: 'land', attackerStance: 'assault', defenderStance: 'defense', attackerCasualties: 0, defenderCasualties: 0, ...x });
const atWar = (g: GameState, ...ws: War[]): GameState => ({ ...g, wars: Object.fromEntries(ws.map((w) => [warKey(w.attacker, w.defender), w])) });
const forces = (g: GameState, x: Partial<Country['forces']>): GameState => ({ ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, forces: { ...g.countries.TUR.forces, ...x } } } });

describe('kuvvet çubukları', () => {
  it('en güçlü kol 10 bölme, sıfır birlik 0 bölme, kıyısız ülkede donanma kilitli', () => {
    const rows = forceRows(forces(world({ coastal: false }), { armor: 90_000, air: 0 }));
    expect(rows.map((r) => r.unit)).toEqual(['infantry', 'armor', 'air', 'navy', 'drones']);
    expect(rows[1]).toMatchObject({ segments: 10, word: 'Süper', tone: 'good', count: 90_000 });
    expect(rows[2]).toMatchObject({ segments: 0, word: 'Zayıf', count: 0, locked: false });
    expect(rows[3]).toMatchObject({ segments: 0, word: 'Kıyı yok', locked: true });
  });

  it('dünyada kimsede olmayan kolda da sayı dışı değer yazmaz', () => {
    const g = world();
    const none = { ...g, countries: Object.fromEntries(Object.entries(g.countries).map(([id, c]) => [id, { ...c, forces: { ...c.forces, drones: 0 } }])) };
    expect(forceRows(none)[4]).toMatchObject({ segments: 0, count: 0 });
  });

  it('oyuncunun ülkesi yoksa boştur', () => {
    const g = { ...world(), playerId: 'YOK' };
    expect([forceRows(g), frontRows(g), armyAlerts(g), armyTiles(g)]).toEqual([[], [], [], []]);
  });
});

describe('cepheler', () => {
  it('kötüden iyiye; savunanken üstünlüğün işareti ve duruş döner', () => {
    const rows = frontRows(atWar(world(), war('TUR', 'GRC', 30), war('BGR', 'TUR', 35), war('TUR', 'JPN', 0.2, { kind: 'naval' })));
    expect(rows.map((r) => [r.enemy, r.advantage, r.text, r.stance, r.naval])).toEqual([
      ['BGR', -35, '%35 aleyhine', 'defense', false],
      ['JPN', 0.2, 'Dengede', 'assault', true],
      ['GRC', 30, '%30 lehine', 'assault', false],
    ]);
    expect(rows[2].score).toBeGreaterThan(0);
  });

  it('başkalarının savaşı sayılmaz; cephedeki birlik okunur', () => {
    const g = atWar(world(), war('GRC', 'BGR', 10), war('TUR', 'SYR', 0));
    expect(frontRows({ ...g, deployments: { [frontKey('TUR', 'SYR')]: 5000 } })).toMatchObject([{ enemy: 'SYR', deployed: 5000 }]);
  });
});

describe('ordu uyarıları', () => {
  const texts = (g: GameState) => armyAlerts(g).map((a) => a.text);

  it('uyarı yokken boş', () => {
    expect(armyAlerts(world())).toEqual([]);
  });

  it('koruma, silahsızlanma, eksik garnizon ve boş cephe', () => {
    expect(texts({ ...world(), day: 100 })).toEqual(['Koruma 265 gün']);
    expect(texts(world({ demilitarizedUntil: 500 }))).toEqual(['Silahsız 100 gün']);
    const occ = { ...createOccupation('IRQ', 'Irak', 'TUR', 300, 1e11, 4e7), garrisonNeeded: 1e6 };
    const thin = { ...world({ troops: 400_000 }), occupations: { IRQ: occ } };
    expect(armyAlerts(thin)).toMatchObject([{ text: 'Garnizon %28', tone: 'bad', opens: 'occupation' }]);
    const g = atWar(world(), war('GRC', 'TUR', 0), war('BGR', 'TUR', 0));
    expect(armyAlerts(g)).toMatchObject([{ text: 'Cephe boş', tone: 'bad', opens: 'groups' }]);
    expect(texts({ ...g, deployments: { [frontKey('TUR', 'GRC')]: 1, [frontKey('TUR', 'BGR')]: 1 } })).toEqual([]);
  });
});

describe('üretim ve program karoları', () => {
  const rich = world({ gdp: 1.2e12, treasury: 1e11, coastal: true, techs: ['ind_ports', 'ind_modular'] });
  const one = startProgram(rich, 'TUR', { branch: 'armor', generation: 2, trait: 'armored', name: 'Bir' });

  it('sipariş sayısı ve program yuvası notta', () => {
    expect(armyTiles(rich).map((t) => [t.label, t.note, t.state])).toEqual([['Üretim', 'sipariş yok', 'ready'], ['Yerli program', '0/2', 'ready'], ['Filo', expect.stringMatching(/yenilenebilir$/), 'ready'], ['Gider', 'bütçeye sığıyor', 'ready']]);
    const order = { countryId: 'TUR', unitType: 'infantry' as const, count: 10, arrives: 500 };
    expect(armyTiles({ ...one, recruitment: [order, { ...order, countryId: 'GRC' }] }).map((t) => t.note)).toEqual(['1 sipariş yolda', '1/2 · %0', expect.stringMatching(/yenilenebilir$/), 'bütçeye sığıyor']);
  });

  it('yuvalar doluysa program karosu bilgidir; para yetmezse bunu yazar', () => {
    const two = startProgram(one, 'TUR', { branch: 'air', generation: 2, trait: 'stealth', name: 'İki' });
    expect(two.countries.TUR.programs).toHaveLength(2);
    expect(armyTiles(two)[1]).toMatchObject({ state: 'info', command: null });
    const broke = { ...two, countries: { ...two.countries, TUR: { ...two.countries.TUR, treasury: 0 } } };
    expect(armyTiles(broke)[1].note).toBe('2/2 · para yetmiyor');
  });
});
