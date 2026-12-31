// Strateji sistemlerinin haritadaki görünüşü: ortak harekât okları, kıskaç yayı, cephe hedefleri ve bölge nüfuzu katmanı.
// Motor bu işlevleri vermiyorsa (eski motor) hiçbir şey çizmez. Yalnız gösterir; sayılar ve engeller motordan gelir.
import * as T from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { OK, IZLI, DUMAN, PARILTI } from './efekt.js';
import { tx } from '../i18n';
const PI = Math.PI, TEAL = '#4fd0c4', MAVI = '#5b94ff', KIZIL = '#ff5a4a', SOLUK = '#cfc7b4', HEDEF_IK = { supply: 'tedarik', airbase: 'air', facility: 'uretim' }, HEDEF_MODEL = { supply: 'ikmal', airbase: 'havaUssu', facility: 'fabrika' }, HEDEF_YUVA = { airbase: 0, supply: 1, facility: 2 };

export function stratejiKur({ sahne, yer, E, model, boya, sakin, olc, gorur, etiket, ik, zaman, merkez, sekil, alanAl, derinPay, dokun }) {
  const hat = (kal, o, ek = {}) => { const m = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({ vertexColors: true, linewidth: kal, transparent: true, opacity: o, depthTest: false, ...ek })); m.renderOrder = 5; m.visible = false; m.frustumCulled = false; sahne.add(m); return m; };
  const yay = hat(5, .9), cekis = hat(3, .95, { dashed: true, dashSize: 1, gapSize: 1 }), zirveHat = hat(3.6, .95), k = new T.Color();
  const hatYaz = (o, L, kesik) => { o.visible = L.length > 0; if (!L.length) return; const P = [], C = []; for (const [x, z, X, Z, h] of L) { P.push(x, yer(x, z) + .14, z, X, yer(X, Z) + .14, Z); k.set(h); C.push(k.r, k.g, k.b, k.r, k.g, k.b); } o.geometry.dispose(); o.geometry = new LineSegmentsGeometry().setPositions(P).setColors(C); if (kesik) o.computeLineDistances(); };
  /** Küçük hap etiket havuzu; içerik yalnız değişince yazılır. */
  const hap = n => Array.from({ length: n }, () => { const e = etiket('strj', ''); e.style.cssText += ';display:none;align-items:center;gap:4px;padding:3px 8px;border-radius:9px;background:rgba(9,24,33,.9);font-size:14px;font-weight:600;line-height:1.15;text-shadow:none'; return { e, g: false, h: '', x: 0, z: 0, var: false }; });
  const hapYaz = (q, x, z, renk, html) => { q.var = true; q.x = x; q.z = z; const h = renk + html; if (q.h === h) return; q.h = h; q.e.innerHTML = html; q.e.style.color = renk; q.e.style.boxShadow = `0 0 0 1px ${renk}88`; for (const s of q.e.querySelectorAll('svg')) s.style.width = s.style.height = '15px'; };
  const hapKon = (q, ekran, boyut, dolu, gor, dy, en = 60) => { let g = q.var && gor; let x, y, on; if (g) { [x, y, on] = ekran(q.x, yer(q.x, q.z), q.z); const p = en > 70 ? 76 : 44; g = on && x > p && x < boyut[0] - p && y > 70 && y < boyut[1] - 60; } if (g !== q.g) { q.g = g; q.e.style.display = g ? 'inline-flex' : 'none'; } if (!g) return; const yon = dy < 0 ? -1 : 1; let ky = y + dy; for (let n = 0; n < 8; n++) { const c = dolu.find(p => Math.abs(p[0] - x) < en && Math.abs(p[1] - ky) < 28); if (!c) break; ky = c[1] + 29 * yon; } dolu.push([x, ky]); if (en > 70) dolu.push([x - 40, ky], [x + 40, ky]); q.e.style.transform = `translate(${x.toFixed(1)}px,${ky.toFixed(1)}px) translateX(-50%)`; };
  const planEt = hap(5), kisEt = hap(3), zirEt = hap(1), bolEt = hap(17);

  // ---------- Ortak harekât okları ve kıskaç ----------
  let planIz = '', kisIz = '', planlar = [], kiskaclar = [], oT = 0;
  function planYaz(P) {
    P = P.filter(p => sekil[p.hedef]); planlar = P; const iz = JSON.stringify(P.map(p => [p.by, p.hedef, p.benim, p.bana])); if (iz !== planIz) { planIz = iz; const L = []; for (const p of P) for (const [n, b] of p.by.entries()) if (sekil[b]) { const [x0, z0] = merkez(b), [x1, z1] = merkez(p.hedef), d = Math.hypot(x1 - x0, z1 - z0) || 1, on = Math.max(.6, 1 - 1.4 / d), yan = (n - (p.by.length - 1) / 2) * Math.min(3.2, d * .1), X = x0 + (x1 - x0) * on - (z1 - z0) / d * yan, Z = z0 + (z1 - z0) * on + (x1 - x0) / d * yan; L.push({ a: [x0, yer(x0, z0) + .3, z0], b: [X, yer(X, Z) + .3, Z], tepe: Math.min(9, d * .09) * (1 + n * .35), aktif: p.benim || p.bana, hex: p.bana ? KIZIL : p.benim ? MAVI : SOLUK, kat: p.benim || p.bana ? 1.6 : 1.2 }); } E.akis(L, 'plan'); }
    let i = 0; for (const p of P) { if (!(p.benim || p.bana) || i >= planEt.length) continue; hapYaz(planEt[i++], ...merkez(p.hedef), p.bana ? '#ff9d92' : '#9dc0ff', `${ik('savas', 'g-ik')}<b>${zaman(p.kalan)}</b>`); } for (; i < planEt.length; i++) planEt[i].var = false;
  }
  const aciFark = (a, b) => { let d = (b - a) % (2 * PI); if (d < 0) d += 2 * PI; return d; };
  function kiskacYaz(L) {
    L = L.filter(q => sekil[q.hedef] && q.by.length > 1).slice(0, 3); const iz = JSON.stringify(L); if (iz === kisIz) return; kisIz = iz; kiskaclar = []; const C = [];
    L.forEach((q, i) => { const [x, z] = merkez(q.hedef), A = q.by.filter(b => sekil[b]).map(b => { const [X, Z] = merkez(b); return Math.atan2(Z - z, X - x); }).sort((a, b) => a - b), uz = Math.min(...q.by.map(b => { const [X, Z] = merkez(b); return Math.hypot(X - x, Z - z); })), r = Math.min(9, Math.max(3.2, uz * .42)), renk = q.bana ? KIZIL : q.benim ? MAVI : SOLUK;
      // Yayın açık kalan yeri en geniş aralıktır: ötekiler hedefin çevresinde birleşir
      let bos = 0; A.forEach((a, j) => { if (aciFark(a, A[(j + 1) % A.length]) > aciFark(A[bos], A[(bos + 1) % A.length])) bos = j; }); const bas = A[(bos + 1) % A.length] - .22, boy = 2 * PI - aciFark(A[bos], A[(bos + 1) % A.length]) + .44, n = Math.max(10, boy * 14 | 0), nk = (j, R) => [x + Math.cos(bas + boy * j / n) * R, z + Math.sin(bas + boy * j / n) * R];
      for (const R of [r, r * 1.13]) for (let j = 0; j < n; j++) C.push([...nk(j, R), ...nk(j + 1, R), renk]); for (const j of [0, n]) C.push([...nk(j, r * .88), ...nk(j, r * 1.25), renk]);
      kiskaclar.push({ x, z, r, A, renk: q.bana ? [1, .35, .28] : [.4, .66, 1] }); hapYaz(kisEt[i], x, z, q.bana ? '#ff9d92' : '#9dc0ff', `${ik('kusatma', 'g-ik')}<span>${tx`Kıskaçta: gücü −%${q.kayip}`}</span>`); });
    for (let i = L.length; i < kisEt.length; i++) kisEt[i].var = false; hatYaz(yay, C);
  }

  // ---------- Cephe hedefleri ----------
  const HN = 8, halkaG = new T.RingGeometry(.86, 1, 40).rotateX(-PI / 2), halkaI = new T.RingGeometry(1.14, 1.24, 40).rotateX(-PI / 2), havuz = Array.from({ length: HN }, () => {
    const mat = new T.MeshBasicMaterial({ transparent: true, opacity: .9, depthTest: false }), h = new T.Mesh(halkaG, mat), i = new T.Mesh(halkaI, mat), m = new T.Mesh(model('ikmal', 'X'), boya); for (const o of [h, i, m]) { o.visible = false; o.frustumCulled = false; sahne.add(o); } h.renderOrder = i.renderOrder = 6; m.renderOrder = 7;
    const q = { mat, h, i, m, var: false, g: false, x: 0, z: 0, renk: '' }; const e = q.e = document.createElement('button'); e.type = 'button'; e.className = 'et hedef-nk'; e.style.cssText = 'display:none;pointer-events:auto;cursor:pointer;place-items:center;width:44px;height:44px;padding:0;border:0;background:none;color:#fff'; e.innerHTML = '<span style="display:grid;place-items:center;width:28px;height:28px;border-radius:50%"></span>'; document.getElementById('etiketler').append(e); q.ic = e.firstChild; e.addEventListener('click', o => { o.stopPropagation(); if (q.var) dokun(q.dus, q.tur, q.bende); }); return q; });
  let hedIz = '';
  /** `W`: benim savaşlarım; her hedefin yeri savaş boyunca aynıdır, yalnız eşik değişirse kayar. */
  function hedefYaz(W, fr, BEN) {
    const L = W.filter(w => w.benim && fr[w.k]).flatMap(w => (w.hedefler ?? []).map(h => ({ w, h, f: fr[w.k] }))).slice(0, HN), iz = L.map(({ w, h }) => w.k + h.tur + h.taraf + h.esik + h.durum + (h.tahkim ? 1 : 0)).join(); if (iz === hedIz) return; hedIz = iz;
    L.forEach(({ w, h, f }, n) => {
      const q = havuz[n], id = w.k + h.tur + h.taraf, H = f.hed ??= {}, c = H[id] ??= { esik: -1, durum: null }; if (c.esik !== h.esik) { const A = alanAl(f, h.taraf), y = A.yuva(HEDEF_YUVA[h.tur] ?? 1, 3, A.derinlik(derinPay(f, h.taraf, h.esik))); c.x = y.x; c.z = y.z; c.esik = h.esik; }
      const benim = h.alan === BEN, renk = h.durum === 'elde' ? (benim ? MAVI : KIZIL) : h.durum === 'secili' ? (benim ? TEAL : '#ff9a4a') : SOLUK; Object.assign(q, { var: true, x: c.x, z: c.z, tur: h.tur, dus: w.a === BEN ? w.b : w.a, bende: h.taraf === BEN, durum: h.durum, tahkim: !!h.tahkim, renk, y: yer(c.x, c.z) }); q.m.geometry = model(HEDEF_MODEL[h.tur] ?? 'ikmal', 'X'); q.mat.color.set(renk);
      q.ic.innerHTML = ik(HEDEF_IK[h.tur] ?? 'hedef', 'g-ik'); const s = q.ic.style, elde = h.durum === 'elde'; s.background = elde ? (benim ? '#3f7cf0' : '#d8382c') : 'rgba(9,24,33,.92)'; s.color = elde ? '#fff' : renk; s.boxShadow = `0 0 0 ${h.durum === 'acik' ? 1 : 2}px ${elde ? '#fff' : renk}`; q.e.setAttribute('aria-label', h.ad);
      if (c.durum && c.durum !== 'elde' && elde) kutla(c.x, c.z, benim ? '#8fb6ff' : '#ff8a7a', benim ? [.5, .75, 1] : [1, .45, .35]); c.durum = h.durum; });
    for (let n = L.length; n < HN; n++) havuz[n].var = false;
  }
  function kutla(x, z, hex, R) { const b = olc(), y = yer(x, z) + .1; for (let i = 0; i < 3; i++) E.halka(x, y, z, i === 1 ? '#ffcf4a' : hex, b * .4, b * (3.4 + i), 1.1, .95, i * .22); for (let i = 0; i < 22; i++) { const a = i * .286 * 2, v = b * (1.4 + (i % 4) * .5); E.koy(IZLI, x, y, z, Math.cos(a) * v, b * (3 + (i % 3)), Math.sin(a) * v, 1.1, ...(i % 2 ? R : [1, .82, .35]), 1, b * .07, b * .03, .9, b * 5, 0, .08); } E.koy(PARILTI, x, y, z, 0, 0, 0, .4, ...R, .8, b * 4, b * 1.5); }

  // ---------- Bölge nüfuzu katmanı ----------
  let bolgeler = [], uye = {}, bolIz = ''; const dis = {};
  /** Bölgenin dış sınırı: iki üyenin paylaştığı kenarlar çizilmez. */
  const cevre = b => { const an = b.ulkeler.join(); return dis[an] ??= (() => { const K = new Map(); for (const id of b.ulkeler) for (const r of sekil[id]?.g ?? []) for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, p = r[i] + ',' + r[i + 1], q = r[j] + ',' + r[j + 1], an2 = p < q ? p + '|' + q : q + '|' + p; if (Math.abs(r[i] - r[j]) > 5000) continue; if (K.has(an2)) K.set(an2, null); else K.set(an2, [r[i] / 100, r[i + 1] / 100, r[j] / 100, r[j + 1] / 100]); } return [...K.values()].filter(Boolean); })(); };
  /** Başkentlerin ortasına en yakın üye başkenti: etiket denize düşmez. */
  const orta = b => b.orta ??= (() => { const M = b.ulkeler.filter(id => sekil[id]).map(merkez); if (!M.length) return [0, 0]; const x = M.reduce((n, p) => n + p[0], 0) / M.length, z = M.reduce((n, p) => n + p[1], 0) / M.length; return M.reduce((e, p) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(e[0] - x, e[1] - z) ? p : e)); })();
  /** Katman verisini alır; boya değişecekse true döner. */
  function bolgeYaz(L, zirve, acik) {
    const iz = acik && L ? JSON.stringify(L.map(b => [b.id, b.lider, Math.round(b.pay * 20), b.cekisme, b.zirve])) : ''; if (acik && L && zirve) { const b = L.find(x => x.id === zirve.bolge); if (b) hapYaz(zirEt[0], ...orta(b), '#7ff0e4', `${ik('yildiz', 'g-ik')}<b>${zaman(zirve.kalan)}</b>`); } else zirEt[0].var = false;
    if (iz === bolIz) return false; bolIz = iz; bolgeler = acik && L ? L.map(b => ({ ...b })) : []; uye = {}; for (const b of bolgeler) for (const u of b.ulkeler) uye[u] = b; hatYaz(cekis, bolgeler.filter(b => b.cekisme).flatMap(b => cevre(b).map(c => [...c, '#ffd76a'])), true); hatYaz(zirveHat, bolgeler.filter(b => b.zirve).flatMap(b => cevre(b).map(c => [...c, TEAL])));
    bolEt.forEach((q, i) => { const b = bolgeler[i]; if (!b) { q.var = false; return; } hapYaz(q, ...orta(b), '#f4efe0', `<span>${b.ad}</span>${b.lider ? `<b style="opacity:.75">%${Math.round(b.pay * 100)}</b>` : ''}`); }); return true;
  }

  function tik(dt, tt, d, hizi) {
    for (const q of havuz) { const g = q.var && d < 330 && (d < 150 || q.durum !== 'acik') && gorur(q.x, q.z); q.gor = g; q.h.visible = g; q.i.visible = g && q.tahkim; q.m.visible = g && d < 150; if (!g) continue; const s = olc() * (q.durum === 'secili' ? 1.02 + (sakin ? 0 : Math.sin(tt * 3.4) * .06) : .92); q.h.position.set(q.x, q.y + .08, q.z); q.i.position.copy(q.h.position); q.h.scale.setScalar(s); q.i.scale.setScalar(s); q.mat.opacity = q.durum === 'acik' ? .55 : .95; q.m.position.set(q.x, q.y, q.z); q.m.scale.setScalar(olc() * 1.15); if (q.tur === 'facility' && hizi && !sakin && d < 90 && (q.t = (q.t ?? 0) - dt) < 0) { q.t = .4; const b = olc() * 1.15; E.koy(DUMAN, q.x - b * .22, q.y + b * .62, q.z, 0, b * .35, 0, 2, .75, .74, .72, .32, b * .12, b * .5, .4); } }
    if (yay.visible) { yay.material.opacity = sakin ? .85 : .68 + Math.sin(tt * 3) * .24; if (hizi && d < 260 && (oT -= dt) < 0) { oT = sakin ? 4 : 1.7; const b = olc(); for (const q of kiskaclar) if (gorur(q.x, q.z)) for (const a of q.A) { const c = Math.cos(a), s = Math.sin(a); E.koy(OK, q.x + c * q.r * 1.5, yer(q.x, q.z) + .14, q.z + s * q.r * 1.5, -c * q.r * .3, 0, -s * q.r * .3, 1.5, ...q.renk, .9, b * 1.2, b * 1.4, 0, 0, Math.atan2(s, -c)); } } }
    if (cekis.visible) { const u = d * .011; cekis.material.dashSize = u; cekis.material.gapSize = u * .8; } if (zirveHat.visible) { zirveHat.material.opacity = sakin ? .95 : .72 + Math.sin(tt * 2.6) * .23; const b = bolgeler.find(x => x.zirve); if (b && (zirEt[0].t = (zirEt[0].t ?? 0) - dt) < 0) { zirEt[0].t = 1.9; const [x, z] = orta(b); E.halka(x, yer(x, z) + .15, z, TEAL, d * .012, d * .075, 1.7, .95); } }
  }
  function etiketler(ekran, boyut, d, dolu) {
    for (const q of havuz) { let g = q.gor, x, y, on; if (g) { [x, y, on] = ekran(q.x, q.y, q.z); g = on && x > 16 && x < boyut[0] - 16 && y > 70 && y < boyut[1] - 60; } if (g !== q.g) { q.g = g; q.e.style.display = g ? 'grid' : 'none'; } if (g) { const uz = d > 150; let ky = y - (uz ? 15 : 22 + 700 / d); for (let n = 0; n < (uz ? 1 : 6); n++) { const c = dolu.find(p => Math.abs(p[0] - x) < (uz ? 24 : 44) && Math.abs(p[1] + 12 - ky) < 29); if (!c) break; ky = c[1] - 19; } dolu.push([x, ky - 12]); q.e.style.transform = `translate(${x.toFixed(1)}px,${ky.toFixed(1)}px) translate(-50%,-50%)${uz ? ' scale(.78)' : ''}`; } }
    for (const q of planEt) hapKon(q, ekran, boyut, dolu, d < 640, 16); for (const q of kisEt) hapKon(q, ekran, boyut, dolu, d < 340, 40, 100); hapKon(zirEt[0], ekran, boyut, dolu, true, -44); for (const q of bolEt) hapKon(q, ekran, boyut, dolu, d > 120, 10, 84);
  }
  return { planYaz, kiskacYaz, hedefYaz, bolgeYaz, tik, etiketler, bolge: id => uye[id] ?? null, planVar: (id, bana) => planlar.some(p => bana ? p.bana && p.by.includes(id) : p.benim && p.hedef === id) };
}
