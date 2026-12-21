'use strict';
// Steamworks sarmalayıcı: Steam kapalıysa ya da yerel modül yüklenemezse oyun Steam'siz devam eder.

const OFF = Object.freeze({ available: false, unlock() {}, enableOverlay() {} });

/** Uygulama kimliği: Steam'in verdiği ortam değişkeni > steam_appid.txt > Valve test kimliği 480. */
function resolveAppId(env, fileText) {
  for (const raw of [env && env.SteamAppId, fileText]) {
    const n = Number(String(raw ?? '').trim());
    if (Number.isInteger(n) && n > 0) return n;
  }
  return 480;
}

function createSteam({ load = () => require('steamworks.js'), appId = 480 } = {}) {
  let lib;
  let client;
  try {
    lib = load();
    client = lib.init(appId);
  } catch {
    return OFF;
  }
  return {
    available: true,
    unlock(id) {
      try {
        client.achievement.activate(String(id));
      } catch {
        // Başarım açılamazsa oyun etkilenmez
      }
    },
    enableOverlay() {
      try {
        lib.electronEnableSteamOverlay();
      } catch {
        // Arayüz açılamazsa yoksay
      }
    },
  };
}

module.exports = { createSteam, resolveAppId };
