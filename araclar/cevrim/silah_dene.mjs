// Silah alışverişi kaydının sınaması. Önce: node_modules/.bin/vite build -c araclar/denge/motor.config.mjs ; sonra: node araclar/cevrim/silah_dene.mjs [tohum]
import { dunyaKur } from '../denge/motor/motor.mjs';
const t = +(process.argv[2] ?? 1); let ok = 0; const kot = [], de = (a, k) => { if (k) ok++; else kot.push(a); };
const g = dunyaKur('TUR', t), saat = () => { if (g.s.pendingDecision) g.kararVer(0); if (g.s.pendingWarCall) g.cagriYanit(false); if (!g.ilerle()) { g.sezonSec(0); g.ilerle(); } };
const doldur = () => { const c = g.s.countries.TUR; g.s = { ...g.s, countries: { ...g.s.countries, TUR: { ...c, treasury: 9e7 * 200, diplomaticCapital: 95 } } }; }, me = () => g.s.countries.TUR, PARA = 9e7;
for (let i = 0; i < 30; i++) saat(); doldur();
{ // Satın alma: para çıkar, silah yolda görünür, süresi dolunca orduya girer
  const x = g.silahFirsat().al[0], d = g.ulke(x.id).destek.alim.find(a => a.tip === x.kol), a = me(), n0 = a.forces[x.kol]; de('fiyat aynı', d.bedel === x.para && d.olur);
  de('alım olur', g.silahAl(x.id, x.kol).ok); const T = g.silahTicaret(), s = T.liste[0];
  de('para', Math.abs((a.treasury - me().treasury) / PARA - x.para) < .6); de('diplomasi', Math.round(a.diplomaticCapital - me().diplomaticCapital) === d.dip);
  de('yön al', s.yon === 'al' && s.kim === x.id && s.adet === x.adet && s.para === x.para); de('yolda', s.kalan === 30); de('destek', Math.abs(T.destekVer - d.gunluk) < .02); de('o ülkede', g.silahTicaret(x.id).alN === 1 && g.silahTicaret(x.id).satN === 0);
  de('bağ', g.silahBagi(x.id).kime.some(o => o.id === 'TUR')); de('ikinci alım engelli', !g.silahAl(x.id, x.kol).ok && g.silahTicaret().alN === 1);
  for (let i = 0; i < 15; i++) saat(); de('yarı yol', g.silahTicaret().liste.find(q => q.yon === 'al').kalan === 15); for (let i = 0; i < 16; i++) saat();
  de('geldi', g.silahTicaret().liste.find(q => q.yon === 'al').kalan === 0); de('orduda', me().forces[x.kol] >= n0 + x.adet * .8 || g.s.recruitment.every(r => r.source !== 'import' || r.countryId !== 'TUR')); de('yabancı pay', g.silahTicaret().yabanci.some(y => y.kol === x.kol)); }
doldur();
{ // Satış: para girer, silah o anda ordudan çıkar
  const x = g.silahFirsat().sat[0], d = g.ulke(x.id).destek.ihrac.find(a => a.tip === x.kol), a = me(); de('satış fiyatı aynı', d.bedel === x.para);
  de('satış olur', g.silahSat(x.id, x.kol).ok); const s = g.silahTicaret().liste[0]; de('yön sat', s.yon === 'sat' && s.kim === x.id); de('para girdi', Math.abs((me().treasury - a.treasury) / PARA - x.para) < .6);
  de('ordudan çıktı', a.forces[x.kol] - me().forces[x.kol] === x.adet); de('satış diplomasisi', Math.round(a.diplomaticCapital - me().diplomaticCapital) === d.dip); }
{ // Teknoloji ve lisans
  let tk = 0, ls = 0; for (const id in g.s.countries) { if (tk && ls || id === 'TUR') continue; doldur(); const d = g.ulke(id).destek, a = d?.satilik.find(q => q.olur), l = d?.lisans.find(q => q.olur); if (!tk && a) { tk = 1; const p = me().treasury; de('tek al', g.tekAl(id, a.id).ok); de('tek para', Math.abs((p - me().treasury) / PARA - a.bedel) < .6); const s = g.silahTicaret().liste[0]; de('tek kayıt', s.tur === 'tech' && s.mal === a.ad && s.yon === 'al'); } doldur(); if (!ls && l && g.ulke(id).destek.lisans.find(q => q.model === l.model)?.olur) { ls = 1; de('lisans al', g.lisansAl(id, l.model).ok); const s = g.silahTicaret().liste[0]; de('lisans kayıt', s.tur === 'license' && s.yon === 'al'); de('lisans listede', g.silahTicaret().lisans.length > 0); } } de('tek denendi', tk); }
{ const T = g.silahTicaret(); de('toplam', T.al === T.ortaklar.reduce((n, o) => n + o.al, 0) && T.sat === T.ortaklar.reduce((n, o) => n + o.sat, 0)); const D = g.silahDunya().find(x => x.id === 'TUR'); de('dünya aynı', D && D.al === T.al && D.sat === T.sat);
  const h = dunyaKur('TUR', t, 'brutal', JSON.parse(JSON.stringify(g.disaAktar()))); de('kayıttan açılınca aynı', JSON.stringify(h.silahTicaret()) === JSON.stringify(T)); }
console.log(`tohum ${t}: ${ok} geçti, ${kot.length} kaldı`, kot);
