// Jeton desteğinin puana etkisi: aynı oyuncu günde n destekle bir sezon oynar. Her süreç tek sezondur; paralel çalıştırılır.
// node destek_olc.mjs <ülke> <tohum> <tarz> <günde kaç destek> <akilli|hazine|ikmal|diplomasi|arastirma>
const { M, TARZ, ortak } = await import('./sonuc/tarz.mjs'); const [,, ben, T = '1', ad = 'acemi', N = '0', Y = 'akilli'] = process.argv;
const sira = (g) => (Y !== 'akilli' ? [Y] : g.ozet().para < 15 ? ['hazine', 'arastirma', 'diplomasi', 'ikmal'] : ['arastirma', 'hazine', 'diplomasi', 'ikmal']);
const g = M.dunyaKur(ben, +T), B = { t: TARZ[ad], say: { ilan: 0 }, r: () => 0 }; let alinan = 0;
for (let d = 0; d < 726 && g.ozet().yasiyor; d++) {
  if (d % 24 === 8) for (let i = 0; i < +N; i++) for (const x of sira(g)) if (g.destek(x)) { alinan++; break; }
  ortak(g, B); if (d % B.t.her === 0 && g.s.day < 720) { B.t.gun(g, B); ortak(g, B); } if (!g.ilerle()) { ortak(g, B); if (!g.ilerle()) break; } g.olaylar(); }
const o = g.ozet(); console.log(JSON.stringify({ ben, T: +T, ad, n: +N, Y, puan: o.puan, guc: o.guc, alinan, sira: 1 + [...g.tablo()].sort((a, b) => b.genel - a.genel).findIndex((x) => x.id === ben) }));
