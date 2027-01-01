// Karnedeki puan savaş hesabını anlatıyor mu: node araclar/denge/karne_dene.mjs
import { karne, karnePuan, OZELLIK } from './karne/dunya.mjs';
import { dunyaKur } from './motor/motor.mjs';
let ok = 0, kotu = 0; const T = (ad, x, not = '') => { x ? ok++ : kotu++; if (!x) console.log('YANLIŞ', ad, not); };
const S = ['infantry', 'tank', 'artillery', 'airDefense', 'fighter', 'helicopter', 'drone', 'warship', 'submarine'];
for (const U of ['TUR', 'USA', 'SRB', 'JPN', 'EGY']) {
  const g = dunyaKur(U, 1); for (let i = 0; i < 48; i++) { if (g.s.pendingDecision) g.kararVer(0); if (g.s.pendingWarCall) g.cagriYanit(false); if (!g.ilerle()) for (let j = 0; j < 5 && !g.sezonSec(j); j++); }
  const once = JSON.stringify(g.s), P = karnePuan(g.s, U), t0 = performance.now();
  for (const k of S) {
    const K = karne(g.s, U, k); T(`${U} ${k} 0–100`, K.puanlar.every(p => Number.isInteger(p.n) && p.n >= 0 && p.n < 100), JSON.stringify(K.puanlar)); T(`${k} teknolojisiz ≤ bugün`, K.puanlar.every(p => p.ham <= p.n)); T('pencere = toplu', K.puanlar.every(p => p.n === P[k][p.id])); T('teknoloji puan düşürmez', K.tek.every(t => t.fark.every(f => f.n > 0)), JSON.stringify(K.tek.filter(t => t.fark.some(f => f.n <= 0))));
    // Kazanılacağı yazılan puan, teknoloji gerçekten gelince kazanılır ve ordunun gücü de artar
    for (const t of K.tek.filter(t => !t.var && t.fark.length)) { const c = g.s.countries[U], s2 = { ...g.s, countries: { ...g.s.countries, [U]: { ...c, techs: [...c.techs, t.id] } } }, K2 = karnePuan(s2, U)[k]; T(`${U} ${k} ${t.id} yazan gelir`, OZELLIK.every(o => K2[o] - P[k][o] === (t.fark.find(f => f.id === o)?.n ?? 0))); if (t.fark.some(f => f.id === 'dayanik') && c.forces[K.kol] >= 1) { const a = g.guc(U), e = g.s; g.s = s2; T(`${t.id} ordu gücünü düşürmez`, g.guc(U) >= a); g.s = e; } }
  }
  T('dünyaya dokunmaz', JSON.stringify(g.s) === once); const ms = (performance.now() - t0) / 9; if (U === 'TUR') console.log('sınıf başına', ms.toFixed(1), 'ms (sınamayla)');
  { const N = ['tank', 'artillery', 'fighter', 'helicopter', 'infantry']; T(`${U} uçaksavar havaya en iyi`, N.every(k => P[k].hava < P.airDefense.hava), JSON.stringify(N.map(k => P[k].hava)) + P.airDefense.hava); } T(`${U} tank piyadeden üstün`, ['piyade', 'tank', 'dayanik'].every(o => P.tank[o] > P.infantry[o]), JSON.stringify([P.tank, P.infantry])); T('denizaltı karayı vuramaz', P.submarine.piyade === 0 && P.submarine.tank === 0);
}
console.log(`karne doğru ${ok} yanlış ${kotu}`); process.exit(kotu ? 1 : 0);
