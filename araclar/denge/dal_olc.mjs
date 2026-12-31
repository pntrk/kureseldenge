// node dal_olc.mjs <ülkeler> <tohumlar> : AYNI kayıttan üç dal: (a) hiç saldırma, (b) aynı hedefe aynı günde yalnız saldır, (c) kabul edilen en ucuz
// bedelle ortak bulup saldır. Hedef sınıfı, gücünün savunana oranı: üstün ≥1,3 · denk 0,8–1,2 · zayıf 0,5–0,8. Ölçüm karardan 16 gün sonra.
const { M, TARZ, ortak } = await import('./sonuc/tarz.mjs');
const [, , U, T = '3'] = process.argv, SURE = 384, SINIF = [['ustun', 1.3, 9], ['denk', 0.8, 1.2], ['zayif', 0.5, 0.8]]; M.ortakAyar.acik = true;
const mk = () => ({ t: TARZ.acemi, say: { ilan: 0 }, r: () => 0 }), adim = (g, B, d) => { ortak(g, B); if (d % 6 === 0) { TARZ.acemi.gun(g, B); ortak(g, B); } if (!g.ilerle()) { ortak(g, B); return g.ilerle(); } return true; };
const olc = (g) => { const o = g.ozet(); return { puan: o.puan, genel: g.tablo().find((x) => x.id === g.ben)?.genel ?? 0, guc: o.guc, dokum: { ...o.dokum }, asker: g.s.countries[g.ben]?.troops ?? 0, anlasma: Object.values(g.s.treaties).filter((t) => t.a === g.ben || t.b === g.ben).length }; };
for (const ben of U.split(',')) for (const tohum of T.split(',').map(Number)) {
  const g = M.dunyaKur(ben, tohum), B = mk(), bitti = new Set();
  for (let d = 0; d < 400 && g.ozet().yasiyor && g.s.day < 336 && bitti.size < 3; d++) {
    if (!adim(g, B, d)) break; if (g.s.day < 144 || g.s.day % 24 || g.cepheler().length || g.ozet().istikrar < 40) continue;
    const kom = new Set([...(g.s.neighbors[ben] ?? []), ...(g.s.neighbors[ben] ?? []).flatMap((x) => g.s.neighbors[x] ?? [])]), L = [...kom].filter((x) => x !== ben && g.s.countries[x] && !g.ulke(x).uydu && !g.ulke(x).anlasmalar.some((a) => a.var && a.id === 'alliance')).map((x) => g.ortakAdaylari(x)).filter((o) => o && !o.engel).map((o) => ({ o, oran: o.ben / Math.max(1, o.savunan), a: o.adaylar.filter((a) => a.oneri).sort((x, y) => y.saldiran - x.saldiran)[0] })).filter((x) => x.a);
    for (const [ad, alt, ust] of SINIF) { if (bitti.has(ad)) continue; const x = L.filter((q) => q.oran >= alt && q.oran < ust).sort((p, q) => q.o.zaferYalniz - p.o.zaferYalniz)[0]; if (!x) continue; bitti.add(ad);
      const snap = structuredClone(g.disaAktar()), R = { ben, tohum, sinif: ad, gun: g.s.day, H: x.o.hedef, oran: Math.round(x.oran * 100) / 100, ort: x.a.id, bedel: x.a.oneri, yazan: [x.o.zaferYalniz, x.a.zafer, x.o.kayipYalniz, x.a.kayip, x.o.biten.puan] };
      for (const dal of ['a', 'b', 'c']) { const h = M.dunyaKur(ben, tohum, 'brutal', structuredClone(snap)), C = mk(), t0 = h.s.day, H = x.o.hedef, k = [ben, H].sort().join('|'); const p0 = olc(h); let sure = 0, son = 0, acildi = 0, ters = 0; h.sabirli = dal !== 'a';
        if (dal === 'c' && !h.ortakTeklif(H, x.a.id, x.a.oneri).ok) R.red = 1;
        for (let i = 0; i < 2 * SURE && h.ozet().yasiyor && h.s.day < t0 + SURE; i++) { if (dal === 'b' && !acildi && h.s.day >= t0 + 48) { acildi = 1; if (!h.savasAc(H)) R.acilmadi = 1; }
          if (dal !== 'a' && h.s.day < t0 + 60 && i % 6 === 0) h.hepsiniGonder(H); const pl = h.ortakPlan(); if (pl?.ayrildi && !pl.yalniz) { h.ortakYalniz(); R.ayrildi = 1; }
          if (!adim(h, C, i)) break; const w = h.s.wars[k]; if (w) { sure = h.s.day - w.since; son = Math.round(w.attacker === ben ? w.control : -w.control); if (dal === 'c') acildi = 1; } ters = Math.max(ters, h.cepheler().length); }
        const p1 = olc(h), f = {}; for (const q of new Set([...Object.keys(p0.dokum), ...Object.keys(p1.dokum)])) { const v = Math.round((p1.dokum[q] ?? 0) - (p0.dokum[q] ?? 0)); if (v) f[q] = v; }
        R[dal] = { puan: p1.puan - p0.puan, genel: Math.round(p1.genel - p0.genel), guc: p1.guc - p0.guc, sure, son, acildi, cephe: ters, anlasma: p1.anlasma - p0.anlasma, dokum: f }; }
      console.log(JSON.stringify(R)); }
  }
}
