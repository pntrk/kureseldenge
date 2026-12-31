// Haritadaki savaş gösterimi: namlu alevi, izli mermi, patlama, enkaz, cephe piyadesi, füze uçuşu ve önleme.
// Yalnız gösterir; sonucu motor hesaplar. Zamanlı işler tek kuyrukta bekler, benzetim durunca onlar da durur.
import * as T from 'three';
import { DUMAN, PARILTI, IZLI, YERLEKE, OK, ALEV, YERISIK } from './efekt.js';
const PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, rs = a => (Math.random() - .5) * 2 * a;
const BEN_IZ = [.45, .78, 1], DUS_IZ = [1, .42, .2], NOTR_IZ = [1, .8, .42], YUVA = 7;

export function carpismaKur({ sahne, yer, karaMi, E, model, boya, sakin, olc, pil, gorur, ses, sesYer, sesYon, sars }) {
  const { koy, halka } = E;
  // ---------- Zamanlı işler ----------
  const isler = Array.from({ length: 64 }, () => ({ t: -1, f: null, a: 0, b: 0, c: 0, d: 0 }));
  const sonra = (sn, f, a = 0, b = 0, c = 0, d = 0) => { const q = isler.find(x => x.t < 0); if (!q) return; q.t = sn; q.f = f; q.a = a; q.b = b; q.c = c; q.d = d; };
  // ---------- Patlama ----------
  /** Karada toprak ve alev, denizde su sütunu. `g` büyüklük: .5 mermi, 1 top, 2.3 füze. */
  function patla(x, z, g = 1, y = yer(x, z), gec = 0) {
    const k = olc() * .4 * g, n = pil() ? .55 : 1;
    if (!karaMi(x, z) && y < .3) { koy(PARILTI, x, .1, z, 0, 0, 0, .14, 1, .9, .7, .8, k * 3, k, 0, 0, 0, 0, gec); for (let i = 0; i < 5; i++) koy(DUMAN, x + rs(k * .25), .1, z + rs(k * .25), rs(k * .3), k * (2.6 + Math.random() * 1.6), rs(k * .3), .8 + Math.random() * .5, .86, .93, .95, .75, k * .5, k * 1.6, 1.2, k * 3.2, 0, 0, gec); halka(x, .08, z, '#d8f2f4', k * .3, k * 2.2, .9, .6, gec); return; }
    if (g >= .5) koy(YERLEKE, x, y + .04, z, 0, 0, 0, 4 + g * 4, .05, .04, .03, .5, k * 1.6, k * 2.4, 0, 0, 0, 0, gec);
    koy(YERISIK, x, y + .06, z, 0, 0, 0, .3 + g * .12, 1, .56, .2, .8, k * 7, k * 9, 0, 0, 0, 0, gec);
    for (let i = 0; i < 5 * n; i++) { const q = .15 + Math.random() * .13; koy(DUMAN, x + rs(k * .4), y + k * .3, z + rs(k * .4), rs(k * .5), k * (.7 + Math.random() * .9), rs(k * .5), 1.5 + Math.random() * 1.2 + g * .3, q, q * .94, q * .86, .72, k * .8, k * 3, 1.3, 0, 0, i < 3 ? .8 : 0, gec + .05); }
    for (let i = 0; i < 5 * n; i++) { const a = Math.random() * 6.28, v = k * (2.2 + Math.random()); koy(DUMAN, x, y + .05, z, Math.cos(a) * v, k * .25, Math.sin(a) * v, .7 + Math.random() * .4, .52, .44, .33, .5, k * .6, k * 1.7, 3, 0, 0, 0, gec); }
    for (let i = 0; i < 7 * n; i++) { const a = Math.random() * 6.28, v = k * (2 + Math.random() * 3.5); koy(IZLI, x, y + k * .2, z, Math.cos(a) * v, k * (2 + Math.random() * 4), Math.sin(a) * v, .35 + Math.random() * .4, 1, .6, .2, .9, k * .09, k * .04, 1, k * 9, 0, .05, gec); }
    koy(PARILTI, x, y + k * .3, z, 0, 0, 0, .12 + g * .04, 1, .84, .5, .85, k * 4.6, k * 2.2, 0, 0, 0, 0, gec);
    for (let i = 0; i < 6 * n; i++) koy(ALEV, x + rs(k * .35), y + k * .2, z + rs(k * .35), rs(k * 1.5), k * (.8 + Math.random() * 1.5), rs(k * 1.5), .32 + Math.random() * .32, 1, .46, .12, .95, k * .8, k * 2, 2.2, 0, 0, 0, gec);
    if (g >= .9) halka(x, y + .1, z, g >= 1.8 ? '#ffb070' : '#ffe0a8', k * .4, k * (g >= 1.8 ? 5 : 2.6), g >= 1.8 ? .85 : .5, g >= 1.8 ? 1 : .6, gec);
  }
  const namlu = (x, y, z, yon, k, gec = 0) => { const c = Math.cos(yon), s = -Math.sin(yon); koy(PARILTI, x, y, z, 0, 0, 0, .09, 1, .8, .42, 1, k * 1.5, k * .6, 0, 0, 0, 0, gec); koy(ALEV, x, y, z, c * k * 3, 0, s * k * 3, .13, 1, .6, .2, 1, k * .3, k * .75, 4, 0, 0, 0, gec); for (let i = 0; i < 2; i++) koy(DUMAN, x, y, z, c * k * (1 + i), k * .15, s * k * (1 + i), .8, .72, .7, .66, .4, k * .3, k * 1.1, 3, 0, 0, 0, gec); koy(YERISIK, x + c * k * .3, y - k * .25, z + s * k * .3, 0, 0, 0, .12, 1, .62, .25, .6, k * 3, k * 3, 0, 0, 0, 0, gec); };
  const izli = (ax, ay, az, bx, by, bz, om, R, w, gec = 0, boy = .045) => koy(IZLI, ax, ay, az, (bx - ax) / om, (by - ay) / om, (bz - az) / om, om, R[0], R[1], R[2], 1, w, w, 0, 0, 0, boy, gec);
  /** Topun ağır atışı: geri tepme, alev, izli mermi, varınca patlama. */
  function topAt(b, x, z, R, guc = .62) {
    const k = olc() * b.boy, c = Math.cos(b.yon), s = -Math.sin(b.yon), nx = b.x + c * k * .72, nz = b.z + s * k * .72, ny = b.y + k * .32, u = Math.hypot(x - nx, z - nz), om = clamp(u * .035, .12, .4), y = yer(x, z);
    b.tep = 1; namlu(nx, ny, nz, b.yon, k * .8); if (b.tip === 'tank') for (let i = 0; i < 2; i++) koy(DUMAN, b.x + rs(k * .3), b.y + .04, b.z + rs(k * .3), rs(k * .5), k * .1, rs(k * .5), .9, .6, .52, .4, .32, k * .3, k * .9, 2.4);
    izli(nx, ny, nz, x, y + .1, z, om, R, olc() * .075); sonra(om, patlaIs, x, z, guc);
  }
  const patlaIs = (x, z, g) => patla(x, z, g);
  /** Roketatar: kısa aralıklı, yüksek yaylı küçük roketler. */
  function roketAt(b, x, z) {
    const k = olc() * b.boy, n = pil() ? 2 : 4; b.tep = .6;
    for (let i = 0; i < n; i++) { const ax = b.x + rs(k * .1), az = b.z + rs(k * .1), ay = b.y + k * .45, X = x + rs(olc() * .9), Z = z + rs(olc() * .9), om = 1.05, gec = i * .17; E.iz(ax, ay, az, X, yer(X, Z) + .1, Z, om, clamp(Math.hypot(X - ax, Z - az) * .32, 1.2, 6), 1, false, '#ffc27a', olc() * .085, gec, 1.1); namlu(ax, ay, az, b.yon, k * .6, gec); sonra(gec + om, patlaIs, X, Z, .7); }
  }
  const seri = (ax, az, bx, bz, R, n = 5) => { const k = olc(), ay = yer(ax, az) + k * .1, by = yer(bx, bz) + k * .08, u = Math.hypot(bx - ax, bz - az), om = clamp(u * .05, .1, .32); for (let i = 0; i < n; i++) { const X = bx + rs(k * .25), Z = bz + rs(k * .25); izli(ax, ay, az, X, by, Z, om, R, k * .034, i * .07, .05); koy(PARILTI, ax, ay, az, 0, 0, 0, .06, 1, .8, .45, .9, k * .32, k * .2, 0, 0, 0, 0, i * .07); if (i % 2 === 0) koy(DUMAN, X, by, Z, 0, k * .4, 0, .5, .62, .54, .42, .4, k * .1, k * .4, 2, 0, 0, 0, i * .07 + om); } };
  // ---------- Enkaz: yıkılan birlik bir süre yanar ----------
  const enkazM = new T.MeshStandardMaterial({ color: '#26221e', roughness: 1, flatShading: true }), enkazlar = Array.from({ length: 6 }, () => ({ m: null, t: 0, d: 0 })); let eI = 0;
  function yikil(b, yan = false) {
    if (!gorur(b.x, b.z) || (b.tip !== 'jet' && !karaMi(b.x, b.z))) return; const k = olc() * b.boy, bx = b.x + (yan ? Math.cos(b.yon) * k * .55 + Math.sin(b.yon) * k * .9 : 0), bz = b.z + (yan ? -Math.sin(b.yon) * k * .55 + Math.cos(b.yon) * k * .9 : 0); const q = enkazlar[eI]; eI = (eI + 1) % enkazlar.length; patla(bx, bz, 1.15, b.y); sonra(.22, patlaIs, bx + rs(.3), bz + rs(.3), .8); if (b.tip === 'jet') return;
    if (!q.m) { q.m = new T.Mesh(b.m.geometry, enkazM); q.m.renderOrder = 7; q.m.frustumCulled = false; sahne.add(q.m); } q.m.geometry = b.m.geometry; q.m.visible = true; q.m.position.set(bx, yer(bx, bz) + b.y - yer(b.x, b.z) - .03, bz); q.m.quaternion.copy(b.m.quaternion); q.m.rotateZ(rs(.12)); q.m.rotateX(rs(.16)); q.m.scale.setScalar(olc() * b.boy * .96); q.t = 12; q.d = 0;
  }
  // ---------- Yangın ve duman sütunu ----------
  const yanginlar = Array.from({ length: 10 }, () => ({ x: 0, y: 0, z: 0, t: 0, d: 0, g: 1 })); let yI = 0;
  const yak = (x, z, sn, g = 1) => { const q = yanginlar[yI]; yI = (yI + 1) % yanginlar.length; q.x = x; q.z = z; q.y = yer(x, z); q.t = sn; q.d = 0; q.g = g; };
  const sutun = (x, y, z, g, alev) => { const k = olc() * g, q = .12 + Math.random() * .1; koy(DUMAN, x + rs(k * .12), y + .1, z + rs(k * .12), k * .12, k * (.75 + Math.random() * .4), 0, 2.6 + Math.random(), q, q * .97, q * .94, .58, k * .28, k * 1.35, .35, 0, 0, alev ? .9 : 0); if (alev) koy(ALEV, x + rs(k * .1), y + .05, z + rs(k * .1), 0, k * .7, 0, .45, 1, .45, .12, .8, k * .35, k * .2, 1); };
  // ---------- Cephe piyadesi ----------
  const AN = 84, asker = new T.InstancedMesh(model('asker', 'X'), boya, AN); asker.count = 0; asker.frustumCulled = false; asker.renderOrder = 8; asker.instanceMatrix.setUsage(T.DynamicDrawUsage); { const c = new T.Color('#fff'); for (let i = 0; i < AN; i++) asker.setColorAt(i, c); } sahne.add(asker);
  const m4 = new T.Matrix4(), q4 = new T.Quaternion(), v1 = new T.Vector3(), v2 = new T.Vector3(), YU = new T.Vector3(0, 1, 0), renkA = new Map(), taraf = id => renkA.get(id) ?? (renkA.set(id, new T.Color(id)), renkA.get(id));
  let aN = 0;
  function piyade(f, tt, R0, R1) {
    const k = olc(); for (let i = 0; i < YUVA; i++) { const y = f.yv[i]; if (!y) continue; for (let t = -1; t < 2; t += 2) for (let j = 0; j < 3; j++) { if (aN >= AN) return; const h = i * 12.7 + j * 5.3 + t * 2.1, dalga = Math.sin(tt * .5 + h) * .5 + .5, on = (.34 + j * .13 + (1 - dalga) * .26) * k * t, yan = (Math.sin(h * 3.1) * .55 + (j - 1) * .42) * k, x = y.x + y.yx * on - y.yz * yan, z = y.z + y.yz * on + y.yx * yan; if (!karaMi(x, z)) continue;
      const kos = Math.abs(Math.cos(tt * .5 + h)) > .5; q4.setFromAxisAngle(YU, Math.atan2(y.yz * t, -y.yx * t) + Math.sin(tt + h) * .15); v1.set(x, yer(x, z) + .02 + (kos ? Math.abs(Math.sin(tt * 7 + h)) * k * .035 : 0), z); v2.setScalar(k * .27); asker.setMatrixAt(aN, m4.compose(v1, q4, v2)); asker.setColorAt(aN++, taraf(t > 0 ? R0 : R1)); } }
  }
  // ---------- Füzeler ----------
  const FN = 14, govde = new T.InstancedMesh(model('roket', 'X'), boya, FN); govde.count = 0; govde.frustumCulled = false; govde.renderOrder = 10; govde.instanceMatrix.setUsage(T.DynamicDrawUsage); sahne.add(govde);
  const ucan = Array.from({ length: FN }, () => ({ var: false })), X1 = new T.Vector3(1, 0, 0);
  /** tur: 0 dünyadan, 1 benim, 2 bana. `dusecek` füze yolun %78'inde önlenir. */
  function fuze(ax, az, bx, bz, om, tepe, tur, dusecek, gec, g = 2.3) {
    const q = ucan.find(x => !x.var); if (!q) return; const k = olc(), ay = yer(ax, az) + .25, by = yer(bx, bz) + .1, son = dusecek ? .78 : 1; Object.assign(q, { var: true, ax, ay, az, bx, by, bz, om, tepe, tur, dusecek, t: -gec / om, son, g });
    E.iz(ax, ay, az, bx, by, bz, om, tepe, son, tur === 2, tur === 2 ? '#ff6a4a' : tur === 1 ? '#7fc4ff' : '#ffc27a', k * .3, gec); sonra(gec, firlat, ax, az);
    if (dusecek) { const s = son, X = lerp(ax, bx, s), Z = lerp(az, bz, s), Y = lerp(ay, by, s) + 4 * s * (1 - s) * tepe, sure = Math.min(.75, om * .4), bas = gec + om * s - sure, sx = bx + rs(k * .8), sz = bz + rs(k * .8); E.iz(sx, yer(sx, sz) + .1, sz, X, Y, Z, sure, Math.min(2, tepe * .12), 1, false, '#59eaff', k * .14, bas, 1.6); namlu(sx, yer(sx, sz) + k * .2, sz, 0, k * .9, bas); }
  }
  function firlat(x, z) { const y = yer(x, z), k = olc(); koy(YERISIK, x, y + .08, z, 0, 0, 0, .9, 1, .62, .26, 1, k * 5, k * 7, 0); koy(PARILTI, x, y + k * .3, z, 0, k * 2, 0, .45, 1, .85, .55, 1, k * 2.6, k * 1.2, 0); for (let i = 0; i < 9; i++) { const a = i * .7 + rs(.3), v = k * (1.4 + Math.random() * .8); koy(DUMAN, x, y + .08, z, Math.cos(a) * v, k * .2, Math.sin(a) * v, 1.8 + Math.random(), .82, .8, .77, .62, k * .4, k * 1.9, 2.2, 0, 0, i < 4 ? .5 : 0); } for (let i = 0; i < 4; i++) koy(ALEV, x + rs(k * .1), y + k * .2, z + rs(k * .1), 0, k * (1 + i * .8), 0, .4, 1, .55, .18, 1, k * .5, k * .9, 1.5); }
  function vur(q) { const k = olc(); patla(q.bx, q.bz, q.g); for (let i = 0; i < 6; i++) { const a = i * 1.05, r = k * .5; koy(DUMAN, q.bx + Math.cos(a) * r, q.by + k * .4, q.bz + Math.sin(a) * r, Math.cos(a) * k * .5, k * (1.4 + Math.random()), Math.sin(a) * k * .5, 3 + Math.random() * 1.4, .2, .18, .16, .7, k * .9, k * 2.8, .9, 0, 0, .9); } yak(q.bx, q.bz, 7, 1.15); if (q.tur) { ses.cal('patlama', { tr: q.tur === 2 ? 'patlamaBen' : 'patlama', p: sesYon(q.bx, q.bz) }); if (gorur(q.bx, q.bz)) sars(q.tur === 2 ? 1 : .7); } else sesYer('patlamaUzak', q.bx, q.bz, .8); }
  function onle(q, x, y, z) { const k = olc(); if (q.tur) ses.cal('onleme', { p: sesYon(x, z) }); koy(PARILTI, x, y, z, 0, 0, 0, .3, .6, .95, 1, 1, k * 4.5, k * 1.4, 0); halka(x, y, z, '#7ff2ff', k * .3, k * 2.6, .6, 1); for (let i = 0; i < 6; i++) koy(ALEV, x, y, z, rs(k * 1.6), rs(k * 1.2), rs(k * 1.6), .4 + Math.random() * .25, 1, .55, .2, 1, k * .45, k * 1.25, 2); for (let i = 0; i < 4; i++) koy(DUMAN, x + rs(k * .2), y, z + rs(k * .2), rs(k * .6), rs(k * .3), rs(k * .6), 1.7 + Math.random(), .34, .33, .33, .6, k * .5, k * 1.9, 1.6, 0, 0, i < 2 ? .7 : 0); for (let i = 0; i < 9; i++) koy(IZLI, x, y, z, rs(k * 3), rs(k * 1.5) + k, rs(k * 3), .7 + Math.random() * .5, 1, .72, .35, .9, k * .06, k * .03, .8, k * 4, 0, .07); }
  // ---------- Cephe yönetimi ----------
  /** Cephenin yedi noktası sırayla tazelenir; çizgi yürürken savaşanlar da onunla yürür. */
  function yuvalar(f, A, dt) { f.yv ??= []; const n = f.yv.length < YUVA ? YUVA : 1; for (let q = 0; q < n; q++) { const i = f.yvI = ((f.yvI ?? -1) + 1) % YUVA, y = A.yuva(i, YUVA, A.der()), e = f.yv[i]; if (!e || Math.hypot(e.hx - y.x, e.hz - y.z) > 12) f.yv[i] = { x: y.x, z: y.z, hx: y.x, hz: y.z, yx: y.yx, yz: y.yz }; else { e.hx = y.x; e.hz = y.z; e.yx = y.yx; e.yz = y.yz; } } const s = Math.min(1, dt * 2.5); for (const e of f.yv) { e.x += (e.hx - e.x) * s; e.z += (e.hz - e.z) * s; } }
  /** Emir sonucu: üstün gelenin yönünde ok dalgası ve kısa süren yoğun çatışma. */
  function hamle(f, yon, R) { f.kizgin = 6; if (!f.yv || !yon) return; const k = olc(); for (let d = 0; d < 3; d++) for (const y of f.yv) koy(OK, y.x - y.yx * yon * k * .8, yer(y.x, y.z) + .12, y.z - y.yz * yon * k * .8, y.yx * yon * k * 1.25, 0, y.yz * yon * k * 1.25, 1.5, R[0], R[1], R[2], .95, k * 1.05, k * 1.25, 0, 0, Math.atan2(-y.yz * yon, y.yx * yon), 0, d * .75); }
  /**
   * Görünen cephelerde çatışma. `L` cephedeki birlikler, `d` kamera uzaklığı.
   * Kaybeden taraf çizginin önünde (yuva yönünde), kazanan gerisinde durur.
   */
  function savas(dt, tt, C, L, d, BEN) {
    aN = 0; for (const f of C) {
      const w = f.w, kay = w.kontrol >= 0 ? w.b : w.a, kaz = kay === w.a ? w.b : w.a; yuvalar(f, f.alan[kay], dt); const izR = id => id === BEN ? BEN_IZ : w.ben ? DUS_IZ : NOTR_IZ, deniz = w.deniz && Math.abs(w.kontrol) < 4; f.kizgin = Math.max(0, (f.kizgin ?? 0) - dt); const siddet = (w.ben ? 1 : .5) * (f.kizgin > 0 ? 2.1 : 1) * (pil() ? .55 : 1) * (sakin ? .5 : 1) / Math.min(2, C.length);
      if (!deniz && d < 95 && !sakin) piyade(f, tt, kay === BEN ? '#7aa7ff' : w.ben ? '#ff7a66' : '#d8c08a', kaz === BEN ? '#7aa7ff' : w.ben ? '#ff7a66' : '#c9b9a0');
      const P = f.yv, rast = () => P[Math.random() * P.length | 0], k = olc();
      if (!deniz && (f.sT = (f.sT ?? 0) - dt * siddet) < 0 && d < 170) { f.sT = .16 + Math.random() * .3; const y = rast(), t = Math.random() < .5 ? 1 : -1, h = rs(.8) * k, r = .4 * k, ax = y.x + y.yx * t * r - y.yz * h, az = y.z + y.yz * t * r + y.yx * h, bx = y.x - y.yx * t * r * (1.3 + Math.random()) - y.yz * (h + rs(.5) * k), bz = y.z - y.yz * t * r * (1.3 + Math.random()) + y.yx * (h + rs(.5) * k); if (karaMi(ax, az)) seri(ax, az, bx, bz, izR(t > 0 ? kay : kaz), 3 + Math.random() * 4 | 0); }
      if ((f.tT = (f.tT ?? .3) - dt * siddet) < 0) { f.tT = .5 + Math.random() * .7; let b = null, n = 0; for (const q of L) if (q.tip !== 'jet' && (f.b.includes(q) || (w.ben && q.ordu)) && Math.random() * ++n < 1) b = q; const y = rast();
        if (b && b.ulke !== undefined) { const t = b.ulke === kay ? -1 : 1, u = Math.hypot(b.x - y.x, b.z - y.z); if (u < k * 9) { const X = y.x + y.yx * t * k * (.5 + Math.random() * .7) + rs(k * .5), Z = y.z + y.yz * t * k * (.5 + Math.random() * .7) + rs(k * .5); b.nisan = Math.atan2(-(Z - b.z), X - b.x); b.nisanT = 1.2; if (b.tip === 'firlatici') { roketAt(b, X, Z); sesYer('roket', b.x, b.z, w.ben ? 1 : .55); } else { topAt(b, X, Z, izR(b.ulke)); sesYer('top', b.x, b.z, w.ben ? 1 : .55); } } }
        else patla(y.x + rs(k * .8), y.z + rs(k * .8), .6); if (!deniz && Math.random() < .5) { const q = rast(); patla(q.x + rs(k * .9), q.z + rs(k * .9), .45 + Math.random() * .35); } }
      if ((f.hT = (f.hT ?? 4) - dt * siddet) < 0) { f.hT = 5 + Math.random() * 5; const j = L.find(q => q.tip === 'jet' && (f.b.includes(q) || (w.ben && q.ordu)) && Math.hypot(q.x - P[3].x, q.z - P[3].z) < k * 12); if (j && !deniz) { const y = rast(), t = j.ulke === kay ? -1 : 1, cx = y.x + y.yx * t * k * 1.1, cz = y.z + y.yz * t * k * 1.1; for (let i = 0; i < 4; i++) { const X = cx - y.yz * (i - 1.5) * k * .75, Z = cz + y.yx * (i - 1.5) * k * .75; if (i < 2) E.iz(j.x, j.y, j.z, X, yer(X, Z), Z, .55, 0, 1, false, '#ffd9a0', k * .06, i * .16, .7); sonra(.55 + i * .16, patlaIs, X, Z, .95); } } }
      // Yerinde yanan üç nokta: savaşın yeri uzaktan da belli olsun
      if (!deniz && !(sakin && d > 120)) { if ((f.dT = (f.dT ?? 0) - dt) < 0) { f.dT = pil() ? .3 : .15; const i = [1, 3, 5][Math.random() * 3 | 0], y = P[i], s = Math.sin(i * 9.1) * k * .7; if (karaMi(y.x - y.yz * s, y.z + y.yx * s)) sutun(y.x - y.yz * s, yer(y.x, y.z), y.z + y.yx * s, d > 120 ? .85 : .62, Math.random() < .6); } }
    }
    if (asker.count !== aN || aN) { asker.count = aN; asker.visible = aN > 0; asker.instanceMatrix.needsUpdate = true; asker.instanceColor.needsUpdate = true; }
  }
  const savasYok = () => { if (asker.visible) { asker.count = 0; asker.visible = false; } };
  function tik(dt) {
    for (const q of isler) if (q.t >= 0 && (q.t -= dt) < 0) { q.t = -1; q.f(q.a, q.b, q.c, q.d); }
    for (const q of enkazlar) { if (!q.m?.visible) continue; q.t -= dt; if (q.t < 2) q.m.position.y -= dt * .25 * q.m.scale.x; if (q.t < 0) { q.m.visible = false; continue; } if (q.t > 2 && (q.d -= dt) < 0) { q.d = .2; if (gorur(q.m.position.x, q.m.position.z)) sutun(q.m.position.x, q.m.position.y + .1, q.m.position.z, .55, q.t > 5); } }
    for (const q of yanginlar) { if (q.t <= 0) continue; q.t -= dt; if ((q.d -= dt) < 0) { q.d = .13; if (gorur(q.x, q.z)) sutun(q.x + rs(olc() * .3), q.y, q.z + rs(olc() * .3), q.g * Math.min(1, .5 + q.t * .15), q.t > 2.5); } }
    let n = 0; for (const q of ucan) { if (!q.var) continue; q.t += dt / q.om; if (q.t < 0) continue; const f = Math.min(q.t, q.son), x = lerp(q.ax, q.bx, f), z = lerp(q.az, q.bz, f), y = lerp(q.ay, q.by, f) + 4 * f * (1 - f) * q.tepe;
      if (q.t >= q.son) { q.var = false; if (q.dusecek) onle(q, x, y, z); else vur(q); continue; }
      v1.set(q.bx - q.ax, q.by - q.ay + 4 * (1 - 2 * f) * q.tepe, q.bz - q.az).normalize(); q4.setFromUnitVectors(X1, v1); v2.setScalar(olc() * 1.15); govde.setMatrixAt(n++, m4.compose(v2.set(x, y, z), q4, v1.setScalar(olc() * 1.15))); koy(PARILTI, x, y, z, 0, 0, 0, .06, 1, .7, .35, .9, olc() * 1.1, olc() * .7, 0); }
    if (govde.count || n) { govde.count = n; govde.visible = n > 0; govde.instanceMatrix.needsUpdate = true; }
  }
  /** Yürüyen birliğin arkasında toz, geminin arkasında köpük. */
  function izBirak(b, dt) {
    if (!(b.v > .15) || b.tip === 'jet' || (b.tozT = (b.tozT ?? 0) - dt) > 0) return; const k = olc() * b.boy, deniz = b.tip === 'firkateyn' || b.tip === 'yuk'; b.tozT = (deniz ? .16 : .09) * (pil() ? 2 : 1); const c = Math.cos(b.yon), s = -Math.sin(b.yon), x = b.x - c * k * .5, z = b.z - s * k * .5;
    if (deniz) koy(DUMAN, x + rs(k * .05), .05, z + rs(k * .05), -c * k * .1, .001, -s * k * .1, 1.5, .9, .97, .98, .34 * b.v, k * .14, k * .5, 1);
    else for (let i = -1; i < 2; i += 2) koy(DUMAN, x - s * k * .22 * i, b.y + .04, z + c * k * .22 * i, -c * k * .35 + rs(k * .12), k * .16, -s * k * .35 + rs(k * .12), 1 + Math.random() * .5, .7, .6, .45, .42 * b.v, k * .16, k * .75, 1.6);
  }
  return { savasYok, patla, fuze, savas, tik, hamle, yikil, yak, izBirak, sonra };
}
