// node araclar/denge/yipranma_dene.mjs <motor.mjs> TUR GRC 1 : cephedeki ordu yorulur, çekilen dinlenir, dağıtmak ve takviye yorgunluğu silmez
const [,, yol, u, d, t] = process.argv; const M = await import(new URL(yol, `file:///${process.cwd().replace(/\\/g, '/')}/`).href);
let iyi = 0, kotu = 0; const ok = (ad, x, ek = '') => { x ? iyi++ : kotu++; if (!x) console.log('HATA', ad, ek); };
const g = M.dunyaKur(u, +t), kap = () => { let n = 0; while (n++ < 20) { if (g.karar()) g.kararVer(1); else if (g.cagri()) g.cagriYanit('condemn'); else if (g.sezonPencere()) { const p = g.sezonPencere(); g.sezonSec(p.secenek.map((x, i) => [x, i]).filter(([x]) => !x.engel).at(-1)[1]); } else break; } };
const C = () => g.s.countries[u], git = (n) => { for (let i = 0; i < n; i++) { kap(); g.ilerle(); } }, adam = (f) => f.infantry + f.armor * 4 + f.air * 25 + f.navy * 200 + f.drones * 4, K = [u, d].sort().join('|');
git(60); ok('barışta yorgunluk yok', !C().wear && g.ordular().every((a) => !a.yorgun && !a.ilk));
g.savasAc(d); const L = g.ordular(); for (const a of L.slice(1)) g.gonder(a.id, d); g.gonder(L[0].id, '');
const drill0 = C().drill; git(48); if (!g.s.wars[K]) { console.log('savaş yok'); process.exit(); }
const cephe = g.ordular().filter((a) => a.hedef === d), ev = g.ordular().find((a) => a.id === L[0].id);
ok('cephedeki yorulur', cephe.every((a) => a.yorgun > 5), JSON.stringify(cephe.map((a) => a.yorgun))); ok('evdeki yorulmaz', !ev.hedef ? ev.yorgun === 0 : true, ev.hedef + ev.yorgun);
ok('güç ilk günden az', cephe.every((a) => a.guc < a.ilk), JSON.stringify(cephe.map((a) => [a.ilk, a.guc]))); ok('bütçe savaşta orduyu büyütmez', C().drill <= drill0 + 2e-4, `${drill0} ${C().drill}`);
ok('rakip de yorulur', g.s.countries[d].wear > 0.03, g.s.countries[d].wear);
const T = g.s.wars[K].toll, kay = (x) => x.fight + x.air + x.missile, w = g.s.wars[K]; ok('döküm toplamı kayba eşit', Math.abs(kay(T.a) - w.attackerCasualties) < 1 && Math.abs(kay(T.d) - w.defenderCasualties) < 1, JSON.stringify([T, w.attackerCasualties, w.defenderCasualties]));
// Bütün yorgunluk korunur: dağıtmak, bölmek, takviye etmek silmez
const once = g.ozet().guc; g.bol(cephe[0].id); ok('bölmek güç kazandırmaz', Math.abs(g.ozet().guc - once) <= 1, `${once} ${g.ozet().guc}`);
g.dagit(cephe.at(-1).id); ok('dağıtınca yedek yorgun', C().idle > 0.02, C().idle); const o2 = g.ordular().reduce((n, a) => n + a.guc, 0) + g.ozet().yedek; ok('dağıtmak güç kazandırmaz', o2 <= once + 3, `${once} ${o2}`);
const y0 = g.ordular().find((a) => a.hedef === d); g.gonder(y0.id, ''); git(24); const y1 = g.ordular().find((a) => a.id === y0.id); if (y1 && !y1.hedef) ok('çekilen dinlenir', y1.yorgun < y0.yorgun && !y1.ilk, `${y0.yorgun} ${y1.yorgun}`);
// Cepheye füze asker götürür
{ const A = g.s.countries[d].troops, f0 = g.s.wars[K]?.toll.a.missile + g.s.wars[K]?.toll.d.missile; const r = g.s.wars[K] && g.fuzeAt?.(d, 'front', 2); if (r !== undefined && g.s.wars[K]) { const f1 = g.s.wars[K].toll.a.missile + g.s.wars[K].toll.d.missile; if (g.s.countries[d].troops !== A || f1 !== f0) ok('füze kaybı dökümde', Math.abs((A - g.s.countries[d].troops) - (f1 - f0)) < 2, `${A - g.s.countries[d].troops} ${f1 - f0}`); } }
ok('sayılar geçerli', Object.values(g.s.countries).every((c) => Number.isFinite(c.troops) && (c.wear ?? 0) >= 0 && (c.wear ?? 0) <= .4 && Object.values(c.forces).every((n) => n >= 0 && Number.isFinite(n))) && g.s.armyGroups.every((x) => (x.wear ?? 0) <= .4));
console.log(u, d, t, 'doğru', iyi, 'hata', kotu);
