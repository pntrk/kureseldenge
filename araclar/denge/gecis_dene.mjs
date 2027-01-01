// Geçiş izni, kara yolu ve kota: node araclar/denge/gecis_dene.mjs <tohum>
import { dunyaKur } from './motor/motor.mjs';
const t = +(process.argv[2] ?? 1); let ok = 0, kotu = 0; const T = (ad, x, not = '') => { x ? ok++ : kotu++; if (!x) console.log('YANLIŞ', ad, not); };
const saat = g => { for (let i = 0; i < 9; i++) { if (g.s.pendingDecision) g.kararVer(0); if (g.s.pendingWarCall) g.cagriYanit(false); if (g.ilerle()) return; for (let j = 0; j < 5 && !g.sezonSec(j); j++); } };
const cift = (a, b) => [a, b].sort().join('|'), anlasma = (g, tip, a, b, var_) => { const k = `${tip}:${cift(a, b)}`, tr = { ...g.s.treaties }; delete tr[k]; if (var_) tr[k] = { type: tip, a: [a, b].sort()[0], b: [a, b].sort()[1], since: g.s.day }; g.s = { ...g.s, treaties: tr }; };
const savas = (g, a, b) => ({ attacker: a, defender: b, since: g.s.day, control: 0, kind: 'land', attackerStance: 'balanced', defenderStance: 'defense', attackerCasualties: 0, defenderCasualties: 0 });
// Denizsiz ülke: Kazakistan (KAZ) kıyılı sayılabilir, bu yüzden kıyısız işaretlenir. Hedef Moğolistan; arada Rusya ve Çin var.
const U = 'KAZ', H = 'MNG', A = 'RUS', B = 'CHN'; const g = dunyaKur(U, t), temiz = () => { g.s = { ...g.s, wars: {}, treaties: {}, blocs: {}, truces: {}, countries: { ...g.s.countries, [U]: { ...g.s.countries[U], coastal: false, overlordId: undefined } } }; };
temiz(); T('komşu değiller', !g.s.neighbors[U].includes(H)); let y = g.ulke(H).yol;
T('izin yokken yol yok', y.tur === 'yok' && !g.sinirda(H)); T('kimden izin gerektiği yazar', y.gerek.length === 1 && [A, B].includes(y.gerek[0].id), JSON.stringify(y)); T('savaş açılamaz', !!g.ulke(H).savasEngel);
g.s = { ...g.s, wars: { [cift(U, H)]: savas(g, U, H) } }; const ordu = g.ordular()[0].id; T('savaşta da ulaşamaz', !g.sinirda(H)); g.gonder(ordu, H); T('izinsiz cepheye gidilmez', g.ordular().find(o => o.id === ordu).hedef !== H);
for (const [tip, ad] of [['militaryAccess', 'geçiş hakkı'], ['alliance', 'ittifak']]) {
  anlasma(g, tip, U, A, true); y = g.ulke(H).yol; T(`${ad} yolu açar`, y.tur === 'kara' && g.sinirda(H) && g.gecer(A), JSON.stringify(y)); g.gonder(ordu, H); T(`${ad} ile gider`, g.ordular().find(o => o.id === ordu).hedef === H);
  const k0 = g.s.wars[cift(U, H)]; for (let i = 0; i < 6; i++) saat(g); const w = g.s.wars[cift(U, H)]; T(`${ad} ile çatışılır`, !w || w.attackerCasualties + w.defenderCasualties > k0.attackerCasualties + k0.defenderCasualties);
  g.olaylar(); temiz(); g.s = { ...g.s, wars: { [cift(U, H)]: savas(g, U, H) } }; anlasma(g, tip, U, A, true); g.gonder(ordu, H); g.olaylar(); anlasma(g, tip, U, A, false); saat(g); T(`${ad} bitince birlik döner`, g.ordular().find(o => o.id === ordu)?.hedef !== H, tip);
}
temiz(); anlasma(g, 'alliance', U, A, true); const e = g.ulke(A).anlasmalar.find(a => a.id === 'militaryAccess'); T('müttefikten ayrıca geçiş hakkı istenmez', !!e.engel && !e.olur, e.engel);
temiz(); const L = Object.keys(g.s.countries).filter(x => x !== U).slice(0, 9); for (const x of L) anlasma(g, 'militaryAccess', U, x, true); const z = g.ulke(A).anlasmalar.find(a => a.id === 'militaryAccess'); T('kota yok', g.ulke(A).id === A && (z.var || !/sınır/i.test(z.engel)), z.engel);
temiz(); g.s = { ...g.s, blocs: { x: { id: 'x', name: 'x', kind: 'defense', leader: A, members: [A, U], since: 0 } } }; T('savunma birliği yolu açar', g.ulke(H).yol.tur === 'kara'); temiz(); g.s = { ...g.s, countries: { ...g.s.countries, [A]: { ...g.s.countries[A], overlordId: U } } }; T('uydu yolu açar', g.ulke(H).yol.tur === 'kara');
console.log(`${U}${t} doğru ${ok} yanlış ${kotu}`); process.exit(kotu ? 1 : 0);
