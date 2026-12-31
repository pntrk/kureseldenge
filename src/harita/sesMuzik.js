// Müzik: ölçü ölçü yazılan bir beste. Akor yürüyüşü, tema parçası ve eşlik kalıbı her bölümde yeniden seçilir,
// son çalınanlar bir süre geri gelmez; bu yüzden tur attığı duyulmaz. Gerilim (0–1) yükseldikçe katman eklenir.
// Hâller: sakin (barış) · kriz · savas · son (son perde) · hesap (son perdede savaş) · '' (sessiz)
import { MUZIK_CALGI, pisir } from './sesCalgi.js';

/** Akorlar re'ye göre yarım ses: [bas, ...sesler]. */
const AKOR = {
  Dm: [0, 0, 3, 7], Dm9: [0, 0, 3, 7, 2], F: [3, 3, 7, 10], Fa: [7, 3, 7, 10], C: [10, 10, 2, 5], C9: [10, 10, 2, 5, 0], Ce: [2, 10, 2, 5], Bb: [8, 8, 0, 3], Bb7: [8, 8, 0, 3, 7], Gm: [5, 5, 8, 0], Gm7: [5, 5, 8, 0, 3],
  Am: [7, 7, 10, 2], Am7: [7, 7, 10, 2, 5], A: [7, 7, 11, 2], As: [7, 7, 0, 2], Eb: [1, 1, 5, 8], EbD: [0, 1, 5, 8], GmD: [0, 5, 8, 0], BbD: [0, 8, 0, 3], AD: [0, 7, 11, 2], Bbm: [11, 8, 11, 3],
};
const Y = s => s.split(' ');
const YURUYUS = {
  sakin: [Y('Dm9 Dm9 Bb7 Bb7 F F C9 C9'), Y('Gm7 Gm7 Dm9 Dm9 Bb7 C9 As Am7'), Y('F Ce Dm9 Dm9 Bb7 Fa Gm7 C9'), Y('Bb7 Bb7 Fa Fa Gm7 Gm7 As A'), Y('Dm9 C9 Bb7 Am7 Gm7 Fa Bb7 C9'), Y('Bb7 C9 Dm9 F Gm7 Bb7 As Am7')],
  kriz: [Y('Dm Dm EbD EbD Dm Dm AD AD'), Y('GmD GmD Dm Dm BbD EbD As A'), Y('Dm Dm Bbm Bbm Gm Gm As A'), Y('Dm EbD Dm BbD GmD EbD AD A')],
  savas: [Y('Dm Dm Bb Bb Gm Gm A A'), Y('Dm F C Gm Dm F Bb A'), Y('Dm Dm Eb Eb Dm Dm As A'), Y('Bb C Dm Dm Bb C Dm A'), Y('Dm C Bb A Gm F Eb A')],
  son: [Y('Dm Bb F C Dm Bb Gm A'), Y('Bb C Dm F Bb C As A'), Y('Dm C Bb A Dm C Bb As'), Y('Gm Dm Bb F Gm Dm As A')],
};
YURUYUS.hesap = [YURUYUS.son[0], YURUYUS.son[2], YURUYUS.savas[2], YURUYUS.savas[3], YURUYUS.savas[4]];

/** Ezgiler dört ölçü: [vuruş, uzunluk, derece]. 0 re, 4 la, 7 üst re. Ana tema: beşli sıçrar, basamak basamak dengeye iner. */
const TEMA = {
  soru: [[0, 1.5, 0], [1.5, 2.5, 4], [4, 1, 3], [5, 1, 2], [6, 2, 1], [8, 1.5, 2], [9.5, 0.5, 3], [10, 2, 4], [12, 3, 3]],
  cevap: [[0, 1.5, 4], [1.5, 2.5, 7], [4, 1, 6], [5, 1, 5], [6, 2, 4], [8, 1.5, 3], [9.5, 0.5, 2], [10, 1, 1], [11, 1, 2], [12, 3.5, 0]],
  genis: [[0, 3, 0], [3, 1, 2], [4, 3.5, 4], [8, 3, 3], [11, 1, 2], [12, 3.5, 1]],
  ters: [[0, 1.5, 7], [1.5, 2.5, 3], [4, 1, 4], [5, 1, 5], [6, 2, 6], [8, 1.5, 5], [9.5, 0.5, 4], [10, 2, 3], [12, 3.5, 4]],
  yanki: [[0, 0.5, 7], [0.5, 0.5, 4], [1, 2.5, 3], [6, 2, 2], [8, 0.5, 4], [8.5, 0.5, 2], [9, 2.5, 0]],
  gerilim: [[0, 3, 0], [3, 1, -1], [4, 3.5, 0], [8, 2, 2], [10, 1, 1], [11, 1, 0], [12, 3.5, 1]],
  inis: [[0, 2, 4], [2, 2, 3], [4, 3.5, 2], [8, 2, 2], [10, 2, 1], [12, 3.5, 0]],
};
const DERECE = [0, 2, 3, 5, 7, 8, 10];
/** Bölüm başına iki cümle: [ilk dört ölçü, son dört ölçü]. Boş olan susar: müzik nefes alır. */
const CUMLE = {
  sakin: [['soru', 'cevap'], ['', 'yanki'], ['genis', ''], ['ters', 'cevap'], ['', ''], ['yanki', 'inis'], ['genis', 'cevap'], ['ters', ''], ['', 'inis'], ['soru', 'yanki']],
  kriz: [['gerilim', ''], ['', 'inis'], ['', ''], ['gerilim', 'inis'], ['', 'gerilim'], ['inis', ''], ['yanki', 'gerilim']],
  savas: [['soru', 'cevap'], ['', 'gerilim'], ['genis', 'cevap'], ['', ''], ['ters', 'inis'], ['genis', ''], ['gerilim', 'cevap'], ['', 'soru']],
  son: [['soru', 'cevap'], ['genis', 'cevap'], ['ters', 'cevap'], ['', 'inis'], ['yanki', 'soru'], ['soru', 'inis'], ['genis', 'ters']],
};
CUMLE.hesap = CUMLE.savas.filter(x => x[0] || x[1]);

/** Bir vuruş (sn). Ölçü dört vuruş. */
export const VURUS = { sakin: 60 / 66, kriz: 60 / 78, savas: 60 / 104, son: 60 / 84, hesap: 60 / 112 };
const TEL_KALIP = [[0, , 2, , 1, , 3, ,], [0, 2, 3, , , 2, , 1], [, , 3, , 2, , 1, ,], [0, , , 3, , , 2, ,], [0, , 1, 2, , 3, , ,], [, 1, , 2, , 3, , 0]];
const YAY_KALIP = [[0, 0, 0, 1, 0, 0, 2, 0], [0, 0, 1, 0, 0, 1, 0, 2], [0, 1, 0, 0, 1, 0, 2, 1], [0, 0, 2, 0, 0, 2, 0, 1]];
const YAY_GUC = [1, 0.55, 0.6, 0.95, 0.55, 0.6, 0.9, 0.6];
/** Davul: [vuruş, güç, çalgı]; D dip, T tok. Sayı büyüdükçe kalabalık. */
const DAVUL_KALIP = [
  [[0, 1, 'D'], [1.5, 0.6, 'D'], [3, 0.8, 'D']], [[0, 1, 'D'], [1.5, 0.55, 'T'], [2, 0.8, 'D'], [3.5, 0.6, 'T']], [[0, 1, 'D'], [0.75, 0.5, 'T'], [1.5, 0.8, 'D'], [2.5, 0.55, 'T'], [3, 0.85, 'D'], [3.5, 0.55, 'T']],
  [[0, 1, 'D'], [0.5, 0.45, 'T'], [1, 0.55, 'T'], [1.5, 0.85, 'D'], [2.5, 0.6, 'T'], [3, 0.9, 'D'], [3.25, 0.45, 'T'], [3.5, 0.65, 'T']],
];
const DOLGU = [[2, 0.6, 'T'], [2.5, 0.7, 'T'], [3, 0.8, 'D'], [3.25, 0.6, 'T'], [3.5, 0.85, 'D'], [3.75, 0.7, 'T']];

/** Beste yazarı. Sesle işi yoktur: her çağrıda bir ölçünün notalarını verir. Aynı tohum aynı müziği yazar. */
export function besteci(tohum = 1) {
  let z = (tohum >>> 0) || 1; const r = () => { z ^= z << 13; z >>>= 0; z ^= z >>> 17; z ^= z << 5; z >>>= 0; return z / 4294967296; };
  const gecmis = {}; /** Son kullanılanları dışarıda bırakan seçim. */
const sec = (ad, L) => { const g = gecmis[ad] ??= [], A = L.map((_, i) => i).filter(i => !g.includes(i)), i = A[r() * A.length | 0]; g.push(i); if (g.length > Math.min(L.length - 1, Math.ceil(L.length / 2))) g.shift(); return L[i]; };
  let hal = '', olcu = 0, bolum = -1, B = null, ses = [57, 62, 65, 69];
  const yeniBolum = () => {
    bolum++; const nefes = bolum > 0 && bolum % 4 === 3;
    B = { nefes, yol: [...sec('y' + hal, YURUYUS[hal]).slice(0, 4), ...sec('z' + hal, YURUYUS[hal]).slice(4)], // ilk ve son yarı ayrı yürüyüşten gelir
       cumle: nefes && hal !== 'savas' && hal !== 'hesap' ? ['', ''] : sec('c' + hal, CUMLE[hal]), tel: [sec('t', TEL_KALIP), sec('t', TEL_KALIP)], yay: sec('o', YAY_KALIP), davul: r(), usta: r() < 0.5 };
  };
  /** Akoru en yakın yere dizer: sesler sıçramaz, kayar. */
  const diz = (a, n) => { const P = [...new Set(a.slice(1))]; let en = null, ep = 1e9; for (let bas = 53; bas <= 62; bas++) { const L = []; let m = bas; while (L.length < n && m < 80) { const p = ((m - 62) % 12 + 12) % 12; if (P.includes(p) && (!L.length || m - L[L.length - 1] > 2)) { L.push(m); m += 3; } else m++; } if (!L.length || new Set(L.map(x => x % 12)).size < Math.min(3, P.length)) continue; const puan = L.reduce((t, x, i) => t + Math.abs(x - (ses[i] ?? x)), 0) + Math.abs(L[0] - 57) * 0.6 + r() * 1.5; if (puan < ep) { ep = puan; en = L; } } return ses = en ?? ses; };
  /** Temanın notasını akora oturtur: uzun notalar akor sesine çekilir, la majörde do diyezleşir. */
  const oturt = (d, uz, a) => { let y = DERECE[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7); const P = a.slice(1), p = ((y % 12) + 12) % 12; if (P.includes(11) && p === 10) y++; else if (uz >= 1.5 && !P.includes(p)) for (const k of [-1, 1, -2, 2]) if (P.includes(((y + k) % 12 + 12) % 12)) { y += k; break; } return 62 + y; };
  return {
    get bolum() { return B; },
    /** Yeni hâl: bölüm baştan kurulur. */
    hal(h) { hal = h; olcu = 0; bolum = -1; },
    /** Sıradaki ölçü. gerilim 0–1. Dönen: { vurus, olay: [{ c, m, t, u, v, p }] }; t ve u vuruş, p yön (-1, 0, 1). */
    olcu(g = 0.4) {
      const i = olcu % 8; if (!i) yeniBolum(); const ilk = olcu < 1; olcu++;
      const a = AKOR[B.yol[i]], sonraki = B.yol[(i + 1) % 8], once = i ? B.yol[i - 1] : '', N = [], ek = (c, m, t, u, v, p = 0) => N.push({ c, m, t: Math.max(0, t + (r() - 0.5) * 0.018), u, v: v * (0.93 + r() * 0.14), p }), S = hal === 'savas' || hal === 'hesap', kok = 38 + a[0] - (a[0] > 6 ? 12 : 0);
      const kabar = 0.88 + 0.12 * Math.sin((i + 0.5) / 8 * Math.PI), V = diz(a, S ? 3 : 4);
      // Yatak: aynı akor sürüyorsa yeniden vurmaz, uzun tutar
      if (a !== AKOR[once] || !i) { const uz = a === AKOR[sonraki] && i < 7 ? 8 : 4; V.forEach((m, k) => ek('yatak', m, 0, uz + (S ? 0.1 : 0.5), (S ? 0.44 : hal === 'kriz' ? 0.44 : 0.52) * kabar, [-1, 1, 0, -1][k])); }
      // Bas
      if (S) for (const [t, u, v] of g > 0.55 ? [[0, 1.4, 1], [1.5, 1.4, 0.8], [3, 0.5, 0.8], [3.5, 0.5, 0.7]] : [[0, 1.4, 1], [1.5, 1.4, 0.75], [3, 1, 0.8]]) ek('bas', kok + (t === 3.5 ? 12 : 0), t, u, 0.54 * v);
      else if (hal === 'kriz') for (const t of g > 0.5 ? [0, 0.5, 2, 2.5] : [0, 0.5]) ek('bas', kok, t, t % 1 ? 1.4 : 0.45, t % 1 ? 0.42 : 0.56);
      else if (hal === 'son') { ek('bas', kok, 0, 1.8, 0.58); ek('bas', kok, 2, 1, 0.4); if (g > 0.4) ek('bas', kok + 7 > 50 ? kok : kok + 7, 3, 0.9, 0.36); }
      else { ek('bas', kok, 0, 3.6, 0.46); if (!B.nefes && g > 0.35 && i % 2) ek('bas', kok + 12 > 50 ? kok : kok + 12, 2.5, 1.3, 0.24); }
      // Tel: barışta ırmak gibi akar, krizde iki komşu ses arasında sallanır, son perdede saat gibi işler
      if (hal === 'sakin') { const K = B.tel[i >> 2]; K.forEach((q, k) => { if (q !== undefined && r() < (B.nefes ? 0.35 : 0.62 + g * 0.35)) ek('tel', V[q % V.length] + (q > 2 || r() < 0.12 ? 12 : q < 1 ? 0 : 12), k / 2, 2, (k % 4 ? 0.2 : 0.27) * kabar, k % 2 ? 1 : -1); }); }
      else if (hal === 'kriz') { if (i % 2 === 0 || g > 0.6) for (const [k, m] of [[0, 74], [1, 75], [2.5, 74]]) if (r() < 0.8) ek('tel', a.includes(11) && a[1] !== 8 ? m - 1 : m, k + 0.5, 2, 0.17, k % 2 ? 1 : -1); }
      else if (hal === 'son') for (let k = 0; k < 8; k++) if (k % 2 === 0 || g > 0.45) ek('tel', V[[0, 2, 1, 3][k % 4] % V.length] + 12, k / 2, 1.2, k % 4 ? 0.15 : 0.22, k % 2 ? 1 : -1);
      // Yaylı vuruşlar
      if (S || (hal === 'son' && g > 0.6)) { const K = B.yay, seyrek = B.nefes && i < 4; for (let k = 0; k < 8; k++) if (!seyrek || k % 3 === 0) { const s = [kok + 12, kok + 19, kok + 24][K[k]]; ek('yay', s > 70 ? s - 12 : s, k / 2, 0.5, (S ? 0.56 : 0.28) * YAY_GUC[k], -1); if (g > 0.5 && YAY_GUC[k] > 0.8) ek('yay', V[1] + 12, k / 2, 0.5, S ? 0.32 : 0.2, 1); } }
      // Vurmalılar
      const vur = (L, v) => { for (const [t, q, c] of L) ek(c === 'D' ? 'davul' : 'tok', 60, t, 1, q * v, c === 'D' ? 0 : t % 1 ? 1 : -1); };
      if (S) { const dz = Math.min(3, Math.floor(g * 3 + B.davul * 1.2)); vur(B.nefes && i < 4 ? DAVUL_KALIP[0] : i === 7 ? [...DAVUL_KALIP[Math.min(1, dz)].filter(x => x[0] < 2), ...DOLGU] : DAVUL_KALIP[dz], 0.52 + g * 0.16); if (!i) ek('zil', 60, 0, 1, 0.42, 1); }
      else if (hal === 'kriz') { vur([[0, 0.55, 'D'], [0.5, 0.36, 'D']], 0.8); for (let k = 0; k < 4; k++) if (g > 0.25) ek('saat', k % 2 ? 57 : 60, k, 1, k ? 0.2 : 0.28, 1); if (i === 7) ek('kabarma', 60, 1.2, 1, 0.26); }
      else if (hal === 'son') { vur(i % 2 ? [[0, 0.6, 'D'], [2.5, 0.35, 'T'], [3, 0.5, 'D']] : [[0, 0.7, 'D'], [3, 0.4, 'T']], 0.62 + g * 0.2); for (let k = 0; k < 4; k++) ek('saat', k % 2 ? 57 : 60, k + 0.5, 1, 0.14, 1); if (i === 7) { ek('kabarma', 60, 0.6, 1, 0.34); vur(DOLGU.slice(2), 0.42); } if (!i && !ilk) ek('zil', 60, 0, 1, 0.24, 1); }
      else if (g > 0.6 && i % 2 === 0) vur([[0, 0.35, 'D']], 0.7);
      // Ezgi
      const ad = ilk ? '' : B.cumle[i >> 2];
      if (ad) { const b = (i & 3) * 4, tel = hal === 'sakin' && (ad === 'yanki' || (B.usta && i < 4)), kay = hal === 'kriz' ? -12 : 0; for (const [t, u, d] of TEMA[ad]) if (t >= b && t < b + 4) { const m = oturt(d, u, a) + kay; if (tel) ek('tel', m + 12, t - b, 2.4, 0.4, 0); else { ek('ezgi', m, t - b, u, (S ? 0.62 : hal === 'son' ? 0.56 : hal === 'kriz' ? 0.42 : 0.36) * kabar, 0); if ((S || hal === 'son') && g > 0.5) ek('ezgi', m - 12, t - b, u, 0.36, -1); } } }
      return { vurus: VURUS[hal], olay: N, akor: B.yol[i], ezgi: ad };
    },
  };
}

/** Uzayan çalgılar: [giriş, çıkış] sn. Ötekiler kendi kuyruğuyla söner. */
const UZAR = { yatak: [0.5, 1.3], ezgi: [0.07, 0.28], bas: [0.006, 0.16] };
/** Hâl başına yol düzeyi: katman sayısı artınca toplam taşmasın. */
const DUZEY = { sakin: 0.82, kriz: 0.9, savas: 1.05, son: 0.95, hesap: 1.08 };
/** Hangi hâl hangi çalgıyı ister: gerekmeyen pişmez. */
const TAKIM = { sakin: ['yatak', 'bas', 'tel', 'ezgi', 'davul'], kriz: ['yatak', 'bas', 'davul', 'saat', 'tel', 'ezgi', 'kabarma'], savas: ['davul', 'tok', 'yay', 'bas', 'yatak', 'zil', 'ezgi'], son: ['yatak', 'bas', 'davul', 'tok', 'saat', 'tel', 'ezgi', 'zil', 'kabarma', 'yay'], hesap: ['davul', 'tok', 'yay', 'bas', 'yatak', 'zil', 'ezgi'] };
/** Sakinden gergine. */
export const SIRA = ['', 'sakin', 'son', 'kriz', 'savas', 'hesap'];

/** Müzik çalar: besteyi ses belleğindeki çalgılarla `cikis`e dizer. */
export function muzikKur(c, cikis, { tohum = 1 + (Math.random() * 1e9 | 0), enCok = 44 } = {}) {
  const B = besteci(tohum), bellek = {}, kapan = new Set();
  let hal = '', ger = 0.4, gerHedef = 0.4, sonraki = 0, bas = 0, vurus = 1, K = null, kuyruk = [], sayi = 0, olcu = 0, atlanan = 0;
  const hazirla = ad => bellek[ad] ??= (() => { const T = MUZIK_CALGI[ad], o = { L: [] }; o.soz = (async () => { for (const m of T.kok) { const b = await pisir({ ...T, ciz: (A, t) => T.ciz(A, t, m) }); if (b) o.L.push([m, b]); await new Promise(r => setTimeout(r, 4)); } })().catch(() => { delete bellek[ad]; }); return o; })();
  const isit = async h => { for (const a of TAKIM[h] ?? []) await hazirla(a).soz; };
  /** Bir hâlin yolu: kendi genliği ve üç yönü vardır; geçişte eski yol sönerken yenisi açılır. */
  const yolAc = (t, sure) => { const g = c.createGain(), P = [-0.5, 0, 0.5].map(p => { if (!p || !c.createStereoPanner) return g; const s = c.createStereoPanner(); s.pan.value = p; s.connect(g); return s; }); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(DUZEY[hal], t + sure); g.connect(cikis); return { g, P, S: new Set() }; };
  const yolKapat = (Y, t, sure) => { const p = Y.g.gain; if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else p.cancelScheduledValues(t); p.setTargetAtTime(0, t, sure / 4); for (const s of Y.S) try { s.stop(t + sure * 1.4); } catch {} kapan.add(Y); Y.bit = t + sure * 1.4 + 0.2; };
  const cal = (n, zaman) => {
    const o = bellek[n.c], T = UZAR[n.c]; if (!o?.L.length) return; if (sayi >= enCok) { atlanan++; return; }
    let en = o.L[0]; for (const x of o.L) if (Math.abs(x[0] - n.m) < Math.abs(en[0] - n.m)) en = x;
    const s = c.createBufferSource(), g = c.createGain(), t = Math.max(zaman, c.currentTime + 0.005), Yl = K; s.buffer = en[1]; s.playbackRate.value = 2 ** ((n.m - en[0]) / 12);
    if (T) { const [ac, sal] = T, son = t + Math.max(ac + 0.02, n.u), d = en[1].dongu; if (d) { s.loop = true; s.loopStart = d[0]; s.loopEnd = d[1]; } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(n.v, t + ac); g.gain.setValueAtTime(n.v, son); g.gain.setTargetAtTime(0, son, sal / 3); s.start(t); s.stop(son + sal * 2); }
    else { g.gain.value = n.v; s.start(t); }
    s.connect(g).connect(Yl.P[n.p + 1]); sayi++; Yl.S.add(s); s.onended = () => { sayi--; Yl.S.delete(s); s.disconnect(); g.disconnect(); };
  };
  return {
    isit,
    /** Hâl ve gerilim. Yükselen hâl bir sonraki vuruşta girer, sakinleşen hâl uzun sönerek değişir. */
    hal(h, g) {
      if (g !== undefined) gerHedef = Math.max(0, Math.min(1, g)); if (!(h in TAKIM)) h = ''; if (h === hal) return;
      const t = c.currentTime + 0.05, sert = SIRA.indexOf(h) > SIRA.indexOf(hal), eski = K;
      let g0 = t + 0.05; if (eski) { while (bas < t) bas += vurus; g0 = Math.max(t, Math.min(bas, t + 1)); for (const [z, n] of kuyruk) if (z < g0) cal(n, z); yolKapat(eski, g0, h ? (sert ? 1 : 2.6) : 1.6); }
      K = null; kuyruk = []; hal = h; ger = gerHedef; if (!h) return; B.hal(h); K = yolAc(g0, sert ? 0.35 : eski ? 0.7 : 1.6); sonraki = g0; vurus = VURUS[h]; void isit(h).then(() => isit('son')); // önce gereken takım, ardından ötekiler: savaş çıkınca beklenmez
    },
    /** Ölçü bir önceden yazılır, notalar çalınmalarına `ufuk` sn kala dizilir; oyun takılsa da müzik takılmaz. Saniyede birkaç kez çağrılır. */
    tik(ufuk = 0.55) {
      const t = c.currentTime; for (const Y of kapan) if (t > Y.bit) { Y.g.disconnect(); for (const p of Y.P) if (p !== Y.g) p.disconnect(); kapan.delete(Y); }
      if (!K || !hal || !bellek[TAKIM[hal][0]]?.L.length) { if (sonraki < t) sonraki = t + 0.1; return; }
      if (sonraki < t - 0.05) { sonraki = t + 0.08; kuyruk = []; }
      while (sonraki < t + ufuk) { ger += Math.max(-0.12, Math.min(0.2, gerHedef - ger)); const o = B.olcu(ger); vurus = o.vurus; bas = sonraki; for (const n of o.olay) kuyruk.push([sonraki + n.t * vurus, { ...n, u: n.u * vurus }]); kuyruk.sort((a, b) => a[0] - b[0]); sonraki += vurus * 4; olcu++; }
      while (kuyruk.length && kuyruk[0][0] < t + ufuk) { const [z, n] = kuyruk.shift(); if (z > t - 0.15) cal(n, z); }
    },
    durum: () => ({ hal, gerilim: +ger.toFixed(2), olcu, ses: sayi, atlanan, yol: kapan.size + (K ? 1 : 0), bellek: Object.values(bellek).reduce((n, o) => n + o.L.reduce((m, [, b]) => m + b.length * 4 * b.numberOfChannels, 0), 0) }),
  };
}
