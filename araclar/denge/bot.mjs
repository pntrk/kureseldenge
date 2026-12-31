// node bot.mjs <motor> <ülkeler> <tohumlar> <tarzlar> : tarzı olan yapay oyuncular tam sezon oynar; satır başına JSON döker
const [,, yol, U, Tn, Bn] = process.argv; const M = await import(yol);
const PUANLAR = {};
// Ortak refleksler: pencereler, savunma, araştırma
function ortak(g, B) {
  let q = 0; while (g.karar() && q++ < 9) g.kararVer(B.r(g.karar().secenek.length));
  if (g.cagri()) g.cagriYanit(B.t.cagri ?? false);
  let p, k = 0; while ((p = g.sezonPencere()) && k++ < 6) { const A = p.secenek.map((x, i) => ({ i, e: x.engel, n: +(/\+(\d+) puan/.exec(x.alt)?.[1] ?? 0) })).filter((x) => !x.e).sort((a, b) => b.n - a.n); g.sezonSec(A[0].i); }
}
function hafif(g) { // ekrandaki öneriye uyan acemi: günün üç işini yapar
  for (const i of g.isler()) isYap(g, i);
}
function isYap(g, i) {
  if (i.hizli?.tur === 'teklif') return g.teklifYanit(i.hizli.id, true);
  if (i.hizli?.tur === 'istek') return i.hizli.engel ? 0 : g.istekYanit(i.hizli.id, true);
  if (i.id.startsWith('an')) { const d = g.ulke(i.ulke); const a = d.anlasmalar?.filter((x) => !x.var && x.olur).sort((x, y) => (y.id === 'alliance') - (x.id === 'alliance') || y.kazanc - x.kazanc)[0]; if (a) g.anlas(i.ulke, a.id); return; }
  if (i.id === 'ar') return arastir(g);
  if (i.id.startsWith('emir')) return emirSec(g, i.ulke, false);
  if (i.id.startsWith('cephe') || i.id.startsWith('yiginak') || i.id.startsWith('sinir')) { if (g.cepheler().length) g.cepheDagit(); else g.hepsiniGonder(i.ulke); if (i.id.startsWith('cephe')) uret(g); return; }
  if (i.id.startsWith('baris')) return baris(g, i.ulke, 25);
  if (i.id === 'yedek') { if (g.ordular().length) g.takviyeTum(); else g.orduKur('mixed'); return; }
  if (i.id === 'uret') return uret(g);
  if (i.id.startsWith('mal')) return g.tedarikDuzelt();
  if (i.id === 'kasa') return g.tahvil();
  if (i.id === 'program') { const k = g.kollar().find((k) => k.prog && !k.prog.engel && k.prog.surer < 0); if (k) g.program(k.id, k.prog.nesil, k.prog.ozellikler[0].id); return; }
  if (i.id === 'ikmal') return g.acilIkmal();
  if (i.id === 'hasar') { const h = g.hasarlar?.()[0]; if (h) g.onar(h.id); return; }
  if (i.id === 'koalisyon') return g.elci(i.ulke);
  if (i.id === 'duzen') return g.duzenIlan();
}
// Cephe emri: düşünen oyuncu rakibin ekranda görünen eğilimine karşılık verir, öteki yalnız ordusuna en uygun emri seçer
const yener = (g, id) => { const E = Object.fromEntries(g.emirler(id).emirler.map((x) => [x.id, x])); return (a, b) => (E[a].yener.includes(b) ? 1 : E[a].yenilir.includes(b) ? -1 : 0); };
function emirSec(g, id, dusun) { const e = g.emirler(id); if (!e || e.secili) return; const D = yener(g, id), v = e.emirler.map((x) => (dusun ? 0.75 * e.egilim.reduce((n, o) => n + (o.pay / 100) * D(x.id, o.id), 0) : 0) + Math.log2(1 + x.uyum / 100)); g.emirVer(id, e.emirler[v.indexOf(Math.max(...v))].id); }
function emirler(g, dusun) { for (const c of g.cepheler()) emirSec(g, c.id, dusun); }
function arastir(g, hepsi) { const a = g.arastirma(); let bos = a.yuva - a.suren.length; for (const t of a.oneri) if (bos-- > 0) { g.arastir(t); if (!hepsi) break; } }
function uret(g) { const K = g.kollar().filter((k) => k.uret.adet > 0 && !k.sirada.length).sort((a, b) => b.uret.ek / b.uret.bedel - a.uret.ek / a.uret.bedel)[0]; if (K) g.uret(K.id, K.uret.adet); }
function baris(g, id, esik) { const d = g.ulke(id); if (d.yok || !d.savas) return; const y = d.savas.ben, L = d.savas.baris; if (y >= 5) { /* iradesi kırılmayan rakip bedel ödemez: acele eden eli boş kalkar */ const T = L.filter((x) => x.olur && !x.ver && (x.id !== 'whitePeace' || /%/.test(x.ad))).sort((p, q) => q.puan - p.puan)[0], o = d.savas.irade?.find((x) => x.kim === 'o'), b = d.savas.irade?.find((x) => x.kim === 'ben'); if (T && (o.n <= 20 || b.n <= 30 || y >= 95)) return g.baris(id, T.id); if (b && b.n > 25) return; if (b && b.n <= 10 && L.find((x) => x.id === 'whitePeace')?.olur) return g.baris(id, 'whitePeace'); } for (const o of y >= 95 ? ['annex', 'vassal', 'whitePeace'] : y >= esik ? ['vassal', 'whitePeace', 'reparations'] : y <= -35 ? ['reparations', 'whitePeace'] : []) if (L.find((x) => x.id === o)?.olur) { g.baris(id, o); return; } if (y < 5) g.barisIste(id); }
const savasBak = (g, esik) => { const C = g.cepheler(); if (!C.length) return; g.takviyeTum(); g.cepheDagit(); for (const c of C) { if (c.pay >= 5 || c.pay <= -35) baris(g, c.id, esik); } };
const cevre = (g) => { const L = g.diplomasi().iliskiler.map((x) => x.id); return [...new Set([...L, ...Object.keys(M.PROFILLER)])].filter((x) => x !== g.ben); };
function anlasYap(g, turler, en) { let n = 0; for (const id of cevre(g).sort((a, b) => g.iliski(b) - g.iliski(a))) { if (n >= en || g.ozet().diplomasi < 8) break; const d = g.ulke(id); if (d.yok || d.savas) continue; for (const t of turler) { const a = d.anlasmalar.find((x) => x.id === t); if (a && a.olur && !a.var && g.anlas(id, t)) n++; } } return n; }
function tesis(g) { for (const id of cevre(g)) { const f = g.ulke(id).finans; if (f && !f.ortakTesis.engel) { if (g.tesisKur(id)) return; } } }
const tesis_ = 0;
const TARZ = {
  pasif: { her: 24, gun() {} },
  acemi: { her: 6, gun: hafif },
  seyrek: { her: 24, gun: hafif },
  savasci: { her: 6, cagri: false, gun(g, B) {
    for (const i of g.isler()) if (!i.id.startsWith('baris') && !(i.id.startsWith('teklif') && g.s.incomingProposals.find((p) => 'teklif' + p.id === i.id)?.kind === 'peace')) isYap(g, i);
    uret(g); arastir(g); const o = g.ozet(), C = g.cepheler();
    if (C.length) { g.takviyeTum(); const ana = C.filter((c) => !c.saldiran).sort((a, b) => b.pay - a.pay)[0]; g.cepheDagit(); emirler(g, B.t.bilir);
      for (const c of C) { const d = g.ulke(c.id).savas; if (!d) continue; const ol = (x) => d.baris.find((y) => y.id === x)?.olur; if (c.pay >= 95 && ol('annex') && (o.istikrar > 35)) g.baris(c.id, 'annex'); else if (c.pay >= 40 && ol('vassal')) g.baris(c.id, 'vassal'); else if (c.pay >= 95) baris(g, c.id, 95); else if (c.saldiran && c.pay >= 35) baris(g, c.id, 35); else if (c.saldiran && Math.abs(c.pay) < 15 && ol('whitePeace')) g.baris(c.id, 'whitePeace'); else if (c.saldiran && c.pay < 5) g.barisIste(c.id); else if (c.pay <= -35) baris(g, c.id, 95); }
      return; }
    const kln = (g.s.coalitions?.[g.ben]?.members ?? []).filter((x) => g.s.countries[x]).length; if (kln >= 2) B.say.bekle = (B.say.bekle ?? 0) + 6;
    if (g.s.day < 30 || (kln >= 2 && B.t.bilir) || o.istikrar < 45 || o.yorgunluk > 30 || o.guc < 95) { if (g.s.day < 200) anlasYap(g, ['trade'], 1); return; }
    const A = cevre(g).map((id) => g.ulke(id)).filter((d) => !d.yok && !d.savas && !d.savasEngel && !d.uydu && !d.efendiId && !d.anlasmalar.find((x) => x.id === 'alliance')?.var).map((d) => ({ d, k: d.tepki ? d.tepki.karsiGuc - d.guc : 0 })).filter(({ d, k }) => d.guc < o.guc * 0.65 && d.guc + k < o.guc * 0.95 && (d.komsu || d.guc < 40)).sort((a, b) => b.d.komsu - a.d.komsu || a.d.guc + a.k - b.d.guc - b.k)[0];
    if (A) { const id = A.d.id; const bz = A.d.anlasmalar.filter((t) => t.var); for (const t of bz) g.bozAnlasma(id, t.id); if (g.savasAc(id)) { B.say.ilan++; g.cepheDagit(); emirler(g, B.t.bilir); } }
  } },
  tuccar: { her: 6, gun(g) { hafif(g); tesis(g); savasBak(g, 35); anlasYap(g, ['trade', 'investment', 'energyPact'], 3); g.tedarikDuzelt(); } },
  diplomat: { her: 6, gun(g) { hafif(g); savasBak(g, 35); const D = g.diplomasi(); if (!D.birlik && !D.birlikEngel && D.diplomasi >= D.birlikBedel) g.birlikKur('defense'); if (D.birlik) for (const a of D.birlik.aday) g.davet(a.id); anlasYap(g, ['alliance', 'nonAggression', 'trade'], 2); for (const x of D.iliskiler.filter((x) => x.n < 60).slice(-3)) if (D.elciler.length < D.elciYuva) g.elci(x.id); } },
  mucit: { her: 6, gun(g) { hafif(g); savasBak(g, 35); arastir(g, true); for (const k of g.kollar()) if (k.prog && !k.prog.engel && k.prog.surer < 0) { g.program(k.id, k.prog.nesil); break; } anlasYap(g, ['researchPact', 'trade'], 1); } },
};
TARZ.savasci2 = { ...TARZ.savasci, bilir: true }; TARZ.enerjici = { her: 6, gun(g) { hafif(g); savasBak(g, 35); tesis(g); anlasYap(g, ['energyPact', 'investment', 'trade'], 2); } };
TARZ.huzur = { her: 6, gun(g, B) { hafif(g); savasBak(g, 35); for (const b of ['maliye', 'sanayi', 'ekonomi']) if (M.BAKAN_IDS.includes(b)) g.kabineBakanOtonom(b, false); g.vergi(g.ozet().para < 15 ? 'dengeli' : 'dusuk'); g.butce('health', 'yuksek'); if (g.s.day > 60) { anlasYap(g, ['trade', 'investment'], 2); tesis(g); } const i = g.ozet().istikrar; B.say.enist = Math.max(B.say.enist ?? 0, i); for (const e of [70, 75, 80]) if (i >= e) B.say['i' + e] = (B.say['i' + e] ?? 0) + 6; } };
TARZ.koruyucu = { her: 6, gun(g) { savasBak(g, 35); const D = g.diplomasi(); const L = D.iliskiler.slice().sort((a, b) => b.n - a.n); for (const x of L.slice(0, 12)) { if (g.ozet().diplomasi < 20) break; const d = g.ulke(x.id); if (!d.yok && !d.savas && !d.garanti && d.garantiEngel !== 0) g.garanti(x.id); } hafif(g); for (const x of L.filter((x) => x.n < 60).slice(0, 3)) if (D.elciler.length < D.elciYuva) g.elci(x.id); } };
// Hesap yapan oyuncu: günü belli saldırıyı gücüyle caydırır, emirlerini rakibe göre seçer, yalnız hesabı tutan savaşı açar
TARZ.hesapci = { her: 6, cagri: false, bilir: true, gun(g, B) { const P = g.isler().filter((i) => i.id.startsWith('yiginak') && i.acil > 90); if (P.length) { uret(g); if (g.ordular().length) g.takviyeTum(); anlasYap(g, ['alliance'], 1); }
  hafif(g); savasBak(g, 40); emirler(g, true); const o = g.ozet(); if (P.length || g.cepheler().length || g.s.day < 60 || o.istikrar < 48 || o.yorgunluk > 20 || g.s.day > 600) return;
  const A = cevre(g).map((id) => ({ id, d: g.ulke(id) })).filter(({ d }) => !d.yok && !d.savas && !d.savasEngel && !d.uydu && !d.efendiId && !d.anlasmalar.find((x) => x.id === 'alliance')?.var && d.komsu && d.guc < o.guc).map(({ id, d }) => ({ id, d, h: g.savasHesap(id) })).filter(({ h }) => h && h.sure?.esit && h.sure.esit <= 9).sort((a, b) => b.h.puan.uydu - a.h.puan.uydu)[0];
  if (A) { for (const t of A.d.anlasmalar.filter((t) => t.var)) g.bozAnlasma(A.id, t.id); if (g.savasAc(A.id)) { if (process.env.IZ) console.log('AÇTI', g.s.day, A.id, JSON.stringify({ iyi: A.h.iyi, esit: A.h.esit, kotu: A.h.kotu, sure: A.h.sure, ben: A.h.ben, o: A.h.o, guc: A.d.guc, bg: o.guc })); B.say.ilan++; g.cepheDagit(); emirler(g, true); if (process.env.IZ) { const h = g.savasHesap(A.id); console.log('  sonra', JSON.stringify({ iyi: h.iyi, esit: h.esit, sure: h.sure, ben: h.ben, o: h.o })); } } } } };
for (const ben of U === 'hepsi' ? Object.keys(M.PROFILLER) : U.split(',')) for (const tohum of Tn.split(',').map(Number)) for (const ad of Bn.split(',')) {
  const t = TARZ[ad.replace('*', '')]; let z = tohum * 31 + ben.charCodeAt(0) * 7 + ben.charCodeAt(1); const B = { t, say: { ilan: 0 }, r: (n) => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return Math.floor(z / 4294967296 * n); } };
  const g = M.dunyaKur(ben, tohum), w0 = new Set(), YOL = [], bos = []; let son = 0, puanSon = 0;
  if (ad.endsWith('*')) for (const b of M.BAKAN_IDS) g.kabineBakanOtonom(b, false); // kabine kapalı
  for (let d = 0; d < 1446 && g.ozet().yasiyor; d++) {
    ortak(g, B); if (d % t.her === 0 && g.s.day < 1440) { try { t.gun(g, B); } catch (e) { console.error(ben, tohum, ad, d, e.stack.split('\n').slice(0, 9).join('|')); process.exit(1); } ortak(g, B); }
    if (!g.ilerle()) { ortak(g, B); if (!g.ilerle()) break; }
    for (const k in g.s.wars) if (k.includes(ben)) w0.add(k + g.s.wars[k].since); if (process.env.IZ && g.s.day % 20 === 0) console.log(g.s.day, g.cepheler().map((c) => `${c.id}${c.saldiran ? '!' : ''} ${c.ben}/${c.o} %${c.pay}`).join(' '), 'ist', g.ozet().istikrar, 'yor', g.ozet().yorgunluk, 'kasa', g.ozet().para, 'güç', g.ozet().guc, 'puan', g.ozet().puan, 'TEH', Math.round(g.s.countries[ben].threat), 'KOAL', (g.s.coalitions?.[ben]?.members ?? []).join(','), g.cepheler().length ? '' : cevre(g).map((id) => g.ulke(id)).filter((d) => !d.yok && !d.savasEngel && !d.uydu && d.guc < g.ozet().guc * 0.65).slice(0, 6).map((d) => d.id + d.guc + (d.tepki?.giren ? '+' : '')).join(' '));
    for (const o of g.olaylar()) if (process.env.IZ && (o.puan || /ilhak|uydu|savaş/.test(o.metin)) && console.log('   ', g.s.day, o.puan ?? '', o.metin.slice(0, 110)), o.puan) { if (g.s.day - son > 24) bos.push(g.s.day - son); son = g.s.day; }
    if (g.s.day % 120 === 0) YOL.push(g.ozet().puan);
  }
  const o = g.ozet(), T = [...g.tablo()].sort((a, b) => b.genel - a.genel), od = o.yasiyor ? g.disaAktar().oduller : [], h = o.yasiyor ? g.hedef() : { simdi: 0, kac: 1 }, im = o.yasiyor ? g.imza() : { bitti: false };
  console.log(JSON.stringify({ ben, tohum, ad, puan: o.puan, guc: o.guc, ist: o.istikrar, para: o.para, ekon: o.ekonomi, sira: 1 + T.findIndex((x) => x.id === ben), yas: o.yasiyor, gun: g.s.day, savas: w0.size, ilan: B.say.ilan, bekle: B.say.bekle ?? 0, say: B.say, is: im.simdi, ik: im.kac, dok: o.dokum.garanti ?? 0, alinan: o.alinan.length, uydu: o.uydular.length, hedef: h.simdi >= h.kac, hs: `${h.simdi}/${h.kac}`, imza: im.bitti, od: od.filter((x) => x.startsWith('p:')), bosluk: Math.max(0, ...bos), dokum: o.dokum, YOL }));
}
