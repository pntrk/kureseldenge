/**
 * Platform köprüsü: masaüstünde (Electron) `window.desktop`, tarayıcıda localStorage.
 * Oyun kodu dosya sistemine yalnızca bu köprü üzerinden ve yalnızca adlandırılmış JSON dosyalarıyla erişir.
 */

export interface DesktopBridge {
  files: { read(name: string): string | null; write(name: string, data: string): boolean; remove(name: string): void; list(): string[] };
  window: { setFullscreen(on: boolean): void; isFullscreen(): boolean; setZoom(factor: number): void };
  steam: { available(): boolean; unlock(id: string): void };
  quit(): void;
}

export function getDesktop(): DesktopBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { desktop?: DesktopBridge }).desktop ?? null;
}

export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): boolean;
  remove(key: string): void;
}

/** 'kuresel-denge:save:slot-1' → 'kuresel-denge_save_slot-1.json' (yalnızca [a-z0-9_-]). */
export function fileNameForKey(key: string): string {
  const base = key.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'anahtar';
  return `${base}.json`;
}

function fileStore(desktop: DesktopBridge): KeyValueStore {
  return {
    get: (key) => {
      try {
        return desktop.files.read(fileNameForKey(key));
      } catch {
        return null;
      }
    },
    set: (key, value) => {
      try {
        return desktop.files.write(fileNameForKey(key), value);
      } catch {
        return false;
      }
    },
    remove: (key) => {
      try {
        desktop.files.remove(fileNameForKey(key));
      } catch {
        // Sessizce yoksay
      }
    },
  };
}

function browserStore(): KeyValueStore {
  return {
    get: (key) => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set: (key, value) => {
      try {
        localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },
    remove: (key) => {
      try {
        localStorage.removeItem(key);
      } catch {
        // Sessizce yoksay
      }
    },
  };
}

export function createStore(desktop: DesktopBridge | null = getDesktop()): KeyValueStore {
  return desktop ? fileStore(desktop) : browserStore();
}

let current: KeyValueStore | null = null;

export function getStore(): KeyValueStore {
  current ??= createStore();
  return current;
}

/** Testler ve başlangıç için depoyu değiştirir; null verilirse bir sonraki erişimde yeniden kurulur. */
export function configureStore(store: KeyValueStore | null): void {
  current = store;
}
