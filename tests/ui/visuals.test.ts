// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { CAPITALS } from '../../src/data/capitals';
import { COUNTRY_FILE } from '../../src/data/countries-data';
import { flagPatternFor } from '../../src/ui/emblems';
import { createGameOver } from '../../src/ui/gameOver';
import { createLogCategoryIcon, createTechBranchIcon, SCENE_IMAGES, sceneForEvent } from '../../src/ui/visualAssets';

describe('Görsel varlık, bayrak ve başkent eşleştirme sistemi', () => {
  it('tüm 211 ülke için geçerli ve deterministik bayrak şablonu üretir', () => {
    expect(COUNTRY_FILE.countries.length).toBeGreaterThan(180);
    for (const c of COUNTRY_FILE.countries) {
      const p1 = flagPatternFor(c.id);
      const p2 = flagPatternFor(c.id);
      expect(p1).toEqual(p2);
      expect(['h3', 'v3', 'h2', 'cross', 'solid']).toContain(p1.type);
    }
    expect(flagPatternFor('TUR')).toEqual({ type: 'solid', bg: '#C8102E', motif: 'tur' });
    expect(flagPatternFor('USA')).toEqual({ type: 'solid', bg: '#B22234', motif: 'usa' });
  });

  it('olay türlerini ve yeni sahne anahtarlarını eksiksiz eşleştirir', () => {
    expect(sceneForEvent('rapprochement')).toBe('diplomacy');
    expect(sceneForEvent('crisis')).toBe('economy');
    expect(sceneForEvent('opecCut')).toBe('economy');
    expect(sceneForEvent('border')).toBe('crisis');
    expect(sceneForEvent('earthquake')).toBe('crisis');
    expect(Object.keys(SCENE_IMAGES)).toEqual([
      'hero',
      'briefing',
      'hq',
      'diplomacy',
      'economy',
      'crisis',
      'tech',
      'hangar',
      'peace',
      'victory',
      'defeat',
    ]);
  });

  it('teknoloji dalları, olay kategorileri ve oyun sonu özeti için görsel bileşenler üretir', () => {
    for (const b of ['military', 'economy', 'industry', 'cyber'] as const) {
      const icon = createTechBranchIcon(b);
      expect(icon.tagName.toLowerCase()).toBe('svg');
      expect(icon.querySelectorAll('path').length).toBeGreaterThan(0);
    }
    for (const c of ['war', 'diplomacy', 'economy', 'events'] as const) {
      const icon = createLogCategoryIcon(c);
      expect(icon.tagName.toLowerCase()).toBe('svg');
      expect(icon.querySelectorAll('path').length).toBeGreaterThan(0);
    }
    const fin = createGameOver('Dönem sona erdi.', () => {}, {
      outcome: 'victory',
      countryId: 'TUR',
      countryName: 'Türkiye',
      day: 730,
      peakGdp: 1_400_000_000_000,
      treatiesCount: 5,
      annexedCount: 2,
    });
    expect(fin.querySelector('.game-over-banner.is-victory')).not.toBeNull();
    expect(fin.querySelectorAll('.game-over-stat-cell').length).toBe(3);
  });

  it('başkent koordinatları geçerli enlem/boylam aralıklarındadır', () => {
    const entries = Object.entries(CAPITALS);
    expect(entries.length).toBeGreaterThanOrEqual(60);
    expect(CAPITALS.TUR.name).toBe('Ankara');
    for (const [, spec] of entries) {
      const [lon, lat] = spec.coords;
      expect(lon).toBeGreaterThanOrEqual(-180);
      expect(lon).toBeLessThanOrEqual(180);
      expect(lat).toBeGreaterThanOrEqual(-90);
      expect(lat).toBeLessThanOrEqual(90);
      expect([1, 2]).toContain(spec.tier);
    }
  });
});
