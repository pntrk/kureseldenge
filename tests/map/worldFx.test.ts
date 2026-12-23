// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { MapEffect } from '../../src/game/mapEffects';
import { WorldFx, type FxView } from '../../src/map/worldFx';

const ring = (to = 'RUS', label?: string): MapEffect => ({ kind: 'ring', to, tone: 'good', ...(label ? { label } : {}) });
const link: MapEffect = { kind: 'link', from: 'TUR', to: 'RUS', tone: 'good', label: 'Ticaret' };

/** Çizim komutlarını sayan yüzey. */
const surface = () => {
  const calls: string[] = [];
  const ctx = new Proxy({ measureText: (t: string) => ({ width: t.length * 6 }) } as Record<string, unknown>, {
    get: (target, name: string) => (name in target ? target[name] : (...a: unknown[]) => void calls.push(name === 'fillText' ? `yazı:${String(a[0])}` : name)),
    set: (target, name: string, value) => ((target[name] = value), true),
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
};
const view: FxView = { k: 1, x: 0, y: 0, ratio: 1, width: 900, centroid: (id) => ({ TUR: [100, 100], RUS: [300, 60] })[id] as [number, number] ?? null, shapes: () => [] };

describe('dünya efektleri', () => {
  it('bir kez oynar ve biter: döngü sonsuza kadar sürmez', () => {
    const fx = new WorldFx();
    fx.play([link]);
    expect(fx.active).toBe(true);
    for (let i = 0; i < 60; i++) fx.step(0.1);
    expect(fx.active).toBe(false);
  });

  it('en çok on efekt birikir', () => {
    const fx = new WorldFx();
    for (let i = 0; i < 50; i++) fx.play([ring()]);
    const { ctx, calls } = surface();
    fx.step(1);
    fx.draw(ctx, view);
    expect(calls.filter((c) => c === 'arc').length).toBeLessThanOrEqual(10 * 4);
  });

  it('adını yazar; haritada olmayan ülkede çökmez, yazı yazmaz', () => {
    const fx = new WorldFx();
    fx.play([link, { ...ring('YOK', 'Hayalet') }]);
    fx.step(1.5);
    const { ctx, calls } = surface();
    fx.draw(ctx, view);
    expect(calls).toContain('yazı:Ticaret');
    expect(calls).not.toContain('yazı:Hayalet');
  });

  it('yer kalmayınca en zayıf tepkiler atılır, savaş oku kalır', () => {
    const fx = new WorldFx();
    fx.play([{ ...link, kind: 'strike', label: 'Savaş' }]);
    fx.play(Array.from({ length: 12 }, (_, i): MapEffect => ({ kind: 'glow', to: `G${i}`, tone: 'bad' })));
    const asked: string[] = [];
    fx.step(0.7);
    const { ctx, calls } = surface();
    fx.draw(ctx, { ...view, centroid: (id) => view.centroid(id) ?? [200, 200], shapes: (id) => (asked.push(id), []) });
    expect(calls).toContain('yazı:Savaş');
    expect(asked).toContain('G0');
    expect(asked).not.toContain('G11');
  });

  it('temizlenince hemen durur', () => {
    const fx = new WorldFx();
    fx.play([link]);
    fx.clear();
    expect(fx.active).toBe(false);
  });
});
