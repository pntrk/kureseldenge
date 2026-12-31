// Savaşmadan sıkıştırmanın haritadaki görünüşü: ablukacı filo ve şamandıra zinciri, kapalı boğaz engeli, sınır yığınağı okları,
// baskıyı yapandan hedefe akan yaylar ve hedefin üstünde hangi hamlelerin sürdüğünü söyleyen simgeler. Yalnız gösterir.
import * as T from 'three';
import { OK, PARILTI } from './efekt.js';
import { straitStatus } from '../sim/trade/view';
const PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
/** Boğazın orta noktası ve gemilerin gidiş yönü (boylam, enlem). */
const BOGAZ = { bosphorus: [[29.2, 41.35], [28.95, 40.95]], hormuz: [[56.1, 26.75], [57, 26]], suez: [[32.35, 31.6], [32.5, 30]], mandeb: [[42.9, 13.2], [43.8, 12.2]], malacca: [[99.6, 4], [101.4, 2.5]], gibraltar: [[-6.4, 35.92], [-4.8, 35.98]], panama: [[-79.85, 9.6], [-79.5, 8.6]] };
const SIMGE = { blockade: 'kusatma', energy: 'energy', cyber: 'cyber', airspace: 'air', hoard: 'depo' };

export function baskiKur({ sahne, yer, karaMi, acik, liman, merkez, E, model, boya, sakin, olc, gorur, cizgi, etiket, ik, xy, sinir, sekil }) {
  // Şamandıralar tek çizimde
  const SN = 160, sam = new T.InstancedMesh(model('samandira', 'X'), boya, SN); sam.count = 0; sam.frustumCulled = false; sam.renderOrder = 7; sahne.add(sam); const samY = [];
  const FN = 14, filo = Array.from({ length: FN }, () => { const m = new T.Mesh(model('firkateyn', 'X'), boya); m.visible = false; m.renderOrder = 8; m.frustumCulled = false; sahne.add(m); return { m, var: false, x: 0, z: 0, faz: 0, hava: false, r: 1 }; });
  const etler = Array.from({ length: 6 }, () => { const e = etiket('kusat', ''); e.style.cssText += ';display:none;align-items:center;gap:3px;padding:2px 6px;border-radius:9px;background:rgba(9,24,33,.86);font-size:14px;line-height:1'; return { e, id: '', x: 0, z: 0, g: false }; });
  const istasyon = {}, m4 = new T.Matrix4(), q4 = new T.Quaternion(), v1 = new T.Vector3(), v2 = new T.Vector3(), YU = new T.Vector3(0, 1, 0);
  /** Hedefin limanı önünde, açık denizde dört nöbet yeri ve aralarındaki engel hattı. */
  function denizYeri(id) {
    if (istasyon[id]) return istasyon[id]; const l = liman(id), o = { gemi: [], hat: [] }; if (!l) return istasyon[id] = o; const [mx, mz] = merkez(id), a0 = Math.atan2(l[1] - mz, l[0] - mx), deniz = (x, z, r) => acik(x, z) && !karaMi(x, z) && [0, 1, 2, 3].every(k => !karaMi(x + Math.cos(k * PI / 2) * r, z + Math.sin(k * PI / 2) * r));
    for (let k = -9; k <= 9; k++) { const a = a0 + k * .2, x = l[0] + Math.cos(a) * 3.4, z = l[1] + Math.sin(a) * 3.4; if (deniz(x, z, .25)) o.hat.push([x, z, k]); }
    for (const r of [5, 6.4, 4.2]) for (const k of [0, -1, 1, -2, 2, -3, 3]) { if (o.gemi.length > 3) break; const a = a0 + k * .5, x = l[0] + Math.cos(a) * r, z = l[1] + Math.sin(a) * r; if (deniz(x, z, 1) && o.gemi.every(q => Math.hypot(q[0] - x, q[1] - z) > 2)) o.gemi.push([x, z]); }
    return istasyon[id] = o;
  }
  let iz = '', baskilar = [], bogazlar = [], siberL = [], hT = 0, oT = 0, sT = 0;
  /** Motorun durumu değiştiyse her şeyi yeniden dizer. `L`: kusatmaHarita, `Y`: bana yığınak yapanlar, `B`: benim yığınak yaptıklarım. */
  function yaz(s, BEN, L, Y, B) {
    const M = Object.values(s.siege?.moves ?? {}), kapali = Object.keys(BOGAZ).map(id => [id, straitStatus(s, id)]).filter(x => x[1] === 'closed' || x[1] === 'limited'), yeni = L.map(m => m.by + m.target + (m.aktif ? 1 : 0) + (m.abluka ? 1 : 0)).sort().join() + '|' + M.map(m => m.kind + m.by + m.target).sort().join() + '|' + kapali.join() + '|' + Y.join() + '|' + B.join();
    if (yeni === iz) return; iz = yeni; baskilar = [...Y.map(id => ({ id, bana: true })), ...B.map(id => ({ id, bana: false }))];
    const akis = [], cz = [], hedefler = new Map(), abluka = new Map(), gor = new Set(), renk = (by, to) => to === BEN ? '#ff5a4a' : by === BEN ? '#4fd0c4' : '#d9a441';
    for (const m of L) { if (!sekil[m.by] || !sekil[m.target]) continue; const benim = m.by === BEN, bana = m.target === BEN, k = m.by + '|' + m.target;
      if ((benim || bana) && !gor.has(k)) { gor.add(k); const aktif = L.some(q => q.by === m.by && q.target === m.target && q.aktif), [x0, z0] = merkez(m.by), [x1, z1] = merkez(m.target), d = Math.hypot(x1 - x0, z1 - z0); akis.push({ a: [x0, yer(x0, z0) + .3, z0], b: [x1, yer(x1, z1) + .3, z1], tepe: Math.min(12, d * .14), aktif, hex: renk(m.by, m.target), w: 1 }); if (!hedefler.has(m.target)) hedefler.set(m.target, { bana, L: new Set() }); }
      if (m.abluka && (!abluka.has(m.target) || benim || bana)) abluka.set(m.target, m.by); }
    for (const m of M) { const h = hedefler.get(m.target); if (h && (m.by === BEN || m.target === BEN)) h.L.add(m.kind); } for (const [t] of abluka) hedefler.get(t)?.L.add('blockade');
    E.akis(akis.sort((a, b) => b.aktif - a.aktif));
    samY.length = 0; for (const f of filo) { f.var = false; f.m.visible = false; } let n = 0;
    for (const [t, by] of [...abluka].sort((a, b) => (b[0] === BEN || b[1] === BEN) - (a[0] === BEN || a[1] === BEN)).slice(0, 5)) { const D = denizYeri(t), mk = by === BEN ? BEN : t === BEN ? 'DUSMAN' : 'X', r = renk(by, t); D.hat.forEach(([x, z, k], i) => { samY.push([x, z, 1]); const q = D.hat[i + 1]; if (q && q[2] === k + 1) cz.push([x, z, q[0], q[1], r]); }); for (const [x, z] of D.gemi) { const f = filo[n++]; if (!f) break; Object.assign(f, { var: true, x, z, faz: x * 3 + z, hava: false, r: .75 }); f.m.geometry = model('firkateyn', mk); } }
    for (const m of M) if (m.kind === 'airspace' && (m.by === BEN || m.target === BEN)) for (let i = 0; i < 2; i++) { const f = filo[n++]; if (!f) break; const [x, z] = merkez(m.target); Object.assign(f, { var: true, x, z, faz: i * PI, hava: true, r: 3 }); f.m.geometry = model('jet', m.by === BEN ? BEN : 'DUSMAN'); }
    siberL = M.filter(m => m.kind === 'cyber' && (m.by === BEN || m.target === BEN)).map(m => merkez(m.target));
    bogazlar = kapali.map(([id, d]) => { const [a, b] = BOGAZ[id].map(p => xy(...p)), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, r = d === 'closed' ? '#ff4b3a' : '#ffb13d', w = 1.5; cz.push([x - nx * w, z - nz * w, x + nx * w, z + nz * w, r]); cz.push([x - nx * w + nz * .45, z - nz * w - nx * .45, x + nx * w + nz * .45, z + nz * w - nx * .45, r]); for (let i = -3; i <= 3; i++) samY.push([x + nx * w * i / 3, z + nz * w * i / 3, 1.15]); return { x, z, r }; });
    cizgi(cz); let i = 0; for (const [id, h] of hedefler) { const q = etler[i]; if (!q) break; if (!h.L.size) continue; i++; [q.x, q.z] = merkez(id); q.id = id; const c = h.bana ? '#ff8a7d' : '#6fe0d5'; q.e.style.color = c; q.e.style.boxShadow = `0 0 0 1px ${c}66`; q.e.innerHTML = [...h.L].map(k => ik(SIMGE[k] ?? 'baski', 'kus-ik')).join(''); for (const s of q.e.children) { s.style.width = s.style.height = '15px'; } } for (; i < etler.length; i++) { etler[i].id = ''; etler[i].e.style.display = 'none'; etler[i].g = false; } olcek = 0;
  }
  let olcek = 0;
  /** Her kare: filo nöbette döner, yığınak okları dalga dalga gelir, kapalı boğaz yanıp söner. */
  function tik(dt, tt, d, BEN, hizi) {
    const k = olc(), yakin = d < 260; E.akisKalin(d * .0036); sam.visible = yakin && samY.length > 0;
    if (sam.visible && Math.abs(olcek - k) > k * .04) { olcek = k; sam.count = Math.min(SN, samY.length); samY.slice(0, SN).forEach(([x, z, s], i) => { sam.setMatrixAt(i, m4.compose(v1.set(x, Math.max(.02, karaMi(x, z) ? yer(x, z) : .02), z), q4.identity(), v2.setScalar(k * .34 * s))); }); sam.instanceMatrix.needsUpdate = true; }
    for (const f of filo) { if (!f.var) continue; const w = f.hava ? .7 : .22, a = tt * w + f.faz, r = f.hava ? f.r * k * .8 : f.r, x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r * .75; f.m.visible = yakin && gorur(x, z); if (!f.m.visible) continue; f.m.position.set(x, f.hava ? 1.6 + k * 1.2 : Math.sin(tt * 1.2 + f.faz) * .01, z); f.m.rotation.set(0, Math.atan2(-Math.cos(a) * .75, -Math.sin(a)), 0); if (f.hava) f.m.rotateX(-.45); f.m.scale.setScalar(k * (f.hava ? 1 : 1.05)); }
    if (!hizi) return;
    if ((oT -= dt) < 0) { oT = sakin ? 4 : 2.1; for (const b of baskilar) { const S = sinir(BEN, b.id), P = b.bana && !S.deniz ? S[BEN] : S[b.bana ? BEN : b.id]; if (!P?.length || d > 230) continue; const h = merkez(b.bana ? BEN : b.id), n = Math.min(5, P.length); for (let i = 0; i < n; i++) { const p = P[P.length * (i + .5) / n | 0], u = Math.hypot(h[0] - p[0], h[1] - p[1]) || 1, x = (h[0] - p[0]) / u, z = (h[1] - p[1]) / u; if (!gorur(p[0], p[1])) continue; for (let j = 0; j < 2; j++) E.koy(OK, p[0] - x * k * .7, yer(p[0], p[1]) + .12, p[1] - z * k * .7, x * k * .8, 0, z * k * .8, 1.6, ...(b.bana ? [1, .33, .24] : [.4, .72, 1]), .85, k * .85, k * 1.05, 0, 0, Math.atan2(-z, x), 0, j * .42 + i * .06); } } }
    if ((hT -= dt) < 0) { hT = 1.8; for (const b of bogazlar) if (d < 420 && gorur(b.x, b.z)) E.halka(b.x, .15, b.z, b.r, k * .5, Math.max(k * 2.4, d * .022), 1.4, .9); }
    if (siberL.length && !sakin && d < 170 && (sT -= dt) < 0) { sT = .16; const [x, z] = siberL[Math.random() * siberL.length | 0], a = Math.random() * 6.28, r = Math.random() * k * 1.6; E.koy(PARILTI, x + Math.cos(a) * r, yer(x, z) + .2, z + Math.sin(a) * r, 0, k * .7, 0, .5, .3, 1, .62, .9, k * .3, k * .12, 1); }
  }
  /** Simge şeritleri: kalabalık yerde alta kayar. `dolu` güç etiketlerinin yerleridir. */
  function etiketler(ekran, boyut, d, dolu) {
    for (const q of etler) { if (!q.id) continue; const [x, y, on] = ekran(q.x, yer(q.x, q.z), q.z), g = on && d > 34 && d < 330 && x > 20 && x < boyut[0] - 20 && y > 70 && y < boyut[1] - 60; if (g !== q.g) { q.g = g; q.e.style.display = g ? 'inline-flex' : 'none'; } if (!g) continue; let ky = y - 34; for (let n = 0; n < 4; n++) { const c = dolu.find(p => Math.abs(p[0] - x) < 58 && Math.abs(p[1] - ky) < 26); if (!c) break; ky = c[1] - 27; } dolu.push([x, ky]); q.e.style.transform = `translate(${x.toFixed(1)}px,${ky.toFixed(1)}px) translateX(-50%)`; }
  }
  return { yaz, tik, etiketler };
}
