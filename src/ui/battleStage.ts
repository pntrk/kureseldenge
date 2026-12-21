import { TERRAIN_DEFS } from '../sim/military/strategy';
import { STANCE_DEFS } from '../sim/military/units';
import type { Forces, FrontStance, TerrainKind, War } from '../sim/types';
import { h } from './dom';
import { THEATER_IMAGES } from './unitVisuals';

export interface BattleStageSnapshot {
  day: number;
  myName: string;
  enemyName: string;
  kind: War['kind'];
  /** −100 (düşman lehine) … +100 (oyuncu lehine) */
  advantage: number;
  myStance: FrontStance;
  enemyStance: FrontStance;
  myBranches: Forces;
  enemyBranches: Forces;
  myDailyLoss: number;
  enemyDailyLoss: number;
  airAdvantage: number;
  navalSupport: number;
  terrain?: TerrainKind;
  myFuel?: number;
  enemyFuel?: number;
  myExhaustion?: number;
  enemyExhaustion?: number;
  warScore?: number;
}

interface Tracer {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  ctrlX: number;
  ctrlY: number;
  side: 'me' | 'enemy';
  kind: 'shell' | 'missile' | 'ballistic' | 'tracer' | 'naval' | 'sam';
  age: number;
  duration: number;
}

interface MuzzleFlash {
  x: number;
  y: number;
  dir: 1 | -1;
  color: string;
  age: number;
  duration: number;
}

interface Explosion {
  x: number;
  y: number;
  color: string;
  age: number;
  duration: number;
  maxRadius: number;
  heavy: boolean;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  age: number;
  duration: number;
}

interface SmokePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  age: number;
  duration: number;
}

interface AircraftActor {
  side: 'me' | 'enemy';
  kind: 'air' | 'drone';
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  flareTimer: number;
}

interface FloatTag {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  duration: number;
}

function loadImg(src: string): HTMLImageElement {
  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.src = src;
  return img;
}

type TheaterKey = keyof typeof THEATER_IMAGES;
const theaterBitmapCache: Partial<Record<TheaterKey, HTMLImageElement>> = {};

function getTheaterBitmap(key: TheaterKey): HTMLImageElement {
  let img = theaterBitmapCache[key];
  if (!img) {
    img = loadImg(THEATER_IMAGES[key]);
    theaterBitmapCache[key] = img;
  }
  return img;
}

function quadPt(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, t: number): [number, number] {
  const mt = 1 - t;
  return [mt * mt * x0 + 2 * mt * t * cx + t * t * x1, mt * mt * y0 + 2 * mt * t * cy + t * t * y1];
}

function compactLoss(n: number): string {
  const v = Math.round(n);
  if (v >= 1_000_000) return `−${(v / 1_000_000).toFixed(1).replace('.', ',')}M`;
  if (v >= 10_000) return `−${Math.round(v / 1_000)}B`;
  if (v >= 1_000) return `−${(v / 1_000).toFixed(1).replace('.', ',')}B`;
  return `−${v}`;
}

function drawTankSilhouette(ctx: CanvasRenderingContext2D, x: number, y: number, dir: 1 | -1, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.fillStyle = 'rgba(5, 10, 16, 0.76)';
  ctx.beginPath();
  ctx.ellipse(0, 5.5, 13.5, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#182433';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(-11, 0, 22, 5.5, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#223246';
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.lineTo(-4, -5.2);
  ctx.lineTo(5, -5.2);
  ctx.lineTo(7, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.65;
  ctx.beginPath();
  ctx.moveTo(5.5, -3);
  ctx.lineTo(16, -4.2);
  ctx.stroke();
  ctx.restore();
}

function drawInfantryCluster(ctx: CanvasRenderingContext2D, x: number, y: number, dir: 1 | -1, color: string, bob: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  const offsets = [
    [-7, 1],
    [0, -1.5],
    [7, 1.5],
  ];
  for (let i = 0; i < offsets.length; i++) {
    const [ox, oy] = offsets[i];
    const dy = Math.sin(bob + i * 1.9) * 0.8;
    ctx.beginPath();
    ctx.arc(ox, oy - 4.2 + dy, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(ox, oy - 2.3 + dy);
    ctx.lineTo(ox, oy + 2.5 + dy);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.7;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ox, oy - 1 + dy);
    ctx.lineTo(ox + dir * 4.4, oy - 2.2 + dy);
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();
}

function drawWarshipSilhouette(ctx: CanvasRenderingContext2D, x: number, y: number, dir: 1 | -1, color: string, wave: number): void {
  ctx.save();
  ctx.translate(x, y + Math.sin(wave) * 1.4);
  ctx.scale(dir, 1);
  // Köpüklü su izi
  ctx.strokeStyle = 'rgba(138, 200, 255, 0.44)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-26, 4.2);
  ctx.lineTo(17, 4.2);
  ctx.stroke();
  ctx.fillStyle = '#1b2d40';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(-17, 3.6);
  ctx.lineTo(15, 3.6);
  ctx.lineTo(19, -0.6);
  ctx.lineTo(-15, -0.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(-7.5, -5.8, 11.5, 5.2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-2, -5.8);
  ctx.lineTo(-2, -11);
  ctx.stroke();
  ctx.restore();
}

function drawAircraftSilhouette(ctx: CanvasRenderingContext2D, a: AircraftActor): void {
  const dir: 1 | -1 = a.vx >= 0 ? 1 : -1;
  const color = a.side === 'me' ? '#e5a93c' : '#df5b4f';
  const trailColor = a.kind === 'drone' ? 'rgba(229, 169, 60, 0.34)' : 'rgba(196, 226, 255, 0.42)';
  ctx.save();
  ctx.strokeStyle = trailColor;
  ctx.lineWidth = a.kind === 'drone' ? 1.15 : 1.65;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(a.x - dir * (a.kind === 'drone' ? 28 : 42), a.y - a.vy * 0.25);
  ctx.stroke();

  ctx.translate(a.x, a.y);
  ctx.scale(dir, 1);
  // SİHA taktik keşif / lazer hedefleme tarama konisi
  if (a.kind === 'drone') {
    const scanGrad = ctx.createLinearGradient(0, 4, 18, 86);
    scanGrad.addColorStop(0, 'rgba(88, 208, 184, 0.24)');
    scanGrad.addColorStop(1, 'rgba(88, 208, 184, 0)');
    ctx.fillStyle = scanGrad;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(34, 92);
    ctx.lineTo(-10, 92);
    ctx.closePath();
    ctx.fill();
  }
  // Jet art yakıcı alevi
  if (a.kind === 'air') {
    ctx.fillStyle = '#ffcf6b';
    ctx.beginPath();
    ctx.ellipse(-10.5, 0, 3.6, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = a.kind === 'drone' ? '#25364a' : '#e2eefb';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  if (a.kind === 'drone') {
    ctx.moveTo(9.5, 0);
    ctx.lineTo(-4, -5.8);
    ctx.lineTo(-7.2, -3.5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-7.2, 3.5);
    ctx.lineTo(-4, 5.8);
  } else {
    ctx.moveTo(11.5, 0);
    ctx.lineTo(-2, -6.8);
    ctx.lineTo(-6, -5.8);
    ctx.lineTo(-4, -1.6);
    ctx.lineTo(-10, -3.6);
    ctx.lineTo(-9, 0);
    ctx.lineTo(-10, 3.6);
    ctx.lineTo(-4, 1.6);
    ctx.lineTo(-6, 5.8);
    ctx.lineTo(-2, 6.8);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Arazi türüne göre taktik ufuk silueti ve siper/tahkimat hattı çizer. */
function drawTerrainLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  hPx: number,
  fx: number,
  terrain: TerrainKind | undefined,
  myStance: FrontStance,
  enemyStance: FrontStance,
): void {
  const groundY = hPx * 0.8;
  ctx.save();
  if (terrain === 'mountain') {
    ctx.fillStyle = 'rgba(13, 24, 36, 0.52)';
    ctx.beginPath();
    ctx.moveTo(0, groundY + 12);
    const peaks = [0.08, 0.19, 0.32, 0.46, 0.59, 0.72, 0.86, 1];
    const heights = [0.5, 0.36, 0.48, 0.38, 0.44, 0.32, 0.46, 0.56];
    for (let i = 0; i < peaks.length; i++) {
      ctx.lineTo(w * peaks[i], hPx * heights[i]);
    }
    ctx.lineTo(w, groundY + 18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(155, 185, 212, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (terrain === 'urban') {
    ctx.fillStyle = 'rgba(12, 21, 32, 0.56)';
    ctx.strokeStyle = 'rgba(148, 179, 210, 0.14)';
    ctx.lineWidth = 1;
    for (let x = 14; x < w - 14; x += 26) {
      const bw = 16 + ((x * 7) % 10);
      const bh = 22 + ((x * 13) % 34);
      ctx.fillRect(x, groundY - bh + 4, bw, bh);
      ctx.strokeRect(x, groundY - bh + 4, bw, bh);
    }
  } else if (terrain === 'island') {
    ctx.fillStyle = 'rgba(14, 28, 44, 0.44)';
    ctx.fillRect(0, hPx * 0.66, w, hPx * 0.34);
    ctx.strokeStyle = 'rgba(120, 186, 236, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, hPx * 0.66);
    ctx.lineTo(w, hPx * 0.66);
    ctx.stroke();
  }

  // Savunma duruşundaki taraf için taktik tahkimat siper yayları
  if (myStance === 'defense') {
    ctx.strokeStyle = 'rgba(229, 169, 60, 0.46)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(fx - 18, groundY - 4, 24, -0.75, 0.75);
    ctx.stroke();
  }
  if (enemyStance === 'defense') {
    ctx.strokeStyle = 'rgba(223, 91, 79, 0.46)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(fx + 18, groundY - 4, 24, Math.PI - 0.75, Math.PI + 0.75);
    ctx.stroke();
  }
  ctx.restore();
}

export interface BattleStageController {
  el: HTMLElement;
  update(snapshot: BattleStageSnapshot): void;
  destroy(): void;
}

/**
 * Cephe Harekât Odası için kara/deniz cephesine özel yüksek çözünürlüklü arka planlı,
 * 5 birlik kolunu, SAM hava savunmasını, namlu alevlerini, patlamaları ve kamera sarsıntısını
 * gerçek kuvvet oranlarına göre canlandıran 60fps Canvas savaş sahnesi.
 */
export function createBattleStage(initial: BattleStageSnapshot): BattleStageController {
  let snap = initial;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  let playing = !reducedMotion;
  let rafId = 0;
  let lastTs = performance.now();
  let phase = 0;
  let fireAccum = 0;
  let airAccum = 0;
  let shakeMag = 0;
  let horizonFlash = 0;
  let lastDay = initial.day;
  let seed = 4242;

  const tracers: Tracer[] = [];
  const muzzles: MuzzleFlash[] = [];
  const explosions: Explosion[] = [];
  const sparks: Spark[] = [];
  const smokes: SmokePuff[] = [];
  const aircraft: AircraftActor[] = [];
  const floats: FloatTag[] = [];

  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const canvas = h('canvas', { className: 'battle-stage-canvas', 'aria-label': 'Canlı cephe çatışma animasyonu' });
  const ctx = canvas.getContext('2d');

  const leftTag = h('div', { className: 'battle-stage-side is-me' });
  const rightTag = h('div', { className: 'battle-stage-side is-enemy' });
  const centerTag = h('div', { className: 'battle-stage-center mono' });
  const tickerEl = h('div', { className: 'battle-stage-ticker mono', text: 'Cephe ateşi devam ediyor' });
  const barMe = h('div', { className: 'battle-stage-bar-me' });
  const toggleBtn = h('button', {
    className: 'btn-xs battle-stage-toggle',
    text: playing ? 'Duraklat' : 'Oynat',
  });

  toggleBtn.addEventListener('click', () => {
    playing = !playing;
    toggleBtn.textContent = playing ? 'Duraklat' : 'Oynat';
    if (playing) {
      lastTs = performance.now();
      ensureLoop();
    } else {
      drawFrame();
    }
  });

  const el = h('div', { className: 'battle-stage' }, [
    canvas,
    h('div', { className: 'battle-stage-hud' }, [leftTag, centerTag, rightTag]),
    tickerEl,
    toggleBtn,
    h('div', { className: 'battle-stage-bar' }, [barMe]),
  ]);

  function setTicker(msg: string): void {
    tickerEl.textContent = msg;
  }

  function syncLabels(): void {
    leftTag.replaceChildren(
      h('strong', { text: snap.myName }),
      h('span', { className: 'mono', text: STANCE_DEFS[snap.myStance].label }),
    );
    rightTag.replaceChildren(
      h('strong', { text: snap.enemyName }),
      h('span', { className: 'mono', text: STANCE_DEFS[snap.enemyStance].label }),
    );
    const terrainLabel = snap.terrain ? TERRAIN_DEFS[snap.terrain].label : null;
    const kindText = snap.kind === 'naval' ? 'Denizaşırı Çıkarma' : terrainLabel ? `${terrainLabel} Cephesi` : 'Müşterek Kara Cephesi';
    const advText =
      Math.abs(snap.advantage) < 0.5
        ? 'Hat Dengede'
        : `%${Math.round(Math.abs(snap.advantage))} ${snap.advantage > 0 ? 'İlerleme' : 'Baskı Altında'}`;
    const fuelPct = snap.myFuel !== undefined ? ` · Yakıt %${Math.round(snap.myFuel * 100)}` : '';
    centerTag.textContent = `${kindText} · ${advText}${fuelPct}`;
    const pct = Math.max(8, Math.min(92, ((snap.advantage + 100) / 200) * 100));
    barMe.style.width = `${pct.toFixed(1)}%`;
  }

  function resizeCanvas(): void {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 720;
    const hPx = canvas.clientHeight || 224;
    const tw = Math.round(w * dpr);
    const th = Math.round(hPx * dpr);
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }
  }

  function frontLineX(w: number): number {
    const norm = Math.max(-1, Math.min(1, snap.advantage / 100));
    return w * (0.5 + norm * 0.24);
  }

  function pickBackdrop(): HTMLImageElement {
    if (snap.kind === 'naval') return getTheaterBitmap('naval');
    if (Math.abs(snap.navalSupport) > 0.18) return getTheaterBitmap('combined');
    return getTheaterBitmap('land');
  }

  function spawnImpactFX(x: number, y: number, color: string, maxRadius: number, heavy: boolean): void {
    if (explosions.length < 28) {
      explosions.push({
        x,
        y,
        color,
        age: 0,
        duration: heavy ? 0.78 : 0.42,
        maxRadius,
        heavy,
      });
    }
    const sparkCount = heavy ? 7 : 3;
    for (let i = 0; i < sparkCount && sparks.length < 70; i++) {
      const ang = -Math.PI * (0.1 + rand() * 0.8);
      const spd = 28 + rand() * (heavy ? 68 : 34);
      sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd * (rand() < 0.5 ? 1 : -1),
        vy: Math.sin(ang) * spd - 10,
        color: i % 2 === 0 ? '#fff2c4' : color,
        age: 0,
        duration: 0.32 + rand() * 0.34,
      });
    }
    if (heavy) {
      if (!reducedMotion) {
        shakeMag = Math.min(3.2, shakeMag + 1.45);
        horizonFlash = Math.min(0.28, horizonFlash + 0.14);
      }
      if (smokes.length < 24) {
        smokes.push({
          x,
          y,
          vx: (rand() - 0.5) * 12,
          vy: -(11 + rand() * 14),
          radius: 7 + rand() * 6,
          age: 0,
          duration: 2.1 + rand() * 0.9,
        });
      }
    }
  }

  function spawnEngagement(w: number, hPx: number): void {
    const fx = frontLineX(w);
    const groundY = snap.kind === 'naval' ? hPx * 0.74 : hPx * 0.78;
    const seaY = snap.kind === 'naval' ? hPx * 0.68 : hPx * 0.6;
    const fromMe = rand() < 0.52;
    const branches = fromMe ? snap.myBranches : snap.enemyBranches;
    const stance = fromMe ? snap.myStance : snap.enemyStance;

    const hasArmor = (branches.armor ?? 0) >= 2;
    const hasDrones = (branches.drones ?? 0) >= 4;
    const hasNavy = (branches.navy ?? 0) >= 1 && (snap.kind === 'naval' || Math.abs(snap.navalSupport) > 0.12);

    const roll = rand();
    let kind: Tracer['kind'] = 'tracer';
    if (hasNavy && roll < (snap.kind === 'naval' ? 0.5 : 0.2)) kind = 'naval';
    else if (hasDrones && roll < 0.3) kind = 'ballistic';
    else if (hasDrones && roll < 0.54) kind = 'missile';
    else if (hasArmor && roll < 0.84) kind = 'shell';

    const spread = stance === 'assault' ? 0.14 : stance === 'defense' ? 0.26 : 0.2;
    const x0 =
      kind === 'ballistic'
        ? fromMe
          ? w * (0.04 + rand() * 0.1)
          : w * (0.86 + rand() * 0.1)
        : kind === 'missile'
          ? fromMe
            ? w * (0.12 + rand() * 0.24)
            : w * (0.64 + rand() * 0.24)
          : fromMe
            ? Math.max(24, fx - w * (0.06 + rand() * spread))
            : Math.min(w - 24, fx + w * (0.06 + rand() * spread));

    const y0 =
      kind === 'ballistic'
        ? groundY - 4
        : kind === 'missile'
          ? hPx * (0.18 + rand() * 0.14)
          : kind === 'naval'
            ? seaY + (rand() - 0.5) * 18
            : groundY + (rand() - 0.5) * 26;

    const x1 = fromMe
      ? Math.min(w - 24, fx + w * (kind === 'ballistic' ? 0.16 + rand() * 0.24 : 0.04 + rand() * 0.22))
      : Math.max(24, fx - w * (kind === 'ballistic' ? 0.16 + rand() * 0.24 : 0.04 + rand() * 0.22));
    const y1 = (kind === 'naval' && snap.kind === 'naval' ? seaY : groundY) + (rand() - 0.5) * 24;

    const arcLift =
      kind === 'ballistic'
        ? hPx * 0.68
        : kind === 'missile'
          ? 20
          : kind === 'shell' || kind === 'naval'
            ? 46 + rand() * 28
            : 8 + rand() * 10;
    const ctrlX = (x0 + x1) * 0.5;
    const ctrlY = Math.min(y0, y1) - arcLift;

    if (tracers.length < 38) {
      tracers.push({
        x0,
        y0,
        x1,
        y1,
        ctrlX,
        ctrlY,
        side: fromMe ? 'me' : 'enemy',
        kind,
        age: 0,
        duration:
          kind === 'ballistic'
            ? 1.15 + rand() * 0.22
            : kind === 'tracer'
              ? 0.38 + rand() * 0.2
              : kind === 'missile'
                ? 0.72 + rand() * 0.24
                : 0.8 + rand() * 0.34,
      });

      if (kind !== 'missile' && muzzles.length < 18) {
        muzzles.push({
          x: x0,
          y: y0,
          dir: fromMe ? 1 : -1,
          color: kind === 'ballistic' ? '#fff3c4' : kind === 'naval' ? '#92ceff' : fromMe ? '#ffe299' : '#ff998a',
          age: 0,
          duration: kind === 'ballistic' ? 0.26 : 0.16,
        });
      }

      if (rand() < 0.26) {
        const actor = fromMe ? snap.myName : snap.enemyName;
        if (kind === 'ballistic') setTicker(`${actor}: Balistik füze fırlatıldı`);
        else if (kind === 'missile') setTicker(`${actor}: SİHA hassas füze taarruzu`);
        else if (kind === 'naval') setTicker(`${actor}: Donanma kıyı bombardımanı`);
        else if (kind === 'shell') setTicker(`${actor}: Zırhlı kolordu ve topçu ateşi`);
      }
    }
  }

  function spawnAircraft(w: number, hPx: number): void {
    if (aircraft.length >= 6) return;
    const fromMe = rand() < 0.5 + snap.airAdvantage * 0.25;
    const b = fromMe ? snap.myBranches : snap.enemyBranches;
    const hasAir = (b.air ?? 0) >= 2;
    const hasDrones = (b.drones ?? 0) >= 4;
    if (!hasAir && !hasDrones) return;

    const kind: 'air' | 'drone' = hasDrones && (!hasAir || rand() < 0.45) ? 'drone' : 'air';
    const speed = kind === 'air' ? 98 + rand() * 48 : 46 + rand() * 24;
    const ax = fromMe ? -24 : w + 24;
    const ay = hPx * (kind === 'air' ? 0.16 + rand() * 0.18 : 0.26 + rand() * 0.14);
    aircraft.push({
      side: fromMe ? 'me' : 'enemy',
      kind,
      x: ax,
      y: ay,
      vx: fromMe ? speed : -speed,
      vy: (rand() - 0.5) * 10,
      phase: rand() * Math.PI * 2,
      flareTimer: 0.25 + rand() * 0.35,
    });

    // Karşı taraftan hava savunma önleme füzesi (SAM)
    if (tracers.length < 34 && rand() < 0.55) {
      const fx = frontLineX(w);
      const sx = fromMe ? Math.min(w - 30, fx + 45 + rand() * 80) : Math.max(30, fx - 45 - rand() * 80);
      const sy = hPx * 0.78;
      const tx = fromMe ? fx + (rand() - 0.3) * 80 : fx - (rand() - 0.3) * 80;
      const ty = ay + (rand() - 0.5) * 18;
      tracers.push({
        x0: sx,
        y0: sy,
        x1: tx,
        y1: ty,
        ctrlX: (sx + tx) * 0.5 + (rand() - 0.5) * 26,
        ctrlY: (sy + ty) * 0.5,
        side: fromMe ? 'enemy' : 'me',
        kind: 'sam',
        age: 0,
        duration: 0.52,
      });
      if (rand() < 0.35) setTicker('Hava savunma bataryası önleme ateşi');
    } else if (kind === 'air' && rand() < 0.35) {
      setTicker(`${fromMe ? snap.myName : snap.enemyName}: Hava üstünlüğü sortisi`);
    }
  }

  function stepSim(dt: number, w: number, hPx: number): void {
    phase = (phase + dt) % 1000;
    shakeMag = Math.max(0, shakeMag - dt * 7.5);
    horizonFlash = Math.max(0, horizonFlash - dt * 1.1);

    const avgFuel = ((snap.myFuel ?? 1) + (snap.enemyFuel ?? 1)) * 0.5;
    const avgExh = ((snap.myExhaustion ?? 0) + (snap.enemyExhaustion ?? 0)) * 0.5;
    const logisticsPace = Math.max(0.5, avgFuel * (1 - avgExh / 260));
    const intensity =
      ((snap.myStance === 'assault' ? 1.32 : snap.myStance === 'defense' ? 0.78 : 1) +
        (snap.enemyStance === 'assault' ? 1.32 : snap.enemyStance === 'defense' ? 0.78 : 1)) *
      logisticsPace;
    const fireInterval = Math.max(0.14, 0.38 / (intensity * 0.55));

    fireAccum += dt;
    while (fireAccum >= fireInterval) {
      fireAccum -= fireInterval;
      spawnEngagement(w, hPx);
    }

    airAccum += dt;
    if (airAccum >= 1.2) {
      airAccum = 0;
      spawnAircraft(w, hPx);
    }

    for (let i = tracers.length - 1; i >= 0; i--) {
      const tr = tracers[i];
      tr.age += dt;
      if (tr.age >= tr.duration) {
        const heavy = tr.kind === 'ballistic' || tr.kind === 'missile' || tr.kind === 'shell' || tr.kind === 'naval';
        const color =
          tr.kind === 'sam'
            ? '#c9f1ff'
            : tr.kind === 'naval'
              ? '#79b8f2'
              : tr.kind === 'ballistic'
                ? '#ffd978'
                : tr.side === 'me'
                  ? '#f0b85b'
                  : '#ee7368';
        spawnImpactFX(
          tr.x1,
          tr.y1,
          color,
          tr.kind === 'ballistic' ? 30 : tr.kind === 'missile' ? 23 : tr.kind === 'sam' ? 12 : heavy ? 17 : 8,
          heavy,
        );
        tracers.splice(i, 1);
      }
    }

    for (let i = muzzles.length - 1; i >= 0; i--) {
      muzzles[i].age += dt;
      if (muzzles[i].age >= muzzles[i].duration) muzzles.splice(i, 1);
    }

    for (let i = explosions.length - 1; i >= 0; i--) {
      explosions[i].age += dt;
      if (explosions[i].age >= explosions[i].duration) explosions.splice(i, 1);
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.age += dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 95 * dt;
      if (sp.age >= sp.duration) sparks.splice(i, 1);
    }

    for (let i = smokes.length - 1; i >= 0; i--) {
      const sm = smokes[i];
      sm.age += dt;
      sm.x += sm.vx * dt;
      sm.y += sm.vy * dt;
      sm.radius += dt * 7.5;
      if (sm.age >= sm.duration) smokes.splice(i, 1);
    }

    for (let i = aircraft.length - 1; i >= 0; i--) {
      const a = aircraft[i];
      a.x += a.vx * dt;
      a.y += a.vy * dt + Math.sin(phase * 3.2 + a.phase) * 4.5 * dt;
      // Savaş uçakları karşı önlem fişeği (flare) bırakır
      if (a.kind === 'air') {
        a.flareTimer -= dt;
        if (a.flareTimer <= 0 && sparks.length < 70) {
          a.flareTimer = 0.24 + rand() * 0.28;
          sparks.push({
            x: a.x,
            y: a.y + 2,
            vx: -a.vx * 0.12 + (rand() - 0.5) * 8,
            vy: 14 + rand() * 10,
            color: '#ffe599',
            age: 0,
            duration: 0.45,
          });
        }
      }
      if (a.x < -58 || a.x > w + 58) aircraft.splice(i, 1);
    }

    for (let i = floats.length - 1; i >= 0; i--) {
      floats[i].age += dt;
      if (floats[i].age >= floats[i].duration) floats.splice(i, 1);
    }
  }

  function drawFrame(): void {
    if (!ctx) return;
    resizeCanvas();
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 720;
    const hPx = canvas.clientHeight || 224;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sx = shakeMag > 0.05 ? (Math.sin(phase * 62) * shakeMag) : 0;
    const sy = shakeMag > 0.05 ? (Math.cos(phase * 51) * shakeMag * 0.7) : 0;
    ctx.save();
    ctx.translate(sx, sy);

    // 1. Kara / Deniz cephesine özgü yüksek çözünürlüklü arka plan
    const bgImg = pickBackdrop();
    if (bgImg.complete && bgImg.naturalWidth > 0) {
      const scale = Math.max((w + 10) / bgImg.naturalWidth, (hPx + 10) / bgImg.naturalHeight);
      const dw = bgImg.naturalWidth * scale;
      const dh = bgImg.naturalHeight * scale;
      ctx.drawImage(bgImg, (w - dw) / 2, (hPx - dh) / 2, dw, dh);
    } else {
      const bg = ctx.createLinearGradient(0, 0, 0, hPx);
      bg.addColorStop(0, '#0a1624');
      bg.addColorStop(0.55, '#152638');
      bg.addColorStop(1, '#0c151f');
      ctx.fillStyle = bg;
      ctx.fillRect(-6, -6, w + 12, hPx + 12);
    }

    // Patlama ufuk parlaması + ölçülü taktik kontrast perdesi
    const scrim = ctx.createLinearGradient(0, 0, 0, hPx);
    scrim.addColorStop(0, 'rgba(8, 17, 27, 0.62)');
    scrim.addColorStop(0.48, 'rgba(8, 17, 27, 0.24)');
    scrim.addColorStop(1, 'rgba(8, 17, 27, 0.78)');
    ctx.fillStyle = scrim;
    ctx.fillRect(-6, -6, w + 12, hPx + 12);

    if (horizonFlash > 0.01) {
      ctx.fillStyle = `rgba(245, 190, 102, ${horizonFlash.toFixed(3)})`;
      ctx.fillRect(0, hPx * 0.25, w, hPx * 0.55);
    }

    ctx.strokeStyle = 'rgba(148, 179, 210, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 80; x < w; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, hPx);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, hPx * 0.52);
    ctx.lineTo(w, hPx * 0.52);
    ctx.stroke();

    // 2. Arazi silueti, tahkimat ve hareketli cephe hattı parıltısı
    const fx = frontLineX(w);
    drawTerrainLayer(ctx, w, hPx, fx, snap.terrain, snap.myStance, snap.enemyStance);
    const pulse = 0.5 + 0.5 * Math.sin(phase * 3.8);
    const frontGlow = ctx.createLinearGradient(fx - 46, 0, fx + 46, 0);
    frontGlow.addColorStop(0, 'rgba(229, 169, 60, 0)');
    frontGlow.addColorStop(0.5, `rgba(223, 91, 79, ${(0.18 + pulse * 0.16).toFixed(3)})`);
    frontGlow.addColorStop(1, 'rgba(223, 91, 79, 0)');
    ctx.fillStyle = frontGlow;
    ctx.fillRect(fx - 46, hPx * 0.42, 92, hPx * 0.58);

    ctx.save();
    ctx.strokeStyle = 'rgba(246, 244, 238, 0.36)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(fx, hPx * 0.42);
    ctx.lineTo(fx, hPx - 12);
    ctx.stroke();
    ctx.restore();

    // 3. Donanma unsurları
    const seaY = snap.kind === 'naval' ? hPx * 0.7 : hPx * 0.6;
    const showMyNavy = (snap.myBranches.navy ?? 0) >= 1 && (snap.kind === 'naval' || snap.navalSupport > 0.05);
    const showEnNavy = (snap.enemyBranches.navy ?? 0) >= 1 && (snap.kind === 'naval' || snap.navalSupport < -0.05);
    if (showMyNavy) {
      const count = Math.min(3, Math.max(1, Math.ceil(Math.log10((snap.myBranches.navy ?? 1) + 1))));
      for (let i = 0; i < count; i++) {
        drawWarshipSilhouette(ctx, Math.max(38, fx * 0.28 + i * 48), seaY + (i % 2 === 0 ? -4 : 8), 1, '#7fc2ff', phase * 2.2 + i);
      }
    }
    if (showEnNavy) {
      const count = Math.min(3, Math.max(1, Math.ceil(Math.log10((snap.enemyBranches.navy ?? 1) + 1))));
      for (let i = 0; i < count; i++) {
        drawWarshipSilhouette(ctx, Math.min(w - 38, fx + (w - fx) * 0.34 + i * 46), seaY + (i % 2 === 0 ? -4 : 8), -1, '#ee847a', phase * 2.1 + i + 1.5);
      }
    }

    // 4. Kara birlikleri: Zırhlı & Piyade (deniz savaşında sahil başı olarak)
    const groundY = hPx * 0.8;
    if (snap.kind !== 'naval') {
      const myArmorCnt = (snap.myBranches.armor ?? 0) >= 1 ? Math.min(3, Math.max(1, Math.ceil(Math.log10((snap.myBranches.armor ?? 1) + 10) - 0.5))) : 0;
      const enArmorCnt = (snap.enemyBranches.armor ?? 0) >= 1 ? Math.min(3, Math.max(1, Math.ceil(Math.log10((snap.enemyBranches.armor ?? 1) + 10) - 0.5))) : 0;
      for (let i = 0; i < myArmorCnt; i++) {
        const tx = Math.max(34, fx - 54 - i * 48 + Math.sin(phase * 1.4 + i) * 3.5);
        drawTankSilhouette(ctx, tx, groundY + (i % 2 === 0 ? -5 : 8), 1, '#e5a93c');
      }
      for (let i = 0; i < enArmorCnt; i++) {
        const tx = Math.min(w - 34, fx + 54 + i * 48 - Math.sin(phase * 1.3 + i) * 3.5);
        drawTankSilhouette(ctx, tx, groundY + (i % 2 === 0 ? -5 : 8), -1, '#df5b4f');
      }
      if ((snap.myBranches.infantry ?? 0) >= 10) {
        drawInfantryCluster(ctx, Math.max(28, fx - 28), groundY + 12, 1, '#f0c46c', phase * 5);
        drawInfantryCluster(ctx, Math.max(28, fx - 82), groundY + 15, 1, '#f0c46c', phase * 4.5 + 1.2);
      }
      if ((snap.enemyBranches.infantry ?? 0) >= 10) {
        drawInfantryCluster(ctx, Math.min(w - 28, fx + 28), groundY + 12, -1, '#ee7b70', phase * 5.2 + 0.7);
        drawInfantryCluster(ctx, Math.min(w - 28, fx + 82), groundY + 15, -1, '#ee7b70', phase * 4.6 + 2.1);
      }
    }

    // 5. Hava & SİHA uçuşları
    for (const a of aircraft) drawAircraftSilhouette(ctx, a);

    // 6. Namlu alevleri
    for (const m of muzzles) {
      const t = 1 - m.age / m.duration;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.scale(m.dir, 1);
      ctx.globalAlpha = t * 0.92;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(13 * t, -3.5 * t);
      ctx.lineTo(16 * t, 0);
      ctx.lineTo(13 * t, 3.5 * t);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 7. Duman bulutları
    for (const sm of smokes) {
      const t = sm.age / sm.duration;
      ctx.save();
      ctx.fillStyle = `rgba(14, 22, 32, ${((1 - t) * 0.48).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sm.x, sm.y, sm.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 8. İzli mermi, topçu, SAM ve füze yayları
    for (const tr of tracers) {
      const t = Math.min(1, tr.age / tr.duration);
      const tailT = Math.max(0, t - (tr.kind === 'tracer' || tr.kind === 'sam' ? 0.3 : 0.22));
      const color =
        tr.kind === 'sam'
          ? '#c7f2ff'
          : tr.kind === 'naval'
            ? '#79b8f2'
            : tr.kind === 'ballistic'
              ? '#ffe082'
              : tr.side === 'me'
                ? tr.kind === 'missile'
                  ? '#ffd87a'
                  : '#e5a93c'
                : '#ee7368';

      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = tr.kind === 'ballistic' ? 2.6 : tr.kind === 'missile' ? 2.1 : tr.kind === 'shell' || tr.kind === 'naval' ? 1.65 : 1.15;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.94;
      ctx.beginPath();
      const segs = 8;
      for (let i = 0; i <= segs; i++) {
        const st = tailT + ((t - tailT) * i) / segs;
        const [px, py] = quadPt(tr.x0, tr.y0, tr.ctrlX, tr.ctrlY, tr.x1, tr.y1, st);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      const [hx, hy] = quadPt(tr.x0, tr.y0, tr.ctrlX, tr.ctrlY, tr.x1, tr.y1, t);
      ctx.fillStyle = tr.kind === 'sam' ? '#ffffff' : '#fff6de';
      ctx.beginPath();
      ctx.arc(hx, hy, tr.kind === 'ballistic' ? 3.3 : tr.kind === 'missile' ? 2.6 : 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 9. Çok aşamalı patlama ateş topu + şok halkaları + kıvılcımlar
    for (const ex of explosions) {
      const t = Math.min(1, ex.age / ex.duration);
      const r = 2 + t * ex.maxRadius;
      ctx.save();
      if (t < 0.42) {
        const coreT = 1 - t / 0.42;
        const grad = ctx.createRadialGradient(ex.x, ex.y, 0, ex.x, ex.y, r * 0.8);
        grad.addColorStop(0, `rgba(255, 248, 224, ${(coreT * 0.92).toFixed(3)})`);
        grad.addColorStop(0.55, ex.heavy ? `rgba(240, 148, 66, ${(coreT * 0.65).toFixed(3)})` : `rgba(240, 184, 91, ${(coreT * 0.5).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(223, 91, 79, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ex.x, ex.y, r * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = ex.color;
      ctx.globalAlpha = (1 - t) * 0.85;
      ctx.lineWidth = ex.heavy ? 1.8 : 1.3;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const sp of sparks) {
      const t = Math.min(1, sp.age / sp.duration);
      ctx.save();
      ctx.fillStyle = sp.color;
      ctx.globalAlpha = (1 - t) * 0.94;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 1.5 * (1 - t * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore(); // Kamera sarsıntısı dönüşünü kapat

    // 10. Yüzen zayiat göstergeleri (sarsıntıdan bağımsız keskin tipografi)
    if (floats.length > 0) {
      ctx.save();
      ctx.font = '600 11px "IBM Plex Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const f of floats) {
        const t = Math.min(1, f.age / f.duration);
        const alpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(8, 17, 27, 0.94)';
        ctx.strokeText(f.text, f.x, f.y - t * 24);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y - t * 24);
      }
      ctx.restore();
    }
  }

  function ensureLoop(): void {
    if (rafId || !playing) return;
    lastTs = performance.now();
    const tick = (now: number) => {
      if (!playing) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      const w = canvas.clientWidth || 720;
      const hPx = canvas.clientHeight || 224;
      stepSim(dt, w, hPx);
      drawFrame();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  syncLabels();
  requestAnimationFrame(() => {
    const w = canvas.clientWidth || 720;
    const hPx = canvas.clientHeight || 224;
    spawnEngagement(w, hPx);
    spawnEngagement(w, hPx);
    spawnAircraft(w, hPx);
    drawFrame();
    ensureLoop();
  });

  const ro = new ResizeObserver(() => drawFrame());
  ro.observe(canvas);

  return {
    el,
    update(next) {
      const prevDay = lastDay;
      snap = next;
      lastDay = next.day;
      syncLabels();
      if (next.day !== prevDay) {
        const w = canvas.clientWidth || 720;
        const hPx = canvas.clientHeight || 224;
        const fx = frontLineX(w);
        if (next.myDailyLoss >= 20 && floats.length < 8) {
          floats.push({
            x: Math.max(46, fx - 44 + (rand() - 0.5) * 24),
            y: hPx * 0.72,
            text: compactLoss(next.myDailyLoss),
            color: '#ee7368',
            age: 0,
            duration: 1.75,
          });
        }
        if (next.enemyDailyLoss >= 20 && floats.length < 8) {
          floats.push({
            x: Math.min(w - 46, fx + 44 + (rand() - 0.5) * 24),
            y: hPx * 0.72,
            text: compactLoss(next.enemyDailyLoss),
            color: '#f0b85b',
            age: 0,
            duration: 1.75,
          });
        }
      }
      if (!playing) drawFrame();
    },
    destroy() {
      playing = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      ro.disconnect();
    },
  };
}
