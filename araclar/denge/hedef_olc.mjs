// node hedef_olc.mjs <ülkeler> <tohumlar> : cephe hedefleri nasıl kullanılıyor? Seçilen ve ele geçen hedefler, tahkimat, el değiştirme payı,
// asıl savaş (yardıma gelenler ve ortağın cephesi hariç) ve ortak harekât sayısı.
// denk güçte (1–1,25) saldıranın %35'e varması. Yalnız üç günden uzun savaşlar sayılır.
const { M, TARZ, ortak } = await import('./sonuc/tarz.mjs');
const [, , U, T = '3'] = process.argv;
for (const ben of U.split(',')) for (const tohum of T.split(',').map(Number)) {
  const g = M.dunyaKur(ben, tohum), B = { t: TARZ.acemi, say: { ilan: 0 }, r: () => 0 }, K = new Map();
  for (let d = 0; d < 1446 && g.ozet().yasiyor && g.s.day < 1440; d++) {
    ortak(g, B); if (d % 6 === 0) { TARZ.acemi.gun(g, B); ortak(g, B); } if (!g.ilerle()) { ortak(g, B); if (!g.ilerle()) break; }
    for (const k in g.s.wars) { const w = g.s.wars[k], id = k + w.since; let x = K.get(id); if (!x) K.set(id, x = { k, yan: !!w.allyOf || (!!w.pact && !k.split('|').includes(w.pact.lead)), ortak: !!w.pact && k.split('|').includes(w.pact.lead), a: w.attacker, sec: new Set(), al: new Set(), geri: 0, tah: 0, tepe: 0, oran: 0, once: { a: [], d: [] } });
      if (!x.oran && w.lastBreakdown) x.oran = w.lastBreakdown.attackerPower / Math.max(1, w.lastBreakdown.defenderPower);
      x.sure = g.s.day - w.since; x.son = w.control; x.tepe = Math.max(x.tepe, w.control);
      for (const s of ['a', 'd']) { const y = w.aim?.[s]; if (!y) continue; x.sec.add(y.goal); for (const h of y.held) x.al.add(h); for (const h of x.once[s]) if (!y.held.includes(h)) x.geri++; x.once[s] = y.held; } x.tah = (w.aim?.a?.forts.length ?? 0) + (w.aim?.d?.forts.length ?? 0); }
  }
  const L = [...K.values()].filter((x) => x.sure >= 72), say = (f) => L.reduce((n, x) => n + f(x), 0), D = L.filter((x) => x.oran >= 1 && x.oran <= 1.25), G = ['supply', 'airbase', 'facility'];
  console.log(JSON.stringify({ ben, tohum, savas: K.size, asil: [...K.values()].filter((x) => !x.yan).length, ortak: [...K.values()].filter((x) => x.ortak).length, biten: [...K.values()].filter((x) => !x.yan && !(x.k in g.s.wars)).length, sonuclu: [...K.values()].filter((x) => !x.yan && !(x.k in g.s.wars) && Math.abs(x.son) >= 35).length, uzun: L.length, secilen: G.map((q) => say((x) => +x.sec.has(q))), alinan: G.map((q) => say((x) => +x.al.has(q))), alan: say((x) => +(x.al.size > 0)), geriGiden: say((x) => +(x.geri > 0)), tahkim: say((x) => x.tah), denk: D.length, denk35: D.filter((x) => x.tepe >= 35).length, puan: g.ozet().puan }));
}
