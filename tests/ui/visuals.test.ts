// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAPITALS } from '../../src/data/capitals';
import { COUNTRY_FILE } from '../../src/data/countries-data';
import { FLAG_COLUMNS, FLAG_ORDER, FLAG_ROWS } from '../../src/data/flags';
import { createCountryFlag } from '../../src/ui/emblems';
import { createGameOver } from '../../src/ui/gameOver';
import { createLogCategoryIcon, createTechBranchIcon, SCENE_IMAGES, sceneForEvent } from '../../src/ui/visualAssets';

describe('Görsel varlık, bayrak ve başkent eşleştirme sistemi', () => {
  it('her ülkenin gerçek bayrağı atlasta kendi hücresinde durur', () => {
    expect(COUNTRY_FILE.countries.length).toBeGreaterThan(180);
    const places = COUNTRY_FILE.countries.map((c) => createCountryFlag(c.id).style.backgroundPosition);
    expect(places.every((p) => p !== '')).toBe(true);
    expect(new Set(places).size).toBe(COUNTRY_FILE.countries.length);
    expect(FLAG_ORDER.length).toBeLessThanOrEqual(FLAG_COLUMNS * FLAG_ROWS);
    expect(readFileSync('src/style.css', 'utf8')).toContain(`flags.webp') 0 0 / ${FLAG_COLUMNS * 100}% ${FLAG_ROWS * 100}%`);
  });

  it('bilinmeyen ülke boş plaka gösterir; adı ekran okuyucuya söylenir', () => {
    const flag = createCountryFlag('ZAY', { name: 'Zayland', size: 'xs' });
    expect(flag.className).toContain('flag-unknown');
    expect(flag.getAttribute('aria-label')).toBe('Zayland bayrağı');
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
