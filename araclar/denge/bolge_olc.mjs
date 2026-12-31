// node bolge_olc.mjs <ülkeler> <tohumlar> : acemi + diplomasisini önce bölge nüfuzuna harcayan oyuncu. Bölge geliri baskın mı?
const { M, TARZ, ortak, isYap } = await import('./sonuc/tarz.mjs'); const [,, U, Tn] = process.argv;
for (const ben of U.split(',')) for (const tohum of Tn.split(',').map(Number)) {
  let z = tohum * 31 + 9; const t = TARZ.acemi, B = { t, say: {}, r: (n) => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return Math.floor(z / 4294967296 * n); } }, g = M.dunyaKur(ben, tohum), H = {}, S = { ilk: {}, degisen: 0, hakimli: 0, davet: 0, yar: 0 };
  for (let d = 0; d < 1446 && g.ozet().yasiyor && g.s.day < 1440; d++) {
    ortak(g, B);
    if (d === 2) g.kabineBakanOtonom('disisleri', false);
    if (d % 6 === 0) {
      const ad = g.zirve(), hed = (ad?.basladi ? [ad.bolge] : g.bolgeler().liste.filter((x) => !x.hakim).sort((x, y) => (x.gereken - x.elinde) / x.yildiz - (y.gereken - y.elinde) / y.yildiz || (x.id < y.id ? -1 : 1)).slice(0, 3).map((x) => x.id));
      for (const id of hed) { const u = g.bolge(id).ulkeler.find((x) => x.hamle.some((q) => !q.engel)); if (!u) continue; S.hedef = id; const h = u.hamle.find((q) => !q.engel); if (g.nufuzHamle(u.id, h.tur).ok) { S.davet++; break; } }
      for (const i of g.isler()) if (!i.id.startsWith('an') || g.ozet().diplomasi > 45) isYap(g, i);
      ortak(g, B); }
    if (!g.ilerle()) { ortak(g, B); if (!g.ilerle()) break; } g.olaylar();
    if (g.s.day % 12 === 0) { const L = g.bolgeHarita(); S.hakimli = L.filter((x) => x.hakim).length; for (const x of L) if (x.lider) { if (H[x.id] && H[x.id] !== x.lider) (S.deg ??= {})[x.id] = 1; H[x.id] = x.lider; } S.degisen = Object.keys(S.deg ?? {}).length; }
    for (const h of g.bolgeler().hakimIds) S.ilk[h] ??= Math.round(g.s.day / 24);
  }
  const o = g.ozet(), T = [...g.tablo()].sort((a, b) => b.genel - a.genel); console.log(JSON.stringify({ ben, tohum, puan: o.puan, sira: 1 + T.findIndex((x) => x.id === ben), bolge: o.dokum.bolge ?? 0, birlik: o.dokum.birlik ?? 0, hakim: g.bolgeler().hakimSayisi, uye: g.diplomasi().birlik?.uyeler.length, ...S, dokum: o.dokum }));
}
