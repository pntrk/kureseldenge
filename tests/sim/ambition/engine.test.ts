// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { loadSave, saveGame } from '../../../src/game/storage';
import { AMBITION_DAYS, REST_DAYS } from '../../../src/sim/ambition/catalog';
import { ambitionOf, chooseAmbition, stepAmbition } from '../../../src/sim/ambition/engine';
import { measure } from '../../../src/sim/ambition/measure';
import { getRelation, treatyKey } from '../../../src/sim/diplomacy/relations';
import { grantTreatyDirect } from '../../../src/sim/diplomacy/treaties';
import { tick } from '../../../src/sim/game';
import { annex } from '../../../src/sim/military/combat';
import type { AmbitionKind, GameState } from '../../../src/sim/types';
import { realWorld } from '../../realWorld';
import { ambitionWorld, at, patch, withAmbition } from './world';

const reload = (s: GameState): GameState => {
  saveGame('slot-1', s, []);
  return loadSave('slot-1')!.state;
};
const kindOf = (s: GameState, id = 'MER') => chooseAmbition(s, id)?.kind;

describe('hedefin seçimi', () => {
  it('sevmediği zayıf komşusu olan yayılmacı onu gözüne kestirir; barışsever kestirmez', () => {
    const angry = (p: 'expansionist' | 'pacifist') => at(ambitionWorld(p), 'MER', 'ZAY', -60);
    expect(chooseAmbition(angry('expansionist'), 'MER')).toMatchObject({ kind: 'dominate', target: 'ZAY' });
    expect(kindOf(angry('pacifist'))).not.toBe('dominate');
  });

  it('güçlü ve düşman komşusu olan ülke korunmak ister; müttefiki tehdidi karşılıyorsa istemez', () => {
    const s = at(ambitionWorld(), 'MER', 'GUC', -60);
    expect(chooseAmbition(s, 'MER')).toMatchObject({ kind: 'shelter', target: 'GUC' });
    expect(kindOf(grantTreatyDirect(patch(s, 'UZK', { gdp: 5e12, forces: { ...s.countries.GUC.forces } }), 'MER', 'UZK', 'alliance'))).not.toBe('shelter');
  });

  it('ekonomide bir üsttekine yaklaşan tüccar öne geçmek ister', () => {
    const s = patch(ambitionWorld('mercantile'), 'MER', { gdp: 1.9e12 });
    expect(chooseAmbition(s, 'MER')).toMatchObject({ kind: 'surpass', target: 'OYN', base: 0.95 });
  });

  it('sıralamada geride kalan ülke bölgesindeki bir üsttekiyle yarışır; başa baş ya da çok önde olanla yarışmaz', () => {
    const crowd = Object.fromEntries(Array.from({ length: 45 }, (_, i) => [`K${i}`, { ...ambitionWorld().countries.UZK, id: `K${i}`, name: `K${i}`, gdp: 1e13 + i }]));
    const world = (zay: number): GameState => {
      const s = patch(patch(ambitionWorld('mercantile'), 'ZAY', { gdp: zay }), 'MER', { gdp: 1e12 });
      return { ...s, countries: { ...s.countries, ...crowd, K0: { ...crowd.K0, gdp: 1.02e12 } } };
    };
    expect(chooseAmbition(world(1.2e12), 'MER')).toMatchObject({ kind: 'surpass', target: 'ZAY' });
    expect(kindOf(world(1.01e12))).not.toBe('surpass');
    expect(kindOf(world(2e12))).not.toBe('surpass');
  });

  it('gerçek dünyada altı türün hepsi görülür; büyük güçler birbirini çevrelemek ister; oyuncunun ve uyduların hedefi yoktur', () => {
    let s: GameState = { ...realWorld(), personalities: Object.fromEntries(Object.keys(realWorld().countries).map((id, i) => [id, (['balanced', 'expansionist', 'pacifist', 'mercantile'] as const)[i % 4]])) };
    s = patch(s, 'GEO', { overlordId: 'RUS' });
    for (const id of Object.keys(s.countries)) s = stepAmbition(s, id);
    const all = Object.entries(s.ambitions!.active);
    const kinds = new Set(all.map(([, a]) => a.kind));
    expect([...kinds].sort()).toEqual<AmbitionKind[]>(['circle', 'contain', 'dominate', 'selfRely', 'shelter', 'surpass']);
    expect(all.length).toBeGreaterThan(100);
    expect(s.ambitions!.active.TUR).toBeUndefined();
    expect(s.ambitions!.active.GEO).toBeUndefined();
    expect(all.every(([, a]) => a.target === null || s.countries[a.target])).toBe(true);
    expect(s.rng).toBe(realWorld().rng);
  });

  it('uygun hedef bulamayan 60 gün sonra yeniden bakar', () => {
    const lone = { ...ambitionWorld('pacifist'), neighbors: { MER: [], ZAY: [], GUC: [], UZK: [], OYN: [] } };
    const s = stepAmbition(lone, 'MER');
    expect(s.ambitions).toEqual({ active: {}, rest: { MER: 60 } });
    expect(stepAmbition({ ...s, day: 59 }, 'MER').ambitions).toBe(s.ambitions);
  });

  it('tutumlar kapalıyken hedef yoktur', () => {
    const s = { ...ambitionWorld(), personalities: undefined };
    expect(stepAmbition(s, 'MER')).toBe(s);
  });
});

describe('ölçü', () => {
  it('boyun eğdirmek: barışta güç üstünlüğü, savaşta cephe; ilhak ya da uydulukla biter', () => {
    const s = withAmbition(at(ambitionWorld(), 'MER', 'ZAY', -60), 'MER', { kind: 'dominate', target: 'ZAY' });
    const m = measure(s, 'MER', s.ambitions!.active.MER);
    expect(m.progress).toBeGreaterThan(0);
    expect(m.progress).toBeLessThanOrEqual(0.5);
    expect(m.detail).toMatch(/kat$/);
    const war = { ...s, wars: { 'MER|ZAY': { attacker: 'MER', defender: 'ZAY', since: 0, control: 60, kind: 'land' as const, attackerStance: 'balanced' as const, defenderStance: 'balanced' as const, attackerCasualties: 0, defenderCasualties: 0 } } };
    expect(measure(war, 'MER', war.ambitions!.active.MER)).toMatchObject({ progress: 0.8, done: false, void: false });
    expect(measure(patch(s, 'ZAY', { overlordId: 'MER' }), 'MER', s.ambitions!.active.MER).done).toBe(true);
    expect(measure(annex(s, 'MER', 'ZAY'), 'MER', s.ambitions!.active.MER).done).toBe(true);
    expect(measure(annex(s, 'GUC', 'ZAY'), 'MER', s.ambitions!.active.MER)).toMatchObject({ done: false, void: true });
    expect(measure(at(s, 'MER', 'ZAY', 30), 'MER', s.ambitions!.active.MER).void).toBe(true);
  });

  it('çevrelemek: rakibin iki komşusunu daha yanına çekince biter', () => {
    let s = withAmbition(at(ambitionWorld(), 'UZK', 'GUC', -40), 'UZK', { kind: 'contain', target: 'GUC', base: 0 });
    s = { ...s, neighbors: { ...s.neighbors, GUC: ['MER', 'UZK', 'ZAY'] } };
    const read = (x: GameState) => measure(x, 'UZK', x.ambitions!.active.UZK);
    expect(read(s)).toMatchObject({ progress: 0, done: false, detail: 'Komşu 0/2' });
    s = grantTreatyDirect(s, 'UZK', 'MER', 'alliance');
    expect(read(s)).toMatchObject({ progress: 0.5, done: false });
    s = { ...s, guarantees: { 'UZK>ZAY': { guarantor: 'UZK', target: 'ZAY', since: 0 } } };
    expect(read(s)).toMatchObject({ progress: 1, done: true });
  });

  it('korunmak: koruyucu bulunca biter, tehditle ara düzelince düşer', () => {
    const s = withAmbition(at(ambitionWorld(), 'MER', 'GUC', -60), 'MER', { kind: 'shelter', target: 'GUC' });
    const read = (x: GameState) => measure(x, 'MER', s.ambitions!.active.MER);
    expect(read(s).done).toBe(false);
    expect(read(s).progress).toBeGreaterThan(0);
    expect(read({ ...patch(s, 'UZK', { forces: { ...s.countries.GUC.forces } }), guarantees: { 'UZK>MER': { guarantor: 'UZK', target: 'MER', since: 0 } } }).done).toBe(true);
    expect(read(at(s, 'MER', 'GUC', 10)).void).toBe(true);
  });

  it('öne geçmek: başlangıçtaki açığın kapanan kısmı', () => {
    const s = withAmbition(patch(ambitionWorld(), 'MER', { gdp: 1.8e12 }), 'MER', { kind: 'surpass', target: 'OYN', base: 0.9 });
    const read = (gdp: number) => measure(patch(s, 'MER', { gdp }), 'MER', s.ambitions!.active.MER);
    expect(read(1.8e12).progress).toBe(0);
    expect(read(1.9e12).progress).toBeCloseTo(0.5, 6);
    expect(read(2.01e12)).toMatchObject({ progress: 1, done: true });
    expect(read(1.4e12).void).toBe(true);
  });

  it('dost çemberi: bölgesinde üç yeni anlaşma ortağı', () => {
    let s = withAmbition(ambitionWorld(), 'MER', { kind: 'circle', target: null, base: 0 });
    for (const [other, share] of [['ZAY', 1 / 3], ['GUC', 2 / 3], ['UZK', 1]] as const) {
      s = grantTreatyDirect(s, 'MER', other, 'trade');
      expect(measure(s, 'MER', s.ambitions!.active.MER).progress).toBeCloseTo(share, 6);
    }
    expect(measure(s, 'MER', s.ambitions!.active.MER).done).toBe(true);
  });
});

describe('hedefin bitişi', () => {
  const racing = withAmbition(patch(ambitionWorld(), 'MER', { gdp: 2.1e12 }), 'MER', { kind: 'surpass', target: 'OYN', base: 0.9 });

  it('ulaşan ülke +4 istikrar ve destek alır, geçilen bunu unutmaz, günlüğe düşer, 120 gün hedefsiz kalır', () => {
    const done = stepAmbition(racing, 'MER');
    expect(done.countries.MER).toMatchObject({ stability: 74, support: 64 });
    expect(getRelation(done, 'MER', 'OYN') - getRelation(racing, 'MER', 'OYN')).toBe(-8);
    expect(done.log.at(-1)!.text).toBe('MER ekonomide OYN ülkesini geçti');
    expect(done.ambitions!.active.MER).toBeUndefined();
    const early = { ...done, day: REST_DAYS - 1 };
    expect(stepAmbition(early, 'MER')).toBe(early);
    expect(stepAmbition({ ...done, day: REST_DAYS }, 'MER').ambitions!.active.MER).toBeDefined();
  });

  it('beş yılda bitmeyen ya da anlamını yitiren hedef sessizce bırakılır', () => {
    const s = patch(racing, 'MER', { gdp: 1.85e12 });
    const old = { ...s, day: AMBITION_DAYS + 1 };
    const dropped = stepAmbition(old, 'MER');
    expect(dropped.ambitions!.active.MER).toBeUndefined();
    expect(dropped.countries.MER.stability).toBe(70);
    expect(dropped.log).toEqual(old.log);
    expect(stepAmbition({ ...s, day: AMBITION_DAYS }, 'MER').ambitions!.active.MER).toBeDefined();
  });

  it('hedefteki ülke haritadan silinince hedef hemen görünmez olur; silinenin hedefi de kalmaz', () => {
    let s = withAmbition(at(ambitionWorld(), 'MER', 'ZAY', -60), 'MER', { kind: 'dominate', target: 'ZAY' });
    s = withAmbition(s, 'ZAY', { kind: 'shelter', target: 'MER' });
    const gone = annex(s, 'GUC', 'ZAY');
    expect(ambitionOf(gone, 'MER')).toBeNull();
    expect(gone.ambitions!.active.ZAY).toBeUndefined();
    expect(stepAmbition(gone, 'MER').ambitions!.active.MER).toBeUndefined();
  });

  it('hedefteki ülke uydu olursa ona karşı hedef düşer; ekonomisiyle yarış sürer', () => {
    const s = patch(at(at(ambitionWorld(), 'ZAY', 'MER', -60), 'GUC', 'MER', -60), 'MER', { overlordId: 'OYN' });
    const left = (id: string, a: Parameters<typeof withAmbition>[2]) => stepAmbition(withAmbition(s, id, a), id).ambitions!.active[id];
    expect(left('GUC', { kind: 'contain', target: 'MER' })).toBeUndefined();
    expect(left('ZAY', { kind: 'shelter', target: 'MER' })).toBeUndefined();
    expect(left('ZAY', { kind: 'dominate', target: 'MER' })).toBeUndefined();
    expect(left('ZAY', { kind: 'surpass', target: 'MER', base: 0.1 })).toBeDefined();
  });

  it('uydu olan ülkenin hedefi düşer', () => {
    expect(stepAmbition(patch(racing, 'MER', { overlordId: 'GUC' }), 'MER').ambitions!.active.MER).toBeUndefined();
  });
});

describe('kayıt ve günlük adım', () => {
  it('ilk ay içinde herkes seçer; kayıttan dönen dünya birebir aynı sürer', () => {
    let s = at(ambitionWorld('expansionist'), 'MER', 'ZAY', -60);
    for (let i = 0; i < 31; i++) s = tick(s);
    expect(s.ambitions!.active.MER).toBeDefined();
    const back = reload(s);
    expect(back.ambitions).toEqual(s.ambitions);
  });

  it('bozuk ya da eksik hedef kaydı atılır, oyun açılır', () => {
    const s = withAmbition(ambitionWorld(), 'MER', { kind: 'surpass', target: 'OYN', base: 0.9 });
    const read = (ambitions: unknown) => reload({ ...s, ambitions } as GameState).ambitions;
    expect(read(undefined)).toBeUndefined();
    expect(read('x')).toBeUndefined();
    expect(read({ active: 5, rest: null })).toEqual({ active: {}, rest: {} });
    expect(read({ active: { MER: { kind: 'uydurma', target: 'OYN', since: 0, base: 0 }, GUC: { kind: 'surpass', target: 'YOK', since: 0, base: 0 }, UZK: { kind: 'surpass', target: 'OYN', since: 'a', base: 0 }, OYN: { kind: 'circle', target: null, since: 0, base: 0 } }, rest: { MER: 'x', GUC: 5 } })).toEqual({ active: {}, rest: { GUC: 5 } });
    expect(read(s.ambitions)).toEqual(s.ambitions);
    expect(read({ active: { MER: { kind: 'surpass', target: 'toString', since: 0, base: 0 }, GUC: { kind: 'surpass', target: 'OYN', since: 9999, base: 0 } }, rest: { toString: 5 } })).toEqual({ active: {}, rest: {} });
  });

  it('anlaşma anahtarı değişse de ölçü çökmez', () => {
    const s = withAmbition(ambitionWorld(), 'MER', { kind: 'circle', target: null, base: 5 });
    const broken = { ...s, treaties: { [treatyKey('trade', 'MER', 'YOK')]: { type: 'trade' as const, a: 'MER', b: 'YOK', since: 0 } } };
    expect(measure(broken, 'MER', s.ambitions!.active.MER)).toMatchObject({ progress: 0, done: false });
  });
});
