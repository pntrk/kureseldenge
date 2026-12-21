'use strict';
// Oyun koduna açılan tek kapı: adlandırılmış JSON dosyaları, pencere ayarları, Steam başarımları.
const { contextBridge, ipcRenderer } = require('electron');

const call = (channel, ...args) => ipcRenderer.sendSync(channel, ...args);

contextBridge.exposeInMainWorld('desktop', {
  files: {
    read: (name) => call('files:read', String(name)),
    write: (name, data) => call('files:write', String(name), String(data)) === true,
    remove: (name) => void call('files:remove', String(name)),
    list: () => call('files:list') ?? [],
  },
  window: {
    setFullscreen: (on) => void call('window:setFullscreen', on === true),
    isFullscreen: () => call('window:isFullscreen') === true,
    setZoom: (factor) => void call('window:setZoom', Number(factor)),
  },
  steam: {
    available: () => call('steam:available') === true,
    unlock: (id) => void call('steam:unlock', String(id)),
  },
  quit: () => void call('app:quit'),
});
