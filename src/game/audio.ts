/**
 * Hafif Web Audio API akustik geri bildirim motoru.
 * Harici ses dosyası gerektirmez; susturma tercihi platform deposunda saklanır.
 */

import { getStore } from '../platform/desktop';

const MUTE_KEY = 'kuresel-denge:muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean;
  private level = 0.8; // ses seviyesi 0–1

  constructor() {
    try {
      this.muted = getStore().get(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  get volume(): number {
    return this.level;
  }

  setVolume(v: number): void {
    this.level = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : this.level;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      getStore().set(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // Depolama kapalıysa sessizce yoksay
    }
    if (!this.muted) this.click();
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType, gainPeak: number, delay = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || this.level <= 0) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainPeak * this.level * 1.25), now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  click(): void {
    this.tone(540, 0.055, 'triangle', 0.035);
  }

  select(): void {
    this.tone(420, 0.06, 'sine', 0.04);
    this.tone(620, 0.07, 'sine', 0.03, 0.03);
  }

  treaty(): void {
    this.tone(523.25, 0.11, 'sine', 0.045);
    this.tone(659.25, 0.14, 'sine', 0.045, 0.07);
  }

  decision(): void {
    this.tone(392, 0.12, 'triangle', 0.05);
    this.tone(493.88, 0.16, 'triangle', 0.045, 0.09);
  }

  war(): void {
    this.tone(196, 0.22, 'sawtooth', 0.04);
    this.tone(146.83, 0.28, 'sawtooth', 0.045, 0.14);
  }

  breakthrough(): void {
    this.tone(246.94, 0.14, 'triangle', 0.045);
    this.tone(329.63, 0.18, 'triangle', 0.045, 0.09);
  }

  victory(): void {
    this.tone(392, 0.14, 'triangle', 0.045);
    this.tone(493.88, 0.15, 'triangle', 0.045, 0.1);
    this.tone(587.33, 0.24, 'triangle', 0.05, 0.2);
  }

  save(): void {
    this.tone(440, 0.08, 'sine', 0.035);
    this.tone(587.33, 0.12, 'sine', 0.04, 0.06);
  }
}

export const sound = new SoundEngine();
