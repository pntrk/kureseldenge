// Bağlı yönetim ölçümü: aynı toprak dört ayrı yönetimle 14 gün tutulur; sonra kaybeden tarafın yolları denenir.
const { dunyaKur } = await import('./motor/motor.mjs');
const [mod = 'iyi', ben = 'TUR', o = 'SYR', ters = ''] = process.argv.slice(2);
const saat = (g) => { if (g.s.pendingDecision) g.kararVer(0); if (g.s.pendingWarCall) g.cagriYanit(false); if (!g.ilerle()) { g.sezonSec(0); g.ilerle(); } };
const g0 = dunyaKur(ben, 3); for (let i = 0; i < 48; i++) saat(g0);
const a = g0.disaAktar(); a.kayip = ters ? { [ben]: { [o]: 24 } } : { [o]: { [ben]: 24 } };
const g = dunyaKur(ben, 3, 'brutal', a), S = [];
const K = ters ? `${ben}>${o}` : `${o}>${ben}`, k0 = g.s.countries[ben];
const ayar = { iyi: [['guard', 100], ['tax', 'low']], orta: [['guard', 100]], somur: [['guard', 0], ['tax', 'high'], ['draft', 'forced']], bos: [['guard', 0]], ozerk: [['guard', 50], ['autonomy', true]] }[mod] ?? [];
if (!ters) for (const [x, y] of ayar) if (!g.yonet(K, x, y)) console.log('OLMADI', x, y);
let para = 0;
for (let i = 0; i < 24 * 14; i++) {
  if (ters && i % 6 === 0) { const p = g.yonetimler().giden[0]; if (p) for (const y of p.yollar) if (!y.engel && (y.id !== 'raid' || (p.isyanKalan && p.isyanKalan <= 6))) g.direnis(K, y.id); }
  saat(g); if (i % 48 === 0) { const p = (ters ? g.yonetimler().giden : g.yonetimler().elde)[0]; S.push(p ? `${p.direnis}/${p.riza}/%${p.pay}/${p.net}h/${p.askerGun}g/gar${p.garnizon}-${p.gereken}` : 'YOK'); }
}
const bad = Object.values(g.s.countries).filter((c) => ![c.gdp, c.population, c.treasury, c.forces.infantry].every((x) => Number.isFinite(x) && x >= 0)).map((c) => c.id);
console.log(g.s.day, mod, ben, ters, S.join(' '), bad.length ? 'BOZUK ' + bad : '', '\n   ', g.olayGor().filter((e) => /isyan|toprağı|bölgesi/.test(e.metin)).slice(-6).map((e) => e.metin).join(' | '));
