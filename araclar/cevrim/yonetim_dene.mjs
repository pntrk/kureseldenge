// Bağlı topraklar çevrimiçi: oyuncular birbirinin toprağını tutar, sekiz gün rastgele yönetir ve direnir. Defterden yeniden oynatılan dünya birebir aynı olmalı.
// node araclar/cevrim/yonetim_dene.mjs [tohum]   (önce iki motor derlemesi)
import { dunyaBaslat, dunyaAc } from './motor/dunya.mjs';
const T = +(process.argv[2] ?? 1), OY = 'TUR DEU BRA JPN EGY POL USA CHN'.split(' '); let sd = T * 7919; const R = () => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x7fffffff; }, sec = L => L[Math.floor(R() * L.length)];
let hata = 0; const H = (...m) => { if (hata++ < 12) console.log('HATA', ...m); }, S = {};
const d0 = dunyaBaslat(T, OY); for (let i = 0; i < 50; i++) d0.saat();
const a = d0.disaAktar(); a.kayip = { TUR: { DEU: 24 }, DEU: { USA: 18 }, EGY: { TUR: 20, SAU: 15 }, SYR: { TUR: 30 }, POL: { RUS: 22 }, BRA: { CHN: 12 } }; a.s.countries.BGR.overlordId = 'TUR'; a.s.countries.JPN.overlordId = 'CHN';
const kopya = JSON.stringify(a), d = dunyaAc(JSON.parse(kopya)), defter = [], oyna = (g, h) => g.hamle(...h);
for (let i = 0; i < 24 * 8; i++) {
  if (i % 4 === 1) for (const u of OY) { const m = d.motor(u); if (!m) continue; d.tazele?.(u); const y = m.yonetimler(); let h = null;
    if (R() < .4 && y.elde.length) { const p = sec(y.elde); h = p.teklif && R() < .5 ? [u, 'satYanit', [p.k, R() < .5]] : [u, 'yonet', [p.k, ...sec([['tax', sec(['low', 'mid', 'high'])], ['draft', sec(['none', 'open', 'forced'])], ['guard', sec([0, 0, 50, 100, 150])], ['autonomy', R() < .5]])]]; }
    else if (y.giden.length) { const p = sec(y.giden), L = p.yollar.filter(x => !x.engel); h = L.length && R() < .8 ? [u, 'direnis', [p.k, sec(L).id]] : !p.teklifEngel ? [u, 'geriAl', [p.k]] : null; }
    if (h) { const once = d.s, r = oyna(d, h); S[h[1]] = (S[h[1]] ?? 0) + (r ? 1 : 0); defter.push([i, h]); if (once === d.s && r) H('etkisiz', h.join()); } }
  if (i === 60) { const c = d.s.countries.POL; void c; const r = oyna(d, ['POL', 'toparla', []]); if (r) H('güçlü ordu plan açtı'); defter.push([i, ['POL', 'toparla', []]]); }
  const once = d.s; d.saat();
  for (const k in d.s.provinces) { const p = d.s.provinces[k], q = once.provinces?.[k]; if (![p.gdp, p.population, p.resist, p.consent, p.garrison].every(x => Number.isFinite(x) && x >= 0) || p.resist > 100 || p.consent > 100) H('sınır dışı', k, JSON.stringify(p)); if (!d.s.countries[p.to]) H('sahipsiz', k); if (p.last && p.last.day === d.s.day) { S[p.last.held ? 'bastırıldı' : 'kazandı'] = (S[p.last.held ? 'bastırıldı' : 'kazandı'] ?? 0) + 1; if (q?.revolt && q.garrison < 1 && p.last.held) H('garnizonsuz bastırma', k); } }
  for (const id in d.s.countries) { const c = d.s.countries[id]; if (![c.gdp, c.treasury, c.troops, c.forces.infantry].every(x => Number.isFinite(x) && x >= 0)) H('ülke bozuk', id); }
  const K = d.disaAktar().kayip; for (const f in K) for (const t in K[f]) if (K[f][t] >= 1 && Math.abs((d.s.provinces?.[`${f}>${t}`]?.share ?? -9) - K[f][t]) > 1) H('pay ayrı', f, t, K[f][t], d.s.provinces?.[`${f}>${t}`]?.share);
}
const e = dunyaAc(JSON.parse(kopya)); let n = 0; for (let i = 0; i < 24 * 8; i++) { while (defter[n]?.[0] === i) oyna(e, defter[n++][1]); e.saat(); }
const x = JSON.stringify(d.disaAktar()), y = JSON.stringify(e.disaAktar()); if (x !== y) { let i = 0; while (x[i] === y[i]) i++; H('defterden oynatılan dünya ayrıştı', x.slice(i - 150, i + 60)); }
console.log('tohum', T, 'hata', hata, JSON.stringify(S), Object.keys(d.s.provinces ?? {}).length, 'yönetim');
