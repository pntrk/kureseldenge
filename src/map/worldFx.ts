import type { FxTone, MapEffect } from '../game/mapEffects';
import { arcControlPoint, quadPoint } from './combatFx';

type Point = [number, number];

/** Efektin çizileceği yer: ülkelerin merkezi, topraklarının çizgileri ve görünüm. */
export interface FxView {
  k: number;
  x: number;
  y: number;
  ratio: number;
  width: number;
  centroid(id: string): Point | null;
  shapes(id: string): readonly Path2D[];
}

interface Live {
  fx: MapEffect;
  t: number; // saniye; eksiyken sırasını bekler
}

const RGB: Record<FxTone, string> = { good: '92, 201, 142', bad: '240, 98, 84', gold: '244, 197, 91', blue: '110, 178, 240' };
const LIFE: Record<MapEffect['kind'], number> = { link: 3, strike: 2.6, ring: 2.6, glow: 1.9 };
const TRAVEL = { link: 1.1, strike: 0.6 } as const;
const STAGGER = 0.35; // aynı anda gelenler peş peşe oynar
const MAX_LIVE = 10;
const MAX_LABELS = 4;
const STEPS = 26;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;
/** Başta belirir, sonda söner. */
const fade = (t: number, life: number, inS = 0.15, outS = 0.7) => clamp01(t / inS) * clamp01((life - t) / outS);

/** Dünyada olanları haritada bir kez oynatır; oynayan kalmayınca boştur. */
export class WorldFx {
  private live: Live[] = [];

  get active(): boolean {
    return this.live.length > 0;
  }

  play(effects: readonly MapEffect[]): void {
    let wait = 0;
    for (const fx of effects) {
      const travels = fx.kind !== 'glow';
      this.live.push({ fx, t: -wait });
      if (travels) wait += STAGGER; // tepkiler hep birlikte yanar
    }
    // Yer kalmayınca önce tepkiler (en zayıfı sonda gelir), sonra en eskiler gider
    for (let i = this.live.length - 1; i >= 0 && this.live.length > MAX_LIVE; i--) if (this.live[i].fx.kind === 'glow') this.live.splice(i, 1);
    if (this.live.length > MAX_LIVE) this.live = this.live.slice(-MAX_LIVE);
  }

  step(dt: number): void {
    for (const e of this.live) e.t += dt;
    this.live = this.live.filter((e) => e.t < LIFE[e.fx.kind]);
  }

  clear(): void {
    this.live = [];
  }

  /** `ctx` haritanın dönüşümüyle gelir; yazılar ekran ölçüsünde yazılır. */
  draw(ctx: CanvasRenderingContext2D, view: FxView): void {
    const playing = this.live.filter((e) => e.t >= 0);
    if (playing.length === 0) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const { fx, t } of playing) {
      const to = view.centroid(fx.to);
      if (!to) continue;
      if (fx.kind === 'glow') this.glow(ctx, view, fx, t);
      else if (fx.kind === 'ring') this.rings(ctx, view, to, RGB[fx.tone], t, 3);
      else {
        const from = fx.from ? view.centroid(fx.from) : null;
        if (from) this.arc(ctx, view, from, to, fx, t);
      }
    }
    ctx.restore();
    this.labels(ctx, view, playing);
  }

  private glow(ctx: CanvasRenderingContext2D, view: FxView, fx: MapEffect, t: number): void {
    const a = fade(t, LIFE.glow, 0.18, 1.2);
    ctx.fillStyle = `rgba(${RGB[fx.tone]}, ${(0.42 * a).toFixed(3)})`;
    ctx.strokeStyle = `rgba(${RGB[fx.tone]}, ${(0.95 * a).toFixed(3)})`;
    ctx.lineWidth = (1.2 + 3.4 * (1 - easeOut(t / 0.7))) / view.k;
    for (const shape of view.shapes(fx.to)) {
      ctx.fill(shape);
      ctx.stroke(shape);
    }
  }

  private rings(ctx: CanvasRenderingContext2D, view: FxView, [x, y]: Point, rgb: string, t: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = (t - i * 0.38) / 1.5;
      if (p <= 0 || p >= 1) continue;
      ctx.strokeStyle = `rgba(${rgb}, ${(0.9 * (1 - p)).toFixed(3)})`;
      ctx.lineWidth = (2.6 - 1.6 * p) / view.k;
      ctx.beginPath();
      ctx.arc(x, y, (4 + 34 * easeOut(p)) / view.k, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(${rgb}, ${(0.9 * fade(t, 2.2)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, 3.2 / view.k, 0, Math.PI * 2);
    ctx.fill();
  }

  private arc(ctx: CanvasRenderingContext2D, view: FxView, from: Point, to: Point, fx: MapEffect, t: number): void {
    const strike = fx.kind === 'strike';
    const travel = strike ? TRAVEL.strike : TRAVEL.link;
    const rgb = RGB[fx.tone];
    const ctrl = arcControlPoint(from, to, view.k, 0.18);
    const head = strike ? clamp01(t / travel) ** 1.6 : easeOut(t / travel);
    const tail = strike ? Math.max(0, head - 0.45) : 0;
    const a = strike ? clamp01((travel + 0.25 - t) / 0.25) : fade(t, LIFE.link, 0.05, 0.9);
    if (a > 0) {
      const trace = () => {
        ctx.beginPath();
        for (let i = 0; i <= STEPS; i++) {
          const [x, y] = quadPoint(from, ctrl, to, tail + ((head - tail) * i) / STEPS);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };
      ctx.strokeStyle = `rgba(${rgb}, ${(0.24 * a).toFixed(3)})`;
      ctx.lineWidth = 7 / view.k;
      trace();
      ctx.strokeStyle = `rgba(${rgb}, ${(0.95 * a).toFixed(3)})`;
      ctx.lineWidth = 2.1 / view.k;
      trace();
      if (head < 1) {
        const [x, y] = quadPoint(from, ctrl, to, head);
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x, y, 3 / view.k, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const after = t - travel;
    if (after <= 0) return;
    if (strike) {
      this.glow(ctx, view, fx, after * 0.9);
      this.burst(ctx, view, to, rgb, after);
    }
    this.rings(ctx, view, to, rgb, after, strike ? 2 : 1);
  }

  /** Darbenin vurduğu yerden saçılan ışınlar. */
  private burst(ctx: CanvasRenderingContext2D, view: FxView, [x, y]: Point, rgb: string, t: number): void {
    const p = t / 0.6;
    if (p >= 1) return;
    ctx.strokeStyle = `rgba(${rgb}, ${(1 - p).toFixed(3)})`;
    ctx.lineWidth = 2 / view.k;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI / 4) * i + 0.3;
      const [near, far] = [(6 + 18 * easeOut(p)) / view.k, (10 + 26 * easeOut(p)) / view.k];
      ctx.moveTo(x + Math.cos(angle) * near, y + Math.sin(angle) * near);
      ctx.lineTo(x + Math.cos(angle) * far, y + Math.sin(angle) * far);
    }
    ctx.stroke();
  }

  private labels(ctx: CanvasRenderingContext2D, view: FxView, playing: readonly Live[]): void {
    const named = playing.filter((e) => e.fx.label).slice(-MAX_LABELS);
    if (named.length === 0) return;
    ctx.save();
    ctx.setTransform(view.ratio, 0, 0, view.ratio, 0, 0);
    ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const placed: { x: number; y: number; w: number }[] = [];
    for (const { fx, t } of named) {
      const c = view.centroid(fx.to);
      const since = fx.kind === 'link' || fx.kind === 'strike' ? t - TRAVEL[fx.kind] : t;
      if (!c || since <= 0) continue;
      const a = fade(since, LIFE[fx.kind] - (t - since), 0.2, 0.6);
      const w = ctx.measureText(fx.label!).width + 18;
      const x = Math.min(view.width - w / 2 - 4, Math.max(w / 2 + 4, c[0] * view.k + view.x)); // kenardaki ülkenin yazısı kesilmesin
      let y = c[1] * view.k + view.y - 24 - 12 * easeOut(since / 0.6);
      while (placed.some((q) => Math.abs(q.y - y) < 24 && Math.abs(q.x - x) < (q.w + w) / 2)) y -= 24;
      placed.push({ x, y, w });
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(8, 17, 27, 0.9)';
      ctx.strokeStyle = `rgba(${RGB[fx.tone]}, 0.9)`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - 11, w, 22, 11);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = `rgb(${RGB[fx.tone]})`;
      ctx.fillText(fx.label!, x, y + 0.5);
    }
    ctx.restore();
  }
}
