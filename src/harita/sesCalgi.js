// Çalgılar ve efekt tarifleri. Hepsi kodla üretilir: dosya, indirme ve lisans yok.
// Her ses bir kez çevrimdışı pişirilir (yankısıyla birlikte), sonra tek kaynaktan çalınır; bu yüzden zengin ses telefonda düğüm harcamaz.
// Aile: hepsi re minör beşlisinde, aynı dört çalgıdan (tel, pirinç, yaylı, davul) ve aynı odada çalar.

/** Efektlerin örnekleme hızı: 14 kHz'e kadar açık kalır, bellek yarıya iner. */
export const HIZ = 32000;
export const nota = m => 440 * 2 ** ((m - 69) / 12);
const D3 = 50, F3 = 53, A3 = 57, D4 = 62, F4 = 65, G4 = 67, A4 = 69, D5 = 74, F5 = 77, G5 = 79, A5 = 81, D6 = 86;

const sakli = {};
/** Hep aynı hışırtı: iki pişirme aynı sonucu versin. */
const hisirti = () => sakli.his ??= (() => { const d = new Float32Array(HIZ * 2); let z = 22222; for (let i = 0; i < d.length; i++) { z = (Math.imul(z, 1664525) + 1013904223) >>> 0; d[i] = z / 2147483648 - 1; } return d; })();
/** Oda: 12 ms sonra başlayan, tizleri önce sönen 1,2 saniyelik yankı. */
const oda = kanal => sakli['oda' + kanal] ??= (() => {
  const n = Math.round(HIZ * 1.2), d = new Float32Array(n), h = hisirti(), bas = Math.round(HIZ * 0.012); let y = 0;
  for (let i = bas; i < n; i++) { const t = (i - bas) / HIZ, a = 0.55 * Math.exp(-t * 3.2) + 0.1; y += a * (h[(i * 1 + kanal * 27011) % h.length] - y); d[i] = y * Math.exp(-t * 5.6) * Math.min(1, t / 0.004); }
  for (const [ms, v] of kanal ? [[19, 0.7], [37, -0.5], [58, 0.35]] : [[16, 0.75], [31, 0.5], [67, -0.35]]) d[Math.round(HIZ * ms / 1000)] += v;
  return d;
})();
/** Kalını telefon hoparlöründe duyuran doygunluk: temel sesin üst katlarını üretir. */
const doygun = () => sakli.doy ??= Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 512 - 1; return Math.tanh(x * 3.2) * 0.78 + Math.tanh((x + 0.25) * 2) * 0.22 - Math.tanh(0.5) * 0.22; });

/** Bir ses bağlamında çalgı takımı kurar; `yanki` bütün karışımın odaya giden payıdır. */
export function calgilar(c, cikis, yanki = 0) {
  const tampon = c.createBuffer(1, hisirti().length, HIZ); tampon.copyToChannel(hisirti(), 0);
  const cik = c.createGain(); cik.connect(cikis);
  if (yanki) { const k = c.createConvolver(), g = c.createGain(), b = c.createBuffer(c.destination.channelCount > 1 ? 2 : 1, oda(0).length, c.sampleRate); for (let i = 0; i < b.numberOfChannels; i++) b.copyToChannel(oda(i), i); k.buffer = b; g.gain.value = yanki; cik.connect(k).connect(g).connect(cikis); }
  /** Genlik zarfı: sıfırdan başlar, sıfırda biter; arada üstel söner. */
  const zarf = (p, t, v, ac, sure, tut = 0) => { const a = Math.min(Math.max(ac, 0.0015), sure * 0.5), s = Math.min(0.03, sure * 0.25), b = Math.min(t + a + tut, t + sure - s - 0.004); p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + a); if (b > t + a) p.setValueAtTime(v, b); p.exponentialRampToValueAtTime(v * 0.014, t + sure - s); p.linearRampToValueAtTime(0, t + sure); };
  const yer = (hedef, p) => { if (!p || !c.createStereoPanner) return hedef; const s = c.createStereoPanner(); s.pan.value = p; s.connect(hedef); return s; };
  const suzgec = (tur, f, q = 0.7) => { const s = c.createBiquadFilter(); s.type = tur; s.frequency.value = f; s.Q.value = q; s.frequency.automationRate = 'k-rate'; return s; }; // 4 ms'de bir güncellenen süzgeç pişirmeyi hızlandırır
  const osc = (tur, f, t, sure) => { const o = c.createOscillator(); o.type = tur; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + sure + 0.02); return o; };

  /** Yalın ton: f'ten f2'ye kayar. */
  const ton = (t, f, sure, v, { tur = 'sine', f2 = f, kay = sure, ac = 0.004, tut = 0, suz = 0, p = 0, doy = 0 } = {}) => {
    const o = osc(tur, f, t, sure), g = c.createGain(); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + kay);
    let son = o; if (doy) { const w = c.createWaveShaper(); w.curve = doygun(); son.connect(w); son = w; } if (suz) { const s = suzgec('lowpass', suz); son.connect(s); son = s; }
    zarf(g.gain, t, v, ac, sure, tut); son.connect(g).connect(yer(cik, p)); return o;
  };
  /** Hışırtı: süzgeci f'ten f2'ye kayan gürültü. */
  const his = (t, f, sure, v, { tur = 'lowpass', f2 = f, kay = sure, q = 0.7, ac = 0.003, tut = 0, p = 0, bas = 0 } = {}) => {
    const b = c.createBufferSource(), s = suzgec(tur, f, q), g = c.createGain(); b.buffer = tampon; b.loop = true;
    s.frequency.setValueAtTime(f, t); if (f2 !== f) s.frequency.exponentialRampToValueAtTime(f2, t + kay); zarf(g.gain, t, v, ac, sure, tut);
    b.connect(s).connect(g).connect(yer(cik, p)); b.start(t, (bas + t * 0.37) % 1.7); b.stop(t + sure + 0.02);
  };
  /** Tel: ailenin imza sesi. Vuruşu parlak, kuyruğu yumuşak. `cam` büyüdükçe çana döner. */
  const tel = (t, m, sure, v, { parlak = 1, cam = 0, p = 0, ac = 0.002 } = {}) => {
    const f = nota(m), h = yer(cik, p), o = osc('sine', f, t, sure), g = c.createGain(), md = osc('sine', f * (cam ? 3.5 : 2), t, sure), mg = c.createGain(), i = f * (cam ? 1.5 + cam : 1.9) * parlak;
    mg.gain.setValueAtTime(i, t); mg.gain.exponentialRampToValueAtTime(Math.max(1, i * 0.08), t + sure * (cam ? 0.7 : 0.4)); md.connect(mg).connect(o.frequency);
    zarf(g.gain, t, v, ac, sure); o.connect(g).connect(h);
    ton(t, f * 2.003, sure * 0.55, v * 0.22 * parlak, { p }); his(t, Math.min(6000, f * 5), 0.012, v * 0.22 * parlak, { tur: 'bandpass', q: 1, p, ac: 0.0015 });
  };
  /** Testerelerin ortak çıkışı: uğultuyu keser, 1 kHz çevresini öne alır; pirinç telefonda buradan duyulur. */
  let govde = null; const govdeAl = () => govde ??= (() => { const hp = suzgec('highpass', 135), fm = suzgec('peaking', 1100, 0.8); fm.gain.value = 4; hp.connect(fm).connect(cik); return hp; })();
  /** Testere takımı: pirinç ve yaylının ortak gövdesi. */
  const takim = (t, m, sure, v, { ac, tut, L, acik, dolu, son, p = 0, tit = 0 }) => {
    const f = nota(m), s = suzgec('lowpass', f * acik, 0.8), g = c.createGain(), h = Math.min(9000, f * dolu);
    s.frequency.setValueAtTime(Math.min(h, f * acik), t); s.frequency.exponentialRampToValueAtTime(h, t + Math.max(ac * 1.3, 0.03)); s.frequency.exponentialRampToValueAtTime(Math.min(h, f * son), t + sure);
    for (const k of L) { const o = osc('sawtooth', f * k, t, sure), q = c.createGain(); q.gain.value = 1 / L.length; if (tit) { const l = osc('sine', 5.1 + k, t, sure), lg = c.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * tit, t + Math.min(0.7, sure * 0.6)); l.connect(lg).connect(o.frequency); } o.connect(q).connect(s); }
    zarf(g.gain, t, v, ac, sure, tut); s.connect(g).connect(yer(govdeAl(), p));
  };
  const pirinc = (t, m, sure, v, { parlak = 1, p = 0, ac = 0.035 } = {}) => takim(t, m, sure, v, { ac, tut: sure * 0.45, L: [1, 1.004, 0.9965], acik: 1.6, dolu: 6.5 * parlak, son: 2.2, p });
  const yayli = (t, m, sure, v, { ac = 0.25, p = 0, parlak = 1, tit = 0.004 } = {}) => takim(t, m, sure, v, { ac, tut: Math.max(0, sure * 0.5 - ac), L: [1, 1.0055, 0.995, 1.002], acik: 3, dolu: 7 * parlak, son: 3.2, p, tit });
  /** Davul: deri şaplağı ve orta gövde telefonda, dip vuruş kulaklıkta duyulur. */
  const davul = (t, v, { boy = 1, tok = 1, uzun = 0.5, dip = 0.5, p = 0 } = {}) => {
    ton(t, 165 * boy, uzun, v * dip, { f2: 58 * boy, kay: 0.09, doy: 1, suz: 2400, p }); ton(t, 372 * boy, 0.2 + uzun * 0.15, v * 0.42 * tok, { tur: 'triangle', f2: 205 * boy, kay: 0.12, p });
    his(t, 1500 * boy, 0.05, v * 0.95 * tok, { tur: 'bandpass', q: 0.9, p }); his(t, 560 * boy, uzun * 0.6, v * 0.62, { tur: 'bandpass', q: 0.8, f2: 360 * boy, p });
  };
  /** Metal: uyumsuz katlar. Zincir, kapı, çekiç. */
  const metal = (t, f, sure, v, { p = 0 } = {}) => { for (const [k, q, s] of [[1, 0.5, 1], [1.47, 0.42, 0.8], [2.09, 0.36, 0.62], [2.56, 0.28, 0.5], [3.93, 0.2, 0.3], [5.4, 0.12, 0.2]]) ton(t, f * k, sure * s, v * q, { p, ac: 0.0015 }); his(t, f * 4, 0.02, v * 0.6, { tur: 'bandpass', q: 0.8, p }); };
  /** Zil kabarması ya da çarpması. */
  const zil = (t, sure, v, { ac = 0.004 } = {}) => { his(t, 4200, sure, v, { tur: 'highpass', ac, p: -0.3 }); his(t, 6800, sure * 0.8, v * 0.7, { tur: 'bandpass', q: 0.8, ac, p: 0.3, bas: 0.6 }); for (const f of [2870, 3910, 5230]) ton(t, f, sure * 0.5, v * 0.05, { tur: 'square', ac }); };
  return { ton, his, tel, pirinc, yayli, davul, metal, zil };
}

/** Yinelenen atış ve patlamaların hafif farklı kopyaları. */
const patla = (A, t, k, v = 1) => {
  const e = [1, 0.88, 1.12][k];
  A.his(t, 5200, 0.06, 0.9 * v, { ac: 0.0015, f2: 1400 }); A.his(t, 1500 * e, 0.6, 1.1 * v, { tur: 'bandpass', q: 0.5, f2: 520, tut: 0.05, bas: k * 0.4 }); A.his(t + 0.02, 760 * e, 2.1, 0.75 * v, { tur: 'bandpass', q: 0.6, f2: 330, ac: 0.02, tut: 0.12, bas: 0.3 + k * 0.4 }); A.his(t, 240, 1.5, 0.35 * v, { f2: 90, tut: 0.1, bas: 0.8 });
  A.ton(t, 128 * e, 1.2, 0.45 * v, { f2: 36, kay: 0.5, doy: 1, suz: 1500 }); A.ton(t, 330 * e, 0.24, 0.45 * v, { tur: 'triangle', f2: 120 });
  // Döküntü: uzayan gümbürtünün içindeki kırılmalar
  for (const [i, f, q] of [[0.17, 1300, 0.45], [0.31, 860, 0.4], [0.42, 1900, 0.28], [0.6, 700, 0.34], [0.83, 1050, 0.24], [1.1, 620, 0.2]]) A.his(t + i * e, f * e, 0.2, q * v, { tur: 'bandpass', q: 1.1, p: (i * 7 % 1) - 0.5, bas: i + k * 0.3 });
};

const KADEME = (n, L) => { let k = 0; for (const x of L) if (Math.abs(n) >= x) k++; return k; };
/**
 * Efekt tarifleri. s: süre · db: hedef yükseklik · st: iki kanallı · oda: yankı payı · kis: müziği [ne kadar, kaç sn] kısar
 * on: öncelik (0 düğme … 4 savaş ilanı) · ara: aynı ses en erken kaç ms sonra · cesit: rastgele kopya · sec: seçeneklere göre kademe
 */
export const EFEKT = {
  // ----- Arayüz -----
  dokun: { s: 0.07, db: -31, on: 0, ara: 40, ciz(A, t) { A.ton(t, 930, 0.036, 0.5, { tur: 'triangle', f2: 640, ac: 0.0015 }); A.his(t, 2600, 0.012, 0.25, { tur: 'bandpass', ac: 0.0015 }); } },
  sec: { s: 0.26, db: -28, oda: 0.12, on: 0, ara: 60, ciz(A, t) { A.tel(t, D5, 0.2, 0.5, { parlak: 0.8 }); } },
  sayfa: { s: 0.24, db: -31, oda: 0.08, on: 0, ara: 70, ciz(A, t) { A.his(t, 850, 0.13, 0.45, { tur: 'bandpass', f2: 2500, q: 1.1, ac: 0.03 }); A.tel(t + 0.045, A4, 0.16, 0.3, { parlak: 0.6 }); } },
  engel: { s: 0.24, db: -27, on: 0, ara: 180, ciz(A, t) { for (const i of [0, 0.095]) { A.ton(t + i, nota(G4), 0.085, 0.6, { tur: 'triangle', f2: nota(D4 + 1), suz: 2200 }); A.his(t + i, 800, 0.03, 0.4, { tur: 'bandpass', q: 1.2 }); } } },
  emir: { s: 0.62, db: -24, oda: 0.16, on: 1, ara: 120, ciz(A, t) { A.his(t, 2100, 0.05, 0.5, { tur: 'bandpass', q: 0.8 }); A.davul(t, 0.4, { boy: 1.5, uzun: 0.16 }); A.tel(t + 0.02, A4, 0.2, 0.45); A.tel(t + 0.115, D5, 0.42, 0.55); } },
  sayim: { s: 0.9, db: -26, oda: 0.14, on: 1, ara: 250, sec: o => (o.n === 0 ? 2 : o.n > 0 && o.n <= 3 ? 1 : 0), db2: [0, 4, 8], ciz(A, t, k) { if (k === 2) { A.davul(t, 0.9); A.tel(t, D5, 0.8, 0.5, { cam: 1 }); A.tel(t, A5, 0.7, 0.3, { cam: 1 }); return; } A.ton(t, k ? 1175 : 880, 0.07, 0.6, { tur: 'triangle', ac: 0.0015 }); A.his(t, 2400, 0.018, 0.5, { tur: 'bandpass', q: 1.4 }); if (k) A.davul(t, 0.45, { uzun: 0.3, dip: 0.12 }); } },
  // ----- Haber ve puan -----
  haber: { s: 1.15, st: 1, db: -26, oda: 0.24, on: 1, ara: 900, ciz(A, t) { A.tel(t, D5, 0.75, 0.42, { cam: 0.5, p: -0.25 }); A.tel(t + 0.15, A5, 0.9, 0.36, { cam: 0.5, p: 0.25 }); } },
  teklif: { s: 1.35, st: 1, db: -24, oda: 0.24, on: 2, ara: 900, ciz(A, t) { A.tel(t, A4, 0.5, 0.42, { p: -0.3 }); A.tel(t + 0.14, D5, 0.55, 0.42); A.tel(t + 0.28, G5, 0.95, 0.4, { cam: 0.4, p: 0.3 }); A.yayli(t, D4, 1.1, 0.1); } },
  puan: { s: 1.2, st: 1, db: -25, oda: 0.2, on: 1, ara: 260, kis: [0.85, 0.3], sec: o => KADEME(o.n ?? 10, [20, 40, 100, 200]), db2: [0, 1, 2, 3, 4], ciz(A, t, k) {
    const L = [[A5, D6], [F5, A5, D6], [D5, F5, A5, D6], [A4, D5, F5, A5, D6], [A4, D5, F5, A5, D6, F5 + 12]][k], ad = 0.068; L.forEach((m, i) => A.tel(t + i * ad, m, i === L.length - 1 ? 0.62 : 0.3, 0.42, { p: (i / (L.length - 1) - 0.5) * 0.6 }));
    if (k > 2) { const u = t + L.length * ad; for (const m of [D5, F5, A5]) A.tel(u, m, 0.7, 0.2, { cam: 0.7 }); } } },
  kayip: { s: 1.5, st: 1, db: -23, oda: 0.2, on: 2, ara: 700, kis: [0.7, 0.6], sec: o => KADEME(o.n ?? 10, [15, 60]), db2: [0, 2, 4], ciz(A, t, k) {
    [[A4, F4], [A4, F4, D4], [A4, F4, D4 + 1, D4]][k].forEach((m, i, L) => { const s = i === L.length - 1 ? 0.8 : 0.32; A.tel(t + i * 0.16, m, s, 0.45, { parlak: 0.55 }); A.ton(t + i * 0.16, nota(m - 12), s, 0.3, { tur: 'triangle', f2: nota(m - 12) * 0.985, ac: 0.012, suz: 1400 }); });
    if (k) A.davul(t + k * 0.16 + 0.16, 0.35 + k * 0.15, { boy: 0.8 }); } },
  bulus: { s: 2, st: 1, db: -22, oda: 0.3, on: 2, ara: 500, kis: [0.65, 1], ciz(A, t) { [D5, G5, A5, D6, D6 + 2].forEach((m, i) => A.tel(t + i * 0.085, m, i > 3 ? 1.2 : 0.5, 0.4, { cam: i > 2 ? 0.6 : 0, p: (i - 2) * 0.2 })); A.his(t, 1800, 0.7, 0.09, { tur: 'bandpass', f2: 6500, q: 1.2, ac: 0.3 }); for (const m of [D4, A4]) A.yayli(t + 0.1, m, 1.6, 0.13, { ac: 0.4 }); } },
  tesis: { s: 1.7, st: 1, db: -22, oda: 0.24, on: 2, ara: 500, kis: [0.7, 0.8], ciz(A, t) { A.metal(t, 640, 0.28, 0.4, { p: -0.3 }); A.davul(t, 0.4, { boy: 1.2, uzun: 0.25 }); A.metal(t + 0.2, 715, 0.3, 0.42, { p: 0.3 }); A.davul(t + 0.2, 0.5, { boy: 1.2, uzun: 0.25 }); for (const [i, m] of [[0.42, D4], [0.42, A4], [0.5, D5], [0.58, D5 + 4]]) A.tel(t + i, m, 0.95, 0.34); A.pirinc(t + 0.42, D4, 0.9, 0.2); } },
  birlik: { s: 1.3, st: 1, db: -23, oda: 0.2, on: 1, ara: 800, kis: [0.75, 0.6], ciz(A, t) { for (const [i, v] of [[0, 0.4], [0.075, 0.2], [0.15, 0.4], [0.225, 0.2], [0.3, 0.6]]) { A.his(t + i, 2300, 0.07, v, { tur: 'bandpass', q: 0.6 }); A.ton(t + i, 215, 0.07, v * 0.6, { tur: 'triangle', f2: 170 }); } A.pirinc(t + 0.3, A3, 0.32, 0.3); A.pirinc(t + 0.3 + 0.2, D4, 0.7, 0.34); } },
  // ----- Diplomasi -----
  muhur: { s: 1.5, st: 1, db: -20, oda: 0.22, on: 2, ara: 500, kis: [0.6, 0.7], ciz(A, t) { A.his(t, 3000, 0.05, 0.14, { tur: 'bandpass', ac: 0.02 }); A.davul(t + 0.05, 0.95, { boy: 1.15, uzun: 0.22 }); A.his(t + 0.05, 700, 0.09, 0.55); A.his(t + 0.2, 2500, 0.13, 0.1, { tur: 'bandpass', ac: 0.03 }); A.tel(t + 0.24, D5, 0.95, 0.3, { cam: 0.5, p: -0.2 }); A.tel(t + 0.34, A5, 1.05, 0.26, { cam: 0.5, p: 0.2 }); } },
  ittifak: { s: 2.7, st: 1, db: -19, oda: 0.3, on: 3, ara: 900, kis: [0.45, 1.8], ciz(A, t) { A.davul(t, 0.4); for (const [m, p] of [[58, -0.3], [F4, 0], [D5, 0.3]]) A.pirinc(t, m, 0.55, 0.24, { p, ac: 0.06 }); A.davul(t + 0.5, 0.6); for (const [m, p] of [[D3, 0], [A3, -0.35], [D4, 0.35], [66, -0.15], [A4, 0.15], [D5, 0]]) A.pirinc(t + 0.5, m, 1.9, 0.2, { p, ac: 0.07 }); A.tel(t + 0.5, D5, 1.4, 0.2, { cam: 0.6 }); A.tel(t + 0.62, A5, 1.4, 0.18, { cam: 0.6 }); } },
  bozuldu: { s: 2.2, st: 1, db: -20, oda: 0.28, on: 3, ara: 900, kis: [0.5, 1.2], ciz(A, t) { for (const [m, p] of [[A3, -0.3], [D4, 0], [F4, 0.3]]) A.pirinc(t, m, 0.42, 0.22, { p, ac: 0.03 }); A.his(t + 0.4, 3600, 0.06, 0.8, { ac: 0.0015 }); A.metal(t + 0.4, 410, 0.5, 0.3); A.davul(t + 0.4, 0.75, { boy: 0.85 }); for (const [m, p] of [[A3, -0.4], [58, 0.4], [63, 0]]) A.yayli(t + 0.42, m, 1.6, 0.22, { ac: 0.03, p }); A.ton(t + 0.42, nota(A4), 0.9, 0.18, { tur: 'triangle', f2: nota(D4 + 1), ac: 0.01 }); } },
  baris: { s: 3.2, st: 1, db: -21, oda: 0.35, on: 3, ara: 1500, kis: [0.4, 2.4], ciz(A, t) { for (const [m, p] of [[D3, 0], [A3, -0.4], [66, 0.4], [A4, 0]]) A.yayli(t, m, 2.9, 0.17, { ac: 0.5, p, parlak: 0.7 }); [[0.1, D5], [0.5, A5], [0.9, G5], [1.15, G5 - 1], [1.4, D6]].forEach(([i, m], q) => A.tel(t + i, m, 1.4, 0.26, { cam: 0.5, p: (q - 2) * 0.18 })); } },
  // ----- Uyarı -----
  alarm: { s: 1.15, st: 1, db: -19, oda: 0.16, on: 3, ara: 1500, kis: [0.45, 0.9], ciz(A, t) { for (const i of [0, 0.36, 0.72]) { A.pirinc(t + i, A4, 0.17, 0.4, { ac: 0.008, parlak: 0.8, p: -0.2 }); A.pirinc(t + i + 0.15, 75, 0.17, 0.4, { ac: 0.008, parlak: 0.7, p: 0.2 }); A.davul(t + i, 0.3, { uzun: 0.16 }); } } },
  siren: { s: 3.5, st: 1, db: -18, oda: 0.3, on: 4, ara: 3500, kis: [0.3, 3], ciz(A, t) { for (const [k, v, p] of [[1, 0.34, -0.25], [1.2, 0.22, 0.25], [2, 0.06, 0]]) for (const [i, s] of [[0, 1.75], [1.6, 1.8]]) { const o = A.ton(t + i, 300 * k, s, v, { tur: 'sawtooth', suz: 1700, ac: 0.18, tut: s * 0.55, p }); o.frequency.setTargetAtTime(640 * k, t + i, 0.3); o.frequency.setTargetAtTime(290 * k, t + i + s * 0.62, 0.3); } A.davul(t, 0.4); } },
  kriz: { s: 2.5, st: 1, db: -18, oda: 0.28, on: 3, ara: 1500, kis: [0.4, 1.8], ciz(A, t) { A.davul(t, 1, { boy: 0.85, uzun: 0.7 }); for (const [m, p] of [[D3, -0.3], [D3 + 1, 0.3], [A3 - 1, 0]]) A.pirinc(t, m, 1.9, 0.3, { p, ac: 0.05 }); A.yayli(t + 0.1, A4, 1.8, 0.1, { ac: 0.9 }); A.davul(t + 0.62, 0.5); A.davul(t + 0.8, 0.7, { boy: 0.85 }); } },
  perde: { s: 4.2, st: 1, db: -19, oda: 0.35, on: 3, ara: 1500, kis: [0.35, 3.2], ciz(A, t) { for (const [k, v, s] of [[1, 0.42, 3.6], [2.01, 0.26, 2.8], [2.74, 0.2, 2.2], [4.1, 0.12, 1.5], [5.6, 0.07, 1]]) A.ton(t, 98 * k, s, v, { ac: 0.01 }); A.zil(t, 1.8, 0.05, { ac: 0.05 }); [[0.35, D4, 0.5], [0.8, A4, 0.9], [1.6, G4, 0.35], [1.92, F4, 0.35], [2.24, D4 + 2, 1.5]].forEach(([i, m, s]) => { A.pirinc(t + i, m, s, 0.26); A.pirinc(t + i, m - 12, s, 0.2, { p: -0.3 }); }); } },
  // ----- Savaş -----
  ilan: { s: 3.8, st: 1, db: -14, oda: 0.3, on: 4, ara: 2500, kis: [0.25, 2.2], ciz(A, t) { for (const [i, v] of [[0, 0.85], [0.2, 0.5], [0.4, 0.9], [0.8, 0.6], [0.95, 0.6], [1.1, 1]]) { A.davul(t + i, v, { boy: 0.85, p: -0.2 }); A.davul(t + i + 0.012, v * 0.6, { boy: 1.25, p: 0.25 }); } for (const [i, m, s, v] of [[0.4, 38, 0.6, 0.4], [0.4, D3, 0.6, 0.35], [1.1, 38, 2.1, 0.4], [1.1, D3, 2.1, 0.34], [1.1, A3, 2.1, 0.28], [1.1, D4, 2, 0.24], [1.75, 63, 1.4, 0.2]]) A.pirinc(t + i, m, s, v, { parlak: 1.2 }); A.zil(t + 1.1, 1.7, 0.16); } },
  firlat: { s: 2.3, st: 1, db: -17, oda: 0.24, on: 3, ara: 600, kis: [0.5, 1.3], ciz(A, t) { A.his(t, 3800, 0.07, 0.8, { ac: 0.0015 }); A.his(t, 380, 2, 0.75, { tur: 'bandpass', f2: 1500, q: 0.7, ac: 0.16, tut: 0.35 }); A.his(t + 0.05, 1500, 1.7, 0.3, { tur: 'bandpass', f2: 4200, q: 0.9, ac: 0.3, tut: 0.2, bas: 0.5 }); A.ton(t, 88, 1.3, 0.25, { f2: 46, ac: 0.03, doy: 1, suz: 900 }); A.ton(t + 0.1, 520, 1.5, 0.06, { tur: 'sawtooth', f2: 1500, suz: 2600, ac: 0.3 }); } },
  roket: { s: 1.1, db: -23, oda: 0.14, on: 1, ara: 420, cesit: 2, ciz(A, t, k) { const e = k ? 1.18 : 1; A.his(t, 3000, 0.04, 0.5, { ac: 0.0015 }); A.his(t, 480 * e, 0.85, 0.8, { tur: 'bandpass', f2: 2700 * e, q: 1.1, ac: 0.05, bas: k * 0.5 }); A.ton(t, 150, 0.25, 0.16, { f2: 70, doy: 1, suz: 1000 }); } },
  top: { s: 0.95, db: -22, oda: 0.2, on: 1, ara: 170, cesit: 3, ciz(A, t, k) { const e = [1, 0.86, 1.15][k]; A.his(t, 4200, 0.035, 0.8, { ac: 0.0015, bas: k * 0.3 }); A.his(t, 1150 * e, 0.3, 0.9, { tur: 'bandpass', q: 0.6, f2: 480, bas: k * 0.5 }); A.his(t + 0.02, 520 * e, 0.7, 0.4, { tur: 'bandpass', q: 0.7, f2: 340, bas: 0.7 }); A.ton(t, 150 * e, 0.36, 0.4, { f2: 48, kay: 0.16, doy: 1, suz: 1800 }); A.ton(t, 380 * e, 0.13, 0.45, { tur: 'triangle', f2: 170 }); } },
  onleme: { s: 1.35, st: 1, db: -18, oda: 0.24, on: 3, ara: 200, kis: [0.65, 0.6], ciz(A, t) { A.his(t, 900, 0.17, 0.35, { tur: 'bandpass', f2: 5200, q: 2, ac: 0.08 }); A.ton(t, 700, 0.16, 0.16, { tur: 'triangle', f2: 2300, ac: 0.03 }); A.his(t + 0.16, 5200, 0.3, 0.75, { f2: 700 }); A.ton(t + 0.16, 420, 0.14, 0.35, { tur: 'triangle', f2: 130 }); A.metal(t + 0.17, 1480, 0.55, 0.13); A.tel(t + 0.24, D6, 0.8, 0.2, { cam: 0.7, p: -0.2 }); A.tel(t + 0.31, 93, 0.8, 0.14, { cam: 0.7, p: 0.2 }); } },
  patlama: { s: 2.4, st: 1, db: -14, oda: 0.34, on: 3, ara: 220, cesit: 3, kis: [0.35, 1.1], ciz(A, t, k) { patla(A, t, k); } },
  /** Uzak patlama: çatlağı kaybolmuş, gümbürtüsü geç gelen hâli. */
  patlamaUzak: { s: 2.4, st: 1, db: -24, oda: 0.75, on: 1, ara: 300, cesit: 2, ciz(A, t, k) { const e = k ? 0.85 : 1; A.his(t, 480 * e, 1.7, 0.9, { tur: 'bandpass', q: 0.6, f2: 290, ac: 0.05, tut: 0.1, bas: k * 0.6 }); A.ton(t, 105 * e, 0.95, 0.35, { f2: 42, ac: 0.03, doy: 1, suz: 620 }); A.his(t + 0.35, 430 * e, 0.9, 0.35, { tur: 'bandpass', q: 0.8, ac: 0.12, bas: 0.9 }); } },
  ilerleme: { s: 1.5, st: 1, db: -20, oda: 0.24, on: 2, ara: 800, kis: [0.6, 0.8], ciz(A, t) { A.davul(t, 0.6); A.davul(t + 0.24, 0.7); A.pirinc(t, D4, 0.26, 0.34); A.pirinc(t + 0.24, A4, 0.95, 0.34); A.pirinc(t + 0.24, D4, 0.9, 0.24, { p: -0.3 }); } },
  gerileme: { s: 1.7, st: 1, db: -20, oda: 0.24, on: 2, ara: 800, kis: [0.6, 0.9], ciz(A, t) { A.davul(t, 0.7, { boy: 0.85 }); A.pirinc(t, A3, 0.3, 0.32, { parlak: 0.8 }); A.pirinc(t + 0.27, D3 + 1, 1.1, 0.36, { parlak: 0.8 }); A.yayli(t + 0.27, A3, 1.1, 0.18, { ac: 0.05, p: 0.3 }); A.davul(t + 0.27, 0.5, { boy: 0.75 }); } },
  kusatma: { s: 2.4, st: 1, db: -18, oda: 0.3, on: 3, ara: 1200, kis: [0.45, 1.6], ciz(A, t) { for (const [i, f, p] of [[0, 300, -0.4], [0.11, 345, 0.4], [0.22, 285, -0.15]]) A.metal(t + i, f, 0.4, 0.3, { p }); A.davul(t + 0.34, 1, { boy: 0.8, uzun: 0.6 }); A.metal(t + 0.34, 190, 1.1, 0.5); for (const [m, p] of [[D3, -0.3], [D3 + 6, 0.3], [F4, 0]]) A.yayli(t + 0.3, m, 1.9, 0.24, { ac: 0.45, p }); } },
  kopus: { s: 1.9, st: 1, db: -19, oda: 0.28, on: 3, ara: 1200, kis: [0.55, 1], ciz(A, t) { A.metal(t, 260, 0.3, 0.45); A.his(t, 4200, 0.07, 0.8, { ac: 0.0015 }); for (const [i, f, p] of [[0.09, 760, -0.5], [0.16, 980, 0.5], [0.25, 860, -0.2]]) A.metal(t + i, f, 0.25, 0.16, { p }); A.his(t + 0.06, 600, 0.5, 0.25, { tur: 'bandpass', f2: 4200, q: 0.9, ac: 0.15 }); for (const [i, m] of [[0.3, A4], [0.39, D5], [0.48, 78], [0.57, A5]]) A.tel(t + i, m, 0.95, 0.36); A.pirinc(t + 0.3, D4, 1.1, 0.18); } },
  ilhak: { s: 3.4, st: 1, db: -16, oda: 0.32, on: 4, ara: 1500, kis: [0.3, 2.6], ciz(A, t) { for (const [i, v] of [[0, 0.8], [0.25, 0.6], [0.375, 0.5], [0.5, 1]]) A.davul(t + i, v, { boy: 0.9 }); for (const [i, m, s, v, p] of [[0, D4, 0.27, 0.34, 0], [0.25, A4, 0.27, 0.34, 0], [0.5, D5, 2.2, 0.32, 0], [0.5, 66, 2.2, 0.22, -0.35], [0.5, A4, 2.2, 0.22, 0.35], [0.5, D3, 2.2, 0.32, 0], [0, D3, 0.27, 0.25, 0]]) A.pirinc(t + i, m, s, v, { p, parlak: 1.1 }); A.zil(t + 0.5, 1.7, 0.13); A.metal(t + 0.5, 220, 0.9, 0.14); } },
  // ----- Sezon sonu -----
  zafer: { s: 4.4, st: 1, db: -15, oda: 0.34, on: 4, ara: 2000, kis: [0.2, 3.8], ciz(A, t) { zaferCumle(A, t, 1); } },
  yenilgi: { s: 4.8, st: 1, db: -17, oda: 0.36, on: 4, ara: 2000, kis: [0.2, 4], ciz(A, t) { [[0, A3, 0.6], [0.55, 55, 0.6], [1.1, F3, 0.6], [1.65, D3 + 1, 0.6], [2.25, D3, 2.3]].forEach(([i, m, s]) => { A.pirinc(t + i, m, s, 0.3, { parlak: 0.75, ac: 0.07 }); A.yayli(t + i, m + 12, s, 0.2, { ac: 0.1, p: 0.3 }); }); for (const m of [A3, F4]) A.yayli(t + 2.25, m, 2.2, 0.16, { ac: 0.3, p: -0.3 }); A.davul(t, 0.5, { boy: 0.75 }); A.davul(t + 1.1, 0.5, { boy: 0.75 }); A.davul(t + 2.25, 0.9, { boy: 0.7, uzun: 1 }); } },
  /** Sezon derecesi: sira 1 tam tören, 2–3 madalya, 4–10 temiz kapanış, gerisi sakin kapanış. */
  derece: { s: 6.4, st: 1, db: -15, oda: 0.36, on: 4, ara: 2000, kis: [0.15, 5.4], sec: o => (o.sira === 1 ? 0 : o.sira <= 3 ? 1 : o.sira <= 10 ? 2 : 3), db2: [0, -1, -4, -6], s2: [6.4, 4.6, 3.6, 3.2], ciz(A, t, k) {
    if (k === 0) { for (let i = 0; i < 10; i++) A.davul(t + i * 0.075, 0.18 + i * 0.05, { boy: 1.1, uzun: 0.2 }); A.zil(t, 0.85, 0.1, { ac: 0.7 }); zaferCumle(A, t + 0.8, 1); [D5, 78, A5, D6, 90].forEach((m, i) => A.tel(t + 2.7 + i * 0.09, m, 1.9, 0.22, { cam: 0.6, p: (i - 2) * 0.25 })); for (const m of [55, 59, D4, G4]) A.pirinc(t + 3.1, m, 0.75, 0.16, { ac: 0.08 }); for (const m of [38, D3, A3, D4, 66, A4, D5]) A.pirinc(t + 3.8, m, 2.2, 0.15, { ac: 0.06 }); A.davul(t + 3.8, 1, { boy: 0.85, uzun: 0.8 }); A.zil(t + 3.8, 2, 0.13); }
    else if (k === 1) zaferCumle(A, t, 0.9);
    else if (k === 2) { A.davul(t, 0.5); [[0, D4, 0.4], [0.35, A4, 0.4], [0.7, D5, 1.9]].forEach(([i, m, s]) => A.pirinc(t + i, m, s, 0.26, { ac: 0.05 })); for (const m of [A3, 66]) A.yayli(t + 0.7, m, 2.1, 0.2, { ac: 0.2 }); A.davul(t + 0.7, 0.6); A.tel(t + 0.7, A5, 1.5, 0.2, { cam: 0.6 }); }
    else { for (const [m, p] of [[D3, 0], [A3, -0.3], [F4, 0.3]]) A.yayli(t, m, 2.7, 0.22, { ac: 0.4, p }); [[0.1, A4], [0.5, G4], [0.9, F4], [1.3, D4]].forEach(([i, m]) => A.tel(t + i, m, 1.2, 0.3, { cam: 0.3 })); } } },
};
/** Zafer cümlesi: ana temanın majör, pirinçli hâli. Müzikteki tema ile aynı ezgi. */
function zaferCumle(A, t, v) {
  for (const [i, m, s] of [[0, D4, 0.42], [0.4, A4, 0.6], [0.95, G4, 0.2], [1.12, 66, 0.2], [1.3, A4, 0.3], [1.6, D5, 2.3]]) { A.pirinc(t + i, m, s, 0.32 * v); A.pirinc(t + i, m - 12, s, 0.22 * v, { p: -0.3 }); }
  for (const [m, p] of [[38, 0], [66, 0.4], [A4, -0.4]]) A.pirinc(t + 1.6, m, 2.2, 0.2 * v, { p, ac: 0.05 });
  for (const [i, d] of [[0, 0.7], [0.4, 0.6], [0.95, 0.4], [1.3, 0.55], [1.45, 0.55], [1.6, 1]]) A.davul(t + i, d * v, { boy: 0.9 });
  A.zil(t + 1.6, 1.8, 0.12 * v); A.tel(t + 1.6, D6, 1.7, 0.16 * v, { cam: 0.6 }); A.tel(t + 1.72, 90, 1.7, 0.1 * v, { cam: 0.6 });
}
/** Aynı sesi çalan öteki adlar. */
export const TAKMA = { teknoloji: 'bulus', fetih: 'ilhak', anlasma: 'muhur', koalisyon: 'kriz', tik: 'sayim', kusatmaKoptu: 'kopus', ittifakBozuldu: 'bozuldu' };

/** Müzik çalgıları: birkaç perdede pişer, aradaki notalar hız değiştirilerek çalınır. dongu: [baş, son] sn arası sonsuz uzar. */
export const MUZIK_CALGI = {
  yatak: { s: 4.2, hz: 24000, kok: [52, 58, 64, 70], db: -20, dongu: [1.2, 3.9], ciz(A, t, m) { uzunSes(A, t, m, 4.2, 1.15); } },
  ezgi: { s: 3.2, hz: 24000, kok: [50, 57, 64, 71, 77], db: -20, oda: 0.3, dongu: [1.2, 3], ciz(A, t, m) { A.pirinc(t, m, 6.4, 0.5, { ac: 0.02, parlak: 0.62 }); A.yayli(t, m, 6.4, 0.4, { ac: 0.03, tit: 0.0045, parlak: 0.7 }); } },
  tel: { s: 2.3, hz: HIZ, kok: [57, 63, 69, 75, 81], db: -20, oda: 0.34, ciz(A, t, m) { A.tel(t, m, 1.9, 0.6, { parlak: 0.8 }); } },
  bas: { s: 2.6, hz: 24000, kok: [31, 37, 43, 49], db: -20, ciz(A, t, m) { const f = nota(m); A.ton(t, f, 2.4, 0.34, { doy: 1, suz: 1500, ac: 0.012, tut: 0.5 }); A.ton(t, f * 2, 2.2, 0.4, { tur: 'sawtooth', suz: 900, ac: 0.012, tut: 0.35 }); A.ton(t, f * 4.006, 1.2, 0.2, { tur: 'triangle', suz: 2200, ac: 0.01, tut: 0.1 }); } },
  yay: { s: 0.6, hz: HIZ, kok: [45, 51, 57, 63, 69], db: -20, oda: 0.16, ciz(A, t, m) { A.yayli(t, m, 0.26, 0.6, { ac: 0.012, tit: 0 }); A.his(t, 2600, 0.03, 0.12, { tur: 'bandpass' }); } },
  davul: { s: 1.3, hz: HIZ, kok: [60], db: -17, oda: 0.26, ciz(A, t) { A.davul(t, 0.9, { boy: 0.9, uzun: 0.6, dip: 0.3, tok: 1.15 }); } },
  tok: { s: 0.8, hz: HIZ, kok: [60], db: -19, oda: 0.22, ciz(A, t) { A.davul(t, 0.8, { boy: 1.4, uzun: 0.25, dip: 0.25, tok: 1.2 }); } },
  saat: { s: 0.35, hz: HIZ, kok: [60], db: -22, oda: 0.2, ciz(A, t) { A.ton(t, 1560, 0.035, 0.5, { tur: 'triangle', f2: 1240, ac: 0.0015 }); A.his(t, 3200, 0.014, 0.5, { tur: 'bandpass', q: 1.2 }); } },
  zil: { s: 2.2, hz: HIZ, kok: [60], db: -24, oda: 0.2, ciz(A, t) { A.zil(t, 1.9, 0.5); } },
  kabarma: { s: 2.1, hz: HIZ, kok: [60], db: -24, oda: 0.2, ciz(A, t) { A.zil(t, 2, 0.5, { ac: 1.6 }); } },
};
/** Yatak: iki yaylı takımı ve üstünde ince hava; tek başına da dolu durur. */
function uzunSes(A, t, m, s, ac) { A.yayli(t, m, s * 2, 0.5, { ac, tit: 0.0025, parlak: 0.45 }); A.ton(t, nota(m) * 2.002, s * 2, 0.09, { ac: ac * 1.2, tut: s }); A.ton(t, nota(m), s * 2, 0.2, { tur: 'triangle', ac, tut: s }); }

/** Kulağın ve telefon hoparlörünün duyduğu yükseklik: 350 Hz altı kırpılmış ses ağır basar. En gür 150 ms ölçülür (dBFS). */
export function yukseklik(K, hz) {
  const n = K[0].length, w = Math.max(1, Math.round(hz * 0.15)), a = Math.exp(-2 * Math.PI * 350 / hz), g = new Float64Array(Math.ceil(n / w) * 2 + 2); let tepe = 0;
  for (const d of K) { let x1 = 0, y1 = 0, u1 = 0, z1 = 0; for (let i = 0; i < n; i++) { const x = d[i], y = a * (y1 + x - x1), z = a * (z1 + y - u1); x1 = x; y1 = y; u1 = y; z1 = z; const t = Math.abs(x); if (t > tepe) tepe = t; const e = 0.35 * x * x + 0.65 * z * z, j = Math.floor(i / w) * 2; g[j] += e; const k = Math.floor((i - w / 2) / w) * 2 + 1; if (k > 0) g[k] += e; } }
  let en = 0; for (const x of g) if (x > en) en = x; return { db: 10 * Math.log10(en / (w * K.length) + 1e-12), tepe };
}
const Cevrimdisi = () => globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
/** Bir tarifi ses belleğine pişirir. Yükseklik hedefe çekilir, uçlar sıfırlanır, döngü dikişi eritilir. */
export async function pisir(T, k = 0) {
  const S = Cevrimdisi(); if (!S) return null;
  const hz = T.hz ?? HIZ, s = T.s2?.[k] ?? T.s, n = Math.round((T.dongu ? T.dongu[1] : s) * hz), c = new S(T.st ? 2 : 1, n, hz);
  T.ciz(calgilar(c, c.destination, T.oda ?? 0), 0.003, k); const b = await c.startRendering();
  const K = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
  if (T.dongu) { const x = Math.round(0.8 * hz), L = Math.round(T.dongu[0] * hz); for (const d of K) for (let i = 0; i < x; i++) { const o = i / x; d[n - x + i] = d[n - x + i] * Math.cos(o * Math.PI / 2) + d[L - x + i] * Math.sin(o * Math.PI / 2); } }
  else { const x = Math.round(Math.min(0.12, s * 0.2) * hz); for (const d of K) for (let i = 0; i < x; i++) d[n - 1 - i] *= i / x; }
  const { db, tepe } = yukseklik(K, hz), v = Math.min(10 ** ((T.db + (T.db2?.[k] ?? 0) - db) / 20), 0.89 / (tepe || 1));
  for (const d of K) { let x1 = 0, y = 0; for (let i = 0; i < n; i++) { const x = d[i] * v; y = x - x1 + 0.9985 * y; x1 = x; d[i] = y; } if (!T.dongu) for (let i = 0, x = Math.min(n, 256); i < x; i++) d[n - 1 - i] *= i / x; } // kaymayı süzer, son örnek yine sıfırdır
  if (T.dongu) b.dongu = T.dongu; return b;
}
