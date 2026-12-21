'use strict';
// Küresel Denge masaüstü kabuğu: dist/ klasörünü app:// üzerinden sunar, kayıtları diske yazar.
const { app, BrowserWindow, Menu, ipcMain, protocol, session, shell } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createFileStore } = require('./files.cjs');
const { mimeType, resolveAppPath } = require('./protocol.cjs');
const { fitBounds } = require('./windowBounds.cjs');
const { runSmokeChecks } = require('./smoke.cjs');
const { createSteam, resolveAppId } = require('./steam.cjs');

const SMOKE = process.env.KD_SMOKE === '1';
// Kullanıcı klasörü geliştirmede ve pakette aynı, ASCII ad (Steam Auto-Cloud yolu: WinAppDataRoaming/KureselDenge/saves).
app.setPath('userData', SMOKE ? fs.mkdtempSync(path.join(os.tmpdir(), 'kd-smoke-')) : path.join(app.getPath('appData'), 'KureselDenge'));

const DIST = path.join(__dirname, '..', 'dist');
const CSP = [
  "default-src 'self' app:",
  "script-src 'self' app:",
  "style-src 'self' 'unsafe-inline' app:",
  "img-src 'self' app: data: blob:",
  "font-src 'self' app: data:",
  "media-src 'self' app: data: blob:",
  "connect-src 'self' app:",
].join('; ');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

// Steam: pencereden önce başlatılır (arayüz için komut satırı anahtarları gerekir). Duman testinde başlatılmaz.
function readAppIdFile() {
  try {
    return fs.readFileSync(path.join(__dirname, '..', 'steam_appid.txt'), 'utf8');
  } catch {
    return null;
  }
}
const steam = SMOKE ? { available: false, unlock() {}, enableOverlay() {} } : createSteam({ appId: resolveAppId(process.env, readAppIdFile()) });
steam.enableOverlay();

let win = null;
let saves = null;
let windowState = null;

function loadWindowState(file) {
  try {
    const s = JSON.parse(fs.readFileSync(file, 'utf8'));
    const ok = (n, min) => Number.isFinite(n) && n >= min;
    return {
      width: ok(s.width, 400) ? Math.round(s.width) : 1440,
      height: ok(s.height, 300) ? Math.round(s.height) : 900,
      x: Number.isFinite(s.x) ? Math.round(s.x) : undefined,
      y: Number.isFinite(s.y) ? Math.round(s.y) : undefined,
      maximized: s.maximized === true,
    };
  } catch {
    return { width: 1440, height: 900, x: undefined, y: undefined, maximized: false };
  }
}

function saveWindowState(file) {
  if (!win || win.isDestroyed()) return;
  try {
    const b = win.getNormalBounds();
    fs.writeFileSync(file, JSON.stringify({ ...b, maximized: win.isMaximized() }), 'utf8');
  } catch {
    // Pencere durumu kaydedilemezse yoksay
  }
}

function registerIpc() {
  const on = (channel, fn) =>
    ipcMain.on(channel, (event, ...args) => {
      try {
        event.returnValue = fn(...args);
      } catch {
        event.returnValue = null;
      }
    });
  on('files:read', (name) => saves.read(name));
  on('files:write', (name, data) => saves.write(name, data));
  on('files:remove', (name) => (saves.remove(name), null));
  on('files:list', () => saves.list());
  on('window:setFullscreen', (flag) => (win?.setFullScreen(flag === true), null));
  on('window:isFullscreen', () => win?.isFullScreen() ?? false);
  on('window:setZoom', (factor) => {
    const f = Number(factor);
    if (Number.isFinite(f)) win?.webContents.setZoomFactor(Math.min(2, Math.max(0.5, f)));
    return null;
  });
  on('steam:available', () => steam.available);
  on('steam:unlock', (id) => (steam.unlock(String(id)), null));
  on('app:quit', () => (app.quit(), null));
}

function createWindow() {
  const stateFile = path.join(app.getPath('userData'), 'window-state.json');
  windowState = loadWindowState(stateFile);
  // Kayıtlı konum bağlı bir ekrana sığdırılır (screen modülü yalnızca hazır olduktan sonra kullanılır).
  const { screen } = require('electron');
  const hasPosition = windowState.x !== undefined && windowState.y !== undefined;
  const display = hasPosition
    ? screen.getDisplayMatching({ x: windowState.x, y: windowState.y, width: windowState.width, height: windowState.height })
    : screen.getPrimaryDisplay();
  win = new BrowserWindow({
    ...fitBounds(windowState, display.workArea),
    show: !SMOKE,
    backgroundColor: '#0b1622',
    title: 'Küresel Denge',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  if (windowState.maximized && !SMOKE) win.maximize();

  // Oyun dışına gezinme ve yeni pencere yok; http bağlantıları varsayılan tarayıcıda açılır.
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://')) e.preventDefault();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.on('close', () => saveWindowState(stateFile));
  void win.loadURL('app://game/index.html');
  return win;
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  saves = createFileStore(path.join(app.getPath('userData'), 'saves'));

  protocol.handle('app', (request) => {
    const file = resolveAppPath(DIST, request.url);
    if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) return new Response('Bulunamadı', { status: 404 });
    return new Response(fs.readFileSync(file), { headers: { 'content-type': mimeType(file), 'content-security-policy': CSP } });
  });

  registerIpc();
  const window = createWindow();
  if (SMOKE) runSmokeChecks(app, window, session.defaultSession);
});

app.on('window-all-closed', () => app.quit());
