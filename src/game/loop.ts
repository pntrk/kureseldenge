export type Speed = 0 | 1 | 2 | 4;

/**
 * Gerçek zamanı oyun günlerine çevirir. Her `frame` çağrısında geçen süre hızla çarpılıp biriktirilir;
 * tam günler `onDays` ile bildirilir. Kare başına gün sayısı sınırlanır, fazlası atılır (sekme arka plandan döndüğünde sıçrama olmaz).
 */
export class GameLoop {
  private readonly onDays: (days: number) => void;
  private readonly msPerDay: number;
  private readonly maxDaysPerFrame: number;
  private currentSpeed: Speed = 0;
  private lastTime: number | null = null;
  private accumulated = 0;
  private readonly holds = new Set<string>();

  constructor(opts: { onDays(days: number): void; msPerDay?: number; maxDaysPerFrame?: number }) {
    this.onDays = opts.onDays;
    this.msPerDay = opts.msPerDay ?? 1000;
    this.maxDaysPerFrame = opts.maxDaysPerFrame ?? 10;
  }

  get speed(): Speed {
    return this.currentSpeed;
  }

  setSpeed(s: Speed): void {
    this.currentSpeed = s;
    this.lastTime = null; // bir sonraki kare yalnızca zamanı kaydeder
  }

  /** Hız seçili ve hiçbir pencere beklenmiyorsa günler akar. */
  get running(): boolean {
    return this.currentSpeed !== 0 && this.holds.size === 0;
  }

  get held(): boolean {
    return this.holds.size > 0;
  }

  /** Olay penceresi açıkken günleri durdurur; seçili hıza dokunmaz. Aynı ad ikinci kez etkisizdir. */
  hold(reason: string): void {
    this.holds.add(reason);
  }

  /** Bekletmeyi kaldırır; son bekletme kalkınca oyun kaldığı hızdan sürer (bekleme süresi güne dönüşmez). */
  release(reason: string): void {
    if (this.holds.delete(reason)) this.lastTime = null;
  }

  frame(nowMs: number): void {
    const last = this.lastTime;
    this.lastTime = nowMs;
    if (last === null || !this.running) return;
    this.accumulated += (nowMs - last) * this.currentSpeed;
    const days = Math.floor(this.accumulated / this.msPerDay);
    if (days === 0) return;
    if (days > this.maxDaysPerFrame) {
      this.accumulated = 0;
      this.onDays(this.maxDaysPerFrame);
    } else {
      this.accumulated -= days * this.msPerDay;
      this.onDays(days);
    }
  }
}
