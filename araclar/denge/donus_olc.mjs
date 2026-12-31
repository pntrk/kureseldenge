// node araclar/denge/donus_olc.mjs <motor.mjs> <ülkeler> <tohum> : cephe %30 geride başlar; oyuncu 12 gün emir verir. Geri dönüş oranı güce ve emir becerisine göre nasıl?
const [,, yol, U, th] = process.argv; const M = await import(new URL(yol, `file://${process.cwd().replace(/\\/g, '/').replace(/^([A-Z]):/, '/$1:')}/`).href);
const YEN = { breach: ['flank', 'raid'], flank: ['hold', 'raid'], hold: ['breach', 'counter'], counter: ['breach', 'flank'], raid: ['hold', 'counter'] }, D = (a, b) => (YEN[a].includes(b) ? 1 : YEN[b].includes(a) ? -1 : 0), ID = Object.keys(YEN);
const P = { inat: () => 'hold', akilli: (e) => { const p = Object.fromEntries(e.egilim.map((x) => [x.id, x.pay / 100])), v = e.emirler.map((x) => 0.75 * ID.reduce((n, o) => n + p[o] * D(x.id, o), 0) + Math.log2(1 + x.uyum / 100)); return e.emirler[v.indexOf(Math.max(...v))].id; }, casus: (e) => { const L = e.emirler.map((x) => D(x.id, e.casus) + x.uyum / 1000); return e.emirler[L.indexOf(Math.max(...L))].id; } };
for (const u of U.split(',')) {
  const g0 = M.dunyaKur(u, +th), pen = (g) => { let q = 0; while (g.karar() && q++ < 9) g.kararVer(0); if (g.cagri()) g.cagriYanit(false); let p; q = 0; while ((p = g.sezonPencere()) && q++ < 6) g.sezonSec(p.secenek.findIndex((x) => !x.engel)); };
  for (let d = 0; d < 40; d++) { pen(g0); if (d === 2 && !g0.ordular().length) g0.orduKur('mixed'); g0.ilerle(); }
  for (const id of (g0.s.neighbors[u] ?? []).filter((x) => g0.s.countries[x] && !g0.ulke(x).savasEngel && !g0.ulke(x).tepki?.giren).slice(0, 2)) for (const hedef of [0.2, 0.3, 0.45]) for (const pol of Object.keys(P)) {
    const g = M.dunyaYukle(g0.disaAktar()); if (!g.savasAc(id)) continue; const k = [u, id].sort().join('|'), w0 = g.s.wars[k]; if (!w0) continue; const yon = w0.attacker === u ? 1 : -1;
    // rakibin ordusu istenen güç oranına getirilir
    const c = g.s.countries[id], kat = g.guc(u) / hedef / Math.max(1, g.guc(id)), forces = Object.fromEntries(Object.entries(c.forces).map(([x, n]) => [x, n * kat])), inventory = Object.fromEntries(Object.entries(c.inventory ?? {}).map(([x, n]) => [x, n * kat]));
    g.s = { ...g.s, countries: { ...g.s.countries, [id]: { ...c, forces, inventory, troops: c.troops * kat } }, wars: { ...g.s.wars, [k]: { ...w0, control: -30 * yon } } };
    let y = -30, en = -30, oran = 0;
    for (let d = 0; d < 288; d++) { pen(g); const w = g.s.wars[k]; if (!w) break; y = w.control * yon; en = Math.max(en, y); if (Math.abs(y) >= 99) break; if (d === 2 && w.lastBreakdown) { const b = w.lastBreakdown; oran = (b.attackerPower / Math.max(1, b.defenderPower)) ** yon; } if (d % 6 === 0) { g.hepsiniGonder(id); g.takviyeTum(); }
      if (pol === 'casus') { g.s = { ...g.s, countries: { ...g.s.countries, [u]: { ...g.s.countries[u], diplomaticCapital: 100 } } }; g.casus(id); }
      const e = g.emirler(id), o = P[pol](e); if (o && e.secili !== o) g.emirVer(id, o); g.ilerle(); }
    console.log(JSON.stringify({ u, id, hedef, pol, oran, y, en }));
  } }
