// node catal_olc.mjs <ülkeler> <tohumlar> <karar|yol> : aynı andan dallanır, her seçeneği aynı oyuncuyla sürdürür.
// karar: ekrana gelen her pencerenin seçenekleri 5 gün sonra ne fark ettirdi. yol: 8., 14., 20. günde bir kez seçilen büyük yön sezon sonunda ne fark ettirdi.
const { M, TARZ, HAMLE, ortak, uret, arastir, cevre, anlasYap } = await import('./sonuc/tarz.mjs');
const [,, U, Tn, tur] = process.argv, UFUK = Number(process.env.UFUK ?? 120), TZ = process.env.TZ_ ?? 'acemi';
const zarK = (z) => ({ z, r(n) { this.z = (Math.imul(this.z, 1664525) + 1013904223) >>> 0; return Math.floor(this.z / 4294967296 * n); } });
const kur = (ben, tohum, zz) => { const t = TARZ[TZ], q = zarK(zz); return { t, say: { ilan: 0 }, q, r: (n) => q.r(n) }; };
function sur(g, B, n, hamle, S) { for (let i = 0; i < n && g.ozet().yasiyor && g.s.day < 1440; i++) { ortak(g, B); if (g.s.day % B.t.her === 0) { B.t.gun(g, B); hamle?.gun?.(g, S); ortak(g, B); } if (!g.ilerle()) { ortak(g, B); if (!g.ilerle()) break; } g.olaylar(); } }
const olc = (g) => { const o = g.ozet(), T = g.tablo(), me = T.find((x) => x.id === g.ben)?.genel ?? 0; return { puan: o.puan, sira: 1 + T.filter((x) => x.genel > me).length, genel: me, guc: o.guc, eko: o.ekonomi, ist: o.istikrar, para: o.para, savas: g.cepheler().length }; };
for (const ben of U.split(',')) for (const tohum of Tn.split(',').map(Number)) {
  const g = M.dunyaKur(ben, tohum), B = kur(ben, tohum, tohum * 31 + 5); let n = 0;
  const cok = (ad, ayrinti, L, uygula, ufuk) => { const snap = g.disaAktar(), R = []; for (const x of [{ ad: 'gürültü', bos: 1 }, ...L]) { const h = M.dunyaKur(ben, tohum, 'brutal', structuredClone(snap)), C = kur(ben, tohum, 77 + g.s.day); const S = { n: 0 }; if (x.bos) h.nota('NZL'); const ok = uygula(h, x, C, S); sur(h, C, ufuk, x.hamle, S); R.push({ ad: x.ad, ok, ...olc(h) }); } console.log(JSON.stringify({ tur: ad, ben, tohum, gun: Math.round(g.s.day / 24 * 10) / 10, ayrinti, R })); };
  for (let d = 0; d < 1446 && g.ozet().yasiyor && g.s.day < 1440; d++) {
    if (tur === 'karar') {
      const k = g.karar(), p = g.sezonPencere(), c = g.cagri();
      if (k && !c && n < 14) { n++; cok('kart', k.ad, k.secenek.map((ad, i) => ({ ad: ad.slice(0, 70), i, puan: k.puanlar?.[i] })), (h, x) => h.kararVer(x.i ?? 0), UFUK); }
      else if (p && p.tur !== 'perde') cok('pencere', p.ad, p.secenek.map((x, i) => ({ ad: x.ad + ' | ' + x.alt.slice(0, 60), i, engel: x.engel })).filter((x) => !x.engel), (h, x) => h.sezonSec(x.i ?? p.secenek.findIndex((q) => !q.engel)), UFUK);
      else if (c) cok('çağrı', c.muttefik + '<' + c.saldiran + ' ' + c.guc, c.secenek.map((x) => ({ ad: x.id, i: x.id, engel: x.engel })).filter((x) => !x.engel), (h, x) => h.cagriYanit(x.i ?? 'refuse'), UFUK);
    } else if ([384, 672, 960].includes(g.s.day) && n !== g.s.day) {
      ortak(g, B); n = g.s.day; const kalan = 721 - g.s.day;
      const sav = (h, C) => { const o = h.ozet(), A = cevre(h).map((id) => ({ id, d: h.ulke(id) })).filter(({ d }) => !d.yok && !d.savas && !d.savasEngel && !d.uydu && !d.efendiId && !d.anlasmalar.find((x) => x.id === 'alliance')?.var && (d.komsu || d.guc < 60)).map(({ id, d }) => ({ id, d, h: h.savasHesap(id) })).filter((x) => x.h).map((x) => ({ ...x, v: x.h.esit > 1 ? x.h.puan.kazan * Math.min(1, x.h.esit / 5) - (x.d.tepki?.giren ?? 0) * 60 : -99 })).sort((a, b) => b.v - a.v)[0]; if (!A || A.v < 0) return 'yok'; for (const t of A.d.anlasmalar.filter((t) => t.var)) h.bozAnlasma(A.id, t.id); if (!h.savasAc(A.id)) return 'olmadı'; h.cepheDagit(); return A.id + ':' + A.h.esit + '/' + A.h.puan.kazan; };
      const L = [{ ad: 'savaş', f: sav }, { ad: 'kuşat', hamle: HAMLE.kusat, bas: 1 }, { ad: 'ittifak', hamle: HAMLE.ittifak }, { ad: 'silahlan', hamle: HAMLE.uretCok }, { ad: 'sanayi', hamle: HAMLE.sanayiT, bas: 1 }, { ad: 'saldırmazlık', hamle: HAMLE.saldirmaz }];
      cok('yol', '', L, (h, x, C, S) => { if (x.bas) x.hamle.bas(h, S); return x.f ? x.f(h, C) : true; }, kalan);
      if (g.s.day === 960) break;
    }
    sur(g, B, 1);
  }
}
