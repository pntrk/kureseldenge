import { describe, expect, it } from 'vitest';
import { militaryAction } from '../../src/sim/ai';
import { adjustRelation } from '../../src/sim/diplomacy/relations';
import { evaluateProposal } from '../../src/sim/diplomacy/treaties';
import { createGame } from '../../src/sim/game';
import { strength } from '../../src/sim/military/forces';
import { isAtWar } from '../../src/sim/military/war';
import { assignPersonalities, PERSONALITIES, personalityOf, treatyAttitude, type PersonalityId } from '../../src/sim/personality';
import type { GameState, TreatyType } from '../../src/sim/types';
import { makeCountry } from '../helpers';

const IDS = Array.from({ length: 200 }, (_, i) => `K${String(i).padStart(3, '0')}`);
const rivals = (aTroops: number, rel: number) =>
  adjustRelation(
    createGame([makeCountry({ id: 'P' }), makeCountry({ id: 'A', troops: aTroops, gdp: 5e12 }), makeCountry({ id: 'B', troops: 100_000 })], 'P', { A: ['B'], B: ['A'], P: [] }),
    'A',
    'B',
    rel,
  );
const withPersonality = (g: GameState, id: string, p: PersonalityId): GameState => ({ ...g, personalities: { [id]: p } });

describe('yapay zekâ kişilikleri', () => {
  it('atama tohuma bağlı ve kararlı; dört tutum da çıkar, dengeli %30–50', () => {
    const a = assignPersonalities(IDS, 7);
    expect(assignPersonalities(IDS, 7)).toEqual(a);
    expect(assignPersonalities(IDS, 8)).not.toEqual(a);
    const counts: Record<string, number> = {};
    for (const p of Object.values(a)) counts[p] = (counts[p] ?? 0) + 1;
    for (const p of Object.keys(PERSONALITIES)) expect(counts[p]).toBeGreaterThan(0);
    expect(counts.balanced / IDS.length).toBeGreaterThanOrEqual(0.3);
    expect(counts.balanced / IDS.length).toBeLessThanOrEqual(0.5);
  });

  it('dengeli tutum bugünkü eşiklerle aynı', () => {
    expect(PERSONALITIES.balanced).toMatchObject({ warHate: -70, warRatio: 3, treatyBias: 0, tradeBias: 0 });
  });

  it('seçenek açıkken oyuncu dışındakilere atanır; kapalıyken alan yok ve herkes dengeli', () => {
    const cs = [makeCountry({ id: 'TUR' }), makeCountry({ id: 'GRC' }), makeCountry({ id: 'BGR' })];
    const on = createGame(cs, 'TUR', {}, {}, {}, 3, 'standard', { personalities: true });
    expect(Object.keys(on.personalities ?? {}).sort()).toEqual(['BGR', 'GRC']);
    expect(on.rng).toBe(createGame(cs, 'TUR', {}, {}, {}, 3).rng);
    const off = createGame(cs, 'TUR');
    expect(off.personalities).toBeUndefined();
    expect(personalityOf(off, 'GRC')).toBe('balanced');
  });

  it('yayılmacı daha az nefret ve güç üstünlüğüyle savaş açar; dengeli açmaz', () => {
    const base = rivals(150_000, -60);
    const ratio = strength(base.countries.A, base.customModels) / strength(base.countries.B, base.customModels);
    expect(ratio).toBeGreaterThan(PERSONALITIES.expansionist.warRatio);
    expect(ratio).toBeLessThan(PERSONALITIES.balanced.warRatio);
    expect(isAtWar(militaryAction(withPersonality(base, 'A', 'expansionist'), 'A', []), 'A', 'B')).toBe(true);
    expect(isAtWar(militaryAction(withPersonality(base, 'A', 'balanced'), 'A', []), 'A', 'B')).toBe(false);
  });

  it('barışsever, dengelinin savaş açacağı öfke ve güçte savaş açmaz', () => {
    const base = rivals(1_000_000, -80);
    expect(isAtWar(militaryAction(withPersonality(base, 'A', 'balanced'), 'A', []), 'A', 'B')).toBe(true);
    expect(isAtWar(militaryAction(withPersonality(base, 'A', 'pacifist'), 'A', []), 'A', 'B')).toBe(false);
  });

  it('anlaşma değerlendirmesinde alıcının tutumu tek gerekçe olarak görünür (en fazla ±15)', () => {
    const g = createGame([makeCountry({ id: 'P' }), makeCountry({ id: 'A' })], 'P', { P: ['A'], A: ['P'] });
    const tutum = (s: GameState, from: string, to: string, type: TreatyType) => evaluateProposal(s, from, to, type).reasons.filter((r) => r.label.startsWith('Tutum'));
    expect(tutum(withPersonality(g, 'A', 'pacifist'), 'P', 'A', 'nonAggression')).toEqual([{ label: 'Tutum: Barışsever', amount: 10 }]);
    expect(tutum(withPersonality(g, 'A', 'mercantile'), 'P', 'A', 'trade')).toEqual([{ label: 'Tutum: Tüccar', amount: 15 }]);
    expect(tutum(withPersonality(g, 'A', 'mercantile'), 'P', 'A', 'nonAggression')).toEqual([]);
    expect(tutum(withPersonality(g, 'A', 'expansionist'), 'P', 'A', 'trade')).toEqual([{ label: 'Tutum: Yayılmacı', amount: -10 }]);
    expect(tutum(withPersonality(g, 'A', 'balanced'), 'P', 'A', 'trade')).toEqual([]);
    // Alıcı oyuncuysa (yapay zekânın oyuncuya teklifi) tutum gerekçesi eklenmez.
    expect(tutum({ ...g, personalities: { A: 'pacifist', P: 'pacifist' } }, 'A', 'P', 'trade')).toEqual([]);
  });

  it('askeri paktlar tutumdan etkilenmez (ittifak ağı korunur)', () => {
    const g = withPersonality(createGame([makeCountry({ id: 'P' }), makeCountry({ id: 'A' })], 'P'), 'A', 'pacifist');
    expect(treatyAttitude(g, 'A', 'nonAggression')).toBe(10);
    expect(treatyAttitude(g, 'A', 'researchPact')).toBe(10);
    for (const type of ['alliance', 'militaryAccess', 'militaryBase', 'intelSharing'] as const) expect(treatyAttitude(g, 'A', type)).toBe(0);
  });
});
