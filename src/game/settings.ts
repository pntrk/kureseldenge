import { getDesktop, getStore, type DesktopBridge, type KeyValueStore } from '../platform/desktop';
import { sound } from './audio';

/** Seçenek sunmayan olaylardan hangileri oyunu durdurur. */
export type PauseLevel = 'important' | 'all';

export interface Settings {
  fullscreen: boolean;
  uiScale: number; // arayüz ölçeği (sayfa yakınlaştırması)
  volume: number; // 0–1
  muted: boolean;
  pauses: PauseLevel;
}

export const DEFAULT_SETTINGS: Settings = { fullscreen: false, uiScale: 1, volume: 0.8, muted: false, pauses: 'important' };
export const UI_SCALES: readonly number[] = [0.75, 0.9, 1, 1.1, 1.25, 1.5];

const SETTINGS_KEY = 'kuresel-denge:settings';
const LEGACY_MUTE_KEY = 'kuresel-denge:muted';

const nearestScale = (n: number) => UI_SCALES.reduce((best, s) => (Math.abs(s - n) < Math.abs(best - n) ? s : best), 1);

/** Kayıtlı ayarları okur; bozuk ya da eksik alanlar varsayılana döner, değerler sınırlara kırpılır. */
export function loadSettings(store: KeyValueStore = getStore()): Settings {
  let raw: Partial<Record<keyof Settings, unknown>> = {};
  try {
    const text = store.get(SETTINGS_KEY);
    if (text) raw = JSON.parse(text) ?? {};
    else if (store.get(LEGACY_MUTE_KEY) === '1') raw = { muted: true };
  } catch {
    raw = {};
  }
  const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  return {
    fullscreen: raw.fullscreen === true,
    uiScale: nearestScale(num(raw.uiScale, DEFAULT_SETTINGS.uiScale)),
    volume: Math.min(1, Math.max(0, num(raw.volume, DEFAULT_SETTINGS.volume))),
    muted: raw.muted === true,
    pauses: raw.pauses === 'all' ? 'all' : 'important',
  };
}

export function saveSettings(settings: Settings, store: KeyValueStore = getStore()): void {
  store.set(SETTINGS_KEY, JSON.stringify(settings));
}

/** Ayarları sese ve (masaüstünde) pencereye uygular. */
export function applySettings(settings: Settings, desktop: DesktopBridge | null = getDesktop()): void {
  sound.setVolume(settings.volume);
  sound.setMuted(settings.muted);
  if (!desktop) return;
  try {
    desktop.window.setFullscreen(settings.fullscreen);
    desktop.window.setZoom(settings.uiScale);
  } catch {
    // Pencere işlemleri başarısız olursa oyun devam eder
  }
}

/** F11 yalnızca masaüstünde oyuna aittir; tarayıcıda tarayıcının kendi tam ekranı çalışsın. */
export function isFullscreenKey(e: KeyboardEvent, desktop: DesktopBridge | null = getDesktop()): boolean {
  return desktop !== null && e.key === 'F11' && !e.repeat;
}

const GUIDE_KEY = 'kuresel-denge:guide';

/** İlk adımlar bir kez kendiliğinden açılır; sonra "Bul"dan. */
export const guideSeen = (store: KeyValueStore = getStore()): boolean => store.get(GUIDE_KEY) !== null;
export const markGuideSeen = (store: KeyValueStore = getStore()): void => void store.set(GUIDE_KEY, '"seen"');
