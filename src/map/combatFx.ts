import type { GameState, War } from '../sim/types';

export interface WarArcGeometry {
  key: string;
  war: War;
  from: [number, number];
  to: [number, number];
  ctrl: [number, number];
  clash: [number, number];
  clashT: number;
  isFocus: boolean;
  isPlayerWar: boolean;
  playerIsAttacker: boolean;
}

interface SortieParticle {
  from: [number, number];
  to: [number, number];
  ctrl: [number, number];
  kind: 'air' | 'missile' | 'artillery' | 'sam';
  age: number;
  duration: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  color: string;
  age: number;
  duration: number;
  maxRadius: number;
  flash: boolean;
  doubleRing: boolean;
}

interface EmberSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  age: number;
  duration: number;
}

interface SmokeWisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  age: number;
  duration: number;
}

interface FloatingLoss {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  duration: number;
}

const MAX_SORTIES = 44;
const MAX_RINGS = 42;
const MAX_EMBERS = 84;
const MAX_SMOKE = 28;
const MAX_FLOATS = 16;

/** İkinci derece Bezier eğrisi üzerinde t ∈ [0, 1] noktasını verir. */
export function quadPoint(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  t: number,
): [number, number] {
  const mt = 1 - t;
  return [mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0], mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1]];
}

/** İkinci derece Bezier eğrisinin t noktasındaki teğet açısını verir. */
export function quadAngle(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  t: number,
): number {
  const dx = 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
  const dy = 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
  return Math.atan2(dy, dx);
}

/** İki nokta arasında harita ölçeğine uyumlu yay kontrol noktası üretir. */
export function arcControlPoint(
  from: [number, number],
  to: [number, number],
  k: number,
  liftFactor = 0.18,
): [number, number] {
  const mx = (from[0] + to[0]) / 2;
  const my = (from[1] + to[1]) / 2;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dist = Math.hypot(dx, dy);
  const lift = Math.min((38 * (liftFactor / 0.18)) / Math.sqrt(k), dist * liftFactor);
  return [mx - (dy / Math.max(dist, 1)) * lift, my + (dx / Math.max(dist, 1)) * lift];
}

function formatCompactLoss(n: number): string {
  const v = Math.round(n);
  if (v >= 1_000_000) return `−${(v / 1_000_000).toFixed(1).replace('.', ',')}M`;
  if (v >= 10_000) return `−${Math.round(v / 1_000)}B`;
  if (v >= 1_000) return `−${(v / 1_000).toFixed(1).replace('.', ',')}B`;
  return `−${v}`;
}

/** Bezier eğrisinin [tStart, tEnd] alt parçasını pürüzsüz çoklu segmentle çizer. */
function strokeQuadSubArc(
  ctx: CanvasRenderingContext2D,
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  tStart: number,
  tEnd: number,
  steps = 16,
): void {
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = tStart + ((tEnd - tStart) * i) / steps;
    const pt = quadPoint(p0, p1, p2, t);
    if (i === 0) ctx.moveTo(pt[0], pt[1]);
    else ctx.lineTo(pt[0], pt[1]);
  }
  ctx.stroke();
}

export class CombatFxEngine {
  private sorties: SortieParticle[] = [];
  private rings: ShockwaveRing[] = [];
  private embers: EmberSpark[] = [];
  private smokes: SmokeWisp[] = [];
  private floats: FloatingLoss[] = [];
  private phase = 0;
  private lastDay = -1;
  private spawnAccum = 0;
  private artilleryAccum = 0;
  private seed = 1337;

  get timePhase(): number {
    return this.phase;
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private spawnImpact(
    x: number,
    y: number,
    color: string,
    maxRadius: number,
    sparks: number,
    zoomK: number,
    withSmoke = false,
    doubleRing = false,
  ): void {
    if (this.rings.length < MAX_RINGS) {
      this.rings.push({
        x,
        y,
        color,
        age: 0,
        duration: doubleRing ? 1.15 : 0.9,
        maxRadius,
        flash: true,
        doubleRing,
      });
    }
    for (let i = 0; i < sparks && this.embers.length < MAX_EMBERS; i++) {
      const ang = this.rand() * Math.PI * 2;
      const spd = (9 + this.rand() * 15) / Math.max(1, zoomK);
      this.embers.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color: i % 2 === 0 ? '#fff3cc' : color,
        age: 0,
        duration: 0.34 + this.rand() * 0.28,
      });
    }
    if (withSmoke && this.smokes.length < MAX_SMOKE) {
      this.smokes.push({
        x: x + (this.rand() - 0.5) * (2 / Math.max(1, zoomK)),
        y,
        vx: (this.rand() - 0.5) * (3 / Math.max(1, zoomK)),
        vy: -(4 + this.rand() * 4) / Math.max(1, zoomK),
        radius: 2.6 / Math.max(1, zoomK),
        age: 0,
        duration: 1.5 + this.rand() * 0.6,
      });
    }
  }

  clear(): void {
    this.sorties = [];
    this.rings = [];
    this.embers = [];
    this.smokes = [];
    this.floats = [];
    this.lastDay = -1;
  }

  /** Simülasyon günü ilerlediğinde cephe olaylarından patlama, duman, kıvılcım ve kayıp göstergesi tetikler. */
  onDayChange(state: GameState, arcs: WarArcGeometry[], zoomK = 1): void {
    if (state.day === this.lastDay) return;
    this.lastDay = state.day;
    for (const arc of arcs) {
      const bd = arc.war.lastBreakdown;
      if (!bd) continue;
      this.spawnImpact(
        arc.clash[0],
        arc.clash[1],
        arc.war.kind === 'naval' ? '#4b94d6' : '#df5b4f',
        arc.isFocus ? 17 : 10,
        arc.isFocus ? 6 : 2,
        zoomK,
        arc.isFocus,
        arc.isFocus,
      );
      if (arc.isFocus && state.day % 2 === 0 && this.floats.length < MAX_FLOATS) {
        const totalLoss = bd.attackerLoss + bd.defenderLoss;
        if (totalLoss >= 25) {
          const attWon = bd.dailyDelta >= 0;
          const jitterX = (this.rand() - 0.5) * 7;
          this.floats.push({
            x: arc.clash[0] + jitterX,
            y: arc.clash[1] - 5,
            text: formatCompactLoss(totalLoss),
            color: attWon ? '#f0b85b' : '#ee7368',
            age: 0,
            duration: 1.85,
          });
        }
      }
    }
  }

  /** Her animasyon karesinde parçacık yaşam sürelerini ilerletir. */
  step(dtSec: number, running: boolean, state: GameState, arcs: WarArcGeometry[], zoomK: number): void {
    const dt = Math.min(0.05, Math.max(0, dtSec));
    const speedScale = running ? 1 : 0.35;
    this.phase = (this.phase + dt * speedScale) % 1000;

    if (running && arcs.length > 0) {
      // Hava / SİHA / Füze akınları ve savunma SAM önleme atışları
      this.spawnAccum += dt;
      if (this.spawnAccum >= 0.32) {
        this.spawnAccum = 0;
        for (const arc of arcs) {
          if (this.sorties.length >= MAX_SORTIES) break;
          const att = state.countries[arc.war.attacker];
          const def = state.countries[arc.war.defender];
          if (!att || !def) continue;
          const chance = arc.isFocus ? 0.68 : 0.24;
          if (this.rand() > chance) continue;

          const attFrom = this.rand() < 0.54;
          const shooter = attFrom ? att : def;
          const hasAir = (shooter.forces.air ?? 0) >= 4;
          const hasDrones = (shooter.forces.drones ?? 0) >= 8;
          if (!hasAir && !hasDrones) continue;

          const kind: 'air' | 'missile' = hasDrones && (!hasAir || this.rand() < 0.52) ? 'missile' : 'air';
          const start = attFrom ? arc.from : arc.to;
          const end = attFrom ? arc.to : arc.from;
          const lift = kind === 'missile' ? 0.38 : 0.25;
          const ctrl = arcControlPoint(start, end, zoomK, lift);
          this.sorties.push({
            from: start,
            to: end,
            ctrl,
            kind,
            age: 0,
            duration: kind === 'missile' ? 1.05 : 1.45,
          });

          // Odaktaki savaşta savunan taraftan hava savunma önleme füzesi (SAM)
          if (arc.isFocus && this.sorties.length < MAX_SORTIES && this.rand() < 0.42) {
            const interceptPt = quadPoint(start, ctrl, end, 0.64 + this.rand() * 0.16);
            const samCtrl = arcControlPoint(end, interceptPt, zoomK, 0.12);
            this.sorties.push({
              from: end,
              to: interceptPt,
              ctrl: samCtrl,
              kind: 'sam',
              age: 0,
              duration: 0.62,
            });
          }
        }
      }

      // Kısa menzilli cephe topçu / roket salvosu
      this.artilleryAccum += dt;
      if (this.artilleryAccum >= 0.24) {
        this.artilleryAccum = 0;
        for (const arc of arcs) {
          if (!arc.isFocus || this.sorties.length >= MAX_SORTIES) continue;
          if (this.rand() > 0.72) continue;
          const fromAtt = this.rand() < 0.5;
          const t0 = fromAtt ? Math.max(0.06, arc.clashT - 0.18) : Math.min(0.94, arc.clashT + 0.18);
          const t1 = fromAtt ? Math.min(0.94, arc.clashT + 0.06) : Math.max(0.06, arc.clashT - 0.06);
          const p0 = quadPoint(arc.from, arc.ctrl, arc.to, t0);
          const p1 = quadPoint(arc.from, arc.ctrl, arc.to, t1);
          const ctrl = arcControlPoint(p0, p1, zoomK, 0.3);
          this.sorties.push({
            from: p0,
            to: p1,
            ctrl,
            kind: 'artillery',
            age: 0,
            duration: 0.54,
          });
        }
      }
    }

    const nextSorties: SortieParticle[] = [];
    for (const s of this.sorties) {
      s.age += dt * speedScale;
      if (s.age < s.duration) {
        nextSorties.push(s);
      } else {
        const color =
          s.kind === 'missile'
            ? '#e5a93c'
            : s.kind === 'air'
              ? '#79b8f2'
              : s.kind === 'sam'
                ? '#c9f0ff'
                : '#f28b7d';
        this.spawnImpact(
          s.to[0],
          s.to[1],
          color,
          s.kind === 'missile' ? 13 : s.kind === 'sam' ? 7 : s.kind === 'air' ? 9 : 7,
          s.kind === 'missile' ? 6 : s.kind === 'sam' ? 4 : 3,
          zoomK,
          s.kind === 'missile',
          s.kind === 'missile',
        );
      }
    }
    this.sorties = nextSorties;

    this.rings = this.rings.filter((r) => {
      r.age += dt * speedScale;
      return r.age < r.duration;
    });

    this.embers = this.embers.filter((e) => {
      e.age += dt * speedScale;
      e.x += e.vx * dt * speedScale;
      e.y += e.vy * dt * speedScale;
      return e.age < e.duration;
    });

    this.smokes = this.smokes.filter((sm) => {
      sm.age += dt * speedScale;
      sm.x += sm.vx * dt * speedScale;
      sm.y += sm.vy * dt * speedScale;
      sm.radius += (1.8 / Math.max(1, zoomK)) * dt * speedScale;
      return sm.age < sm.duration;
    });

    this.floats = this.floats.filter((f) => {
      f.age += dt;
      return f.age < f.duration;
    });
  }

  /** Dünya koordinat uzayında (transform uygulanmış ctx) çok katmanlı savaş efektlerini çizer. */
  drawWorld(
    ctx: CanvasRenderingContext2D,
    arcs: WarArcGeometry[],
    k: number,
    hoveredWarKey: string | null = null,
  ): void {
    // 1. İki renkli canlı cephe yayları, hareketli taarruz okları, konvoylar ve nişangâh
    for (const arc of arcs) {
      const bd = arc.war.lastBreakdown;
      const isHovered = hoveredWarKey === arc.key;
      const isNaval = arc.war.kind === 'naval';

      // Saldıran / savunan hakimiyetine göre iki parçalı parlayan cephe yayı
      const attColor = arc.isPlayerWar && arc.playerIsAttacker ? '#e5a93c' : isNaval ? '#4b94d6' : '#df5b4f';
      const defColor = arc.isPlayerWar && !arc.playerIsAttacker ? '#e5a93c' : isNaval ? '#79b8f2' : '#c6463d';

      ctx.save();
      // Dış cephe parıltı halesi
      ctx.strokeStyle = isNaval ? 'rgba(75, 148, 214, 0.25)' : 'rgba(223, 91, 79, 0.24)';
      ctx.lineWidth = (arc.isFocus ? 4.8 : 3.2) / k;
      ctx.lineCap = 'round';
      strokeQuadSubArc(ctx, arc.from, arc.ctrl, arc.to, 0, 1, 20);

      // Saldıran cephe kolu (from → clash)
      ctx.strokeStyle = attColor;
      ctx.lineWidth = (arc.isFocus ? 2.1 : 1.5) / k;
      ctx.setLineDash(isNaval ? [6 / k, 3 / k] : [5 / k, 2.6 / k]);
      ctx.lineDashOffset = -(this.phase * 14) / k;
      strokeQuadSubArc(ctx, arc.from, arc.ctrl, arc.to, 0, arc.clashT, 14);

      // Savunan cephe kolu (to → clash)
      ctx.strokeStyle = defColor;
      ctx.lineDashOffset = -(this.phase * 10) / k;
      strokeQuadSubArc(ctx, arc.to, arc.ctrl, arc.from, 0, 1 - arc.clashT, 14);
      ctx.setLineDash([]);
      ctx.restore();

      // İlerleyen tarafa göre hareketli taarruz okları (>>>)
      const advancingAtt = (bd?.dailyDelta ?? arc.war.control) >= 0;
      const startPt = advancingAtt ? arc.from : arc.to;
      const endPt = advancingAtt ? arc.to : arc.from;
      const limitT = advancingAtt ? arc.clashT : 1 - arc.clashT;

      const arrowCount = arc.isFocus ? 4 : 2;
      ctx.save();
      ctx.strokeStyle = isNaval ? '#90cbff' : advancingAtt && arc.playerIsAttacker ? '#ffd87a' : '#ff998c';
      ctx.lineWidth = 1.65 / k;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const chevSize = 4.1 / k;
      for (let i = 0; i < arrowCount; i++) {
        const raw = ((this.phase * 0.56 + i / arrowCount) % 1) * Math.max(0.16, limitT);
        const pt = quadPoint(startPt, arc.ctrl, endPt, raw);
        const ang = quadAngle(startPt, arc.ctrl, endPt, raw);
        const alpha = Math.sin((raw / Math.max(0.16, limitT)) * Math.PI) * 0.94;
        ctx.globalAlpha = Math.max(0.18, alpha);
        ctx.beginPath();
        ctx.moveTo(pt[0] - Math.cos(ang - 0.62) * chevSize, pt[1] - Math.sin(ang - 0.62) * chevSize);
        ctx.lineTo(pt[0], pt[1]);
        ctx.lineTo(pt[0] - Math.cos(ang + 0.62) * chevSize, pt[1] - Math.sin(ang + 0.62) * chevSize);
        ctx.stroke();
      }
      ctx.restore();

      // Deniz çıkarma görev kuvvetleri, V-su izi & kıyı bombardımanı halkası
      if (isNaval || Math.abs(bd?.navalSupport ?? 0) > 0.22) {
        const fleetCount = arc.isFocus ? 2 : 1;
        for (let f = 0; f < fleetCount; f++) {
          const convoyPhase = (this.phase * 0.24 + f * 0.48) % 1;
          const cPt = quadPoint(arc.from, arc.ctrl, arc.to, convoyPhase);
          const cAng = quadAngle(arc.from, arc.ctrl, arc.to, convoyPhase);
          ctx.save();
          ctx.translate(cPt[0], cPt[1]);
          ctx.rotate(cAng);
          const sz = 3.8 / k;
          ctx.strokeStyle = 'rgba(136, 198, 255, 0.52)';
          ctx.lineWidth = 1.05 / k;
          ctx.beginPath();
          ctx.moveTo(-sz * 0.5, 0);
          ctx.lineTo(-sz * 3.1, -sz * 1.25);
          ctx.moveTo(-sz * 0.5, 0);
          ctx.lineTo(-sz * 3.1, sz * 1.25);
          ctx.stroke();
          ctx.fillStyle = '#92ceff';
          ctx.beginPath();
          ctx.moveTo(sz * 1.65, 0);
          ctx.lineTo(-sz, -sz * 0.78);
          ctx.lineTo(-sz * 0.5, 0);
          ctx.lineTo(-sz, sz * 0.78);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        const navSup = bd?.navalSupport ?? 0;
        if (Math.abs(navSup) > 0.18) {
          const targetPt = navSup > 0 ? arc.to : arc.from;
          const pulse = (this.phase * 0.58) % 1;
          ctx.save();
          ctx.strokeStyle = '#5da9ec';
          ctx.globalAlpha = (1 - pulse) * 0.68;
          ctx.lineWidth = 1.35 / k;
          ctx.beginPath();
          ctx.arc(targetPt[0], targetPt[1], (4.5 + pulse * 12) / k, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Çarpışma noktasında canlı cephe ateşi, dönen taktik nişangâh ve çatışma simgesi
      const breathe = 0.5 + 0.5 * Math.sin(this.phase * 4.5);
      const baseR = (isHovered ? 6.8 : arc.isFocus ? 5.6 : 4.2) / k;
      ctx.save();
      const auraR = (isHovered ? 16 : 11 + breathe * 4.5) / k;
      const grad = ctx.createRadialGradient(arc.clash[0], arc.clash[1], 0, arc.clash[0], arc.clash[1], auraR);
      if (isNaval) {
        grad.addColorStop(0, 'rgba(75, 148, 214, 0.56)');
        grad.addColorStop(1, 'rgba(75, 148, 214, 0)');
      } else {
        grad.addColorStop(0, 'rgba(223, 91, 79, 0.6)');
        grad.addColorStop(1, 'rgba(223, 91, 79, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(arc.clash[0], arc.clash[1], auraR, 0, Math.PI * 2);
      ctx.fill();

      // Dış nabız halkası
      ctx.strokeStyle = isHovered ? '#e5a93c' : isNaval ? '#5ca8ec' : '#e8685c';
      ctx.globalAlpha = 0.45 + breathe * 0.48;
      ctx.lineWidth = (isHovered ? 1.7 : 1.25) / k;
      ctx.beginPath();
      ctx.arc(arc.clash[0], arc.clash[1], baseR + (1.6 + breathe * 2.6) / k, 0, Math.PI * 2);
      ctx.stroke();

      // Merkez taktik disk + çapraz çatışma nişanı
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(10, 20, 32, 0.94)';
      ctx.beginPath();
      ctx.arc(arc.clash[0], arc.clash[1], baseR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isHovered ? '#f3c15b' : isNaval ? '#79b8f2' : '#df5b4f';
      ctx.lineWidth = (isHovered ? 1.8 : 1.35) / k;
      ctx.stroke();

      // Çapraz kılıç / çarpışma X simgesi
      const xr = baseR * 0.48;
      ctx.strokeStyle = isHovered ? '#fff3cf' : '#f4f7fb';
      ctx.lineWidth = 1.25 / k;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(arc.clash[0] - xr, arc.clash[1] - xr);
      ctx.lineTo(arc.clash[0] + xr, arc.clash[1] + xr);
      ctx.moveTo(arc.clash[0] + xr, arc.clash[1] - xr);
      ctx.lineTo(arc.clash[0] - xr, arc.clash[1] + xr);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Yükselen duman bulutları (patlama sonrası kalıcı savaş atmosferi)
    for (const sm of this.smokes) {
      const t = Math.min(1, sm.age / sm.duration);
      ctx.save();
      ctx.fillStyle = `rgba(14, 22, 32, ${((1 - t) * 0.46).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sm.x, sm.y, sm.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Hava / SİHA akın izleri, füze yayları, SAM önleyiciler ve topçu salvosu
    for (const s of this.sorties) {
      const t = Math.min(1, s.age / s.duration);
      const tailLen = s.kind === 'artillery' ? 0.3 : s.kind === 'sam' ? 0.36 : 0.22;
      const tailT = Math.max(0, t - tailLen);
      const color =
        s.kind === 'missile'
          ? '#e5a93c'
          : s.kind === 'air'
            ? '#79b8f2'
            : s.kind === 'sam'
              ? '#c5f0ff'
              : '#f28b7d';
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = (s.kind === 'missile' ? 1.75 : s.kind === 'air' ? 1.3 : s.kind === 'sam' ? 1.05 : 1.2) / k;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.9 * (1 - Math.max(0, (t - 0.84) / 0.16));
      ctx.beginPath();
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const st = tailT + ((t - tailT) * i) / steps;
        const p = quadPoint(s.from, s.ctrl, s.to, st);
        if (i === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      }
      ctx.stroke();

      const head = quadPoint(s.from, s.ctrl, s.to, t);
      const ang = quadAngle(s.from, s.ctrl, s.to, t);
      if (s.kind === 'air') {
        ctx.translate(head[0], head[1]);
        ctx.rotate(ang);
        const sz = 3.1 / k;
        // Art yakıcı parıltısı
        ctx.fillStyle = '#f0b85b';
        ctx.beginPath();
        ctx.arc(-sz * 0.9, 0, sz * 0.42, 0, Math.PI * 2);
        ctx.fill();
        // Delta savaş uçağı silueti
        ctx.fillStyle = '#eaf4ff';
        ctx.beginPath();
        ctx.moveTo(sz * 1.45, 0);
        ctx.lineTo(-sz, -sz * 1.2);
        ctx.lineTo(-sz * 0.45, 0);
        ctx.lineTo(-sz, sz * 1.2);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = s.kind === 'missile' ? '#fff4cf' : s.kind === 'sam' ? '#ffffff' : '#ffd8cc';
        ctx.beginPath();
        ctx.arc(head[0], head[1], (s.kind === 'missile' ? 2.3 : s.kind === 'sam' ? 1.3 : 1.55) / k, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. Çok aşamalı patlama parlamaları, çift şok halkaları ve kıvılcımlar
    for (const r of this.rings) {
      const t = Math.min(1, r.age / r.duration);
      const radius = (2 + t * r.maxRadius) / k;
      ctx.save();
      if (r.flash && t < 0.3) {
        const core = 1 - t / 0.3;
        ctx.fillStyle = '#fff5d6';
        ctx.globalAlpha = core * 0.85;
        ctx.beginPath();
        ctx.arc(r.x, r.y, (2.4 + t * 5.6) / k, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = (1 - t) * 0.82;
      ctx.lineWidth = 1.45 / k;
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();

      if (r.doubleRing && t > 0.14) {
        const t2 = Math.min(1, (t - 0.14) / 0.86);
        ctx.strokeStyle = '#ffd98a';
        ctx.globalAlpha = (1 - t2) * 0.55;
        ctx.lineWidth = 1.05 / k;
        ctx.beginPath();
        ctx.arc(r.x, r.y, (1.5 + t2 * r.maxRadius * 0.72) / k, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const e of this.embers) {
      const t = Math.min(1, e.age / e.duration);
      ctx.save();
      ctx.fillStyle = e.color;
      ctx.globalAlpha = (1 - t) * 0.92;
      ctx.beginPath();
      ctx.arc(e.x, e.y, (1.25 * (1 - t * 0.35)) / k, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /** Ekran uzayında (keskin piksel tipografisiyle) yüzen kayıp göstergelerini çizer. */
  drawScreenFloats(
    ctx: CanvasRenderingContext2D,
    transform: { x: number; y: number; k: number },
  ): void {
    if (this.floats.length === 0) return;
    ctx.save();
    ctx.font = '600 11px "IBM Plex Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of this.floats) {
      const t = Math.min(1, f.age / f.duration);
      const sx = f.x * transform.k + transform.x;
      const sy = f.y * transform.k + transform.y - t * 26;
      const alpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(8, 17, 27, 0.92)';
      ctx.strokeText(f.text, sx, sy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, sx, sy);
    }
    ctx.restore();
  }
}
