// node hamle_olc.mjs <motor> <ülkeler> <tohumlar> <hamleler> : acemi oyuncu verilen hamleyi sezon boyunca yineler; satır başına JSON döker. TEMEL_=hesapci başka tarz seçer.
const [,, yol, U, Tn, Hn] = process.argv; const M = await import(yol);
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
  if (g.sabirli && i.id.startsWith('teklif') && g.s.incomingProposals.find((p) => 'teklif' + p.id === i.id)?.kind === 'peace' && g.cepheler().some((c) => c.id === i.ulke && !c.saldiran && c.pay > -15 && c.pay < 35 && g.s.day - (Object.values(g.s.wars).find((w) => [w.attacker, w.defender].includes(c.id) && [w.attacker, w.defender].includes(g.ben))?.since ?? 0) < 120)) return; // kendi açtığı savaşı yarıda bırakmaz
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
  if (i.id === 'zirve') { const z = g.zirve?.(); if (!z?.basladi) return; for (const u of g.bolge(z.bolge).ulkeler) { const h = u.hamle.find((x) => !x.engel); if (h) return g.nufuzHamle(u.id, h.tur); } return; }
  if (i.id === 'duzen') return g.duzenIlan();
}
// Cephe emri: düşünen oyuncu rakibin ekranda görünen eğilimine karşılık verir, öteki yalnız ordusuna en uygun emri seçer
const yener = (g, id) => { const E = Object.fromEntries(g.emirler(id).emirler.map((x) => [x.id, x])); return (a, b) => (E[a].yener.includes(b) ? 1 : E[a].yenilir.includes(b) ? -1 : 0); };
function emirSec(g, id, dusun) { const e = g.emirler(id); if (!e || e.secili) return; const D = yener(g, id), v = e.emirler.map((x) => (dusun ? 0.75 * e.egilim.reduce((n, o) => n + (o.pay / 100) * D(x.id, o.id), 0) : 0) + Math.log2(1 + x.uyum / 100)); g.emirVer(id, e.emirler[v.indexOf(Math.max(...v))].id); }
function emirler(g, dusun) { for (const c of g.cepheler()) emirSec(g, c.id, dusun); }
function arastir(g, hepsi) { const a = g.arastirma(); let bos = a.yuva - a.suren.length; for (const t of a.oneri) if (bos-- > 0) { g.arastir(t); if (!hepsi) break; } }
function uret(g) { const K = g.kollar().filter((k) => k.uret.adet > 0 && !k.sirada.length).sort((a, b) => b.uret.ek / b.uret.bedel - a.uret.ek / a.uret.bedel)[0]; if (K) g.uret(K.id, K.uret.adet); }
// Kendi açtığı savaşı sonuna götüren oyuncu: kazanç şartı açılınca en çok puanı vereni seçer, 10 günde sonuç yoksa barış ister
function barisSabirli(g, id, d) { const y = d.savas.ben, w = Object.values(g.s.wars).find((x) => [x.attacker, x.defender].includes(id) && [x.attacker, x.defender].includes(g.ben)), sure = g.s.day - (w?.since ?? 0), L = d.savas.baris.filter((x) => x.olur).sort((a, b) => b.puan - a.puan), k = L.filter((x) => !x.ver)[0];
  if (y >= 35 && k && (['annex', 'vassal'].includes(k.id) || y >= 60 || sure >= 168)) return g.baris(id, k.id); if (y <= -35 && L[0]) return g.baris(id, L[0].id); if (sure >= 240 && y < 35) { const b = L.find((x) => x.id === 'whitePeace'); if (b) g.baris(id, 'whitePeace'); else g.barisIste(id); } }
function baris(g, id, esik) { const d = g.ulke(id); if (d.yok || !d.savas) return; if (g.sabirli) return barisSabirli(g, id, d); const y = d.savas.ben, L = d.savas.baris; if (y >= 5) { /* iradesi kırılmayan rakip bedel ödemez: acele eden eli boş kalkar */ const T = L.filter((x) => x.olur && !x.ver && (x.id !== 'whitePeace' || /%/.test(x.ad))).sort((p, q) => q.puan - p.puan)[0], o = d.savas.irade?.find((x) => x.kim === 'o'), b = d.savas.irade?.find((x) => x.kim === 'ben'); if (T && (o.n <= 20 || b.n <= 30 || y >= 95)) return g.baris(id, T.id); if (b && b.n > 25) return; if (b && b.n <= 10 && L.find((x) => x.id === 'whitePeace')?.olur) return g.baris(id, 'whitePeace'); } for (const o of y >= 95 ? ['annex', 'vassal', 'whitePeace'] : y >= esik ? ['vassal', 'whitePeace', 'reparations'] : y <= -35 ? ['reparations', 'whitePeace'] : []) if (L.find((x) => x.id === o)?.olur) { g.baris(id, o); return; } if (y < 5) g.barisIste(id); }
const savasBak = (g, esik) => { const C = g.cepheler(); if (!C.length) return; g.takviyeTum(); g.cepheDagit(); for (const c of C) { if (c.pay >= 95 || (esik < 95 && c.pay >= esik) || c.pay <= -35 || g.sabirli) baris(g, c.id, esik); } };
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

// ---- tek tek hamleler: günlük oynayan aceminin üstüne yalnız bir hamle eklenir
const kab = (g, ...B) => { for (const b of B) g.kabineBakanOtonom(b, false); };
const dostlar = (g) => g.diplomasi().iliskiler.slice().sort((a, b) => b.n - a.n);
const dusman = (g) => g.diplomasi().iliskiler.slice().sort((a, b) => a.n - b.n);
const guv = (f) => { try { return f(); } catch (e) { return null; } };
const tesisKur1 = (t) => ({ bas(g) { kab(g, 'sanayi'); }, gun(g, S) { const x = g.tesisler().liste.find((y) => y.id === t); if (x && !x.engel && !x.surer && g.tesisKurUlusal(t).ok) S.n++; } });
const butce1 = (a, k) => ({ bas(g, S) { kab(g, 'maliye'); }, gun(g, S) { g.butce(a, k); S.n++; } });
const HAMLE = {
  kusat: { bas(g) { kab(g, 'sanayi'); }, gun(g, S) { S.k ??= {};
    const T = g.tesisler().liste, sira = ['energyPlant', 'chipFab', 'heavyIndustry', 'energyPlant', 'heavyIndustry', 'armsFactory', 'armsFactory'], b0 = (S.b0 ??= Object.fromEntries(T.map((x) => [x.id, x.adet]))), say = {};
    for (const t of sira) { say[t] = (say[t] ?? 0) + 1; const x = T.find((y) => y.id === t); if (x.adet - b0[t] + (x.surer ? 1 : 0) >= say[t]) continue; if (!x.engel && !x.surer) g.tesisKurUlusal(t); break; }
    const a = g.arastirma(); for (const t of ['cyb_shield', 'mil_air', 'def_aesa', 'def_composite', 'ind_ports', 'mil_fleet']) { const z = a.dallar.flatMap((d) => d.tek).find((y) => y.id === t); if (z && !z.var && !z.engel) g.arastir(t); }
    if (g.cepheler().length || g.s.day < 96) return;
    let h = S.hedef && !g.ulke(S.hedef).yok && !g.ulke(S.hedef).uydu ? S.hedef : null; const o = g.ozet();
    if (!h || (g.ulke(h).kusatma && !g.ulke(h).kusatma.hamle.some((x) => x.var) && S.dene > 8)) { const C = cevre(g).map((id) => ({ id, d: g.ulke(id) })).filter(({ d }) => !d.yok && !d.savas && !d.uydu && !d.efendiId && d.kusatma && !d.kusatma.savasAcar && !d.anlasmalar.find((x) => x.id === 'alliance')?.var && d.guc < o.guc * 1.1).map(({ id, d }) => ({ id, n: d.kusatma.hamle.filter((x) => !x.engel).reduce((n, x) => n + x.katki, 0) - g.iliski(id) / 10 })).sort((x, y) => y.n - x.n)[0]; h = S.hedef = C?.id ?? null; S.dene = 0; }
    if (!h) return; S.dene = (S.dene ?? 0) + 1; const k = g.ulke(h).kusatma; if (!k) return; S.tepe = Math.max(S.tepe ?? 0, k.v);
    if (process.env.IZ && g.s.day % 48 === 0) console.log(g.s.day, h, k.v, k.hedef, k.hamle.map((x) => x.id[0] + (x.var ? '+' : x.engel || 'hazır') + x.katki).join(' | '), 'para', o.para, 'dip', o.diplomasi, k.parca.map((p) => p.ad + p.n).join(','));
    if (k.coktu) { S.n++; for (const t of (process.env.SART ?? 'vassalize,toprak,reparations').split(',')) if (g.kusatmaSonuc(h, t)) { (S.son ??= []).push(t + h + g.s.day); break; } S.hedef = null; return; }
    for (const x of k.hamle) if (!x.var && !x.engel && o.para > 40 && x.katki >= 5) { g.hamle(x.id, h, true); break; }
    if (k.hamle.some((x) => x.var) && !g.ulke(h).yaptirim) g.yaptirim(h, true);
    if (k.muttefik && !k.muttefik.engel && o.para > 60) g.kopar(h); } },
  yok: {}, bos: { bas(g) { g.nota('NZL'); } },
  vergiDusuk: { bas(g) { kab(g, 'maliye'); }, gun(g, S) { g.vergi('dusuk'); S.n++; } }, vergiYuksek: { bas(g) { kab(g, 'maliye'); }, gun(g, S) { g.vergi('yuksek'); S.n++; } }, maliyeSiz: { bas(g) { kab(g, 'maliye'); } },
  saglikY: butce1('health', 'yuksek'), egitimY: butce1('education', 'yuksek'), altyapiY: butce1('infrastructure', 'yuksek'), askerY: butce1('military', 'yuksek'), askerD: butce1('military', 'dusuk'), saglikD: butce1('health', 'dusuk'),
  enerjiT: tesisKur1('energyPlant'), gidaT: tesisKur1('agriComplex'), sanayiT: tesisKur1('heavyIndustry'), cipT: tesisKur1('chipFab'), silahT: tesisKur1('armsFactory'), depoT: tesisKur1('supplyDepot'), siloT: tesisKur1('missileSilo'), tesisSiz: { bas(g) { kab(g, 'sanayi'); } },
  dSaldiri: { bas(g, S) { const D = g.doktrinler(); S.n = D.map((x) => x.id).join(); } },
  arge: { gun(g, S) { arastir(g, true); S.n++; } },
  uretCok: { gun(g, S) { uret(g); S.n++; } }, modern: { gun(g, S) { for (const k of g.kollar()) if (k.mod && !k.mod.engel) { g.modernize(k.mod.k); S.n++; } } }, prog: { gun(g, S) { for (const k of g.kollar()) if (k.prog && !k.prog.engel && k.prog.surer < 0) { g.program(k.id, k.prog.nesil); S.n++; break; } } },
  ittifak: { gun(g, S) { S.n += anlasYap(g, ['alliance'], 2); } }, ticaret: { gun(g, S) { S.n += anlasYap(g, ['trade'], 2); } }, yatirim: { gun(g, S) { S.n += anlasYap(g, ['investment'], 2); } }, ortakAr: { gun(g, S) { S.n += anlasYap(g, ['researchPact'], 2); } }, enerjiA: { gun(g, S) { S.n += anlasYap(g, ['energyPact'], 2); } }, saldirmaz: { gun(g, S) { S.n += anlasYap(g, ['nonAggression'], 2); } }, ortakTesis: { gun(g, S) { const a = g.ozet().para; tesis(g); if (g.ozet().para < a) S.n++; } },
  birlikS: { gun(g, S) { const D = g.diplomasi(); if (!D.birlik && !D.birlikEngel && D.diplomasi >= D.birlikBedel) g.birlikKur('defense'); if (D.birlik) for (const a of D.birlik.aday) if (g.davet(a.id)) S.n++; } }, birlikE: { gun(g, S) { const D = g.diplomasi(); if (!D.birlik && !D.birlikEngel && D.diplomasi >= D.birlikBedel) g.birlikKur('economic'); if (D.birlik) for (const a of D.birlik.aday) if (g.davet(a.id)) S.n++; } },
  hedefci: { gun(g, S) { for (const c of g.cepheler()) { const h = g.emirler(c.id)?.hedef; if (!h) continue; const y = c.pay < -5 ? h.tahkim.liste.find((x) => x.id === h.rakip.id) : null; if (y && !y.engel && g.ozet().para > 60 && g.hedefTahkim(c.id, y.id).ok) S.n++; // en yakın eşiği seçer, gerilerse rakibin hedefini tahkim eder
    const e = h.liste.filter((x) => !x.engel).sort((a, b) => a.esik - b.esik)[0]; if (e && e.id !== h.secili && h.kalan > 3 && e.esik < h.liste.find((x) => x.id === h.secili).esik && g.hedefSec(c.id, e.id).ok) S.n++; } } },
  ortak: { bas(g) { M.ortakAyar.acik = true; g.sabirli = true; }, gun(g, S) { if (g.ortakPlan?.() || g.cepheler().length || g.s.day < 72 || g.ozet().istikrar < 45) { if (g.ortakPlan?.()) { const p = g.ortakPlan(); if (p.ayrildi || p.savunan * 1.1 > p.saldiran) g.ortakVazgec(); else g.hepsiniGonder(p.hedef); } return; }
    const L = (g.s.neighbors[g.ben] ?? []).filter((x) => g.s.countries[x] && !g.ulke(x).uydu && !g.ulke(x).anlasmalar.some((a) => a.var && a.id === 'alliance')).map((d) => g.ortakAdaylari(d)).filter((o) => o && !o.engel).flatMap((o) => o.adaylar.filter((a) => a.oneri && a.saldiran > o.savunan * 1.3).map((a) => ({ o, a, n: a.zafer }))).sort((x, y) => y.n - x.n)[0];
    if (L) { const x = L.a.secenek.find((q) => q.saglam && !q.engel)?.bedel ?? L.a.oneri; if (g.ortakTeklif(L.o.hedef, L.a.id, x).ok) S.n++; } } },
  tekbasina: { bas(g) { M.ortakAyar.acik = true; g.sabirli = true; }, gun(g, S) { if (g.cepheler().length || g.s.day < 72 || g.ozet().istikrar < 45) return; // ortak hamlesinin karşılaştırması: aynı koşullarda yalnız saldırı
    const L = (g.s.neighbors[g.ben] ?? []).filter((x) => g.s.countries[x] && !g.ulke(x).uydu && !g.ulke(x).anlasmalar.some((a) => a.var && a.id === 'alliance')).map((d) => g.ortakAdaylari(d)).filter((o) => o && !g.ulke(o.hedef).savasEngel && o.yalnizSaldiran > o.savunan * 1.1).sort((x, y) => y.zaferYalniz - x.zaferYalniz)[0];
    if (L && g.savasAc(L.hedef)) { S.n++; g.hepsiniGonder(L.hedef); } } },
  garanti: { gun(g, S) { for (const x of dostlar(g).slice(0, 8)) { const d = g.ulke(x.id); if (!d.yok && !d.savas && !d.garanti && g.ozet().diplomasi >= d.garantiBedel) { g.garanti(x.id); S.n++; } } } },
  elci: { gun(g, S) { const D = g.diplomasi(); for (const x of dostlar(g).filter((x) => x.n < 60).slice(0, 3)) if (D.elciler.length < D.elciYuva) { g.elci(x.id); S.n++; } } },
  yardim: { gun(g, S) { if (g.ozet().para > 60) { const x = dostlar(g).filter((x) => x.n < 60)[0]; if (x) { g.yardim(x.id); S.n++; } } } },
  yaptirim: { gun(g, S) { const x = dusman(g)[0]; if (x && x.n < -20 && !g.ulke(x.id).yaptirim) { g.yaptirim(x.id, true); S.n++; } } },
  ultimatom: { gun(g, S) { for (const x of dusman(g).concat(dostlar(g)).slice(0, 40)) { const d = g.ulke(x.id); if (d.yok) continue; for (const u of d.ultimatom) if (u.olur && !u.engel) { if (g.ultimatom(x.id, u.id)) S.n++; return; } } } },
  bmTasari: { gun(g, S) { const b = g.bm(); for (const x of dusman(g).slice(0, 3)) for (const t of g.ulke(x.id).bm ?? []) if (t.olur && g.bmTasari(x.id, t.tur).ok) { S.n++; return; } } }, bmAday: { gun(g, S) { if (g.bmAday().ok) S.n++; } },
  tekPay: { gun(g, S) { for (const x of dostlar(g).slice(0, 10)) { const d = g.ulke(x.id).destek; const t = !d?.teknoloji.engel && !d?.teknoloji.bekle && d?.teknoloji.adaylar[0]; if (t && g.tekPaylas(x.id, t.id).ok) { S.n++; return; } } } },
  silahSat: { gun(g, S) { for (const x of dostlar(g).slice(0, 10)) for (const u of ['infantry', 'armor', 'air', 'drones']) if (guv(() => g.silahSat(x.id, u))?.ok) { S.n++; return; } } }, silahAl: { gun(g, S) { for (const x of dostlar(g).slice(0, 10)) for (const u of ['armor', 'air', 'drones']) if (guv(() => g.silahAl(x.id, u))?.ok) { S.n++; return; } } },
  spot: { gun(g, S) { for (const p of g.piyasa()) { if (p.fark > 8 && !p.satEngel) { if (g.spotIslem(p.id, 'sell').ok) S.n++; } else if (p.fark < -8 && !p.alEngel) { if (g.spotIslem(p.id, 'buy').ok) S.n++; } } } },
  stok: { gun(g, S) { S.n += g.stokDoldur(); } }, yerli: { gun(g, S) { for (const k of g.kaynak()) if (!k.uretim.engel) { g.yerli(k.id); S.n++; } } },
  paraBas: { gun(g, S) { if (g.s.day % 96 === 0) { g.paraBas(); S.n++; } } }, tahvil: { gun(g, S) { if (g.s.day % 96 === 0) { g.tahvil(); S.n++; } } }, siki: { bas(g) { kab(g, 'maliye'); }, gun(g) { g.paraPol('tight'); } }, gevsek: { bas(g) { kab(g, 'maliye'); }, gun(g) { g.paraPol('loose'); } },
  tonKalkinma: { bas(g) { g.kabineTon('kalkinma'); } }, tonSavas: { bas(g) { g.kabineTon('savasEkonomisi'); } }, tonTuccar: { bas(g) { g.kabineTon('tuccar'); } }, tonKale: { bas(g) { g.kabineTon('kale'); } }, kapMaliye: { bas(g) { kab(g, 'maliye'); } }, kapSanayi: { bas(g) { kab(g, 'sanayi'); } }, kapSavunma: { bas(g) { kab(g, 'savunma'); } }, kapHarekat: { bas(g) { kab(g, 'harekat'); } }, kapDisisleri: { bas(g) { kab(g, 'disisleri'); } }, kabinesiz: { bas(g) { kab(g, ...M.BAKAN_IDS); } },
};
const BOY = Number(process.env.BOY ?? 1440);
for (const hn of Hn === 'hepsi' ? Object.keys(HAMLE) : Hn.split(',')) for (const ben of U.split(',')) for (const tohum of Tn.split(',').map(Number)) {
  const H = HAMLE[hn] ?? (hn.startsWith('dok:') ? { gun(g, S) { if (g.ozet().doktrin.id !== hn.slice(4) && !g.ozet().doktrin.bekle) { g.doktrin(hn.slice(4)); S.n++; } } } : null); if (!H) { console.error('yok', hn); continue; }
  const temel = process.env.TEMEL_ ?? 'acemi', t = TARZ[temel]; let z = tohum * 31 + ben.charCodeAt(0) * 7 + ben.charCodeAt(1); const B = { t, say: { ilan: 0 }, r: (n) => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return Math.floor(z / 4294967296 * n); } }, S = { n: 0 };
  const g = M.dunyaKur(ben, tohum); let sav = new Set(), dsav = new Set(), hata = '';
  for (let d = 0; d < BOY + 5 && g.ozet().yasiyor && g.s.day < BOY; d++) {
    ortak(g, B); if (d === 2 && H.bas) H.bas(g, S);
    if (d % t.her === 0) { t.gun(g, B); try { H.gun?.(g, S); } catch (e) { hata = String(e.stack).split('\n').slice(0, 3).join('|'); } ortak(g, B); }
    if (!g.ilerle()) { ortak(g, B); if (!g.ilerle()) break; }
    for (const k in g.s.wars) { dsav.add(k + g.s.wars[k].since); if (k.includes(ben)) sav.add(k + g.s.wars[k].since); } for (const m of Object.values(g.s.siege?.moves ?? {})) if (m.target === ben) (S.bana ??= new Set()).add(m.kind + m.by + m.since); S.bt = Math.max(S.bt ?? 0, g.s.siege?.gauge?.[ben]?.v ?? 0); g.olaylar();
  }
  const o = g.ozet(), T = [...g.tablo()].sort((a, b) => b.genel - a.genel);
  console.log(JSON.stringify({ h: hn, ben, tohum, n: S.n, tepe: S.tepe, bana: [...(S.bana ?? [])], bt: S.bt, son: S.son, puan: o.puan, guc: o.guc, ekon: o.ekonomi, ist: o.istikrar, para: o.para, dip: o.diplomasi, tek: g.s.countries[ben]?.techs.length ?? 0, sira: 1 + T.findIndex((x) => x.id === ben), sav: sav.size, dsav: dsav.size, ust: T.slice(0, 5).map((x) => x.id + x.genel + '/' + x.askeri + '/' + x.ekonomi).join(' '), uydu: o.uydular.length + o.alinan.length, hata, dokum: o.dokum }));
}
