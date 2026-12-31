// Ses ölçümü. Tarayıcıda çalışır, hoparlör gerekmez: her efekti ve her müzik hâlini çevrimdışı çalıp sayıya döker.
// Kullanım: src/harita/ses*.js ile bu dosyayı dist/olc/ içine kopyala, sayfayı aç, konsolda:
//   const O = await import('/olc/olc.js'); await O.efektler(); await O.muzik('savas', .7, 40); await O.karisim(); O.beste()
import { EFEKT, MUZIK_CALGI, pisir, yukseklik } from './sesCalgi.js';
import { besteci, muzikKur } from './sesMuzik.js';
import { masaKur } from './ses.js';

const y1 = x => Math.round(x * 10) / 10, dB = x => 20 * Math.log10(x + 1e-9);
/** 2^k'lık hızlı dönüşüm; güç tayfı döner. */
function tayf(d, bas, n) {
  const R = new Float64Array(n), I = new Float64Array(n); for (let i = 0; i < n; i++) R[i] = (d[bas + i] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [R[i], R[j]] = [R[j], R[i]]; } }
  for (let L = 2; L <= n; L <<= 1) { const a = -2 * Math.PI / L; for (let k = 0; k < L / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += L) { const j = i + L / 2, x = R[j] * c - I[j] * s, y = R[j] * s + I[j] * c; R[j] = R[i] - x; I[j] = I[i] - y; R[i] += x; I[i] += y; } } }
  return Float64Array.from({ length: n / 2 }, (_, i) => R[i] ** 2 + I[i] ** 2);
}
/** Tepe, yükseklik, uç sıçraması, kayma, süre, tayf payları (yüzde) ve telefon hoparlöründeki kayıp. */
export function olc(K, hz) {
  const n = K[0].length, { db, tepe } = yukseklik(K, hz), d = K.length > 1 ? K[0].map((x, i) => (x + K[1][i]) / 2) : K[0]; let kare = 0, top = 0, bitis = 0, sic = 0, kirp = 0;
  for (const k of K) for (let i = 0; i < n; i++) { const a = Math.abs(k[i]); if (a >= 0.99) kirp++; if (a > 0.003) bitis = Math.max(bitis, i); } for (const x of d) { kare += x * x; top += x; }
  for (const k of K) { sic = Math.max(sic, Math.abs(k[0]), Math.abs(k[n - 1])); }
  const N = 4096, G = new Float64Array(N / 2); for (let i = 0; i + N <= n + N / 2; i += N) tayf(d, i, N).forEach((x, j) => { G[j] += x; });
  let t = 0, m = 0; const P = [0, 0, 0, 0]; G.forEach((x, j) => { const f = j * hz / N; t += x; m += x * f; P[f < 150 ? 0 : f < 350 ? 1 : f < 2500 ? 2 : 3] += x; });
  return { tepe: y1(dB(tepe)), db: y1(db), rms: y1(10 * Math.log10(kare / n + 1e-12)), uc: +sic.toFixed(5), kayma: +(top / n).toFixed(5), kirp, sure: +(bitis / hz).toFixed(2), agirlik: Math.round(m / t), pay: P.map(x => Math.round(x / t * 100)), telefon: y1(10 * Math.log10((P[2] + P[3]) / t + 1e-9)) };
}
const kanal = b => Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
export async function efektler(L = Object.keys(EFEKT)) {
  const S = {}; for (const ad of L) { const T = EFEKT[ad], n = T.db2?.length ?? T.cesit ?? 1; for (let k = 0; k < n; k++) { const t0 = performance.now(), b = await pisir(T, k); S[ad + (n > 1 ? ':' + k : '')] = { ...olc(kanal(b), b.sampleRate), ms: Math.round(performance.now() - t0), kb: Math.round(b.length * b.numberOfChannels / 256) }; } } return S;
}
export async function calgilarOlc() { const S = {}; for (const ad in MUZIK_CALGI) { const T = MUZIK_CALGI[ad]; for (const m of T.kok) { const b = await pisir({ ...T, ciz: (A, t) => T.ciz(A, t, m) }), d = kanal(b), r = olc(d, b.sampleRate); if (b.dongu) { const [x, z] = b.dongu.map(q => Math.round(q * b.sampleRate)); r.dikis = +Math.abs(d[0][Math.min(z, b.length) - 1] - d[0][x]).toFixed(4); } S[`${ad}:${m}`] = r; } } return S; }
/** Gerçek karışım masasından geçen müzik. gecis: [[sn, hal, gerilim]…]; efekt: [[sn, ad, k]…] */
export async function muzik(hal, g = 0.5, sn = 40, { gecis = [], efekt = [], tohum = 7, ham = false } = {}) {
  const hz = 44100, c = new OfflineAudioContext(2, sn * hz, hz), M = masaKur(c), Z = muzikKur(c, M.mz, { tohum, enCok: 44 }); M.ef.gain.value = 0.8; M.mz.gain.value = 0.54;
  for (const h of new Set([hal, ...gecis.map(x => x[1])])) await Z.isit(h);
  const H = []; for (const [t, ad, k = 0] of efekt) H.push([t, ad, await pisir(EFEKT[ad], k)]);
  if (hal) Z.hal(hal, g); let enSes = 0; const D = [];
  Z.tik(); for (let t = 0.2; t < sn - 0.1; t += 0.2) c.suspend(t).then(() => { for (const x of gecis) if (!x.ok && x[0] <= t) { x.ok = 1; Z.hal(x[1], x[2]); } for (const x of H) if (!x.ok && x[0] <= t) { x.ok = 1; const s = c.createBufferSource(); s.buffer = x[2]; s.connect(M.ef); s.start(); const k = EFEKT[x[1]].kis; if (k) M.kis(...k); } Z.tik(); const q = Z.durum(); enSes = Math.max(enSes, q.ses); D.push(q.atlanan); c.resume(); });
  const b = await c.startRendering(), K = kanal(b), w = Math.round(hz * 0.4), Z4 = []; for (let i = 0; i + w <= b.length; i += w) { let e = 0; for (const k of K) for (let j = i; j < i + w; j++) e += k[j] * k[j]; Z4.push(y1(10 * Math.log10(e / w / 2 + 1e-12))); }
  let adim = 0; for (const k of K) for (let i = 1; i < b.length; i++) adim = Math.max(adim, Math.abs(k[i] - k[i - 1]));
  const r = { ...olc(K, hz), adim: +adim.toFixed(3), enSes, atlanan: D.at(-1), dalga: Z4 }; if (ham) r.K = K; return r;
}
/** En kötü durum: savaş müziği, siren, savaş ilanı ve iki patlama üst üste. */
export const karisim = () => muzik('hesap', 1, 14, { efekt: [[3, 'siren'], [3.2, 'ilan'], [4, 'patlama'], [4.2, 'patlama', 1], [4.4, 'patlama', 2], [4.4, 'onleme'], [8, 'patlama']] });
/** Seslerin birbirine benzerliği: 14 bantta 24 dilimlik izlerin ilişkisi (1 = aynı). En çok benzeyen çiftler döner. */
export async function benzerlik(L = Object.keys(EFEKT), kac = 15) {
  const V = {}; for (const ad of L) { const b = await pisir(EFEKT[ad], EFEKT[ad].db2 ? 1 : 0), d = b.getChannelData(0), N = 2048, v = []; for (let q = 0; q < 24; q++) { const G = tayf(d, Math.round(q * 0.05 * b.sampleRate), N), B = new Float64Array(14); G.forEach((x, j) => { const f = j * b.sampleRate / N; if (f > 60) B[Math.min(13, Math.floor(Math.log2(f / 60) * 1.75))] += x; }); for (const x of B) v.push(Math.max(-60, 10 * Math.log10(x + 1e-9))); } const o = v.reduce((a, x) => a + x, 0) / v.length; V[ad] = v.map(x => x - o); }
  const S = []; L.forEach((a, i) => L.slice(i + 1).forEach(b => { let x = 0, y = 0, z = 0; V[a].forEach((p, k) => { const q = V[b][k]; x += p * q; y += p * p; z += q * q; }); S.push([+(x / Math.sqrt(y * z)).toFixed(2), a, b]); })); return S.sort((a, b) => b[0] - a[0]).slice(0, kac);
}
/** Bestenin notaları: tekrar, yoğunluk ve akorla uyuşma. Ses üretmez. */
export function beste(hal = 'sakin', g = 0.5, olcu = 240, tohum = 3) {
  const B = besteci(tohum); B.hal(hal); const iz = [], uz = []; let nota = 0, ezgi = 0, uzun = 0, ters = 0, surt = 0, enM = 0, azM = 999; const say = {};
  for (let i = 0; i < olcu; i++) { const o = B.olcu(g); nota += o.olay.length; if (o.ezgi) ezgi++; for (const n of o.olay) { say[n.c] = (say[n.c] ?? 0) + 1; if (['ezgi', 'yatak', 'tel', 'bas'].includes(n.c)) { enM = Math.max(enM, n.m); azM = Math.min(azM, n.m); } } { const P = o.olay.filter(n => n.c === 'yatak').map(n => n.m % 12); if (P.length) for (const n of o.olay) if (n.c === 'ezgi' && n.u >= 1.5) { uzun++; if (!P.includes(n.m % 12)) ters++; if (P.some(x => [1, 11].includes((x - n.m % 12 + 12) % 12)) && !P.includes(n.m % 12)) surt++; } } iz.push(o.akor + '/' + o.ezgi); if (i % 8 === 7) uz.push(iz.slice(-8).join(' ')); }
  let enYakin = 99; uz.forEach((x, i) => { const j = uz.lastIndexOf(x, i - 1); if (i && j >= 0) enYakin = Math.min(enYakin, i - j); });
  return { bolum: uz.length, ayri: new Set(uz).size, enYakinTekrarBolum: enYakin, notaOlcu: y1(nota / olcu), ezgiPayi: Math.round(ezgi / olcu * 100), uzunNota: uzun, akorDisi: ters, yarimSesSurtunme: surt, enM, azM, say };
}
