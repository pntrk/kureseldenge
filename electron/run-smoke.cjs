'use strict';
// Geliştirme kopyası üzerinde duman testi: electron .'yı KD_SMOKE=1 ile çalıştırır, çıkış kodunu aktarır.
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const electron = require('electron');
const exe = process.argv[2] ? path.resolve(process.argv[2]) : electron;
const args = process.argv[2] ? [] : [path.join(__dirname, '..')];
const r = spawnSync(exe, args, { env: { ...process.env, KD_SMOKE: '1' }, stdio: 'inherit' });
process.exit(r.status ?? 1);
