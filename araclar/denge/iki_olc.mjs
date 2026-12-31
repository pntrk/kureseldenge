// node iki_olc.mjs <ülkeler> <tohum> [ufuk] : iki teklif penceresinde aynı andan dallanır; her seçenek aynı oyuncuyla sürer. Ufuk sonunda puan, genel, güç farkı.
const { M, TARZ, ortak } = await import('./sonuc/tarz.mjs'); const [,, U, T = '3', UF = '240'] = process.argv;
const mk = () => ({ t: TARZ.acemi, say: { ilan: 0 }, r: () => 0 }), adim = (g, B) => { ortak(g, B); if (g.s.day % 6 === 0) { TARZ.acemi.gun(g, B); ortak(g, B); } if (!g.ilerle()) { ortak(g, B); return g.ilerle(); } return true; };
const olc = (g) => { const o = g.ozet(), L = g.tablo(), me = L.find((x) => x.id === g.ben)?.genel ?? 0; return [o.puan, me, o.guc, g.bolgeler().hakimSayisi ?? 0]; };
for (const ben of U.split(',')) { const g = M.dunyaKur(ben, +T), B = mk(); let n = 0;
  for (let i = 0; i < 900 && g.s.day < 500 && g.ozet().yasiyor; i++) { const p = g.sezonPencere();
    if (p?.tur === 'ikili') { const S = structuredClone(g.disaAktar()), R = p.secenek.map((x, j) => { const h = M.dunyaKur(ben, +T, 'brutal', structuredClone(S)), C = mk(), t = h.s.day; h.sezonSec(j); for (let k = 0; k < 900 && h.s.day < Math.min(1439, t + +UF) && h.ozet().yasiyor; k++) if (!adim(h, C)) break; return { ad: x.ad, alt: x.alt, son: olc(h) }; });
      console.log(JSON.stringify({ ben, gun: Math.round(g.s.day / 24), R })); g.sezonSec(n++ % 2); continue; }
    if (!adim(g, B)) break; } }
