import { describe, expect, it } from 'vitest';
import { ACTS, find, PLACES, QUICK } from '../../src/game/finder';
import { allTiles, ambitionTiles, mainTiles } from '../../src/game/tiles';
import { MAP_MODES } from '../../src/map/renderer';
import { advanceDays } from '../../src/sim/game';
import { declareWar } from '../../src/sim/military/war';
import { realStart } from '../realStart';

const state = realStart('TUR');
const first = (q: string, selected: string | null = null) => find(state, q, selected)[0];

describe('her şeyi bulan arama', () => {
  it('ülkeyi adıyla ve başka adıyla bulur', () => {
    expect(first('yunan')).toMatchObject({ countryId: 'GRC', goal: { kind: 'country', id: 'GRC' } });
    expect(first('abd').goal).toEqual({ kind: 'country', id: 'USA' });
  });

  it.each([
    ['enflasyon', 'finance'],
    ['borç', 'finance'],
    ['BORC', 'finance'],
    ['imf', 'finance'],
    ['vergi', 'economy'],
    ['veto', 'council'],
    ['seçim', 'elections'],
    ['teknoloji ağacı', 'techTree'],
    ['stok', 'trade'],
    ['kaydet', 'saves'],
    ['nasıl oynanır', 'guide'],
    ['istikrar neden düşüyor', 'g-stability'],
    ['tehdit haritası', 'map-threat'],
  ])('“%s” doğru yeri açar', (q, id) => {
    expect(first(q).id).toBe(id);
  });

  it('ülke ve eylem birlikte yazılınca o ülkedeki karoya gider; sıra ve ek önemsizdir', () => {
    for (const q of ['rusya yaptırım', 'yaptırım rusya', 'Rusya’ya yaptırım', "Rusya'ya yaptırım"]) expect(first(q).goal, q).toEqual({ kind: 'act', target: 'RUS', tile: 'sanction' });
    expect(first('birleşik krallık ittifak').goal).toEqual({ kind: 'act', target: 'GBR', tile: 'alliance' });
    expect(first('yunanistan savaş')).toMatchObject({ label: 'Yunanistan: Savaş ilan et' });
  });

  it('yalnız eylem yazılınca seçili ülkeye yönelir, seçim yoksa ülke adını ister', () => {
    expect(first('elçi', 'EGY').goal).toEqual({ kind: 'act', target: 'EGY', tile: 'envoy' });
    expect(find(state, 'elçi').some((f) => f.goal.kind === 'fill' && f.goal.text === 'Elçi gönder ')).toBe(true);
    expect(find(state, 'elçi', 'TUR').some((f) => f.goal.kind === 'act')).toBe(false);
  });

  it('eylemin kendi adı ülke sanılmaz', () => {
    for (const a of ACTS) expect(first(a.label).goal, a.label).toEqual({ kind: 'fill', text: `${a.label} ` });
    expect(first('para bas').id).toBe('finance');
    expect(first('kredi ver', 'EGY').goal).toMatchObject({ kind: 'act', target: 'EGY' });
  });

  it('seçili ülkede o iş yoksa ülke adını ister', () => {
    expect(first('barış', 'EGY').goal).toEqual({ kind: 'fill', text: 'Barış masası ' });
  });

  it('boş ve anlamsız aramada sonuç yok, en çok sekiz sonuç var', () => {
    expect(find(state, '  ')).toEqual([]);
    expect(find(state, 'qwxzy')).toEqual([]);
    expect(find(state, 'a').length).toBeLessThanOrEqual(8);
    expect(QUICK.length).toBeGreaterThanOrEqual(8);
  });

  it('kataloglar gerçek yerlere bakar: karolar kartta, harita modları haritada vardır', () => {
    const later = advanceDays(state, 38); // niyetler ilk ay içinde kurulur
    const war = declareWar(state, 'TUR', 'GRC');
    const ids = new Set(
      [later, war].flatMap((s) => Object.keys(s.ambitions?.active ?? {}).slice(0, 3).concat('GRC', 'RUS', 'EGY').flatMap((t) => [...mainTiles(s, t), ...ambitionTiles(s, t), ...allTiles(s, t).flatMap((g) => g.sections.flatMap((x) => x.tiles))].map((t2) => t2.id))),
    );
    for (const a of ACTS) expect(ids.has(a.tile), a.tile).toBe(true);
    expect(PLACES.flatMap((p) => (p.goal.kind === 'mode' ? [p.goal.mode] : [])).sort()).toEqual(MAP_MODES.map((m) => m.id).sort());
    expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length);
  });
});
