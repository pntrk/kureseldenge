'use strict';
// app://game/... adreslerini dist klasöründeki dosyalara güvenle çözer.
const path = require('node:path');

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

function mimeType(filePath) {
  return MIME[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
}

/** Kök dışına çıkan, bozuk ya da app: olmayan adresler için null. */
function resolveAppPath(rootDir, requestUrl) {
  let url;
  try {
    url = new URL(requestUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'app:') return null;
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  if (pathname.includes('\0') || pathname.includes('\\')) return null; // ters bölü: Windows'ta yol ayırıcı, her platformda reddedilir
  if (pathname === '' || pathname === '/') pathname = '/index.html';
  const root = path.resolve(rootDir);
  const full = path.resolve(root, `.${pathname.startsWith('/') ? pathname : `/${pathname}`}`);
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  return full;
}

module.exports = { resolveAppPath, mimeType };
