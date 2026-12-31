// node iz_olc.mjs <ülkeler> <tohumlar> <tarzlar> : gün gün karar, puan, sıra ve savaş izi; satır başına JSON.
import fs from 'node:fs';
const { M, TARZ, ortak } = await import('./sonuc/tarz.mjs');
const [,, U, Tn, Zn] = process.argv;
for (const tarz of Zn.split(',')) for (const ben of U.split(',')) for (const tohum of Tn.split(',').map(Number)) {
  const t = TARZ[tarz]; let z = tohum * 31 + ben.charCodeAt(0) * 7 + ben.charCodeAt(1);
  const B = { t, say: { ilan: 0 }, r: (n) => { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; return Math.floor(z / 4294967296 * n); } };
  const g = M.dunyaKur(ben, tohum), gunler = [], savaslar = {}, turlar = []; let G = null, sonDokum = {};
  const yeni = () => (G = { kart: 0, pencere: 0, cagri: 0, isler: {}, sav: 0, cephe: 0, emirBos: 0, baski: 0, ilk: g.ozet().puan });
  yeni();
  for (let d = 0; d < 1446 && g.ozet().yasiyor && g.s.day < 1440; d++) {
    if (g.karar()) G.kart++; if (g.cagri()) G.cagri++; const p = g.sezonPencere(); if (p && p.tur !== 'perde') G.pencere++;
    ortak(g, B);
    if (d % t.her === 0) { for (const i of g.isler()) { const k = i.id.replace(/[A-Z]{3}.*$|\d+$/g, ''); G.isler[k] = 1; } t.gun(g, B); ortak(g, B); }
    if (!g.ilerle()) { ortak(g, B); if (!g.ilerle()) break; }
    const s = g.s;
    for (const k in s.wars) { const w = s.wars[k], id = k + ':' + w.since; const R = (savaslar[id] ??= { k, a: w.attacker, d: w.defender, bas: w.since, yan: !!w.allyOf, iz: [], pa: g.guc(w.attacker), pd: g.guc(w.defender), stake: w.stake, tur: w.kind }); R.son = s.day; R.c = Math.round(w.control); if (s.day % 24 === 0) R.iz.push(R.c); R.enk = Math.max(R.enk ?? -100, R.c); R.enz = Math.min(R.enz ?? 100, R.c);
      if (w.round && w.round.day === s.day - 1 || (w.round && !R.r0)) { R.r0 = 1; turlar.push([w.round.a, w.round.d, w.round.win, +(w.round.edge.toFixed(2)), w.attacker === ben || w.defender === ben ? 1 : 0, R.c]); } }
    for (const id in savaslar) { const R = savaslar[id]; if (!R.bitti && !(R.k in s.wars)) { R.bitti = s.day; R.netice = s.annexed[R.d] === R.a ? 'ilhakA' : s.annexed[R.a] === R.d ? 'ilhakD' : s.countries[R.d]?.overlordId === R.a ? 'uyduA' : s.countries[R.a]?.overlordId === R.d ? 'uyduD' : 'baris'; } }
    g.olaylar();
    if (s.day % 24 === 0 || s.day >= 1440) { const o = g.ozet(), T = [...g.tablo()].sort((a, b) => b.genel - a.genel), pr = T.filter((x) => x.profil).slice(0, 40).map((x) => x.id + x.genel).join(' ');
      const art = {}; for (const k in o.dokum) { const n = o.dokum[k] - (sonDokum[k] ?? 0); if (n) art[k] = n; } sonDokum = { ...o.dokum };
      const cc = g.cepheler(); gunler.push({ ...G, gun: s.day / 24, puan: o.puan, art, sira: 1 + T.findIndex((x) => x.id === ben), genel: T.find((x) => x.id === ben)?.genel, guc: o.guc, eko: o.ekonomi, ist: o.istikrar, para: o.para, dip: o.diplomasi, sav: cc.length, pay: cc.map((c) => c.pay), dsav: Object.keys(s.wars).length, hamle: Object.values(s.siege?.moves ?? {}).filter((m) => m.target === ben).length, dhamle: Object.keys(s.siege?.moves ?? {}).length, gosterge: Math.round(s.siege?.gauge?.[ben]?.v ?? 0), tesis: Object.values(s.facilities.byCountry[ben]?.counts ?? {}).join(''), pr }); yeni(); }
  }
  console.log(JSON.stringify({ tarz, ben, tohum, gunler, savaslar: Object.values(savaslar), turlar, son: g.ozet() }));
}
