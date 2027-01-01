// Mürettebat kuralı: araç toplamı piyadenin onda birini geçemez. node araclar/denge/murettebat_dene.mjs [ülke] [tohum]
import { dunyaKur } from './motor/motor.mjs';
const [,, U = 'TUR', t = '1'] = process.argv, P = 9e7; let ok = 0, kotu = 0; const T = (ad, x, not = '') => { x ? ok++ : kotu++; if (!x) console.log('YANLIŞ', ad, not); };
const g = dunyaKur(U, +t), yaz = o => { g.s = { ...g.s, countries: { ...g.s.countries, [U]: { ...g.s.countries[U], ...o } } }; }, f = () => g.s.countries[U].forces, arac = x => x.armor + x.air + x.navy + x.drones, piyade = n => yaz({ forces: { ...f(), infantry: n } });
for (const b of ['maliye', 'sanayi', 'savunma', 'harekat', 'disisleri']) g.kabineBakanOtonom(b, false); g.s = { ...g.s, wars: {}, recruitment: [] }; yaz({ treasury: 900 * P });
let M = g.hat().murettebat; T('başta boş yer var', M.sinir === Math.floor(f().infantry / 10) && M.arac === Math.round(arac(f())) && M.bos > 0 && !M.issiz, JSON.stringify(M)); T('teslimde sınır yok sayılmaz', g.kollar().every(k => !/mürettebat/.test(k.uret.engel)));
// Sınıra 100 araç kala: sipariş 100'de kesilir, sonra engellenir, piyade serbesttir
piyade((arac(f()) + 100) * 10); g.uret('armor', 400, 'tank'); M = g.hat().murettebat; T('sipariş boş yer kadar', g.s.recruitment.at(-1)?.count === 100, JSON.stringify(g.s.recruitment)); T('yoldaki yer tutar', M.bos === 0 && M.yolda === 100);
const n0 = g.s.recruitment.length; for (const u of ['armor', 'air', 'drones']) g.uret(u, 50); T('sınırda araç siparişi yok', g.s.recruitment.length === n0); T('neden yazar', g.kollar().filter(k => k.id !== 'infantry').every(k => k.uret.engel)); g.uret('infantry', 5000); T('piyade serbest', g.s.recruitment.length === n0 + 1);
// Piyade erirse fazla araç savaşmaz; piyade gelince geri döner
piyade(arac(f()) * 10); const tam = g.guc(U), eski = f().infantry; T('mürettebat terhis edilemez', !!g.hat().piyade.engel); piyade(eski / 2); M = g.hat().murettebat; T('yarısı işsiz', Math.abs(M.issiz - M.arac / 2) <= 1, JSON.stringify(M)); const yari = g.guc(U); T('güç düşer', yari < tam * .75, `${tam} ${yari}`); piyade(eski); T('güç döner', g.guc(U) === tam);
// Uzun oyun: hiçbir ülke siparişle sınırı aşmaz
const g2 = dunyaKur(U, +t + 1); let asan = 0, enCok = 0; for (let i = 0; i < 480; i++) { if (g2.s.pendingDecision) g2.kararVer(0); if (g2.s.pendingWarCall) g2.cagriYanit(false); const once = g2.s; if (g2.ilerle()) break; for (let j = 0; j < 5 && !g2.sezonSec(j); j++); if (i % 12) continue;
  for (const id in g2.s.countries) { const a = arac(g2.s.countries[id].forces), y = g2.s.countries[id].forces.infantry, o = once.countries[id]; if (y > 0) enCok = Math.max(enCok, a / y); if (o && a > y * .1 + 1 && a > arac(o.forces) + 1) asan++; } }
T('kimse üretimle aşmaz', !asan, asan); console.log(`${U}${t} doğru ${ok} yanlış ${kotu} · 20 günde en yüksek araç/piyade %${(enCok * 100).toFixed(1)}`); process.exit(kotu ? 1 : 0);
