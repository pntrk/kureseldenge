// Bayrak atlası: flag-icons (MIT) paketindeki 4:3 SVG'leri 3:2 hücrelere kırpıp tek WebP'ye dizer.
// Kullanım: node scripts/build-flags.cjs <flag-icons klasörü>  (Playwright ve Chromium gerekir)
// Çıktı: src/assets/flags.webp ve sıralamayı tutan src/data/flags.ts
const fs = require('node:fs');
const path = require('node:path');
const countries = require('i18n-iso-countries');
const { chromium } = require('playwright');

const [CELL_W, CELL_H, COLUMNS] = [96, 64, 14];
const root = path.resolve(__dirname, '..');
const source = path.resolve(process.argv[2], 'flags/4x3');
const ids = JSON.parse(fs.readFileSync(path.join(root, 'public/data/countries.json'), 'utf8')).countries.map((c) => c.id).sort();
const rows = Math.ceil(ids.length / COLUMNS);

(async () => {
  const uris = ids.map((id) => {
    const alpha2 = id === 'XKX' ? 'XK' : countries.alpha3ToAlpha2(id);
    return `data:image/svg+xml;base64,${fs.readFileSync(path.join(source, `${alpha2.toLowerCase()}.svg`)).toString('base64')}`;
  });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const data = await page.evaluate(
    async ({ uris, w, h, columns, rows }) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: w * columns, height: h * rows });
      const ctx = canvas.getContext('2d');
      for (let i = 0; i < uris.length; i++) {
        const img = new Image();
        img.src = uris[i];
        await img.decode();
        const [x, y] = [(i % columns) * w, Math.floor(i / columns) * h];
        const full = (w * 3) / 4; // 4:3 yükseklik; fazlası üstten ve alttan eşit kırpılır
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.drawImage(img, x, y - (full - h) / 2, w, full);
        ctx.restore();
      }
      return canvas.toDataURL('image/webp', 0.86);
    },
    { uris, w: CELL_W, h: CELL_H, columns: COLUMNS, rows },
  );
  await browser.close();
  fs.mkdirSync(path.join(root, 'src/assets'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src/assets/flags.webp'), Buffer.from(data.split(',')[1], 'base64'));
  const lines = [];
  for (let i = 0; i < ids.length; i += 20) lines.push(`  ${ids.slice(i, i + 20).join(' ')}`);
  fs.writeFileSync(
    path.join(root, 'src/data/flags.ts'),
    `/** Bayrak atlasındaki sıra (src/assets/flags.webp); scripts/build-flags.cjs üretir. */\nexport const FLAG_COLUMNS = ${COLUMNS};\nexport const FLAG_ROWS = ${rows};\nexport const FLAG_ORDER = \`\n${lines.join('\n')}\n\`\n  .trim()\n  .split(/\\s+/);\n`,
  );
  console.log(ids.length, 'bayrak', fs.statSync(path.join(root, 'src/assets/flags.webp')).size, 'bayt');
})();
