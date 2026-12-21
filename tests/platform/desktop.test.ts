// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { deleteSave, loadSave, saveGame } from '../../src/game/storage';
import { configureStore, createStore, fileNameForKey, type DesktopBridge } from '../../src/platform/desktop';
import { createGame } from '../../src/sim/game';
import { makeCountry } from '../helpers';

const game = () => createGame([makeCountry({ id: 'TUR', name: 'Türkiye' })], 'TUR');

function fakeBridge(failWrites = false): DesktopBridge & { disk: Map<string, string> } {
  const disk = new Map<string, string>();
  return {
    disk,
    files: {
      read: (n) => disk.get(n) ?? null,
      write: (n, d) => {
        if (failWrites) return false;
        disk.set(n, d);
        return true;
      },
      remove: (n) => void disk.delete(n),
      list: () => [...disk.keys()],
    },
    window: { setFullscreen: () => {}, isFullscreen: () => false, setZoom: () => {} },
    steam: { available: () => false, unlock: () => {} },
    quit: () => {},
  };
}

describe('platform köprüsü', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => configureStore(null));

  it('anahtardan güvenli dosya adı üretir', () => {
    expect(fileNameForKey('kuresel-denge:save:slot-1')).toBe('kuresel-denge_save_slot-1.json');
    expect(fileNameForKey('../../Kötü Ad')).toMatch(/^[a-z0-9_-]+\.json$/);
  });

  it('köprü varken kayıtlar dosyaya yazılır, okunur ve silinir', () => {
    const bridge = fakeBridge();
    configureStore(createStore(bridge));
    expect(saveGame('slot-1', game(), [])).not.toBeNull();
    expect(bridge.disk.has('kuresel-denge_save_slot-1.json')).toBe(true);
    expect(localStorage.length).toBe(0);
    expect(loadSave('slot-1')?.summary.playerName).toBe('Türkiye');
    deleteSave('slot-1');
    expect(bridge.disk.size).toBe(0);
  });

  it('dosyaya yazılamazsa saveGame null döner', () => {
    configureStore(createStore(fakeBridge(true)));
    expect(saveGame('slot-1', game(), [])).toBeNull();
  });

  it('bozuk dosya yuvası boş görünür', () => {
    const bridge = fakeBridge();
    bridge.disk.set('kuresel-denge_save_slot-2.json', '{bozuk');
    configureStore(createStore(bridge));
    expect(loadSave('slot-2')).toBeNull();
  });

  it('köprü yoksa localStorage kullanılır (web sürümü)', () => {
    configureStore(createStore(null));
    expect(saveGame('slot-3', game(), [])).not.toBeNull();
    expect(localStorage.getItem('kuresel-denge:save:slot-3')).not.toBeNull();
  });

  it('kayıt dosya adları Steam Bulut desenine uyar (docs/steam.md: kuresel-denge_save_*.json)', () => {
    expect(fileNameForKey('kuresel-denge:save:slot-1')).toBe('kuresel-denge_save_slot-1.json');
    expect(fileNameForKey('kuresel-denge:save:autosave')).toBe('kuresel-denge_save_autosave.json');
    expect(fileNameForKey('kuresel-denge:settings')).toBe('kuresel-denge_settings.json');
  });
});
