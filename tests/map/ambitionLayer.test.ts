import { describe, expect, it } from 'vitest';
import { ambitionArrows, ambitionFill, AMBITION_COLORS, MAX_ARROWS } from '../../src/map/ambitionLayer';
import type { GameState } from '../../src/sim/types';
import { makeCountry } from '../helpers';
import { ambitionWorld, at, withAmbition } from '../sim/ambition/world';

const base = at(ambitionWorld(), 'MER', 'ZAY', -60);
const world = withAmbition(withAmbition(withAmbition(base, 'MER', { kind: 'dominate', target: 'ZAY' }), 'ZAY', { kind: 'shelter', target: 'MER' }), 'GUC', { kind: 'circle', target: null });
const reveal = (s: GameState): GameState => withAmbition(s, 'MER', { kind: 'dominate', target: 'ZAY', known: true });

describe('niyet okları', () => {
  it('yalnız bilinenler ve hedefi olanlar çizilir; gizli ok hiç üretilmez', () => {
    expect(ambitionArrows(world, null).map((a) => `${a.from}>${a.to}`)).toEqual(['ZAY>MER']);
    expect(ambitionArrows(reveal(world), null).map((a) => [a.from, a.to, a.kind])).toEqual([['MER', 'ZAY', 'dominate'], ['ZAY', 'MER', 'shelter']]);
  });

  it('seçili ülkeyi ilgilendirenler güçlü, ötekiler soluk; oyuncuyu hedefleyen her zaman güçlü', () => {
    const s = withAmbition(reveal(world), 'UZK', { kind: 'surpass', target: 'OYN' });
    expect(ambitionArrows(s, null).filter((a) => a.strong).map((a) => a.from)).toEqual(['UZK']);
    expect(ambitionArrows(s, 'ZAY').filter((a) => a.strong).map((a) => a.from).sort()).toEqual(['MER', 'UZK', 'ZAY']);
  });

  it('ekonomik yarışın oku yalnız seçiliyi ya da seni ilgilendirince çizilir: dünya haritası okla dolmaz', () => {
    const s = withAmbition(withAmbition(base, 'MER', { kind: 'surpass', target: 'GUC' }), 'ZAY', { kind: 'selfRely', target: 'GUC', good: 'energy' });
    expect(ambitionArrows(s, null)).toEqual([]);
    expect(ambitionArrows(s, 'MER').map((a) => a.from)).toEqual(['MER']);
    expect(ambitionArrows(s, 'GUC')).toHaveLength(2);
  });

  it('haritadan kalkan ülkenin oku yoktur', () => {
    const { MER: _gone, ...countries } = world.countries;
    expect(ambitionArrows({ ...world, countries }, null)).toEqual([]);
  });

  it('ok sayısı sınırlı; tehditler ve güçlüler öne alınır', () => {
    let s = base;
    for (let i = 0; i < 60; i++) {
      const id = `K${i}`;
      s = { ...s, countries: { ...s.countries, [id]: makeCountry({ id, gdp: 1e9 }) } };
      s = withAmbition(s, id, { kind: 'shelter', target: 'UZK' });
    }
    const all = ambitionArrows(withAmbition(s, 'K59', { kind: 'dominate', target: 'K1', known: true }), 'K58');
    expect(all).toHaveLength(MAX_ARROWS);
    expect(all.slice(0, 2).map((a) => a.from)).toEqual(['K58', 'K59']);
  });
});

describe('niyet renkleri', () => {
  it('bilinen türün rengi, gizliye ortak renk, niyeti olmayana boş', () => {
    expect(ambitionFill(reveal(world), 'MER')).toBe(AMBITION_COLORS.dominate.fill);
    expect(ambitionFill(world, 'MER')).toBe(AMBITION_COLORS.secret.fill);
    expect(ambitionFill(withAmbition(base, 'MER', { kind: 'contain', target: 'GUC' }), 'MER')).toBe(AMBITION_COLORS.secret.fill);
    expect(ambitionFill(world, 'UZK')).toBeNull();
    expect(new Set(Object.values(AMBITION_COLORS).map((c) => c.fill)).size).toBe(7);
  });
});
