import { describe, expect, it } from 'vitest';
import { createGame, tick } from '../../src/sim/game';
import { makeCountry } from '../helpers';

const heavy = { health: 0.3, education: 0.3, infrastructure: 0.3, military: 0.3 };

describe('oyun durumu', () => {
  it('tik günü bir artırır ve tüm ülkeleri ilerletir', () => {
    const g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B', gdp: 2e12 })], 'A');
    const n = tick(g);
    expect(n.day).toBe(1);
    expect(n.countries.B.gdp).not.toBe(g.countries.B.gdp);
  });

  it('lastChanges oyuncunun değişimleri; oyuncu yoksa boş', () => {
    expect(tick(createGame([makeCountry({ id: 'A' })], 'A')).lastChanges.length).toBeGreaterThan(0);
    expect(tick(createGame([makeCountry({ id: 'A' })], null)).lastChanges).toEqual([]);
  });

  it('oyuncu borçlanmaya başlayınca günlüğe yazılır', () => {
    const c = makeCountry({ id: 'A', debt: 0, treasury: 0, taxRate: 0, spending: heavy });
    expect(tick(createGame([c], 'A')).log.some((l) => l.text.includes('borç'))).toBe(true);
  });

  it('borcu olan ülkede hazine tükenince günlüğe yazılır', () => {
    const c = makeCountry({ id: 'A', treasury: 1, taxRate: 0, spending: heavy });
    expect(tick(createGame([c], 'A')).log.some((l) => l.text.includes('Hazine tükendi'))).toBe(true);
  });

  it('istikrar 30 altına inince günlüğe yazılır', () => {
    const c = makeCountry({ id: 'A', stability: 30.01, unemployment: 40, taxRate: 0.6 });
    expect(tick(createGame([c], 'A')).log.map((e) => e.text)).toContain("Halk huzursuz: istikrar 30'un altına düştü");
  });

  it('10 yıl sonra tüm değerler geçerli ve sınırlar içinde', () => {
    let g = createGame(
      [
        makeCountry({ id: 'A' }),
        makeCountry({ id: 'B', taxRate: 0.6, spending: { health: 0, education: 0, infrastructure: 0, military: 0.3 } }),
        makeCountry({ id: 'C', taxRate: 0, treasury: 0, debt: 0 }),
        makeCountry({ id: 'D', taxRate: 0, spending: heavy, stability: 0, unemployment: 50 }),
      ],
      'D',
    );
    for (let i = 0; i < 3650; i++) g = tick(g);
    for (const c of Object.values(g.countries)) {
      for (const v of [c.gdp, c.unemployment, c.stability, c.treasury, c.debt]) expect(Number.isFinite(v)).toBe(true);
      expect(c.gdp).toBeGreaterThan(0);
      expect(c.treasury).toBeGreaterThanOrEqual(0);
      expect(c.stability).toBeGreaterThanOrEqual(0);
      expect(c.stability).toBeLessThanOrEqual(100);
      expect(c.unemployment).toBeGreaterThanOrEqual(0);
      expect(c.unemployment).toBeLessThanOrEqual(50);
    }
    expect(g.log.length).toBeLessThanOrEqual(200);
  });
});
