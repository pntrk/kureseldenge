'use strict';
// Kayıt ve ayar dosyaları: yalnızca tek klasörde, yalnızca [a-z0-9_-]+.json adları.
const fs = require('node:fs');
const path = require('node:path');

const VALID = /^[a-z0-9_-]+\.json$/;

function createFileStore(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const full = (name) => (typeof name === 'string' && VALID.test(name) ? path.join(dir, name) : null);
  return {
    read(name) {
      const p = full(name);
      if (!p) return null;
      try {
        return fs.readFileSync(p, 'utf8');
      } catch {
        return null;
      }
    },
    // Önce geçici dosyaya yazılır, sonra yeniden adlandırılır: yarım kalan yazma eski kaydı bozmaz.
    write(name, data) {
      const p = full(name);
      if (!p || typeof data !== 'string') return false;
      const tmp = path.join(dir, `.${name}.tmp`);
      try {
        fs.writeFileSync(tmp, data, 'utf8');
        fs.renameSync(tmp, p);
        return true;
      } catch {
        try {
          if (fs.existsSync(tmp) && fs.statSync(tmp).isFile()) fs.rmSync(tmp, { force: true });
        } catch {
          // Temizlik başarısızsa yoksay
        }
        return false;
      }
    },
    remove(name) {
      const p = full(name);
      if (!p) return;
      try {
        fs.rmSync(p, { force: true });
      } catch {
        // Sessizce yoksay
      }
    },
    list() {
      try {
        return fs.readdirSync(dir).filter((n) => VALID.test(n)).sort();
      } catch {
        return [];
      }
    },
  };
}

module.exports = { createFileStore, VALID };
