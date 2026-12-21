import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { fitBounds } = require('../../electron/windowBounds.cjs');

const fullHd = { x: 0, y: 0, width: 1920, height: 1032 };

describe('pencere konumu ve boyutu', () => {
  it('çıkarılmış ikinci ekrandaki konum görünür alana taşınır', () => {
    const b = fitBounds({ width: 1440, height: 900, x: 2600, y: -400 }, fullHd);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(1920);
    expect(b.y + b.height).toBeLessThanOrEqual(1032);
  });

  it('geçerli konum ve boyut korunur (ikinci ekran dahil)', () => {
    const right = { x: 1920, y: 0, width: 2560, height: 1392 };
    expect(fitBounds({ width: 1440, height: 900, x: 2000, y: 50 }, right)).toEqual({ x: 2000, y: 50, width: 1440, height: 900, minWidth: 1280, minHeight: 720 });
  });

  it('konum kaydı yoksa pencere ortalanır', () => {
    const b = fitBounds({ width: 1440, height: 900 }, fullHd);
    expect(b.x).toBeUndefined();
    expect(b.y).toBeUndefined();
  });

  it('küçük ekranda (1080p, %150) pencere ve en küçük boyut çalışma alanına sığar', () => {
    const laptop = { x: 0, y: 0, width: 1280, height: 672 };
    expect(fitBounds({ width: 1440, height: 900, x: 100, y: 100 }, laptop)).toEqual({ x: 0, y: 0, width: 1280, height: 672, minWidth: 1280, minHeight: 672 });
  });
});
