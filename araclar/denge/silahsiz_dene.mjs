// Silahsızlanmış ve ordusu dağılmış ülke: node araclar/denge/silahsiz_dene.mjs <ülke> <tohum>
import { dunyaKur } from './motor/motor.mjs';
const [,, U = 'TUR', t = '1'] = process.argv, P = 9e7; let ok = 0, kotu = 0; const T = (ad, x, not = '') => { x ? ok++ : kotu++; if (!x) console.log('YANLIŞ', ad, not); };
const saat = g => { for (let i = 0; i < 9; i++) { if (g.s.pendingDecision) g.kararVer(0); if (g.s.pendingWarCall) g.cagriYanit(false); if (g.ilerle()) return true; for (let j = 0; j < 5 && !g.sezonSec(j); j++); } return false; };
const barisci = g => { g.s = { ...g.s, wars: Object.fromEntries(Object.entries(g.s.wars).filter(([, w]) => w.attacker !== U && w.defender !== U)) }; };
const g = dunyaKur(U, +t); for (let i = 0; i < 48; i++) saat(g); barisci(g);
const c = g.s.countries[U], k = o => Object.fromEntries(Object.entries(o).map(([a, v]) => [a, v * .12]));
g.s = { ...g.s, armyGroups: [], countries: { ...g.s.countries, [U]: { ...c, forces: k(c.forces), inventory: k(c.inventory), troops: c.troops * .12, treasury: 60 * P, demilitarizedUntil: g.s.day + 168 } } };
const o = g.ozet(), K = g.kollar(), kg = g.kurGor(); T('süre yazar', o.silahsiz === 168, o.silahsiz); T('puan yedektedir', g.ordular().length === 0 && Math.abs(o.guc - o.yedek) <= 2, `${o.guc} ${o.yedek}`);
T('ağır silah kapalı ve nedeni yazılı', K.filter(x => x.id !== 'infantry').every(x => x.uret.adet === 0 && /silahsız/i.test(x.uret.engel))); T('piyade açık', K.find(x => x.id === 'infantry').uret.adet > 0 && !K.find(x => x.id === 'infantry').uret.engel);
const rol = Object.keys(kg).sort((a, b) => kg[b] - kg[a])[0]; T('kurulabilir', kg[rol] > 0); g.orduKur(rol); T('ordu yazılan güçte kurulur', g.ordular().length === 1 && Math.abs(g.ordular()[0].guc - kg[rol]) <= 1, `${g.ordular()[0]?.guc} ${kg[rol]}`);
const g0 = g.guc(U); g.uret('infantry', K.find(x => x.id === 'infantry').uret.adet); for (let i = 0; i < 120; i++) { saat(g); barisci(g); } T('piyade gelir', g.guc(U) > g0, `${g0} → ${g.guc(U)}`);
for (let i = 0; i < 50; i++) { saat(g); barisci(g); } g.s = { ...g.s, countries: { ...g.s.countries, [U]: { ...g.s.countries[U], treasury: 200 * P } } }; T('yedi gün sonra ağır silah açılır', g.ozet().silahsiz === 0 && g.kollar().some(x => x.id !== 'infantry' && x.uret.adet > 0));
console.log(`${U}${t} doğru ${ok} yanlış ${kotu}`); process.exit(kotu ? 1 : 0);
