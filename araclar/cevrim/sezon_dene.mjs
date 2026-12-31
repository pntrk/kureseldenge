// 20 yapay oyuncu aynı dünyada bir sezon oynar. Ardından yalnız hamle defterinden yeniden oynatılır: iki dünya birebir aynı olmalıdır.
// node araclar/cevrim/sezon_dene.mjs <tohum> <adım> <oyuncu sayısı>   (önce: tarz_ayir.sh ve iki motor derlemesi)
import { dunyaBaslat, dunyaAc, oynat } from './motor/dunya.mjs';
import { TARZ } from '../denge/sonuc/tarz.mjs';
import { HAMLELER } from './motor/dunya.mjs';
const [, , T = '1', ADIM = '720', N = '20'] = process.argv, HEPSI = 'TUR RUS PAK ESP VNM UKR IRN DZA GBR IDN EGY CHN DEU MEX USA JPN KOR FRA ITA BRA SAU POL IND GRC ARG KAZ SWE THA CAN KEN'.split(' ');
const kar = (x) => { let h = 2166136261; for (const c of x) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }, sirala = [...HEPSI].sort((a, b) => kar(T + a) - kar(T + b)), OY = sirala.slice(0, +N - 2), GEC = sirala.slice(+N - 2, +N);
const adlar = Object.keys(TARZ), d = dunyaBaslat(+T, OY), defter = []; let sira = 0, hata = 0; const H = (m) => { if (hata++ < 12) console.log('HATA', d.adim, m); };
const ver = (id, ad, args) => { const r = { sira: ++sira, adim: d.adim, ulke: id, ad, args: JSON.parse(JSON.stringify(args)) }; defter.push(r); return d.hamle(id, ad, r.args); };
const el = new Map(), al = (id) => { if (!el.has(id)) el.set(id, new Proxy({}, { get: (_, k) => { const m = d.motor(id); return HAMLELER[k] ? (...a) => ver(id, k, a) : k === 'olaylar' ? () => [] : typeof m[k] === 'function' ? m[k].bind(m) : m[k]; } })); return el.get(id); };
const S = new Map(OY.map((id, i) => [id, { t: TARZ[adlar[i % adlar.length]], ad: adlar[i % adlar.length], say: { ilan: 0 }, r: (n) => kar(id + d.adim) % n }]));
const t0 = performance.now(); let saat = 0, enS = 0, oyuncuSavasi = 0; const kare = [];
for (let i = 0; i < +ADIM; i++) {
  if (i === 40) for (const id of GEC) { if (ver(id, 'katil', []) !== true) H('geç katılım ' + id); S.set(id, { t: TARZ.hafif ?? TARZ[adlar[0]], ad: 'geç', say: { ilan: 0 }, r: () => 0 }); }
  if (i === 300) ver(OY[3], 'ayril', []);
  if (i === 120 || i === 260 || i === 420) { const L = d.oyuncular(); let n = 0; for (const a of L) for (const b of L) if (a < b && n < 3 && d.s.neighbors[a]?.includes(b) && !d.s.wars[[a, b].sort().join('|')] && ver(a, 'savasAc', [b])) n++; oyuncuSavasi += n; }
  let n = 0; for (const [id, B] of S) { const m = d.motor(id); if (!m || !d.s.seats[id] || !d.s.countries[id]) continue; if ((d.adim + n++) % 8) continue; const g = al(id), w = m.sezonPencere(); if (w) ver(id, 'sezonSec', [w.secenek.findIndex((x) => !x.engel)]); if (m.karar()) ver(id, 'kararVer', [0]); if (m.cagri()) ver(id, 'cagriYanit', ['refuse']);
    for (const p of m.s.incomingProposals ?? []) ver(id, 'teklifYanit', [p.id, true]);
    try { B.t.gun(g, B); } catch (e) { H(id + ' ' + B.ad + ' ' + e.stack.split('\n').slice(0, 4).join('|')); } }
  const a = performance.now(); d.saat(); const ms = performance.now() - a; saat += ms; enS = Math.max(enS, ms);
  if (d.adim % 180 === 0) kare.push(d.disaAktar() && JSON.stringify(d.disaAktar()));
  for (const id of d.oyuncular()) { const p = d.motor(id).puanVer(); if (!Number.isFinite(p.puan) || p.puan < 0) H('puan ' + id); const c = d.s.countries[id]; for (const k of ['gdp', 'treasury', 'stability', 'troops']) if (!Number.isFinite(c[k])) H(id + ' ' + k); if (Math.abs(Object.values(p.dokum).reduce((x, y) => x + y, 0) - p.puan) > 0.5) H('döküm ' + id); }
  if (d.s.playerId !== null) H('dünya bir oyuncuda kaldı');
}
const sirala2 = (x) => Array.isArray(x) ? x.map(sirala2) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sirala2(x[k])])) : x, duz = (j) => JSON.stringify(sirala2(JSON.parse(j)));
const son = JSON.stringify(d.disaAktar()); if (process.env.YAZ) (await import('node:fs')).writeFileSync(process.env.YAZ, son); console.log(`${ADIM} saat, ${N} oyuncu, ${defter.length} hamle, ${((performance.now() - t0) / 1000).toFixed(0)} sn; saat başına ${(saat / +ADIM).toFixed(1)} ms, en çok ${enS.toFixed(0)}; kayıt ${(son.length / 1024).toFixed(0)} KB, defter ${(JSON.stringify(defter).length / 1024).toFixed(0)} KB`);
const e = dunyaBaslat(+T, OY), t1 = performance.now(); oynat(e, defter, +ADIM); const y = JSON.stringify(e.disaAktar()), fark = (a, b) => { let i = 0; while (a[i] === b[i] && i < a.length) i++; return a.slice(Math.max(0, i - 120), i + 60) + '\n  <>' + b.slice(Math.max(0, i - 60), i + 60); };
console.log('defterden', ((performance.now() - t1) / 1000).toFixed(0), 'sn'); if (y !== son) H('defterden kurulan dünya farklı: ' + fark(son, y));
if (kare[0]) { const f = dunyaAc(JSON.parse(kare[0])), n = Math.min(+ADIM, 360); oynat(f, defter, n); if (n === 360 && kare[1] && duz(JSON.stringify(f.disaAktar())) !== duz(kare[1])) H('ara kayıttan süren dünya farklı: ' + fark(duz(kare[1]), duz(JSON.stringify(f.disaAktar())))); }
{ const R = d.lig.sonuclar(), G = Object.keys(R); let ga = 0; for (const id of G) { const x = R[id]; if (x.ham !== x.gecen + x.kursu + x.gorev + x.rakip || x.gorev > (+ADIM / 24) * 3 || x.rakip > 80 || !Number.isInteger(x.ham)) H('lig ' + id + JSON.stringify(x)); ga += x.rakip / 20; } if (+ADIM === 720 && ga < 20) H('rakip galibiyeti az ' + ga); console.log('lig', G.sort((a, b) => R[a].sira - R[b].sira).map((id) => `${id} ${R[id].ham} (görev ${R[id].gorev}, rakip ${R[id].rakip})`).join(', ')); }
const P = d.puanlar(); console.log(P.map((x) => `${x.sira}. ${x.ulke} ${S.get(x.ulke)?.ad} ${x.puan}p ${x.guc}g`).join(', '));
const Z = {}; for (const r of defter) Z[r.ad] = (Z[r.ad] ?? 0) + 1; console.log(JSON.stringify(Z)); console.log('oyuncular arası ilan', oyuncuSavasi, 'süren', Object.values(d.s.wars).filter((w) => d.s.seats[w.attacker] && d.s.seats[w.defender]).length, hata ? hata + ' HATA' : 'HATASIZ'); process.exit(hata ? 1 : 0);
