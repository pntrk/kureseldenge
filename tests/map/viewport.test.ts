import { describe, expect, it } from 'vitest';
import { centerOn, clampView, NO_INSETS, usable, type Insets } from '../../src/map/viewport';

const SIZE: [number, number] = [1440, 900];
const I: Insets = { top: 90, right: 320, bottom: 66, left: 484 };

describe('görünür alan', () => {
  it('nokta, parçaların kapatmadığı alanın ortasına gelir', () => {
    const [x, y] = centerOn([700, 400], 4, SIZE, I);
    expect([700 * 4 + x, 400 * 4 + y]).toEqual([484 + (1440 - 484 - 320) / 2, 90 + (900 - 90 - 66) / 2]);
  });

  it.each([
    [1436, 850],
    [4, 40],
  ])('haritanın kenarındaki %d,%d noktası da görünür alanda kalır', (px, py) => {
    const [x, y] = centerOn([px, py], 6, SIZE, I);
    expect(px * 6 + x).toBeGreaterThanOrEqual(I.left);
    expect(px * 6 + x).toBeLessThanOrEqual(SIZE[0] - I.right);
    expect(py * 6 + y).toBeGreaterThanOrEqual(I.top);
    expect(py * 6 + y).toBeLessThanOrEqual(SIZE[1] - I.bottom);
  });

  it('pay yokken bugünkü sınırlar', () => {
    expect(clampView(2, 50, -9999, SIZE, NO_INSETS)).toEqual([0, -900]);
    expect(clampView(2, -300, -200, SIZE, NO_INSETS)).toEqual([-300, -200]);
  });

  it('harita, kenarı parçaların altından çıkacak kadar kaydırılabilir', () => {
    expect(clampView(2, 9999, 9999, SIZE, I)).toEqual([484, 90]);
    expect(clampView(2, -9999, -9999, SIZE, I)).toEqual([1440 - 320 - 2880, 900 - 66 - 1800]);
  });

  it('görünür alan 120 pikselin altındaysa pay yok sayılır', () => {
    const narrow: Insets = { top: 60, right: 292, bottom: 60, left: 104 };
    expect(usable([360, 640], narrow)).toEqual({ top: 60, right: 0, bottom: 60, left: 0 });
    const [x] = centerOn([180, 320], 3, [360, 640], narrow);
    expect(180 * 3 + x).toBe(180);
  });
});
