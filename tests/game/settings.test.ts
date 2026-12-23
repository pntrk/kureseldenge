// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { sound } from '../../src/game/audio';
import { applySettings, DEFAULT_SETTINGS, isFullscreenKey, loadSettings, saveSettings } from '../../src/game/settings';
import { createStore, type DesktopBridge, type KeyValueStore } from '../../src/platform/desktop';

const memory = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, get: (k) => data.get(k) ?? null, set: (k, v) => (data.set(k, v), true), remove: (k) => void data.delete(k) };
};

describe('ayarlar', () => {
  afterEach(() => {
    sound.setVolume(DEFAULT_SETTINGS.volume);
    sound.setMuted(false);
  });

  it('kayıt yoksa ya da bozuksa varsayılanlar', () => {
    const store = memory();
    expect(loadSettings(store)).toEqual({ fullscreen: false, uiScale: 1, volume: 0.8, muted: false, pauses: 'important' });
    store.data.set('kuresel-denge:settings', '{bozuk');
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
  });

  it('aralık dışı değerler kırpılır, ölçek en yakın seçeneğe yuvarlanır', () => {
    const store = memory();
    store.data.set('kuresel-denge:settings', JSON.stringify({ fullscreen: 'evet', uiScale: 3, volume: -1, muted: true }));
    expect(loadSettings(store)).toEqual({ fullscreen: false, uiScale: 1.5, volume: 0, muted: true, pauses: 'important' });
    store.data.set('kuresel-denge:settings', JSON.stringify({ uiScale: 1.2 }));
    expect(loadSettings(store).uiScale).toBe(1.25);
  });

  it('gidiş-dönüş', () => {
    const store = memory();
    const s = { fullscreen: true, uiScale: 1.1, volume: 0.35, muted: false, pauses: 'all' as const };
    saveSettings(s, store);
    expect(loadSettings(store)).toEqual(s);
  });

  it('eski susturma tercihi ilk yüklemede ayarlara taşınır', () => {
    const store = memory();
    store.data.set('kuresel-denge:muted', '1');
    expect(loadSettings(store).muted).toBe(true);
  });

  it('applySettings sesi ayarlar, masaüstünde pencereye uygular, köprüsüz hata vermez', () => {
    const calls: string[] = [];
    const bridge: DesktopBridge = {
      files: createStore(null) as unknown as DesktopBridge['files'],
      window: { setFullscreen: (on) => calls.push(`fs:${on}`), isFullscreen: () => false, setZoom: (f) => calls.push(`zoom:${f}`) },
      steam: { available: () => false, unlock: () => {} },
      quit: () => {},
    };
    applySettings({ fullscreen: true, uiScale: 1.25, volume: 0.3, muted: true, pauses: 'important' }, bridge);
    expect(calls).toEqual(['fs:true', 'zoom:1.25']);
    expect(sound.volume).toBe(0.3);
    expect(sound.isMuted).toBe(true);
    expect(() => applySettings(DEFAULT_SETTINGS, null)).not.toThrow();
  });

  it('F11 yalnızca masaüstünde oyuna ait; tarayıcıda tarayıcının tam ekranına dokunulmaz', () => {
    const desktop = {} as DesktopBridge;
    const key = (init: KeyboardEventInit) => new KeyboardEvent('keydown', init);
    expect(isFullscreenKey(key({ key: 'F11' }), null)).toBe(false);
    expect(isFullscreenKey(key({ key: 'F11' }), desktop)).toBe(true);
    expect(isFullscreenKey(key({ key: 'F11', repeat: true }), desktop)).toBe(false);
    expect(isFullscreenKey(key({ key: 'Escape' }), desktop)).toBe(false);
  });
});
