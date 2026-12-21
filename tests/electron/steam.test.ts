import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { createSteam, resolveAppId } = require('../../electron/steam.cjs');

describe('Steam sarmalayıcı', () => {
  it('modül yüklenemezse oyun Steam olmadan devam eder', () => {
    const steam = createSteam({ load: () => { throw new Error('yerel modül yok'); }, appId: 480 });
    expect(steam.available).toBe(false);
    expect(() => steam.unlock('FIRST_TREATY')).not.toThrow();
    expect(() => steam.enableOverlay()).not.toThrow();
  });

  it('Steam çalışmıyorsa (init hata atar) available false', () => {
    const steam = createSteam({ load: () => ({ init: () => { throw new Error('Steam kapalı'); } }), appId: 480 });
    expect(steam.available).toBe(false);
  });

  it('başarım açma ve arayüz istemciye iletilir; istemci hatası yutulur', () => {
    const calls: string[] = [];
    const lib = {
      init: (id: number) => (calls.push(`init:${id}`), { achievement: { activate: (a: string) => { calls.push(`ach:${a}`); if (a === 'HATA') throw new Error('x'); return true; } } }),
      electronEnableSteamOverlay: () => calls.push('overlay'),
    };
    const steam = createSteam({ load: () => lib, appId: 480 });
    expect(steam.available).toBe(true);
    steam.unlock('DECADE');
    expect(() => steam.unlock('HATA')).not.toThrow();
    steam.enableOverlay();
    expect(calls).toEqual(['init:480', 'ach:DECADE', 'ach:HATA', 'overlay']);
  });

  it('uygulama kimliği: ortam değişkeni > steam_appid.txt > 480', () => {
    expect(resolveAppId({ SteamAppId: '123456' }, '480')).toBe(123456);
    expect(resolveAppId({}, ' 999 \n')).toBe(999);
    expect(resolveAppId({}, null)).toBe(480);
    expect(resolveAppId({ SteamAppId: 'bozuk' }, 'bozuk')).toBe(480);
  });
});
