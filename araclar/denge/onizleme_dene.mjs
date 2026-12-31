// node onizleme_dene.mjs <motor> "<ülkeler>" <tohum> : ekranda yazan tahmin ile gerçekleşen. Kabine kapalı, oyuncu yalnız araştırma başlatır.
import { pathToFileURL } from 'url'; import { resolve } from 'path';
const M = await import(pathToFileURL(resolve(process.argv[2])).href), PARA = 9e7, U = (process.argv[3] ?? 'TUR DEU').split(' '), th = +(process.argv[4] ?? 1);
const kapat = (g) => { let n = 0; while (n++ < 30) { if (g.karar()) g.kararVer(1); else if (g.cagri()) g.cagriYanit('condemn'); else if (g.sezonPencere()) { const p = g.sezonPencere(); g.sezonSec(p.secenek.map((x, i) => [x, i]).filter(([x]) => !x.engel).at(-1)[1]); } else break; } };
const kasa = (g) => { const c = g.s.countries[g.ben]; return (c.treasury + (c.army?.fund ?? 0)) / PARA; }, borc = (g) => g.s.countries[g.ben].debt / PARA;
const ort = (L) => (L.length ? L.reduce((a, b) => a + b, 0) / L.length : 0), y = (n) => Math.round(n * 10) / 10;
// Vergi sınırı geniştir: tahmin dünyayı bugünkü gibi sayar, sonradan çıkan savaş ve krizler iki koşuyu ayırır (7 ülkede ort. sapma 72, 2026-12-30)
let hata = 0; const bak = (ad, L, sinir) => { const o = ort(L.map((x) => Math.abs(x[1] - x[0]))), en = L.reduce((a, b) => (Math.abs(b[1] - b[0]) > Math.abs(a[1] - a[0]) ? b : a), [0, 0, '']); const kotu = o > sinir; if (kotu) hata++; console.log(kotu ? 'HATA ' : 'tamam', ad.padEnd(34), 'sayı', L.length, 'ort. sapma', y(o), 'en büyük', y(en[0]), '→', y(en[1]), en[2] ?? ''); };
const net = [], tek = [], tes = [], ver = [], but = [];
for (const ben of U) { const g = M.dunyaKur(ben, th); for (const b of M.BAKAN_IDS) g.kabineBakanOtonom(b, false); kapat(g);
  if (g.s.day === 0) for (const v of g.onizleme().vergi) { const a = M.dunyaYukle(g.disaAktar()), b = M.dunyaYukle(g.disaAktar()); b.vergi(v.id); for (let i = 0; i < 1300 && a.s.day < 1440 && a.s.countries[ben]; i++) { kapat(a); a.ilerle(); } for (let i = 0; i < 1300 && b.s.day < 1440 && b.s.countries[ben]; i++) { kapat(b); b.ilerle(); } if (!a.s.countries[ben] || !b.s.countries[ben]) continue; const t = v.etki.find((x) => x.ad === 'hazine'), n = t ? +t.n.replace('−', '-').replace(',', '.').replace('+', '') : 0; ver.push([n, kasa(b) - borc(b) - kasa(a) + borc(a), `${ben} vergi ${v.id}`]); }
  let bekleyen = {};
  for (let i = 0; i < 1500 && g.s.day < 1440 && g.s.countries[ben]; i++) { kapat(g);
    const ar = g.arastirma(); for (const r of ar.suren) if (!bekleyen[r.id]) bekleyen[r.id] = [g.s.day, r.gun]; for (const id in bekleyen) if (g.s.countries[ben].techs.includes(id)) { tek.push([bekleyen[id][1], g.s.day - bekleyen[id][0], `${ben} ${id} g${bekleyen[id][0]}`]); delete bekleyen[id]; }
    if (!ar.suren.length && ar.oneri[0]) { const b = ar.dallar.flatMap((d) => d.tek).find((t) => t.id === ar.oneri[0]).gun; g.arastir(ar.oneri[0]); bekleyen[ar.oneri[0]] = [g.s.day, b]; }
    if (g.s.day % 24 === 0 && !g.ozet().savas.length) { const n = g.icYonetim().gunNet, k0 = kasa(g), b0 = borc(g), d0 = g.s.day; let bozuk = false; while (g.s.day < d0 + 24 && g.s.countries[ben]) { if (g.karar() || g.cagri() || g.sezonPencere() || g.s.incomingProposals.length > 9) bozuk = true; kapat(g); g.ilerle(); } if (!g.s.countries[ben]) break; if (!bozuk && !g.ozet().savas.length) net.push([n, kasa(g) - k0 - Math.max(0, borc(g) - b0), // boş kasada açık borca yazılır
       `${ben} g${d0} borç ${y(borc(g))}`]); for (const id in bekleyen) if (g.s.countries[ben].techs.includes(id)) { tek.push([bekleyen[id][1], g.s.day - bekleyen[id][0], `${ben} ${id} g${bekleyen[id][0]} (±24)`]); delete bekleyen[id]; } continue; }
    g.ilerle(); } }
bak('günlük net hazine', net, 2); bak('araştırma süresi (saat)', tek, 14); bak('vergi: sezon sonu hazine', ver, 110);
if (process.env.IZ) for (const x of [...net, ...tek, ...ver]) console.log(' ', y(x[0]), '→', y(x[1]), x[2]);
console.log(`${hata} hata`);
