import { describe, expect, it } from 'vitest';
import { aiActsToday, runAi, topCountriesByGdp } from '../../src/sim/ai';
import { adjustRelation, hasTreaty, isSanctioning, treatyKey } from '../../src/sim/diplomacy/relations';
import { imposeSanction, proposeTreaty } from '../../src/sim/diplomacy/treaties';
import { createGame, tick } from '../../src/sim/game';
import { makeCountry } from '../helpers';

describe('yapay zekâ', () => {
  it('aiActsToday ülkeleri 30 güne yayar', () => {
    expect(aiActsToday(30, 0)).toBe(true);
    expect(aiActsToday(29, 1)).toBe(true);
    expect(aiActsToday(30, 1)).toBe(false);
  });

  it('hazinesi biten ülke vergiyi artırır', () => {
    const g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B', treasury: 0, taxRate: 0.2 })], 'A');
    expect(runAi(g, 'B').countries.B.taxRate).toBeCloseTo(0.22);
  });

  it('huzursuz ülke vergiyi düşürür', () => {
    const g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B', stability: 20, taxRate: 0.3 })], 'A');
    expect(runAi(g, 'B').countries.B.taxRate).toBeCloseTo(0.28);
  });

  it('seçim yaklaşırken düşük destekte vergi indirir', () => {
    const g = { ...createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B', regime: 'democracy', support: 35, taxRate: 0.3, nextElection: 300 })], 'A'), day: 100 };
    expect(runAi(g, 'B').countries.B.taxRate).toBeCloseTo(0.28);
    const far = { ...g, day: 100, countries: { ...g.countries, B: { ...g.countries.B, nextElection: 2000 } } };
    expect(runAi(far, 'B').countries.B.taxRate).toBeCloseTo(0.3);
  });

  it('hazinesi boş ve vergi tavandaysa vergiyi düşürmez (gidip gelme yok)', () => {
    const g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B', treasury: 0, taxRate: 0.45, stability: 20 })], 'A');
    expect(runAi(g, 'B').countries.B.taxRate).toBe(0.45);
  });

  it('komşuyla ticaret anlaşması yapar, oyuncuyla anlaşma imzalamaz', () => {
    const g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })], 'A', { B: ['C'], C: ['B'] });
    const n = runAi(g, 'B');
    expect(hasTreaty(n, 'B', 'C', 'trade')).toBe(true);
    expect(hasTreaty(n, 'A', 'B', 'trade')).toBe(false);
  });

  it('nefret ettiği ülkeye yaptırım uygular', () => {
    const g = adjustRelation(createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })], 'A', { B: ['C'], C: ['B'] }), 'B', 'C', -80);
    expect(isSanctioning(runAi(g, 'B'), 'B', 'C')).toBe(true);
  });

  it('iki yılı dolan yaptırım kaldırılır ve bir yıl yeniden uygulanmaz', () => {
    let g = adjustRelation(createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })], 'A', { B: ['C'], C: ['B'] }), 'B', 'C', -80);
    g = runAi(g, 'B');
    expect(isSanctioning(g, 'B', 'C')).toBe(true);
    g = runAi({ ...g, day: 729 }, 'B');
    expect(isSanctioning(g, 'B', 'C')).toBe(true);
    g = runAi({ ...g, day: 730 }, 'B');
    expect(isSanctioning(g, 'B', 'C')).toBe(false);
    g = adjustRelation(g, 'B', 'C', -50); // hâlâ düşmanca
    g = runAi({ ...g, day: 1000 }, 'B');
    expect(isSanctioning(g, 'B', 'C')).toBe(false);
    g = runAi({ ...g, day: 1095 }, 'B');
    expect(isSanctioning(g, 'B', 'C')).toBe(true);
  });

  it('yapay zekâ ticaret yerlerini doldurmaz: büyük ekonomide oyuncuya yer kalır', () => {
    const ids = Array.from({ length: 15 }, (_, i) => `A${String(i).padStart(2, '0')}`);
    let g = createGame([makeCountry({ id: 'P' }), makeCountry({ id: 'HUB', gdp: 2e13 }), ...ids.map((id) => makeCountry({ id }))], 'P');
    for (let round = 0; round < 12; round++) for (const id of ['HUB', ...ids]) g = runAi({ ...g, day: round * 30 }, id);
    const hubPartners = Object.values(g.treaties).filter((t) => t.type === 'trade' && (t.a === 'HUB' || t.b === 'HUB')).length;
    expect(hubPartners).toBeLessThanOrEqual(7);
    expect(proposeTreaty(g, 'P', 'HUB', 'trade').result.accepted).toBe(true);
  });

  it('aday listesinden çıkan ülkeye uygulanan yaptırım da süresi dolunca kalkar', () => {
    let g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })], 'A', { B: [], C: [] });
    g = imposeSanction(g, 'B', 'C');
    g = { ...g, neighbors: { B: [], C: [] }, countries: { ...g.countries } };
    g = runAi({ ...g, day: 730 }, 'B', []); // C artık aday değil
    expect(isSanctioning(g, 'B', 'C')).toBe(false);
  });

  it('ilişkisi düşmanca olan ortakla ticaret anlaşmasını iptal eder', () => {
    let g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })], 'A', { B: ['C'], C: ['B'] });
    g = proposeTreaty(g, 'B', 'C', 'trade').state;
    g = adjustRelation(g, 'B', 'C', -45); // 10 − 45 = −35
    expect(hasTreaty(runAi(g, 'B'), 'B', 'C', 'trade')).toBe(false);
  });

  it('komşusunun komşusuyla da ticaret yapabilir', () => {
    let g = createGame(['A', 'B', 'C', 'D'].map((id) => makeCountry({ id })), 'A', { B: ['C'], C: ['B', 'D'], D: ['C'] });
    g = adjustRelation(g, 'B', 'C', -20); // dost olmayan komşu
    expect(hasTreaty(runAi(g, 'B', []), 'B', 'D', 'trade')).toBe(true);
  });

  it('aynı girdiye aynı sonucu verir', () => {
    const g = createGame(['A', 'B', 'C', 'D'].map((id) => makeCountry({ id })), 'A', { B: ['C', 'D'], C: ['B'], D: ['B'] });
    expect(runAi(g, 'B')).toEqual(runAi(g, 'B'));
  });

  it('10 yıllık dünya: oyuncuya dokunulmaz, ilişkiler sınırda, kopya anlaşma yok', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `C${String(i).padStart(2, '0')}`);
    const neighbors = Object.fromEntries(ids.map((id, i) => [id, [ids[(i + 1) % 30], ids[(i + 29) % 30]]]));
    // Oyuncu otoriter: seçim yok (kaybedilen seçim politikaları değiştirir; burada yalnızca yapay zekânın dokunmadığı sınanır).
    let g = createGame(ids.map((id, i) => makeCountry({ id, gdp: 1e11 * (i + 1), taxRate: 0.1 + (i % 5) * 0.1, ...(i === 0 ? { regime: 'authoritarian' as const } : {}) })), 'C00', neighbors);
    const player = g.countries.C00;
    for (let d = 0; d < 3650; d++) g = tick(g);
    expect(g.countries.C00.taxRate).toBe(player.taxRate);
    expect(g.countries.C00.spending).toEqual(player.spending);
    for (const v of Object.values(g.relations)) {
      expect(v).toBeGreaterThanOrEqual(-100);
      expect(v).toBeLessThanOrEqual(100);
    }
    for (const [k, t] of Object.entries(g.treaties)) {
      expect(k).toBe(treatyKey(t.type, t.a, t.b));
      expect(t.a < t.b).toBe(true);
      expect([t.a, t.b]).not.toContain('C00');
    }
    expect(Object.keys(g.treaties).length).toBeGreaterThan(0);
  });

  it('en büyük ekonomiler, tam sıralamanın başıyla aynıdır (eşitlikte kimlik sırası)', () => {
    const g = createGame(Array.from({ length: 60 }, (_, i) => makeCountry({ id: `K${(i * 37) % 60}`, gdp: 1e10 * ((i * 13) % 11) + 1e9 })), null, {});
    const all = Object.values(g.countries).sort((x, y) => y.gdp - x.gdp || (x.id < y.id ? -1 : 1)).map((c) => c.id);
    for (const n of [1, 5, 20, 60, 100]) expect(topCountriesByGdp(g, n)).toEqual(all.slice(0, n));
  });
});
