import { dunyaBaslat, dunyaAc, oynat } from './motor/dunya.mjs';
const N = +(process.argv[2] ?? 60), OY = (process.argv[3] ?? 'TUR DEU BRA JPN EGY POL USA CHN').split(' ');
let t = performance.now(); const d = dunyaBaslat(5, OY); console.log('kurulum', Math.round(performance.now() - t), 'ms', d.oyuncular().length);
t = performance.now(); let en = 0; for (let i = 0; i < N; i++) { const a = performance.now(); d.saat(); en = Math.max(en, performance.now() - a); } console.log(N, 'saat', ((performance.now() - t) / N).toFixed(1), 'ms/saat, en çok', en.toFixed(0));
console.log(JSON.stringify(d.puanlar())); t = performance.now(); const a = d.disaAktar(), j = JSON.stringify(a); console.log('kayıt KB', (j.length / 1024).toFixed(0), 'koltuk KB', (JSON.stringify(a.koltuk).length / 1024).toFixed(0));
const e = dunyaAc(JSON.parse(j)); for (let i = 0; i < 12; i++) { d.saat(); e.saat(); } const x = JSON.stringify(d.disaAktar()), y = JSON.stringify(e.disaAktar()); console.log('kayıttan süren aynı mı', x === y); if (x !== y) { let i = 0; while (x[i] === y[i]) i++; console.log(x.slice(i - 200, i + 80), '\n---\n', y.slice(i - 200, i + 80)); }
