// Cepheler: iki ülkenin gerçek ortak sınırından (ya da en yakın kıyılarından) başlar, derinlik arttıkça başkente yürür.
import * as T from 'three';
import { bayrak } from './bayrak.js';
/** Bayrağın haritaya serilen dokusu; ülke başına bir kez çizilir. */
const bayD = {}, BOS = new T.DataTexture(new Uint8Array(4), 1, 1); BOS.needsUpdate = true;
function bayrakDoku(id) {
  if (id in bayD) return bayD[id]; const s = bayrak(id); if (!s) return bayD[id] = null;
  const cv = document.createElement('canvas'); cv.width = 192; cv.height = 128; const t = bayD[id] = new T.CanvasTexture(cv), im = new Image(); t.flipY = false; t.colorSpace = T.NoColorSpace; t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.hazir = false;
  im.onload = () => { cv.getContext('2d').drawImage(im, 0, 0, 192, 128); t.hazir = true; t.needsUpdate = true; }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="128" ')); return t;
}
export function cepheKur({ sahne, yer, U, halkalar, merkez }) {
  const nokta = {}, onb = {};
  const noktalar = id => nokta[id] ??= halkalar(id).flatMap(r => { const a = []; for (let i = 0; i < r.length; i += 2) a.push([r[i] / 100, r[i + 1] / 100, r[i] + ',' + r[i + 1]]); return a; });
  const seyrek = (L, n) => { const k = Math.max(1, L.length / n); const o = []; for (let i = 0; i < L.length; i += k) o.push(L[i | 0]); return o; };
  const uz = (P, x, z) => { let m = 1e9; for (const p of P) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
  /** Yol üçüncü ülkeden geçiyorsa cephe onun sınırından açılır: daha önce saklanan "en yakın nokta" kaydının yerine geçer. a: yürüyen, b: hedef. */
  const kapiler = {}, kapi = (a, b, via) => { const k = a < b ? a + b : b + a; if (!via || kapiler[k]?.[2] === via) return; const e = sinir(a, b); if (!e.deniz && !kapiler[k]) return; const S = sinir(via, b); if (S.deniz) return; kapiler[k] = [a, b, via]; onb[k] = { deniz: false, [a]: e[a], [b]: S[b] }; };
  // Sınır: ortak noktalar; ortak kara sınırı yoksa birbirine en yakın iki kıyı
  function sinir(a, b) {
    const k = a < b ? a + b : b + a; if (onb[k]) return onb[k]; const B = new Set(noktalar(b).map(p => p[2])), O = noktalar(a).filter(p => B.has(p[2]));
    if (O.length >= 2) return onb[k] = { deniz: false, [a]: O, [b]: O };
    const A = seyrek(noktalar(a), 500), C = seyrek(noktalar(b), 500); let m = 1e9, pa = A[0], pb = C[0]; for (const p of A) for (const q of C) { const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (d < m) { m = d; pa = p; pb = q; } }
    const kiyi = (id, p) => { const L = noktalar(id).filter(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 3.2); return L.length ? L : [p]; }; m = Math.sqrt(m);
    const f = Math.min(.5, 7 / Math.max(m, .01)); return onb[k] = { deniz: true, uzak: m, [a]: kiyi(a, pa), [b]: kiyi(b, pb), orta: [pb[0] + (pa[0] - pb[0]) * f, pb[1] + (pa[1] - pb[1]) * f] };
  }
  const pv = 'attribute vec2 uv2;varying vec2 v;varying vec2 w;void main(){v=uv2;w=position.xz;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}';
  const pf = `uniform sampler2D dk,nz,bay;uniform vec4 bk;uniform float bv;uniform vec2 tara;uniform float der,eski,uz,t,ben,sab,op;uniform vec3 renk;varying vec2 v;varying vec2 w;
void main(){vec2 s=texture2D(dk,v).rg;float n=texture2D(nz,w*.045).r-.5,g=max(der,uz*.007);float d=s.r+n*min(der,2.2)*.75;
float ic=1.-smoothstep(g-uz*.0015,g+uz*.0015,d);
if(sab>.5){float cs=1.-smoothstep(uz*.0012,uz*.0028,abs(d-g));vec3 c=mix(renk,vec3(1.,.96,.86),cs*.75);float a=max(ic*.5,cs*.85)*smoothstep(.3,.6,s.g)*op;if(tara.y>0.){float q=fract((w.x+w.y)/2.6);a*=1.5*step(tara.x,q)*step(q,tara.y);}if(a<.01)discard;gl_FragColor=vec4(c,a);return;}
// cephe: ince ak çekirdek, içeride sahibin rengi, dışarıda kor; çizgi boyunca yanıp sönen ateş
float kor=texture2D(nz,w*.21+vec2(t*.05,-t*.037)).g*texture2D(nz,w*.34-vec2(t*.041,t*.06)).b;kor=smoothstep(.22,.5,kor);
float x=(d-g)/uz,e=x/.0021,cz=exp(-e*e),ici=exp(min(x,0.)/.02)*ic,disi=exp(-max(x,0.)/.009)*(1.-ic); // üs sınırsız kalırsa büyük ülkede sonsuz × 0 çıkar, harita kararır
float se=smoothstep(.42,.58,fract((w.x+w.y)/(uz*.03)-t*.05))-.5;float a=ic*(.3+se*.09)*step(.05,der)+ici*.4+disi*(.3+kor*.5)+cz*.95;
vec3 c=mix(renk,renk*1.25+.12,ici);c=mix(c,mix(vec3(.95,.34,.12),vec3(1.,.72,.3),kor),disi*(1.-ic));c=mix(c,mix(vec3(1.,.95,.84),vec3(1.,.74,.34),kor*.8),cz);
// yeni alınan şerit bir süre parlar
float ye=step(eski,d)*ic*smoothstep(uz*.004,uz*.016,der-eski);c=mix(c,renk*1.3+.22,ye*.7);a+=ye*(.26+.1*sin(t*5.-d*3.));
a*=mix(.58,1.,ben);
// ilerleyen ülkenin bayrağı: işgal edilen yerin tamamına yarı saydam serilir, cephe çizgisine doğru söner
if(bv>.5){vec2 q=(w-bk.xy)/bk.zw+.5;float bi=ic*(1.-ici*.6)*step(.05,der);vec3 br=texture2D(bay,clamp(q,.01,.99)).rgb;float ba=.5*bi;c=mix(c,br,ba/max(ba+a*(1.-ba),.001));a=ba+a*(1.-ba);}
a*=smoothstep(.3,.6,s.g)*op;if(a<.01)discard;gl_FragColor=vec4(c,min(a,1.));}`;
  /** Ülkenin yüzölçümünü sınırdan içeri doğru sayar: q[i] = toprağın %i kadarını kaplayan derinlik. */
  const pay = {};
  function derinlikler(id, S, an) {
    if (pay[an]) return pay[an]; const N = noktalar(id); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of N) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const W = 128, cv = document.createElement('canvas'); cv.width = cv.height = W; const g = cv.getContext('2d', { willReadFrequently: true }); g.beginPath(); for (const r of halkalar(id)) { for (let i = 0; i < r.length; i += 2) g[i ? 'lineTo' : 'moveTo']((r[i] / 100 - x0) / (x1 - x0) * W, (r[i + 1] / 100 - z0) / (z1 - z0) * W); g.closePath(); } g.fill('evenodd');
    const m = g.getImageData(0, 0, W, W).data, L = []; for (let j = 0, k = 0; j < W; j++) for (let i = 0; i < W; i++, k++) if (m[k * 4 + 3] > 127) L.push(uz(S, x0 + (i + .5) / W * (x1 - x0), z0 + (j + .5) / W * (z1 - z0))); L.sort((a, b) => a - b); if (!L.length) L.push(1);
    return pay[an] = Array.from({ length: 101 }, (_, i) => i ? L[Math.min(L.length - 1, Math.ceil(L.length * i / 100) - 1)] : 0);
  }
  function alan(kaybeden, P, renk, ben, sabit = 0, kazanan = '') {
    const N = noktalar(kaybeden), S = seyrek(P, 70), c = merkez(kaybeden), enUzak = Math.max(...seyrek(N, 200).map(p => uz(S, p[0], p[1]))), Q = derinlikler(kaybeden, S, kaybeden + P[0][2] + P.length), derinlik = p => { p = Math.min(100, Math.max(0, p * 100)); const i = Math.min(99, p | 0); return Q[i] + (Q[i + 1] - Q[i]) * (p - i); }, D = Math.min(enUzak, sabit ? derinlik(sabit) + 1.2 : Math.max(Q[100], 1.2)); // savaşta cephe bütün ülkeyi geçebilir: %60 ilerleme haritada da %60'tır
    const xs = P.map(p => p[0]), zs = P.map(p => p[1]), nx = N.map(p => p[0]), nz = N.map(p => p[1]), mn = a => a.reduce((x, y) => Math.min(x, y), 1e9), mx = a => a.reduce((x, y) => Math.max(x, y), -1e9);
    const x0 = Math.max(mn(xs) - D - 1, mn(nx) - .3), x1 = Math.min(mx(xs) + D + 1, mx(nx) + .3), z0 = Math.max(mn(zs) - D - 1, mn(nz) - .3), z1 = Math.min(mx(zs) + D + 1, mx(nz) + .3), en = Math.max(x1 - x0, z1 - z0), W = Math.round(Math.min(340, Math.max(200, en * 4)));
    const cv = document.createElement('canvas'); cv.width = cv.height = W; const g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.beginPath(); for (const r of halkalar(kaybeden)) { for (let i = 0; i < r.length; i += 2) g[i ? 'lineTo' : 'moveTo']((r[i] / 100 - x0) / (x1 - x0) * W, (r[i + 1] / 100 - z0) / (z1 - z0) * W); g.closePath(); } g.fill(); const m = g.getImageData(0, 0, W, W).data; cv.width = cv.height = 0; const d = new Uint16Array(W * W * 2), uzak = kazanan ? new Float32Array(W * W) : null, ic = new Uint8Array(W * W), H = T.DataUtils.toHalfFloat;
    for (let j = 0, k = 0; j < W; j++) for (let i = 0; i < W; i++, k++) { const a = m[k * 4 + 3]; d[k * 2] = H(a || (k & 1) === 0 ? uz(S, x0 + (i + .5) / W * (x1 - x0), z0 + (j + .5) / W * (z1 - z0)) : 0); d[k * 2 + 1] = H(a / 255); if (!a && (k & 1)) d[k * 2] = d[k * 2 - 2]; ic[k] = a > 127 ? 1 : 0; if (uzak) uzak[k] = ic[k] ? T.DataUtils.fromHalfFloat(d[k * 2]) : 1e9; }
    const dk = new T.DataTexture(d, W, W, T.RGFormat, T.HalfFloatType); dk.minFilter = dk.magFilter = T.LinearFilter; dk.needsUpdate = true;
    const n = en > 60 ? 110 : 64, G = new T.PlaneGeometry(1, 1, n, n), p = G.attributes.position, q = new Float32Array(p.count * 2); for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++, k++) { const x = x0 + i / n * (x1 - x0), z = z0 + j / n * (z1 - z0); p.setXYZ(k, x, yer(x, z) + .04, z); q[k * 2] = i / n; q[k * 2 + 1] = j / n; } G.setAttribute('uv2', new T.BufferAttribute(q, 2));
    const M = new T.ShaderMaterial({ uniforms: { dk: { value: dk }, nz: U.nz, uz: U.uz, t: U.t, der: { value: 0 }, eski: { value: -1 }, op: { value: 1 }, ben: { value: ben ? 1 : 0 }, sab: { value: sabit ? 1 : 0 }, bay: { value: BOS }, bv: { value: 0 }, bk: { value: new T.Vector4(0, 0, 1, 1) }, tara: { value: new T.Vector2(0, 0) }, renk: { value: new T.Color(renk) } }, transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, vertexShader: pv, fragmentShader: pf }); M.uniforms.renk.value.convertLinearToSRGB();
    const o = new T.Mesh(G, M); o.renderOrder = sabit ? 1.5 : 2; o.frustumCulled = false; sahne.add(o);
    // Sınırı boydan boya sırala, yuvalar başkente doğru yelpaze gibi yürüsün; ülkenin dışına düşen daha dar açıyı dener
    const ox = xs.reduce((a, b) => a + b, 0) / xs.length, oz = zs.reduce((a, b) => a + b, 0) / zs.length; let xx = 0, zz = 0, xz = 0; for (const e of P) { const a = e[0] - ox, b = e[1] - oz; xx += a * a; zz += b * b; xz += a * b; } const ac = .5 * Math.atan2(2 * xz, xx - zz), ca = Math.cos(ac), sa = Math.sin(ac), sr = P.map(e => [(e[0] - ox) * ca + (e[1] - oz) * sa, e]).sort((a, b) => a[0] - b[0]), boy = sr[sr.length - 1][0] - sr[0][0];
    let asil = 0, yay = -1, yB = 0, yH = 0, yS = 1;
    // Çizilen çizgiyle aynı kural: gürültülü kenar dahil, nokta bu bölgenin içinde mi
    const gt = U.nz.value.image, gurultu = (x, z) => { const n = gt.width, a = (x * .045 % 1 + 1) % 1 * n - .5, b = (z * .045 % 1 + 1) % 1 * n - .5, i = Math.floor(a), j = Math.floor(b), f = a - i, h = b - j, q = (i, j) => gt.data[(((j % n + n) % n) * n + (i % n + n) % n) * 4] / 255; return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - h) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * h - .5; };
    // Bayrak, o an işgal edilen yerin kutusuna oturur; oranı en çok üçte bir bozulur
    const doku = kazanan ? bayrakDoku(kazanan) : null; let bayDer = -1;
    const bayrakYay = k => {
      if (!doku) return; const u = M.uniforms; u.bv.value = doku.hazir && k > .05 ? 1 : 0; if (doku.hazir) u.bay.value = doku; if (Math.abs(k - bayDer) < .02 * Math.max(k, 1)) return; bayDer = k;
      let a = W, b = -1, c = W, e = -1; for (let j = 0; j < W; j += 2) for (let i = 0; i < W; i += 2) if (uzak[j * W + i] < k) { if (i < a) a = i; if (i > b) b = i; if (j < c) c = j; if (j > e) e = j; } if (b < 0) return;
      const bx = (x1 - x0) / W, bz = (z1 - z0) / W; let en2 = (b - a + 2) * bx, boy2 = (e - c + 2) * bz; if (en2 < boy2) en2 = boy2; if (en2 > boy2 * 2) boy2 = en2 / 2; u.bk.value.set(x0 + (a + b + 1) / 2 * bx, z0 + (c + e + 1) / 2 * bz, en2, boy2);
    };
    return { D, boy, derinlik: p => Math.min(D, derinlik(p)), icinde: (x, z) => { const r = asil; return r > 0 && uz(S, x, z) + gurultu(x, z) * Math.min(r, 2.2) * .75 < r; }, orta: [ox, oz], ayarla: (k) => { asil = k; if (yay < 0) { M.uniforms.der.value = k; if (M.uniforms.eski.value < 0 || M.uniforms.eski.value > k) M.uniforms.eski.value = k; } }, der: () => asil,
      /** Renk sınırdan içeri yayılır; sahiplik (`icinde`) baştan tamdır, yalnız görüntü gecikir. */
      yayil(hedef = asil, sn = 2.2) { yay = 0; yB = Math.max(0, sabit ? 0 : M.uniforms.der.value); yH = hedef; yS = sn; M.uniforms.der.value = yB; },
      /** Bittiğinde true döner. Yavaş izleyen `eski`, yeni alınan toprağı parlak gösterir. */
      tik(dt) { const u = M.uniforms; bayrakYay(u.der.value); u.eski.value += (u.der.value - u.eski.value) * Math.min(1, dt * .28); if (yay < 0) return true; yay = Math.min(1, yay + dt / yS); const f = 1 - (1 - yay) ** 2; u.der.value = yB + (yH - yB) * f; if (yay >= 1) yay = -1; return yay < 0; },
      /** Alanı eğik şeritlere böler: ortak yönetilen ülkede her ortağın rengi payı genişliğinde görünür. */
      tara: (a, b) => M.uniforms.tara.value.set(a, b), saydam: v => { M.uniforms.op.value = v; }, goster: v => { o.visible = v; }, sil() { sahne.remove(o); G.dispose(); M.dispose(); dk.dispose(); },
      yuva(i, n, k) { const u = sr[0][0] + boy * (i + .5) / n; let e = sr[0]; for (const f of sr) if (Math.abs(f[0] - u) < Math.abs(e[0] - u)) e = f; const q = e[1]; let x, z, yx, yz; for (const yay of k > 1.5 ? [1.15, .8, .4] : [.4]) { const hx = c[0] + (q[0] - ox) * yay, hz = c[1] + (q[1] - oz) * yay, L = Math.hypot(hx - q[0], hz - q[1]) || 1; yx = (hx - q[0]) / L; yz = (hz - q[1]) / L; for (let s = 0; s <= 48; s++) { x = q[0] + yx * L * 1.25 * s / 48; z = q[1] + yz * L * 1.25 * s / 48; if (uz(S, x, z) >= k) break; } if (ic[((z - z0) / (z1 - z0) * W | 0) * W + ((x - x0) / (x1 - x0) * W | 0)]) break; } return { x, z, yx, yz }; } };
  }
  return { sinir, alan, kapi, kapiler };
}
