// Canlı dünya haritası sahnesi (deneme). Dünya birimi: Mercator genişliği = 1000.
import * as T from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { model, RENK } from './modeller.js';
import { cepheKur } from './cephe.js';
import { efektKur } from './efekt.js';
import { carpismaKur } from './carpisma.js';
import { baskiKur } from './baski.js';
import { stratejiKur } from './strateji.js';
import { levelsOf } from '../sim/military/levels';
import { panelKur } from './panel.js';
import { gunNo, zaman } from '../sim/clock';
import { sonucH } from './sonucUi.js';
import { ISTEK, OLAY, sahneH, sezonSahne, TEKLIF } from './olaySahne.js';
import { bayrak } from './bayrak.js';
import { muzikHali, olaylariCal, sesKur } from './ses.js';
import { ayarlarKur } from './ayarlar.js';
import { cevrimKur } from './cevrimUi.js';
import { ROL_RESIM } from './grafik.js';
import { ik, ROL_IK } from './ikon.js';
import { BASILI_MS, eklenen, fareVar, yonlendirKur } from './yonlendir.js';
import { dunyaKur, dunyaYukle, PROFILLER, KARAKTER, BASKENT, KAYIT_SURUM, kayitOku, kayitOzetOku, kayitSil, kayitYaz, sezonGecmisi, sezonSonucuYaz, IMZA_PUAN, KARAKTER_CARPAN_AD, imzaHedefAl, VERGI_SECENEK, BUTCE_KADEME_AD, PARA_POL_SECENEK, SIYASI_TONLAR, ONCELIK_AD, BAKAN_TANIM, ulkeOnizle } from '../motor/motor';
import { countryName, tx, upper } from '../i18n';
{
const $ = i => document.getElementById(i), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const sakin = matchMedia('(prefers-reduced-motion:reduce)').matches;
const ses = sesKur();
/** Haritadaki bir noktanın sesi: ekranın hangi yanındaysa oradan, uzaklaştıkça kısık gelir. */
const sesYer = (ad, x, z, v = 1, tr = '') => { const e = ekran(x, 1, z), u = Math.max(0, 1 - K.d / 420); if (u > .05) ses.cal(ad, { v: v * u, uzak: 1 - u, p: (e[0] / boyut[0] - .5) * 1.4, tr }); };
/** Haritadaki noktanın ekrandaki yönü: -1 sol, 1 sağ. */
const sesYon = (x, z) => clamp((ekran(x, 1, z)[0] / boyut[0] - .5) * 1.4, -.8, .8);
const R = [.47, .33, .63, .435], WV = [2 / 16, 12 / 16]; // R: siyasi rengin ayrıntılı penceresi, kamerayla gezer; WV: dünya dokusunun Mercator aralığı
const xy = (lon, lat) => [(lon + 180) / 360 * 1000, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 1000];
const hata = m => { const e = $('ydurum'); if (e) e.textContent = m; };

// ---------- Yükleme ----------
let biten = 0; const DOSYA = ['dunya_renk', 'dunya_yuk', 'dunya_kara', 'dunya_isik'], TOPLAM = DOSYA.length + 2, tamamAdim = new Set();
const ADIM_AD = [tx('Uydu görüntüleri alınıyor'), tx('Yükseklik haritası işleniyor'), tx('Kıyı ve ışık verisi hazırlanıyor'), tx('Ülke sınırları yükleniyor'), tx('3B küre sahnesi kuruluyor'), tx('Harita hazır')];
const adimIsaret = () => { const k = $('yadimlar'); if (!k) return; let ilkBos = -1; for (let i = 0; i < 5; i++) if (!tamamAdim.has(i)) { ilkBos = i; break; } for (const s of k.children) { const i = +s.dataset.a; s.classList.toggle('tamam', tamamAdim.has(i)); s.classList.toggle('aktif', i === ilkBos); } };
const ilerle = (durum, tamam = -1) => { biten = Math.min(TOPLAM, biten + 1); const p = Math.round(biten / TOPLAM * 100); const cb = $('cubuk'); if (cb) cb.style.width = p + '%'; if ($('yyuzde')) $('yyuzde').textContent = p + '%'; $('yprog')?.setAttribute('aria-valuenow', String(p)); if (durum && $('ydurum')) $('ydurum').textContent = durum; if (tamam >= 0) tamamAdim.add(tamam); adimIsaret(); };
adimIsaret();
const DOSYA_ADIM = { dunya_renk: [0, ADIM_AD[1]], dunya_yuk: [1, ADIM_AD[2]], dunya_kara: [2, ADIM_AD[2]], dunya_isik: [2, ADIM_AD[3]] };
const resim = async ad => { const r = await fetch(`./${ad}.webp`); if (!r.ok) throw Error(ad); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); const [ix, msj] = DOSYA_ADIM[ad]; ilerle(msj, ix); return b; };
// Yazı tipi internetten sonradan gelir; harita adları ona göre çizildiği için kısa süre beklenir
const yaziBekle = document.fonts ? Promise.race([new Promise(r => { const l = $('yaziTipi'); if (!l || l.media !== 'print') r(); else { l.addEventListener('load', r); l.addEventListener('error', r); } }).then(() => document.fonts.load('700 40px "Saira Condensed"')).catch(() => {}), new Promise(r => setTimeout(r, 900))]) : Promise.resolve();
const [img, ulkeler] = await Promise.all([Promise.all(DOSYA.map(resim)).then(a => Object.fromEntries(a.map((b, i) => [DOSYA[i], b]))), fetch('./ulkeler.json').then(r => r.json()).then(j => (ilerle(ADIM_AD[4], 3), j)), yaziBekle]).catch(e => { hata(tx('Harita yüklenemedi. Sayfayı yenile.')); throw e; });

let ren; try { ren = new T.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { hata(tx('Bu cihaz üç boyutlu çizimi açamadı.')); throw e; }
/** Pil tasarrufu: çözünürlük 1'e iner, saniyede en çok 30 kare çizilir. */
let pil = (() => { try { return localStorage.getItem('kuresel-denge-pil-v1') === '1'; } catch { return false; } })();
const tamOran = () => Math.min(devicePixelRatio || 1, pil ? 1 : 2);
let oran = tamOran(); ren.setPixelRatio(oran);
const sahne = new T.Scene(); sahne.background = new T.Color('#0a2a45'); const kam = new T.PerspectiveCamera(32, 1, .5, 4000);
const maxA = ren.capabilities.getMaxAnisotropy();
const doku = (b, gri) => { const t = new T.Texture(b); t.flipY = false; t.colorSpace = T.NoColorSpace; if (gri) t.format = T.RedFormat; t.unpackAlignment = 1; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = Math.min(8, maxA); t.needsUpdate = true; return t; };

// Yükseklik ve kara verisi (işlemci tarafı)
const oku = b => { const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(c.width * c.height); for (let i = 0; i < o.length; i++) o[i] = d[i * 4]; const w = c.width, h = c.height; c.width = c.height = 0; return { w, h, o }; };
const HD = oku(img.dunya_yuk);
const orn = (m, u, v) => { const x = clamp(u * m.w - .5, 0, m.w - 1.01), y = clamp(v * m.h - .5, 0, m.h - 1.01), i = x | 0, j = y | 0, f = x - i, g = y - j, k = j * m.w + i; return ((m.o[k] * (1 - f) + m.o[k + 1] * f) * (1 - g) + (m.o[k + m.w] * (1 - f) + m.o[k + m.w + 1] * f) * g) / 255; };
const HS = 2.7;
const yer = (x, z) => { const h = orn(HD, x / 1000, (z / 1000 - WV[0]) / (WV[1] - WV[0])); return h * h * HS; };

// ---------- Siyasi renkler ----------
const BEN_RENK = '#3f7cf0', DUSMAN_RENK = '#e03c2e', benRENK = () => ({ ana: BEN_RENK, zirh: '#b9b57c', koyu: '#7f7d52' });
const RENKLER = { TUR: '#b8638a', IRQ: '#b98d58', RUS: '#8a72c9', UKR: '#e2b52c', EGY: '#d97a24', IRN: '#2d9a74', SAU: '#4fa83d', GRC: '#3fa7dd', ITA: '#5cb85c', FRA: '#7d78c2', DEU: '#5b636b', POL: '#d4567f', GBR: '#a5617f', USA: '#6f93a8', CAN: '#b98a68', MEX: '#3f9466', BRA: '#46a546', ARG: '#69b5dd', CHN: '#c9a04a', IND: '#e08b35', JPN: '#d98aa5', KOR: '#8fa3c9', IDN: '#b98256', AUS: '#d9a83a', ZAF: '#3e9e8c', ETH: '#a8b13d', KEN: '#a87950', ESP: '#e0a030', SWE: '#74a3a8', KAZ: '#4cb7c0', AZE: '#33a3a0', PAK: '#3a7f4f', DZA: '#7fa650', MAR: '#a8765f', COL: '#d9bd3c', VNM: '#b97a63', THA: '#6a6ac0', PHL: '#9a80c4', BGD: '#3d8a5a', AFG: '#8a6a4a', CYN: '#b57fb0', CYP: '#8aa9b8' }; var kok; // sahip olan ülke; motor kurulunca atanır
const KATMAN_LISTE = [
  { id: 'siyasi', ad: tx('Siyasi'), anahtar: '' },
  { id: 'iliski', ad: tx('İlişkiler'), anahtar: `<i style="background:#3f7cf0"></i>${tx('Sen')} <i style="background:#2eb872"></i>${tx('Dost')} <i style="background:#5e7680"></i>${tx('Nötr')} <i style="background:#e08944"></i>${tx('Gergin')} <i style="background:#d8322a"></i>${tx('Savaş')}` },
  { id: 'guc', ad: tx('Güç'), anahtar: `<i style="background:#58897a"></i>${tx('Düşük')} <i style="background:#d8c04a"></i>${tx('Orta')} <i style="background:#e08c34"></i>${tx('Yüksek')} <i style="background:#e03e2d"></i>${tx('Büyük')} <i style="background:#b23ec9"></i>${tx('Süper')}` },
  { id: 'bolge', ad: tx('Bölgeler'), get anahtar() { return typeof g !== 'undefined' && g?.bolgeHarita ? `<i style="background:#3f7cf0"></i>${tx('Senin öncülüğün')} <i style="background:repeating-linear-gradient(90deg,#ffd76a 0 3px,transparent 3px 5px)"></i>${tx('Çekişme')} <i style="background:#4fd0c4"></i>${tx('Zirve')} <i style="background:linear-gradient(90deg,#c9a04a44,#c9a04a)"></i>${tx('Koyu renk: hâkimiyete yakın')}` : `<i style="background:#ffd76a"></i>${tx('Hâkim bölge')} <i style="background:#4f86e8"></i>${tx('17 dünya bölgesi')}`; } },
  { id: 'ikmal', ad: tx('İkmal'), anahtar: `<i style="background:#2eb872"></i>${tx('Tam')} <i style="background:#5bc49f"></i>${tx('İyi')} <i style="background:#e0a23b"></i>${tx('Sıkıntılı')} <i style="background:#d8322a"></i>${tx('Kritik')}` },
];
let katman = 'siyasi', bolgeBoya = null; // bölge katmanında ülkenin rengi: { k, a }
// Siyasi haritada savaştığın ülke kızıl, sen mavi; ötekiler kendi rengi
let dusmanlar = new Set(); const siyasiRenk = id => dusmanlar.has(id) ? DUSMAN_RENK : RENKLER[id];
function siyasi(W, H, u0, v0, u1, v1, mevcut = null) {
  const c = mevcut?.image ?? document.createElement('canvas');
  if (c.width !== W) c.width = W;
  if (c.height !== H) c.height = H;
  const g2 = c.getContext('2d', { willReadFrequently: true }), sx = W / (u1 - u0) / 1e5, sy = H / (v1 - v0) / 1e5, ox = u0 * 1e5, oy = v0 * 1e5;
  g2.clearRect(0, 0, W, H);
  for (const u of ulkeler.C) { const by = katman === 'bolge' && bolgeBoya ? bolgeBoya(u.id) : null, gu = by ? by.a : 1; const k = by ? by.k : katman !== 'siyasi' && typeof g !== 'undefined' && g ? g.katmanRenk(katman, u.id) : siyasiRenk(typeof kok === 'function' ? kok(u.id) : u.id); for (const off of [-1e5, 0, 1e5]) { const p = new Path2D(); let var_ = false;
    for (const r of u.g) { let a = 1e9, b = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); b = Math.max(b, r[i]); } if (b + off < ox || a + off > u1 * 1e5) continue; var_ = true; for (let i = 0; i < r.length; i += 2) p[i ? 'lineTo' : 'moveTo']((r[i] + off - ox) * sx, (r[i + 1] - oy) * sy); p.closePath(); }
    if (!var_) continue; g2.save(); g2.clip(p); g2.fillStyle = k || '#cfc3a4'; g2.globalAlpha = k ? (katman === 'siyasi' ? .3 : .42) * gu : .05; g2.fill(p); if (k) { g2.strokeStyle = k; g2.lineJoin = 'round'; for (const [w, a] of [[.026, .12], [.016, .16], [.008, .26]]) { g2.globalAlpha = a * gu; g2.lineWidth = w * W * .35 * (u1 - u0 > .5 ? .5 : 1); g2.stroke(p); } } g2.restore(); } }
  if (mevcut) { mevcut.needsUpdate = true; return mevcut; }
  const t = new T.CanvasTexture(c); t.flipY = false; t.colorSpace = T.NoColorSpace; t.minFilter = T.LinearMipmapLinearFilter; return t;
}
// Döşenebilir gürültü (dalga, köpük, bulut)
function gurultu() { const n = 256, d = new Uint8Array(n * n * 4), kat = f => { const p = Array.from({ length: f * f }, Math.random); return (x, y) => { x *= f / n; y *= f / n; const i = x | 0, j = y | 0, a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = (i, j) => p[(j % f) * f + i % f]; return lerp(lerp(q(i, j), q(i + 1, j), s), lerp(q(i, j + 1), q(i + 1, j + 1), s), t); }; };
  for (let k = 0; k < 4; k++) { const o = [4, 8, 16, 32, 64].map(kat); for (let i = 0; i < n * n; i++) { let v = 0, a = .5; for (const f of o) { v += f(i % n, i / n | 0) * a; a *= .55; } d[i * 4 + k] = clamp((v / 1.06 - .5) * 1.5 + .5, 0, 1) * 255; } }
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

// ---------- Arazi ----------
const U = { dC: { value: doku(img.dunya_renk) }, dH: { value: doku(img.dunya_yuk, 1) }, dK: { value: doku(img.dunya_kara, 1) }, dL: { value: doku(img.dunya_isik, 1) }, dP: { value: siyasi(2048, 1280, 0, WV[0], 1, WV[1]) }, pD: { value: null }, pI: { value: null }, bP: { value: siyasi(2048, 1344, ...R) }, nz: { value: gurultu() }, R: { value: new T.Vector4(...R) }, t: { value: 0 }, uz: { value: 1 }, gun: { value: .6 }, geceZ: { value: 0 }, orta: { value: new T.Vector2() }, hucre: { value: new T.Vector2() }, sisG: { value: 0 }, sisR: { value: new T.Color('#b9d3de') } };
const N = 230, izg = new T.PlaneGeometry(N, N, N, N); izg.rotateX(-Math.PI / 2);
const arazi = new T.Mesh(izg, new T.ShaderMaterial({ uniforms: U, vertexShader: `
uniform sampler2D dH;uniform vec2 orta,hucre;varying vec2 p;varying float yy;
void main(){vec2 w=orta+position.xz*hucre;p=w/1000.;float h=textureLod(dH,vec2(p.x,(p.y-.125)/.625),0.).r;yy=h*h*${HS.toFixed(2)};gl_Position=projectionMatrix*viewMatrix*vec4(w.x,yy,w.y,1.);}`, fragmentShader: `
uniform sampler2D dC,dK,dL,dP,bP,pI,nz;uniform sampler2DArray pD;uniform vec4 R;uniform float t,uz,gun,geceZ,sisG;uniform vec3 sisR;varying vec2 p;varying float yy;
void main(){vec2 w=vec2(p.x,(p.y-.125)/.625),b=(p-R.xy)/(R.zw-R.xy);vec2 e2=smoothstep(vec2(0.),vec2(.03),b)*smoothstep(vec2(0.),vec2(.03),1.-b);float e=e2.x*e2.y;
vec3 c=texture2D(dC,w).rgb;float k=texture2D(dK,w).r,ks=textureLod(dK,w,2.5).r,l=texture2D(dL,w).r;vec4 s=texture2D(dP,w);
if(e>0.)s=mix(s,texture2D(bP,b),e);
// ayrıntılı arazi parçaları: 32x32 karo tablosu hangi katmanın hazır olduğunu söyler
vec2 tq=p*32.,tx=dFdx(tq),ty=dFdy(tq);vec4 pk=texelFetch(pI,ivec2(tq),0);float kat=floor(pk.r*255.+.5)-1.;
if(kat>=0.){vec2 f=fract(tq);float h=clamp(max(length(tx),length(ty))*.6,.0005,.05);vec4 q=textureGrad(pD,vec3(clamp(f,h,1.-h),kat),tx,ty);float a=pk.g*smoothstep(.01,.08,ks);c=mix(c,q.rgb,a);k=mix(k,(q.a-.502)*2.008,a);ks=mix(ks,(textureLod(pD,vec3(clamp(f,.008,.992),kat),3.9).a-.502)*2.008,a);}
float kara=smoothstep(.42,.58,k);vec2 q=p*1000.;
float lum=dot(c,vec3(.3,.59,.11));vec3 cl=mix(c,s.rgb*(lum*1.35+.22),s.a*mix(.62,1.,smoothstep(90.,420.,uz)));
// deniz: dalga, parıltı, kıyı köpüğü
float yak=1.-smoothstep(60.,330.,uz);vec2 d1=texture2D(nz,q*.11+vec2(t*.011,t*.007)).rg,d2=texture2D(nz,q*.31-vec2(t*.017,-t*.012)).ba,d3=texture2D(nz,q*.021+vec2(-t*.0025,t*.002)).rg;
float dal=(d1.x+d2.x-1.),ue=distance(cameraPosition.xz,q)/uz,yy2=1.-smoothstep(45.,190.,uz);vec3 dn=c*(1.+dal*.26*yak+(d3.x-.5)*.3);
// güneş pırıltısı: her biri kendi anında yanıp sönen yassı noktalar, rüzgârın dalgalandırdığı kuşaklarda toplanır
if(uz<130.){vec2 h=vec2(q.x*2.6+d1.x*.8,q.y*5.2+d2.y*.8)+t*vec2(.05,.03),j=floor(h),rr=fract(sin(vec2(dot(j,vec2(127.1,311.7)),dot(j,vec2(269.5,183.3))))*43758.5453),m=(fract(h)-.3-rr*.4)*vec2(1.,1.35);float pr=max(0.,sin(t*(1.1+rr.y*1.6)+rr.x*40.));pr*=pr;pr*=pr;dn+=vec3(1.,.98,.86)*smoothstep(.24,.03,length(m))*pr*smoothstep(.42,.72,d3.y+dal*.2)*.62*(1.-smoothstep(60.,130.,uz));}
dn=mix(dn,vec3(.36,.6,.74),smoothstep(.7,1.75,ue)*.24*yak);
float kd=ks*2.;float kop=smoothstep(.12,.95,kd)*(.5+.5*sin(kd*17.-t*1.5+d1.x*7.));dn+=vec3(.62,.8,.78)*(kop*.42+smoothstep(.72,1.,kd)*.3)*smoothstep(.25,.65,d2.y+.12)*(.35+.65*yak);
vec3 r=mix(dn,cl,kara);
// bulut ve gölgesi
float bz=smoothstep(80.,210.,uz);vec2 bq=q*.0052+vec2(t*.0011,0.);float bn=texture2D(nz,bq).r*.6+texture2D(nz,bq*2.7+.3).g*.4;vec2 gq=bq-vec2(.012,.016);float bg=texture2D(nz,gq).r*.6+texture2D(nz,gq*2.7+.3).g*.4;
r*=1.-smoothstep(.54,.74,bg)*.3*(.4+.6*bz);float bul=0.;
if(bz>0.){float bi=texture2D(nz,bq*8.3+vec2(t*.004,.1)).b;bn+=(bi-.5)*.17;bul=smoothstep(.57,.79,bn)*bz*.78;r=mix(r,mix(vec3(.66,.73,.83),vec3(1.),clamp(.62+(bn-bg)*2.6,0.,1.)),bul);}
// gece & alacakaranlık atmosferi
float gs=cos((p.x-gun)*6.28318);float n=max(geceZ,(1.-smoothstep(-.18,.22,gs)));float alaca=(1.-abs(clamp((gs-.02)/.22,-1.,1.)))*(1.-geceZ)*step(.001,n);r*=mix(vec3(1.),vec3(1.18,.82,.60),alaca*.88);float gb=4.*geceZ*(1.-geceZ);r*=mix(vec3(1.),vec3(1.28,.8,.56),gb*.85);
vec3 g=r*vec3(.16,.24,.44)+vec3(.0,.009,.028);float li=pow(l,1.3)*smoothstep(.1,.24,l)*(1.-bul)*mix(.5,1.,kara);
// yakında ışık lekesi tek tek sokak ve bina ışıklarına ayrılır
if(geceZ>.01&&uz<150.){float is=0.;for(int i=0;i<2;i++){vec2 h=q*(i<1?4.6:8.3)+float(i)*13.7,j=floor(h),rr=fract(sin(vec2(dot(j,vec2(127.1,311.7)),dot(j,vec2(269.5,183.3))))*43758.5453);is+=smoothstep(.3,.04,length(fract(h)-.25-rr*.5))*step(.3,rr.x)*(.5+rr.y);}li*=mix(.42+is*2.6,1.,smoothstep(70.,150.,uz));}
g+=vec3(1.,.68,.3)*li*1.55+vec3(1.,.9,.68)*li*li*li*1.1;r=mix(r,g,n);
if(w.y<0.||w.y>1.||w.x<0.||w.x>1.)r=vec3(.035,.155,.26)*mix(1.,.3,n);
vec3 ufuk=mix(mix(sisR,vec3(.95,.62,.42),gb*.7),vec3(.04,.11,.19),n);r=mix(r,ufuk,max(sisG*smoothstep(1.12,2.32,ue),smoothstep(.85,1.75,ue)*.34*(1.-bz)));
gl_FragColor=vec4(r,1.);}` })); arazi.frustumCulled = false; sahne.add(arazi);

const gokM = new T.Mesh(new T.SphereGeometry(1, 24, 16), new T.ShaderMaterial({ uniforms: U, side: T.BackSide, depthWrite: false, depthTest: false, vertexShader: 'varying vec3 y;void main(){y=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 sisR;uniform float geceZ;varying vec3 y;void main(){float h=clamp(normalize(y).y*3.2,0.,1.);float hale=exp(-h*7.5);vec3 g=mix(sisR,vec3(.18,.44,.72),sqrt(h))+vec3(.09,.28,.34)*hale*.35;vec3 gn=mix(vec3(.03,.08,.15),vec3(.008,.015,.042),sqrt(h))+vec3(.12,.45,.46)*hale*.28;float gb=4.*geceZ*(1.-geceZ);g=mix(g,mix(vec3(1.,.6,.34),vec3(.42,.3,.5),sqrt(h)),gb*.75);gl_FragColor=vec4(mix(g,gn,geceZ),1.);}' })); gokM.renderOrder = -5; gokM.frustumCulled = false; gokM.visible = false; sahne.add(gokM);

// ---------- Ayrıntılı arazi parçaları: bütün dünya aynı ayrıntıda, yalnız bakılan yer yüklenir ----------
const PK = new Set(ulkeler.K), KAT = innerWidth < 900 ? 16 : 30, dizi = new T.DataArrayTexture(null, 1024, 1024, KAT), tablo = new T.DataTexture(new Uint8Array(32 * 32 * 4), 32, 32);
dizi.format = T.RGBAFormat; dizi.colorSpace = T.NoColorSpace; dizi.generateMipmaps = true; dizi.minFilter = T.LinearMipmapLinearFilter; dizi.magFilter = T.LinearFilter; dizi.anisotropy = Math.min(4, maxA); dizi.source.dataReady = false; dizi.needsUpdate = true; tablo.needsUpdate = true; U.pD.value = dizi; U.pI.value = tablo;
const kat = Array.from({ length: KAT }, () => null), parcalar = {}; let yuklenen = 0, hazir = null, parT = 0; // parça: { k, durum, kat, son, a }
const bloklar = {}, blokAl = k => { const [x, y] = k.split('_').map(Number), a = (x >> 1) + '_' + (y >> 1); return (bloklar[a] ??= fetch(`./p${a}.webp`).then(r => { if (!r.ok) throw 0; return r.blob(); }).catch(e => { delete bloklar[a]; throw e; })).then(b => [b, (x & 1) * 1024, (y & 1) * 1024]); }; // dosya: 2x2 parça
/** Ekran kartı belleği boşaldıysa (telefonda arka plandan dönüş) yüklü parçalar da gitmiştir: hepsi yeniden istenir. */
function parcaSifirla() { for (const k in parcalar) if (parcalar[k].kat != null) delete parcalar[k]; kat.fill(null); tablo.image.data.fill(0); tablo.needsUpdate = true; dizi.needsUpdate = true; parT = 0; }
function parcaTik(dt) {
  for (const k in parcalar) { const q = parcalar[k]; if (q.kat != null && q.a < 1) { q.a = Math.min(1, q.a + dt * 2.5); const [x, y] = k.split('_').map(Number), i = (y * 32 + x) * 4; tablo.image.data[i] = q.kat + 1; tablo.image.data[i + 1] = q.a * 255; tablo.needsUpdate = true; } }
  if (hazir) { const { q, b } = hazir; hazir = null; let n = kat.indexOf(null); if (n < 0) { let e = null; for (const k of kat) if (!k.gerek && (!e || k.son < e.son)) e = k; if (e) { n = e.kat; const [x, y] = e.k.split('_').map(Number); tablo.image.data[(y * 32 + x) * 4] = 0; tablo.needsUpdate = true; delete parcalar[e.k]; } }
    if (n < 0) delete parcalar[q.k]; else { const s = new T.Texture(b); s.flipY = false; s.generateMipmaps = false; s.colorSpace = T.NoColorSpace; ren.copyTextureToTexture(s, dizi, null, new T.Vector3(0, 0, n)); s.dispose(); kat[n] = q; q.kat = n; q.a = 0; } b.close(); yuklenen--; }
  if ((parT -= dt) > 0) return; parT = .15; const L = []; for (const k in parcalar) parcalar[k].gerek = false;
  if (K.d < 230) { const W = N * U.hucre.value.x * .5, H = N * U.hucre.value.y * .5, o = U.orta.value, B = 31.25; for (let y = Math.floor((o.y - H) / B); y <= (o.y + H) / B; y++) for (let x = Math.floor((o.x - W) / B); x <= (o.x + W) / B; x++) { const k = x + '_' + y; if (PK.has(k)) L.push([Math.hypot((x + .5) * B - K.x, (y + .5) * B - K.z), k]); } L.sort((a, b) => a[0] - b[0]); L.length = Math.min(L.length, KAT); }
  for (const [, k] of L) if (parcalar[k]) { parcalar[k].gerek = true; parcalar[k].son = performance.now(); }
  for (const [, k] of L) if (!parcalar[k] && yuklenen < 3) { const q = parcalar[k] = { k, kat: null, a: 0, gerek: true, son: performance.now() }; yuklenen++; blokAl(k).then(([b, sx, sy]) => createImageBitmap(b, sx, sy, 1024, 1024, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then(async b => { while (hazir) await new Promise(r => setTimeout(r, 30)); hazir = { q, b }; }).catch(() => { yuklenen--; setTimeout(() => delete parcalar[k], 8000); }); }
}
// Siyasi rengin keskin penceresi kamerayla gezer
let siyR = [...R], siyT = 0; function siyasiGez(dt) { if ((siyT -= dt) > 0 || K.d > 240 || ucus) return; siyT = .3; const cx = K.x / 1000, cz = (K.z - K.d * .08) / 1000; if (Math.abs(cx - (siyR[0] + siyR[2]) / 2) < .035 && Math.abs(cz - (siyR[1] + siyR[3]) / 2) < .024) return; siyR = [cx - .08, cz - .0525, cx + .08, cz + .0525]; siyasi(2048, 1344, ...siyR, U.bP.value); U.R.value.set(...siyR); }

// ---------- Sınırlar ----------
const cizgi = (parcalar, renk, kal, op, sira) => { const a = []; for (const l of parcalar) for (let i = 0; i + 3 < l.length; i += 2) { const x = l[i] / 100, z = l[i + 1] / 100, X = l[i + 2] / 100, Z = l[i + 3] / 100; if (Math.abs(X - x) > 50) continue; a.push(x, yer(x, z) + .03, z, X, yer(X, Z) + .03, Z); }
  const m = new LineMaterial({ color: renk, linewidth: kal, transparent: true, opacity: op, depthTest: false, depthWrite: false }); m.toneMapped = false; const o = new LineSegments2(new LineSegmentsGeometry().setPositions(a), m); o.renderOrder = sira; o.frustumCulled = false; sahne.add(o); return o; };
const halka = id => ulkeler.C.find(c => c.id === id).g.map(r => [...r, r[0], r[1]]);
const cKoyu = cizgi(ulkeler.b, '#1a130a', 3, .5, 1), cAcik = cizgi(ulkeler.b, '#fff1cf', 1.1, .8, 2);

// ---------- Ülke adları: haritaya yatık yazı ----------
let adGuncelle = () => {};
const etiketMat = (() => {
  const liste = ulkeler.C.filter(c => c.ad).map(c => { let en = null, buyuk = 0; for (const r of c.g) { let A = 0, x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, k = r[i] * r[j + 1] - r[j] * r[i + 1]; A += k; x += (r[i] + r[j]) * k; z += (r[i + 1] + r[j + 1]) * k; } if (Math.abs(A) > buyuk) { buyuk = Math.abs(A); en = { r, x: x / A / 300, z: z / A / 300 }; } }
    if (!en) return null; let xx = 0, zz = 0, xz = 0, n = 0; for (let i = 0; i < en.r.length; i += 2) { const a = en.r[i] / 100 - en.x, b = en.r[i + 1] / 100 - en.z; xx += a * a; zz += b * b; xz += a * b; n++; } const ac = clamp(.5 * Math.atan2(2 * xz, xx - zz), -.6, .6), dik = Math.abs(.5 * Math.atan2(2 * xz, xx - zz)) > .9, gen = Math.sqrt((dik ? Math.min(xx, zz) : Math.max(xx, zz)) / n) * 2 * .82;
    const yr = { CYN: [33.75, 35.95, 3.2], CYP: [33.1, 34.2, 4.6] }[c.id]; if (yr) { const [x, z] = xy(yr[0], yr[1]); return { id: c.id, ad: upper(countryName(c.id, c.ad)), x, z, ac: 0, gen: yr[2], a: 1e9 }; }
    return { id: c.id, ad: upper(countryName(c.id, c.ad)), x: en.x, z: en.z, ac: dik ? 0 : ac, gen: clamp(gen, 2.6, 95), a: buyuk }; }).filter(Boolean).sort((a, b) => b.a - a.a).slice(0, 254);
  const c = document.createElement('canvas'); c.width = 2048; c.height = 4096; const g = c.getContext('2d', { willReadFrequently: true }); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const P = [], UV = [], B = [], M = [], ix = [];
  /** Bir hücreye ad yazar; `en` verilirse yazı o genişliği aşmaz. Yazının genişliğini döndürür. */
  const yaz = (i, ad, en = 480) => { const kx = i % 4, ky = i / 4 | 0; g.clearRect(kx * 512, ky * 64, 512, 64); g.save(); g.translate(kx * 512 + 256, ky * 64 + 33); g.font = '700 46px "Saira Condensed","Arial Narrow",sans-serif'; const ara = clamp(14 - ad.length * .6, 3, 12); if ('letterSpacing' in g) g.letterSpacing = ara + 'px'; const w = g.measureText(ad).width, s = Math.min(1, en / w); g.scale(s, s); g.lineWidth = 9; g.strokeStyle = 'rgba(12,16,12,.62)'; g.strokeText(ad, 0, 0); g.fillStyle = '#fffaf0'; g.fillText(ad, 0, 0); g.restore(); return w * s; };
  liste.forEach((e, i) => { const kx = i % 4, ky = i / 4 | 0; e.w = yaz(i, e.ad); e.yazan = e.ad;
    const W = Math.min(e.gen, e.ad.length * 6) * 512 / Math.max(220, e.w), H = W / 8, ca = Math.cos(e.ac), sa = Math.sin(e.ac), y = yer(e.x, e.z) + .06, v0 = P.length / 3; for (const [a, b] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) { P.push(e.x + a * W * ca - b * H * sa, y, e.z + a * W * sa + b * H * ca); UV.push((kx + a + .5) / 4, (ky + b + .5) / 64); B.push(H); M.push(e.x, e.z); } ix.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2); });
  /** İlhak edilen ülkenin üstünde artık sahibinin adı yazar. */
  adGuncelle = sahibi => { let deg = false; liste.forEach((e, i) => { const y = sahibi(e.id), ad = y === e.id ? e.ad : liste.find(x => x.id === y)?.ad ?? e.ad; if (ad === e.yazan) return; e.yazan = ad; yaz(i, ad, y === e.id ? 480 : Math.max(220, e.w)); deg = true; }); if (deg) t.needsUpdate = true; };
  const t = new T.CanvasTexture(c); t.flipY = false; t.colorSpace = T.NoColorSpace; t.anisotropy = Math.min(8, maxA); const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); G.setAttribute('boy', new T.Float32BufferAttribute(B, 1)); G.setAttribute('orta', new T.Float32BufferAttribute(M, 2)); G.setIndex(ix);
  const m = new T.ShaderMaterial({ uniforms: { t: { value: t }, uz: U.uz }, transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, vertexShader: 'attribute float boy;attribute vec2 orta;uniform float uz;varying vec2 v;varying float o;void main(){v=uv;float s=boy/uz,b=clamp(.021/s,1.,1.7);s*=b;o=smoothstep(.0125,.018,s)*(1.-smoothstep(.05,.082,s))*mix(.72,.95,smoothstep(100.,300.,uz));vec3 p=position;p.xz=orta+(p.xz-orta)*b;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: 'uniform sampler2D t;varying vec2 v;varying float o;void main(){vec4 c=texture2D(t,v);gl_FragColor=vec4(c.rgb,c.a*o);}' });
  const o = new T.Mesh(G, m); o.renderOrder = 4; o.frustumCulled = false; sahne.add(o); return m; })();

// ---------- Işık, gölge, birlikler ----------
const gunes = new T.DirectionalLight('#fff1d6', 2.9); gunes.position.set(-.6, 1, -.35); const gok = new T.HemisphereLight('#eef6ff', '#a08a66', 2.3); sahne.add(gunes, gok);
const boya = new T.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .12, flatShading: true });
const golgeMat = () => new T.ShaderMaterial({ uniforms: { y: { value: 0 }, a: { value: .36 } }, transparent: true, depthFunc: T.LessDepth, vertexShader: 'uniform float y;void main(){vec4 p=modelMatrix*vec4(position,1.);float d=max(0.,p.y-y);p.xz+=d*vec2(.55,.38);p.y=y+.02;gl_Position=projectionMatrix*viewMatrix*p;gl_Position.z-=.0012*gl_Position.w;}', fragmentShader: 'uniform float a;void main(){gl_FragColor=vec4(.02,.03,.06,a);}' });
const birlikler = [], etk = $('etiketler'); let g = null, BEN = 'TUR';
const etiket = (sinif, m) => { const e = document.createElement('div'); e.className = 'et ' + sinif; e.textContent = m; e.style.display = 'none'; etk.append(e); return e; };
const TIP = { assault: 'tank', mixed: 'tank', defense: 'firlatici', airWing: 'jet', fleet: 'firkateyn' };
const birlikIkon = b => b.ordu ? (ROL_IK[b.rol] ?? 'ordu') : b.tip === 'firkateyn' ? 'navy' : b.tip === 'jet' ? 'air' : b.tip === 'firlatici' ? 'savunma' : 'armor';
const birlikEtiketYaz = b => {
  if (!b.et) return;
  const br = bayrak(b.ulke, 'g-br'), simge = br + (br && !b.ordu && b.tip === 'tank' ? '' : ik(birlikIkon(b), 'g-ik'));
  b.et.innerHTML = `<span class="guc-ik">${simge}</span><b class="guc-n">${b.guc}</b>` + (b.sv > 1 ? `<span aria-hidden="true" style="position:absolute;left:0;right:0;top:-6px;display:flex;justify-content:center;gap:2px">${'<i style="width:6px;height:4px;border-radius:1px;background:#ffcf4a;box-shadow:0 0 0 1px #0a1a22"></i>'.repeat(b.sv)}</span>` : '');
};
const etAnahtar = b => `${b.guc}|${b.rol ?? ''}|${b.sv}`;
function birlik(tip, ulke, x, z, o = {}) {
  const mk = o.dusman ? 'DUSMAN' : ulke; RENK.DUSMAN ??= { ana: DUSMAN_RENK, zirh: '#a8875f', koyu: '#74593c' }; RENK[mk] ??= { ana: RENKLER[mk] || '#7d8c8a', zirh: '#cdbf98', koyu: '#8f8262' }; const G = model(tip, mk, o.sv), m = new T.Mesh(G, boya), s = new T.Mesh(G, golgeMat()); m.renderOrder = 8; s.renderOrder = 6; s.frustumCulled = m.frustumCulled = false; sahne.add(m, s);
  const b = { tip, ulke, mk, sv: 1, v: 0, tep: 0, m, s, x, z, y: 0, yon: o.yon ?? 0, hiz: { tank: 1.15, firlatici: 1, jet: 5, firkateyn: 1.5, yuk: 1.1 }[tip], boy: { tank: 1, firlatici: 1.05, jet: 1.25, firkateyn: 1.45, yuk: 1.35 }[tip], yol: null, hx: x, hz: z, faz: Math.random() * 6, ...o };
  if (o.guc != null) {
    const rolCls = o.ordu && o.rol ? ' rol-' + o.rol : '';
    b.et = etiket('guc' + (ulke === BEN ? (o.ordu ? ' tik' + rolCls : '') : o.dusman ? ' d' : ' n'), '');
    birlikEtiketYaz(b);
    b.gor = etAnahtar(b);
  }
  if (tip === 'firkateyn' || tip === 'yuk') b.iz = izYap(); birlikler.push(b); return b; }
/** Birliğin modeli o kolun seviyesini gösterir; oyunda yükselen seviye altın halkayla duyurulur. */
const KOL_TIP = { tank: 'armor', firlatici: 'infantry', jet: 'air', firkateyn: 'navy' };
const seviyeYaz = b => { const k = KOL_TIP[b.tip], c = g?.s.countries[b.ulke]; if (!k || !c) return; const n = levelsOf(c, g.s.customModels)[k].level; if (n === b.sv) return; if (b.svVar && n > b.sv && b.m.visible) { dalgaAt(b.x, b.y + .12, b.z, '#ffcf4a', olc * .4, olc * 2.2, .9, .9); dalgaAt(b.x, b.y + .12, b.z, '#ffcf4a', olc * .4, olc * 1.6, .9, .7, .25); } b.sv = n; if (!b.su) b.m.geometry = b.s.geometry = model(b.tip, b.mk, n); };
const sil = b => { if (!b) return; sahne.remove(b.m, b.s); b.s.material.dispose(); if (b.iz) { sahne.remove(b.iz); b.iz.geometry.dispose(); b.iz.material.dispose(); } b.et?.remove(); const i = birlikler.indexOf(b); if (i >= 0) birlikler.splice(i, 1); if (secim.delete(b)) secYaz(); };

// ---------- Yol bulma: yakın bölgede ince, dünyada kaba ızgara ----------
const GECIT = [[[29.2, 41.35], [29.05, 41.1], [28.9, 40.9]], [[27.3, 40.6], [26.7, 40.42], [26.35, 40.12], [26.0, 39.95]], [[32.35, 31.6], [32.4, 30.6], [32.55, 29.8], [32.7, 29.2], [33.3, 28.2], [34.0, 27.3]], [[36.4, 45.0], [36.6, 45.5]], [[55.6, 26.3], [56.4, 26.5], [56.9, 25.9], [58, 25.2]], [[48.4, 30.1], [48.8, 29.6], [50, 28.6]], [[-7, 35.9], [-5.6, 35.95], [-4, 36]], [[42.6, 13.6], [43.35, 12.6], [44.5, 11.9]], [[98, 6], [100.5, 3], [103.5, 1.15], [104.6, 1.4]], [[-80, 9.8], [-79.6, 9.1], [-79.4, 8]], [[10.6, 57.8], [11.3, 56.4], [10.9, 55.4], [11.2, 54.5], [12.5, 54.6], [14.5, 55.1]], [[1, 50.3], [1.5, 51], [2.4, 51.6]]];
function izgara(im, A, gw) { const gh = Math.round(gw * (A[3] - A[1]) / (A[2] - A[0])), c = document.createElement('canvas'); c.width = gw; c.height = gh; const q = c.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; q.drawImage(im, 0, 0, gw, gh); const d = q.getImageData(0, 0, gw, gh).data, kara = Uint8Array.from({ length: gw * gh }, (_, i) => d[i * 4] > 128 ? 1 : 0), gecit = new Uint8Array(gw * gh); c.width = c.height = 0;
  const hx = x => clamp(((x / 1000 - A[0]) / (A[2] - A[0]) * gw) | 0, 1, gw - 2), hz = z => clamp(((z / 1000 - A[1]) / (A[3] - A[1]) * gh) | 0, 1, gh - 2), hd = (i, j) => [(A[0] + (i + .5) / gw * (A[2] - A[0])) * 1000, (A[1] + (j + .5) / gh * (A[3] - A[1])) * 1000];
  for (const l of GECIT) for (let i = 1; i < l.length; i++) for (let k = 0; k <= 60; k++) { const [x, z] = xy(lerp(l[i - 1][0], l[i][0], k / 60), lerp(l[i - 1][1], l[i][1], k / 60)); if (x / 1000 > A[0] && x / 1000 < A[2] && z / 1000 > A[1] && z / 1000 < A[3]) { gecit[hz(z) * gw + hx(x)] = 1; if (gw > 500) gecit[hz(z) * gw + hx(x) + 1] = 1; } }
  return { gw, gh, kara, gecit, hx, hz, hd, icinde: (x, z) => x / 1000 > A[0] + .002 && x / 1000 < A[2] - .002 && z / 1000 > A[1] + .002 && z / 1000 < A[3] - .002 }; }
const GF = izgara(img.dunya_kara, [0, WV[0], 1, WV[1]], 2200), GD = izgara(img.dunya_kara, [0, WV[0], 1, WV[1]], 800);
// Yakın yollar için ince ızgaradan kesilen pencere
const pencere = (x0, z0, x1, z1) => { const i0 = Math.max(0, GF.hx(Math.min(x0, x1) - 16)), j0 = Math.max(0, GF.hz(Math.min(z0, z1) - 16)), gw = Math.min(GF.gw - 1, GF.hx(Math.max(x0, x1) + 16)) - i0, gh = Math.min(GF.gh - 1, GF.hz(Math.max(z0, z1) + 16)) - j0, kara = new Uint8Array(gw * gh), gecit = new Uint8Array(gw * gh); for (let j = 0; j < gh; j++) { const a = (j + j0) * GF.gw + i0; kara.set(GF.kara.subarray(a, a + gw), j * gw); gecit.set(GF.gecit.subarray(a, a + gw), j * gw); } return { gw, gh, kara, gecit, hx: x => clamp(GF.hx(x) - i0, 1, gw - 2), hz: z => clamp(GF.hz(z) - j0, 1, gh - 2), hd: (i, j) => GF.hd(i + i0, j + j0) }; };
const okyanus = (() => { const { gw, gh, kara, gecit, hx, hz } = GD, o = new Uint8Array(gw * gh), [x, z] = xy(-30, 30), L = [hz(z) * gw + hx(x)]; o[L[0]] = 1; for (let n = 0; n < L.length; n++) for (const d of [1, -1, gw, -gw, gw + 1, gw - 1, -gw + 1, -gw - 1]) { const k = L[n] + d; if (k >= 0 && k < o.length && !o[k] && (!kara[k] || gecit[k])) { o[k] = 1; L.push(k); } } return o; })();
const karaMi = (x, z) => GF.kara[GF.hz(z) * GF.gw + GF.hx(x)];
const hucreUlke = new Map(), hucre = (x, z) => { const k = GF.hz(z) * GF.gw + GF.hx(x); let u = hucreUlke.get(k); if (u === undefined) hucreUlke.set(k, u = ulkeAt(x, z)); return u; };
/** Kara birliği yalnız kendi toprağından, izin veren ülkelerden ve savaştığı ülkeden geçer. */
function izinli() { const L = {}; return (x, z) => { const u = hucre(x, z); if (!u) return true; const s = parcaAt(u, x, z)?.kime ?? ilhakKok(u); return L[s] ??= kok(s) === BEN || g.gecer(s) || !!g.s.wars[[BEN, s].sort().join('|')]; }; }
function yolBul(b, X, Z) {
  const yakin = b.tip !== 'jet' && Math.hypot(X - b.x, Z - b.z) < 90, ara = (izin, gemi) => (yakin && yolAra(b, X, Z, pencere(b.x, b.z, X, Z), izin, gemi)) || yolAra(b, X, Z, GD, izin, gemi);
  b.gemiyle = false; if (!b.ordu || b.tip === 'firkateyn' || b.tip === 'jet') return ara();
  const izin = izinli(), kara = ara(izin); if (kara) return kara; const deniz = ara(izin, true); b.gemiyle = !!deniz; return deniz; // kara yolu kapalıysa gemiyle
}
function yolAra(b, X, Z, G, izin = null, gemi = false) {
  const deniz = b.tip === 'firkateyn' || b.tip === 'yuk'; if (b.tip === 'jet') return [[b.x, b.z], [X, Z]]; const { gw, gh, kara, gecit, hx, hz, hd } = G;
  const ok = k => gecit[k] ? true : kara[k] ? !deniz && (!izin || izin(...hd(k % gw, k / gw | 0))) : deniz || gemi, yakin = (i, j) => { for (let r = 0; r < 9; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) if (Math.max(Math.abs(a), Math.abs(c)) === r) { const I = i + a, J = j + c; if (I > 0 && J > 0 && I < gw - 1 && J < gh - 1 && ok(J * gw + I)) return J * gw + I; } return -1; };
  const s = yakin(hx(b.x), hz(b.z)), e = yakin(hx(X), hz(Z)); if (s < 0 || e < 0) return null;
  const D = new Float32Array(gw * gh).fill(1e9), O = new Int32Array(gw * gh).fill(-1), ex = e % gw, ey = e / gw | 0, kova = [], it = (k, f) => { (kova[f * 2 | 0] ??= []).push(k); }; D[s] = 0; it(s, 0); let bul = false;
  for (let q = 0; q < kova.length && !bul; q++) { const L = kova[q]; if (!L) continue; for (let n = 0; n < L.length; n++) { const k = L[n]; if (k === e) { bul = true; break; } const i = k % gw, j = k / gw | 0; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) { if (!a && !c) continue; const I = i + a, J = j + c, K = J * gw + I; if (I < 1 || J < 1 || I > gw - 2 || J > gh - 2 || !ok(K)) continue; let zam = 0; if (deniz) { if (!gecit[K]) zam = (kara[K - 1] + kara[K + 1] + kara[K - gw] + kara[K + gw]) * .8; } else { const w = hd(I, J); zam = yer(w[0], w[1]) * 1.6; } const d = D[k] + Math.hypot(a, c) + zam; if (d < D[K] - 1e-4) { D[K] = d; O[K] = k; it(K, Math.max(q / 2, d + Math.hypot(I - ex, J - ey))); } } } }
  if (!bul) return null; let p = []; for (let k = e; k >= 0; k = O[k]) p.push(hd(k % gw, k / gw | 0)); p.reverse(); for (let t = 0; t < 3; t++) p = p.map((q, i) => i && i < p.length - 1 ? [(p[i - 1][0] + q[0] * 2 + p[i + 1][0]) / 4, (p[i - 1][1] + q[1] * 2 + p[i + 1][1]) / 4] : q); if (!deniz) p.push([X, Z]); return p; }

// ---------- Efektler ve çatışma ----------
const rs = a => (Math.random() - .5) * 2 * a; let olc = 3, sarsG = 0;
const E = efektKur({ sahne, U, sakin }), dalgaAt = (x, y, z, renk = '#ffaa44', r0 = .5, r1 = 2.6, om = .65, op = .82, gec = 0) => E.halka(x, y, z, renk, r0, r1, om, op, gec);
const gorurMu = (x, z, p = 60) => { const [a, b, on] = ekran(x, yer(x, z), z); return on && a > -p && a < boyut[0] + p && b > -p && b < boyut[1] + p; };
const CA = carpismaKur({ sahne, yer, karaMi, E, model, boya, sakin, olc: () => olc, pil: () => pil, gorur: gorurMu, ses, sesYer, sesYon, sars: v => { if (!sakin) sarsG = Math.max(sarsG, v); } });
function fuzeEfektGoster() {
  if (!g?.fuzeEfektleri) return;
  for (const ev of g.fuzeEfektleri()) {
    const [ax, az] = merkez(ev.from), M = merkez(ev.to), on = ev.target === 'front' ? .3 : 0, bx = lerp(M[0], ax, on), bz = lerp(M[1], az, on), mes = Math.hypot(bx - ax, bz - az), tepe = clamp(mes * .24, 6, 40), om = clamp(1.5 + mes * .01, 1.6, 3);
    const salvo = Math.min(8, ev.fired ?? 2), dusen = salvo - (ev.hits ?? (ev.intercepted ? 0 : salvo)), tur = ev.to === BEN ? 2 : ev.from === BEN ? 1 : 0;
    if (tur === 2) ses.cal('siren', { tr: 'siren' }); else if (tur) ses.cal('firlat', { tr: 'muhur', p: sesYon(ax, az) });
    for (let i = 0; i < salvo; i++) CA.fuze(ax + rs(.9), az + rs(.9), bx + rs(1.7), bz + rs(1.7), om, tepe * (.9 + (i % 3) * .1), tur, i < dusen, i * .24);
  }
}
const izYap = () => { const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute([-.1, 0, .09, -.1, 0, -.09, -2.3, 0, -.42, -2.3, 0, .42], 3)); G.setAttribute('uv', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 1, 1], 2)); G.setIndex([0, 1, 2, 0, 2, 3]); const m = new T.Mesh(G, new T.ShaderMaterial({ uniforms: { t: U.t, a: { value: 0 }, nz: U.nz }, transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z-=.0008*gl_Position.w;}', fragmentShader: 'uniform sampler2D nz;uniform float t,a;varying vec2 v;void main(){float k=abs(v.y-.5)*2.;float n=texture2D(nz,vec2(v.x*1.2+t*.25,v.y*.4)).r;gl_FragColor=vec4(.88,.96,.97,(smoothstep(.35,.95,k)*smoothstep(1.02,.97,k)+(1.-smoothstep(0.,.3,v.x))*.7)*(1.-v.x)*a*smoothstep(.3,.6,n+.12));}' })); m.renderOrder = 5; m.frustumCulled = false; sahne.add(m); return m; };

// ---------- Ülkeler: şekil, merkez, liman ----------
const sekil = Object.fromEntries(ulkeler.C.map(c => [c.id, c])), adOf = id => g?.adi(id) ?? countryName(id, sekil[id]?.ad ?? id), kutu = {};
for (const c of ulkeler.C) kutu[c.id] = c.k = c.g.map(r => { let a = 1e9, b = 1e9, C = -1e9, d = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); C = Math.max(C, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); } return [a, b, C, d]; });
const ulkeAt = (x, z) => { x = ((x % 1000) + 1000) % 1000 * 100; z *= 100; for (const c of ulkeler.C) { let ic = false; c.g.forEach((r, n) => { const k = c.k[n]; if (x < k[0] || x > k[2] || z < k[1] || z > k[3]) return; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) ic = !ic; }); if (ic) return c.id; } return null; };
const merkezler = {}, merkez = id => merkezler[id] ??= BASKENT[id] ? xy(...BASKENT[id].coords) : (() => { const c = sekil[id]; if (!c) return [500, 400]; let en = c.g[0]; for (const r of c.g) if (r.length > en.length) en = r; let x = 0, z = 0; for (let i = 0; i < en.length; i += 2) { x += en[i]; z += en[i + 1]; } return [x / en.length / 50, z / en.length / 50]; })();
const limanlar = {}, liman = id => { if (id in limanlar) return limanlar[id]; const [mx, mz] = merkez(id), L = (sekil[id]?.g ?? []).flatMap(r => { const a = []; for (let i = 0; i < r.length; i += 2) a.push([r[i] / 100, r[i + 1] / 100]); return a; }).sort((p, q) => Math.hypot(p[0] - mx, p[1] - mz) - Math.hypot(q[0] - mx, q[1] - mz)); for (const p of L) for (let a = 0; a < 8; a++) { const x = p[0] + Math.cos(a * .785) * 2.6, z = p[1] + Math.sin(a * .785) * 2.6; if (okyanus[GD.hz(z) * GD.gw + GD.hx(x)] && !karaMi(x, z)) return limanlar[id] = [x, z]; } return limanlar[id] = null; };
const ilhakKok = id => { const s = g?.sahip() ?? {}; let k = id, n = 0; while (s[k] && n++ < 6) k = s[k]; return k; }; kok = id => { const k = ilhakKok(id); return g?.uydu(k) ?? k; };
/** Barışta el değiştiren parça: nokta `ulke` sınırlarında ama başkasının yönetimindeyse o kayıt. */
/** Nokta bir cephenin işgal ettiği yerdeyse o savaş; birden çoksa oyuncununki, sonra en derini. */
const cepheAt = (ulke, x, z) => { const L = Object.values(fr).filter(f => (f.w.kontrol >= 0 ? f.w.b : f.w.a) === ulke && f.alan[ulke]?.icinde(x, z)); return L.sort((p, q) => q.w.ben - p.w.ben || Math.abs(q.w.kontrol) - Math.abs(p.w.kontrol))[0]?.w ?? null; };
const parcaAt = (ulke, x, z) => { let p = null; for (const t of topL) if (t.kimden === ulke && topA[t.anahtar]?.icinde(x, z)) p = t; return p; };
/** Haritadaki noktanın bugünkü sahibi: el değiştiren parça ve ilhak dahil. Dokunma, emir ve yerleşim hep buna sorar. */
const sahipAt = (x, z) => { const u = ulkeAt(x, z); return u && (parcaAt(u, x, z)?.kime ?? ilhakKok(u)); };
 const uzakUlke = id => { gorusAl(); const k = kutu[id]; if (!k) return 120; let en = k[0]; for (const r of k) if ((r[2] - r[0]) * (r[3] - r[1]) > (en[2] - en[0]) * (en[3] - en[1])) en = r; return clamp(Math.max((en[2] - en[0]) / (innerWidth / innerHeight), (en[3] - en[1]) / gorus.f) / 100 * 2.1, 42, 320); };
const ucUlke = (id, d) => { const [x, z] = merkez(id); ucXZ(x, z, d ?? uzakUlke(id)); };

// ---------- Şehirler, ağaçlar ----------
const SEHIR = [['İstanbul', 28.75, 41.12, 3], ['İzmir', 27.25, 38.42, 2], ['Antalya', 30.7, 36.98, 1], ['Adana', 35.32, 37.0, 2], ['Trabzon', 39.72, 40.9, 1], ['Diyarbakır', 40.23, 37.91, 1], ['Erzurum', 41.27, 39.9, 1], ['Musul', 43.12, 36.34, 2], ['Kerkük', 44.39, 35.47, 1], ['Basra', 47.7, 30.55, 2], ['Tebriz', 46.3, 38.07, 1], ['Odesa', 30.6, 46.55, 1],
  ['New York', -74, 40.75, 3], ['Los Angeles', -118.2, 34.05, 3], ['Chicago', -87.7, 41.85, 2], ['Houston', -95.4, 29.8, 2], ['Miami', -80.25, 25.8, 2], ['San Francisco', -122.3, 37.7, 2], ['Seattle', -122.2, 47.6, 1], ['Denver', -105, 39.7, 1], ['Atlanta', -84.4, 33.75, 1], ['Toronto', -79.4, 43.75, 3], ['Vancouver', -122.9, 49.25, 2], ['Montreal', -73.65, 45.55, 2], ['Calgary', -114.1, 51.05, 1], ['Guadalajara', -103.35, 20.7, 2], ['Monterrey', -100.3, 25.7, 2], ['Tijuana', -116.9, 32.5, 1], ['São Paulo', -46.65, -23.5, 3], ['Rio de Janeiro', -43.3, -22.85, 3], ['Salvador', -38.45, -12.9, 2], ['Manaus', -60, -3.05, 1], ['Recife', -35, -8.1, 1], ['Porto Alegre', -51.2, -30, 1], ['Córdoba', -64.2, -31.4, 2], ['Rosario', -60.7, -32.95, 1], ['Mendoza', -68.8, -32.9, 1], ['Medellín', -75.6, 6.25, 2], ['Cali', -76.5, 3.45, 1], ['Barranquilla', -74.8, 10.9, 1], ['Manchester', -2.25, 53.5, 2], ['Glasgow', -4.25, 55.85, 1], ['Birmingham', -1.9, 52.45, 1], ['Marsilya', 5.4, 43.35, 2], ['Lyon', 4.85, 45.75, 1], ['Bordeaux', -0.55, 44.85, 1], ['Hamburg', 10, 53.5, 2], ['Münih', 11.55, 48.15, 2], ['Frankfurt', 8.65, 50.1, 1], ['Milano', 9.2, 45.45, 2], ['Napoli', 14.3, 40.9, 2], ['Palermo', 13.35, 38.05, 1], ['Barselona', 2.1, 41.45, 2], ['Sevilla', -5.95, 37.4, 1], ['Valencia', -0.45, 39.45, 1], ['Göteborg', 12.05, 57.7, 2], ['Malmö', 13.1, 55.6, 1], ['Kiruna', 20.3, 67.85, 1], ['Krakov', 19.95, 50.05, 2], ['Gdansk', 18.6, 54.3, 1], ['Wroclaw', 17, 51.1, 1], ['Harkiv', 36.25, 50, 2], ['Lviv', 24, 49.85, 1], ['Dnipro', 35, 48.45, 1], ['Selanik', 23, 40.65, 2], ['Kandiye', 25.1, 35.28, 1], ['St. Petersburg', 30.4, 59.9, 2], ['Novosibirsk', 82.9, 55, 2], ['Vladivostok', 132, 43.2, 2], ['Yekaterinburg', 60.6, 56.85, 1], ['Kazan', 49.1, 55.8, 1], ['Rostov', 39.7, 47.25, 1], ['Yakutsk', 129.7, 62, 1], ['Almatı', 76.9, 43.3, 2], ['Aktau', 51.3, 43.7, 1], ['Karaganda', 73.1, 49.8, 1], ['Gence', 46.35, 40.7, 1], ['Meşhed', 59.6, 36.3, 2], ['İsfahan', 51.65, 32.65, 1], ['Şiraz', 52.55, 29.6, 1], ['Cidde', 39.25, 21.5, 2], ['Dammam', 50, 26.4, 1], ['İskenderiye', 29.95, 31.12, 2], ['Asvan', 32.9, 24.1, 1], ['Vahran', -0.6, 35.65, 1], ['Konstantin', 6.6, 36.35, 1], ['Kazablanka', -7.55, 33.5, 2], ['Marakeş', -8, 31.65, 1], ['Mekele', 39.45, 13.5, 1], ['Dire Dava', 41.85, 9.6, 1], ['Mombasa', 39.6, -4, 2], ['Kisumu', 34.8, -0.05, 1], ['Johannesburg', 28.05, -26.2, 3], ['Cape Town', 18.6, -33.9, 2], ['Durban', 30.9, -29.85, 1], ['Karaçi', 67.1, 24.95, 3], ['Lahor', 74.35, 31.5, 2], ['Peşaver', 71.5, 34, 1], ['Mumbai', 72.95, 19.1, 3], ['Kalküta', 88.35, 22.6, 2], ['Bangalore', 77.6, 12.95, 2], ['Chennai', 80.2, 13.05, 1], ['Haydarabad', 78.5, 17.4, 1], ['Kandahar', 65.7, 31.6, 1], ['Herat', 62.2, 34.35, 1], ['Çatgam', 91.85, 22.35, 2], ['Şanghay', 121.4, 31.2, 3], ['Guangzhou', 113.3, 23.15, 3], ['Chongqing', 106.5, 29.55, 2], ['Wuhan', 114.3, 30.6, 1], ['Xi\'an', 108.9, 34.3, 1], ['Harbin', 126.6, 45.75, 1], ['Urumçi', 87.6, 43.8, 1], ['Lhasa', 91.1, 29.65, 1], ['Osaka', 135.55, 34.7, 2], ['Sapporo', 141.35, 43.05, 1], ['Fukuoka', 130.45, 33.55, 1], ['Busan', 129.05, 35.2, 2], ['Gwangju', 126.85, 35.15, 1], ['Ho Chi Minh', 106.7, 10.8, 2], ['Da Nang', 108.15, 16, 1], ['Chiang Mai', 98.95, 18.8, 1], ['Hat Yai', 100.45, 7, 1], ['Surabaya', 112.7, -7.35, 2], ['Medan', 98.65, 3.55, 1], ['Makassar', 119.5, -5.15, 1], ['Cebu', 123.85, 10.35, 1], ['Davao', 125.55, 7.1, 1], ['Sydney', 150.95, -33.85, 3], ['Melbourne', 145, -37.75, 2], ['Perth', 116, -31.95, 2], ['Brisbane', 152.95, -27.45, 1], ['Darwin', 130.95, -12.5, 1], ['Girne', 33.32, 35.33, 1], ['Gazimağusa', 33.92, 35.13, 1], ['Limasol', 33.03, 34.72, 1],
  ...Object.entries(BASKENT).map(([id, c]) => [id === 'CYP' ? tx('Güney Lefkoşa') : tx(c.name), ...(id === 'CYP' ? [33.36, 35.08] : c.coords), PROFILLER[id] ? 3 : 2])];
/** Gece yanan pencereler: küçük bir ışık deseni, her binanın yüzüne yayılır. */
const pencereDoku = () => { const c = document.createElement('canvas'); c.width = 16; c.height = 24; const q = c.getContext('2d'); q.fillStyle = '#1c1208'; q.fillRect(0, 0, 16, 24); for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) { if ((i * 7 + j * 5) % 4 === 0) continue; q.fillStyle = (i + j) % 3 ? '#ffd9a0' : '#ffb45c'; q.fillRect(i * 4 + 1, j * 4 + 1, 2, 2); } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
const bn = SEHIR.reduce((s, c) => s + 6 + c[3] * 7, 0), bina = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), new T.MeshStandardMaterial({ roughness: .85, emissive: '#ffffff', emissiveIntensity: 0, emissiveMap: pencereDoku() }), bn); { let i = 0; const m = new T.Matrix4(), c = new T.Color(); for (const [, lo, la, b] of SEHIR) { const [x, z] = xy(lo, la); for (let k = 0; k < 6 + b * 7; k++) { const a = k * 2.4, r = Math.sqrt(k) * .115, ks = ulkeAt(x, z)?.startsWith('CY') ? .4 : 1, X = x + Math.cos(a) * r * ks, Z = z + Math.sin(a) * r * ks, h = ks * (.1 + Math.random() * .2) * (1 + b * .45 * Math.exp(-r * 3.2)), w = ks * (.07 + Math.random() * .06); m.makeScale(w, h, w * (.8 + Math.random() * .5)).setPosition(X, yer(X, Z) - .02, Z); bina.setMatrixAt(i, m); bina.setColorAt(i++, c.set(['#8f8674', '#7c705c', '#6f7b82', '#8c6248', '#5f6c76'][k % 5])); } } bina.frustumCulled = false; bina.renderOrder = 7; sahne.add(bina); }
const sehirEt = SEHIR.map(([ad, lo, la, b]) => { const [x, z] = xy(lo, la); const lad = tx(ad); return { e: etiket('sehir', lad), x, z, y: yer(x, z), b, ad: lad }; }).sort((a, b) => b.b - a.b);
// Orman: arazi renginden okunur, ağaçlar kameranın çevresine sabit yerlerine dikilir
const orman = (() => { const W = 2048, H = 1280, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img.dunya_renk, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data, o = new Uint8Array(W * H); c.width = c.height = 0; for (let i = 0; i < o.length; i++) { const r = d[i * 4], G = d[i * 4 + 1], b = d[i * 4 + 2]; o[i] = G > r * 1.04 && G > b * 1.5 && G < 150 ? 1 : 0; } return (x, z) => { const i = x / 1000 * W | 0, j = (z / 1000 - WV[0]) / (WV[1] - WV[0]) * H | 0; return i >= 0 && i < W && j >= 0 && j < H && o[j * W + i]; }; })();
const AG = 6500, agac = new T.InstancedMesh(new T.ConeGeometry(.075, .26, 5).translate(0, .12, 0), new T.MeshStandardMaterial({ roughness: 1, flatShading: true }), AG); agac.frustumCulled = false; agac.renderOrder = 7; agac.count = 0; sahne.add(agac); let agO = [-999, -999];
{ const k = new T.Color(); for (let i = 0; i < AG; i++) agac.setColorAt(i, k.setHSL(.24 + Math.random() * .06, .5, .07 + Math.random() * .06)); }
function agacDik() { if (K.d > 115 || (Math.abs(K.x - agO[0]) < 12 && Math.abs(K.z - agO[1]) < 10)) return; agO = [K.x, K.z]; const m = new T.Matrix4(), kar = (a, b, c) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; }; let n = 0; const en = innerWidth < 900 && A.w < .5 ? 34 : 62; const yan = A.w > .5; for (let j = K.z - (yan ? 60 : 44) | 0; j < K.z + (yan ? 44 : 34) && n < AG; j++) for (let i = K.x - en | 0; i < K.x + en && n < AG; i++) for (let q = 0; q < 2 && n < AG; q++) { const x = i + kar(i, j, q * 4 + 1), z = j + kar(i, j, q * 4 + 2); if (!orman(x, z) || !karaMi(x, z)) continue; const s = .7 + kar(i, j, q * 4 + 3) * .8; m.makeScale(s, s, s).setPosition(x, yer(x, z), z); agac.setMatrixAt(n++, m); } agac.count = n; agac.instanceMatrix.needsUpdate = true; }
const PI = Math.PI;
const halkaM = new T.Mesh(new T.RingGeometry(.58, .76, 44).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: '#4fd0c4', transparent: true, opacity: .94, depthTest: false })); halkaM.renderOrder = 6; halkaM.visible = false; sahne.add(halkaM);
const halkaDis = new T.Mesh(new T.RingGeometry(.92, 1.04, 12).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: '#f8f4e9', transparent: true, opacity: .62, depthTest: false, blending: T.AdditiveBlending })); halkaDis.renderOrder = 6; halkaDis.visible = false; sahne.add(halkaDis);
const halkaL = [];
const yolC = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({ color: '#ffffff', linewidth: 3.2, transparent: true, depthTest: false, dashed: true, dashSize: .55, gapSize: .4 })); yolC.renderOrder = 6; yolC.visible = false; yolC.frustumCulled = false; sahne.add(yolC);
const ticC = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({ vertexColors: true, linewidth: 3.4, transparent: true, opacity: .95, depthTest: false, dashed: true, dashSize: 1, gapSize: 1 })); ticC.renderOrder = 5.1; ticC.visible = false; ticC.frustumCulled = false; sahne.add(ticC);
const kusC = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({ vertexColors: true, linewidth: 3.2, transparent: true, opacity: .92, depthTest: false })); kusC.renderOrder = 5; kusC.visible = false; kusC.frustumCulled = false; sahne.add(kusC);

// ---------- Kamera ----------
const K = { x: 545, z: 400, d: sakin ? 420 : 620 }; let ucus = null, hizK = [0, 0], cBen = null, cSec = null, cSecId = '';
/** Haritanın açıkta kalan alanı: panel, komuta ya da açılış listesi açılınca bakılan yer oraya ortalanır. */
const gorus = { x: 0, y: 0, hx: 0, hy: 0, f: 1, t: 0 };
const gorusAl = () => { const w = innerWidth, h = innerHeight, P = $('panel'), B = document.body.classList, yan = P.offsetWidth < w * .7; let sag = w, alt = h; if (P.classList.contains('on')) { if (yan) sag = P.offsetLeft; else alt = P.offsetTop; } else if ($('basla').classList.contains('on')) alt = $('basla').lastElementChild.offsetTop; else if (B.contains('komuta')) { const q = $('komuta').firstElementChild; if (q && h < 481 && q.offsetWidth < w * .7) sag = w - q.offsetWidth; else alt = h - $('komuta').offsetHeight; } const ust = B.contains('oyunda') && !B.contains('temiz-harita') && (alt < h || sag < w) ? $('cetvel').parentElement.offsetHeight : 0; if (alt - ust < 90) { gorus.hx = gorus.hy = 0; gorus.f = 1; return; } gorus.hx = (w - sag) / 2; gorus.hy = (h - alt - ust) / 2; gorus.f = clamp((alt - ust) / h, .3, 1); };
const ucXZ = (x, z, d, om = 1.7) => { hizK = [0, 0]; ucus = { a: { ...K }, b: { x, z, d }, t: 0, om: sakin ? .01 : om }; };
let boyut = [1, 1], baglamKayip = false, duraklatildi = false, rafId = 0;
const olcule = () => { const w = innerWidth || $('c')?.clientWidth || 0, h = innerHeight || $('c')?.clientHeight || 0; if (w < 2 || h < 2) return; boyut = [w, h]; ren.setPixelRatio(oran); ren.setSize(w, h, false); kam.aspect = w / h; for (const m of [cKoyu, cAcik, cBen, cSec, yolC, ticC]) m?.material.resolution.set(w, h); };
addEventListener('resize', olcule); olcule();
$('c')?.addEventListener('webglcontextlost', e => { e.preventDefault(); baglamKayip = true; if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } }, false);
$('c')?.addEventListener('webglcontextrestored', () => { baglamKayip = false; parcaSifirla(); olcule(); if (!duraklatildi && !document.hidden && !rafId) { son = 0; rafId = requestAnimationFrame(dongu); } }, false);
const oto = d => lerp(.86, .12, ss(45, 480, d)), enEgim = d => lerp(1.24, .62, ss(130, 430, d)), A = { w: 0, e: .02, yon: 0, hW: 0, hE: .02, hY: 0 }, egim = d => lerp(oto(d), Math.min(A.e, enEgim(d)), A.w), UFUK = 2.5, v3 = new T.Vector3(), duz = new T.Plane(new T.Vector3(0, 1, 0), 0), isin = new T.Raycaster(), nd = new T.Vector2();
const zemin = (sx, sy) => { nd.set(sx / boyut[0] * 2 - 1, 1 - sy / boyut[1] * 2); isin.setFromCamera(nd, kam); const { origin: o, direction: y } = isin.ray, L = Math.hypot(y.x, y.z) || 1e-6, s = Math.min(y.y < -1e-4 ? -o.y / y.y : 1e9, UFUK * K.d / L); return [o.x + y.x * s, o.z + y.z * s]; };
function kamera() { K.d = clamp(K.d, 24, 660); K.x = clamp(K.x, 20, 980); K.z = clamp(K.z, 175, 690); const e = egim(K.d), X0 = K.x + Math.sin(e) * Math.sin(A.yon) * K.d, Z0 = K.z + Math.sin(e) * Math.cos(A.yon) * K.d; kam.position.set(X0, Math.max(Math.cos(e) * K.d, yer(X0, Z0) + 2), Z0); kam.lookAt(K.x, 0, K.z); kam.near = Math.min(K.d * .15, kam.position.y * .4); kam.far = K.d * 4; U.sisG.value = ss(.9, 1.12, e); gokM.visible = U.sisG.value > 0; gokM.position.copy(kam.position); gokM.scale.setScalar(K.d * 3); if (Math.abs(gorus.x) + Math.abs(gorus.y) > .5) kam.setViewOffset(boyut[0], boyut[1], gorus.x, gorus.y, boyut[0], boyut[1]); else if (kam.view?.enabled) kam.clearViewOffset(); kam.updateProjectionMatrix(); kam.updateMatrixWorld();
  const p = [zemin(0, 0), zemin(boyut[0], 0), zemin(0, boyut[1]), zemin(boyut[0], boyut[1])], X = p.map(q => q[0]), Z = p.map(q => q[1]), sx = (Math.max(...X) - Math.min(...X)) * 1.06 / N, sz = (Math.max(...Z) - Math.min(...Z)) * 1.12 / N, q = s => 2 ** (Math.ceil(Math.log2(s) * 3) / 3), hxx = q(sx), hzz = q(sz); U.hucre.value.set(hxx, hzz); U.orta.value.set(Math.round((Math.max(...X) + Math.min(...X)) / 2 / hxx) * hxx, Math.round(((Math.max(...Z) + Math.min(...Z)) / 2 + sz * 4) / hzz) * hzz); U.uz.value = K.d; }
/** Bakış: 'dikey' tam tepeden, 'yandan' ufka doğru, '' olağan eğik. */
let bakisAd = ''; const bakis = ad => { bakisAd = ad; A.hY = ad === 'yandan' ? A.yon : 0; if (ad) { if (A.w < .02) A.e = oto(K.d); A.hE = ad === 'dikey' ? .02 : 1.24; } A.hW = ad ? 1 : 0; if (ad === 'yandan' && K.d > 130) ucXZ(K.x, K.z, 110, 1.2); bakisYaz(); };
const bakisYaz = () => { const bk = $('bakis'); if (bk) for (const b of bk.children) if (b.dataset.b) b.setAttribute('aria-pressed', String(b.dataset.b === bakisAd)); const kz = $('kuzey'); if (kz) kz.hidden = Math.abs(A.hY) < .05; aracDurumYaz?.(); };
const elleBak = (de, dy) => { if (A.w < 1) { A.e = egim(K.d); A.w = 1; } A.hW = 1; A.e = A.hE = clamp(A.e + de, .02, enEgim(K.d)); A.yon = A.hY = A.yon + dy; bakisAd = A.e < .06 && Math.abs(A.yon) < .05 ? 'dikey' : A.e > 1.05 ? 'yandan' : ''; bakisYaz(); kamera(); };
const bakTik = dt => { const f = Math.min(1, dt * 5); A.w += (A.hW - A.w) * f; A.e += (A.hE - A.e) * f; A.yon += (A.hY - A.yon) * f; if (Math.abs(A.hW - A.w) < .002) A.w = A.hW; };
const ekran = (x, y, z) => { v3.set(x, y, z).project(kam); return [(v3.x + 1) / 2 * boyut[0], (1 - v3.y) / 2 * boyut[1], v3.z < 1]; };

// ---------- İletiler ve sorular ----------
let secili = null; const pts = new Map(); let bas = null, cimdik = null; const sira = []; let msj = { bit: 0, onem: 0 };
const yaz = (m, s, ms) => { const e = $('secili'); e.textContent = m; e.className = (m ? 'on ' : '') + s; msj = { bit: ms ? performance.now() + ms : 0, onem: s ? 1 : 0 }; };
const bilgi = (m, s = '', ms = 0, hemen = false) => { if (hemen) return yaz(m, s, ms); const dolu = msj.onem && msj.bit > performance.now(); if (!m) { if (!dolu) yaz('', '', 0); return; } if (dolu) { if (s && sira.length < 4) sira.push([m, s, ms]); return; } yaz(m, s, ms); };
setInterval(() => { if (msj.bit && msj.bit < performance.now()) { const n = sira.shift(); if (n) yaz(...n); else yaz('', '', 0); } }, 200);
let soruAcik = false, soruKapatAksiyon = null;
const sor = (b, m, L, brId = '', ek = null) => {
  if (g && ek?.duraklat !== false) otomatikDuraklat();
  soruAcik = true;
  const sEl = $('soru'), kart = sEl.querySelector('.soru-kart') ?? sEl.firstElementChild;
  kart.className = 'soru-kart' + (ek?.ton ? ` soru-${ek.ton}` : '');
  kart.querySelector('.soru-gor')?.remove(); kart.classList.toggle('gorselli', !!ek?.gorsel); kart.scrollTop = 0;
  if (ek?.gorsel) { kart.insertAdjacentHTML('afterbegin', sahneH(ek.gorsel)); kart.firstElementChild.onerror = () => { kart.querySelector('.soru-gor')?.remove(); kart.classList.remove('gorselli'); }; }
  const ust = sEl.querySelector('.soru-ust');
  if (ust) {
    const et = ust.querySelector('.soru-etiket'), sr = ust.querySelector('.soru-sure');
    const varUst = !!(ek?.etiket || ek?.sure);
    ust.hidden = !varUst;
    if (et) et.textContent = ek?.etiket ?? '';
    if (sr) { sr.textContent = ek?.sure ?? ''; sr.hidden = !ek?.sure; }
  }
  const h = sEl.querySelector('h2');
  h.innerHTML = brId ? bayrak(brId, 'br-bas') : '';
  const sp = document.createElement('span'); sp.textContent = b; h.append(sp);
  sEl.querySelector('.soru-ek')?.remove();
  if (ek?.html) sEl.querySelector('p').insertAdjacentHTML('afterend', `<div class="soru-ek">${ek.html}</div>`);
  const meta = sEl.querySelector('.soru-meta');
  if (meta) {
    const items = ek?.meta ?? [];
    meta.hidden = !items.length;
    meta.innerHTML = items.map(x => `<span class="sm-pil${x.cls ? ' ' + x.cls : ''}">${x.ad}</span>`).join('');
  }
  sEl.querySelector('p').textContent = m;
  const notEl = sEl.querySelector('.soru-not');
  if (notEl) {
    notEl.hidden = !ek?.not;
    notEl.textContent = ek?.not ?? '';
  }
  const k = sEl.querySelector('.iki');
  k.innerHTML = '';
  k.classList.toggle('tek', !ek?.cift && (L.length > 2 || L.some(o => o.alt)));
  k.classList.toggle('cift', !!ek?.cift); k.classList.toggle('genis', !!ek?.genis);
  soruKapatAksiyon = null;
  for (const o of L) {
    const d = document.createElement('button');
    d.textContent = o.ad;
    if (o.puan) { const e = document.createElement('em'); e.className = 'sec-puan'; e.textContent = tx`+${o.puan} puan`; d.append(e); }
    if (o.altH) d.insertAdjacentHTML('beforeend', o.altH);
    if (o.alt) { const a = document.createElement('small'); a.className = 'sec-alt'; a.textContent = o.alt; d.append(a); }
    if (o.ana || o.kirmizi || o.ikincil) d.className = o.ana ? 'ana' : o.kirmizi ? 'kirmizi' : 'ikincil';
    if (o.engel) { d.disabled = true; if (o.alt) { const e = document.createElement('small'); e.className = 'sec-alt sec-engel'; e.textContent = o.engel; d.append(e); } else d.textContent += ': ' + o.engel; }
    const secimYap = () => {
      sEl.classList.remove('on');
      soruAcik = false;
      soruKapatAksiyon = null;
      yolC.visible = false;
      o.f?.();
      if (!soruAcik) {
        if (teklifKuyruk.length && !o.duraklatKalsin) siradakiTeklifAc();
        else if (!o.duraklatKalsin) otomatikDevam();
      }
    };
    d.onclick = secimYap;
    if (o.iptal) soruKapatAksiyon = secimYap;
    k.append(d);
  }
  sEl.classList.add('on');
  k.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
};
/** Etiketler dokunuşu yutmaz: nokta bir etiketin üstündeyse buradan bulunur, böylece etiketten de sürüklenir ve basılı tutulur. */
const ustunde = (el, x, y, p = 5) => { if (!el || el.style.display === 'none') return false; const r = el.getBoundingClientRect(); return x >= r.left - p && x <= r.right + p && y >= r.top - p && y <= r.bottom + p; };
const cepheEtiketi = (x, y) => Object.values(fr).find(f => f.w.ben && ustunde(f.et, x, y, 2));
/** Noktadaki ordu. Seçim varken alan daralır: dokunuş çoğu zaman hedefi gösterir. */
const yakinB = (x, y) => { if (cepheEtiketi(x, y)) return null; for (const b of birlikler) if (b.ordu && b.m.visible && ustunde(b.et, x, y)) return b; let e = null, m = secim.size ? 28 : 48; for (const b of birlikler) { if (!b.ordu || !b.m.visible) continue; const [a, c] = ekran(b.x, b.y, b.z), d = Math.hypot(a - x, c - y); if (d < m) { m = d; e = b; } } return e; };
const secim = new Set(); let secimAc = false, kutuMod = false; const secGuc = () => [...secim].reduce((n, b) => n + (b.guc ?? 0), 0);
const birlikHizliYaz = () => {
  const bt = $('birlikHizliBt'), ad = $('birlikHizliAd'); if (!bt) return;
  const ac = secimAc || secim.size > 0;
  bt.setAttribute('aria-pressed', String(ac));
  bt.classList.toggle('aktif', ac);
  if (ad) {
    ad.textContent = tx('Birlikler');
  }
};
const secYaz = () => {
  secili = [...secim].at(-1) ?? null;
  const n = secim.size, ac = secimAc || n > 0; if (ac) panel?.komutaKapat();
  document.body.classList.toggle('secim', ac);
  for (const b of Object.values(ordum)) b.et?.classList.toggle('sec', secim.has(b));
  const ck = $('birlikCikBt'); if (ck) ck.hidden = !ac;
  birlikHizliYaz();
  aracDurumYaz?.();
  bilgi(!n ? '' : (n === 1 ? tx`${secili.ad}, güç ${secili.guc}.` : tx`${n} ordu, toplam güç ${secGuc()}.`) + ' ' + (fareVar() ? tx('Hedefe sağ tıkla ya da sürükle.') : tx('Hedefe dokun ya da sürükle. Basılı tut: hızlı emirler.')));
  panel?.birlikYaz();
};
/** Tek seçer; ekle verilirse seçime ekler ya da çıkarır; b yoksa seçimi bırakır. */
const sec = (b, ekle = false) => { if (!b) { secim.clear(); hedefOnizleGizle(); } else if (ekle) secim.has(b) ? secim.delete(b) : secim.add(b); else { secim.clear(); secim.add(b); } if (b && secim.has(b)) ses.cal('sec'), dalgaAt(b.x, b.y + .09, b.z, '#4fd0c4', olc * b.boy * .7, olc * b.boy * 2.1, .48, .72); secYaz(); };
const secL = L => { secim.clear(); for (const b of L) if (b) secim.add(b); secYaz(); };
const secimModu = ac => { secimAc = ac; if (!ac) { kutuMod = false; secim.clear(); hedefOnizleGizle(); } $('birlikAc')?.setAttribute('aria-pressed', String(ac)); secYaz(); };
const yolRenk = id => !id || kok(id) === BEN ? '#4fd0c4' : g?.ulke(id)?.savas ? '#ff6153' : '#f8f4e9';
const YON = yonlendirKur({ zemin: (x, y) => zemin(x, y), ekran: (x, y, z) => ekran(x, y, z), sahipAt: (x, z) => sahipAt(x, z), kok: id => kok(id), ben: () => BEN, cepheler: () => Object.values(fr) });
const hedefOnizleGizle = () => { const e = $('hedefOnizle'); if (e) e.hidden = true; YON.gizle(); };
let cepL = [], cepS = null; /** Cephelerin gücü; dünya değişmedikçe yeniden hesaplanmaz. */
const cepheGucu = id => { if (cepS !== g.s) { cepS = g.s; cepL = g.cepheler(); } return cepL.find(c => c.id === id); };
const seciliOrdu = () => { const I = new Set([...secim].map(b => b.ordu)); return g.ordular().filter(o => I.has(o.id)); };
function hedefOnizleYaz(x, y) {
  const e = $('hedefOnizle'); if (!e || !g || !secim.size) return;
  const h = YON.hedef(x, y), id = h.id; YON.oklar([...secim], x, y, !id ? 'ok-notr' : kok(id) === BEN ? 'ok-yurt' : g.ulke(id).savas ? 'ok-savas' : 'ok-notr', h);
  const gucSen = secGuc(), adet = secim.size;
  let cls = 'ho-notr', icHtml = '';
  if (!id) {
    const filo = [...secim].some(b => b.tip === 'firkateyn');
    cls = filo ? 'ho-yurt' : 'ho-notr';
    icHtml = `<div class="ho-ust"><b>${filo ? tx('Deniz bölgesi') : tx('Açık alan')}</b><em>${filo ? tx('Donanma topla') : tx('Ülke seç')}</em></div><span class="ho-alt">${tx`${adet} ordu · güç ${gucSen}`}</span>`;
  } else if (kok(id) === BEN) {
    cls = 'ho-yurt';
    icHtml = `<div class="ho-ust"><span class="ho-ad">${bayrak(BEN, 'br-sm')}<b>${g.adi(BEN)}</b></span><em>${tx('Yurda topla')}</em></div><span class="ho-alt">${tx`${adet} ordu · güç ${gucSen}`}</span>`;
  } else {
    const u = g.ulke(id);
    if (u.yok) { hedefOnizleGizle(); return; }
    const sin = g.sinirda(id);
    cls = u.savas ? 'ho-savas' : sin ? 'ho-sinir' : 'ho-uyari';
    const eylem = u.savas ? tx('Cepheye sevk') : sin ? tx('Sınıra yığ / Savaş') : tx('Savaş aç');
    icHtml = `<div class="ho-ust"><span class="ho-ad">${bayrak(id, 'br-sm')}<b>${u.ad}</b></span><em>${eylem}</em></div><span class="ho-alt">${u.savas ? (C => tx`Cephe gücü ${C?.ben ?? 0} → ${(C?.ben ?? 0) + eklenen(seciliOrdu(), id)}, onunki ${C?.o ?? u.guc}`)(cepheGucu(id)) : `${tx`Güç ${gucSen} vs ${u.guc}`} · ${u.iliskiAd}`}</span>`;
  }
  e.className = cls;
  if (e.innerHTML !== icHtml) e.innerHTML = icHtml;
  e.hidden = false;
  const hw = Math.min(144, (e.offsetWidth || 220) / 2 + 10);
  const hh = (e.offsetHeight || 58) + 12;
  const px = clamp(x, hw, Math.max(hw, boyut[0] - hw));
  const py = clamp(y - 72, Math.max(108, hh + 64), Math.max(120, boyut[1] - 110));
  e.style.transform = `translate(${px.toFixed(0)}px,${py.toFixed(0)}px) translate(-50%,-100%)`;
}
/** Orduları kendi toprağında bir noktanın çevresine toplar; donanma denizde toplanır. */
const topYer = {}; function topla(L, X, Z) { const aralik = Math.max(1.9, olc * 1.35), yer_ = (gemi) => { const S = []; for (let k = 0; k < 400 && S.length < L.length; k++) { const r = aralik * Math.sqrt(k), x = X + Math.cos(k * 2.4) * r, z = Z + Math.sin(k * 2.4) * r; if (gemi ? !karaMi(x, z) : karaMi(x, z) && kok(sahipAt(x, z)) === BEN) S.push([x, z]); } return S; }; const kara = L.filter(b => b.tip !== 'firkateyn'), gemi = L.filter(b => b.tip === 'firkateyn'); let n = 0; for (const [G, d] of [[kara, 0], [gemi, 1]]) { const S = G.length ? yer_(d) : []; G.forEach((b, i) => { if (!S[i]) return; if (g.ordular().find(o => o.id === b.ordu)?.hedef) g.gonder(b.ordu, null); topYer[b.ordu] = S[i]; n++; }); } esitle(); return n; }
const ucKom = (x, z, d) => ucXZ(x, z, d);
const cepheOdak = id => { const f = Object.values(fr).find(f => f.w.ben && (f.w.a === id || f.w.b === id)); if (f) { const A0 = alanKur(f), y = A0.yuva(0, 1, A0.der()); ucKom(y.x, y.z, clamp(A0.boy * 2.2, 40, 90)); } else { const p = cep.sinir(BEN, id)[BEN]; if (p?.length) { const q = p[p.length >> 1]; ucKom(q[0], q[1], 75); } else ucUlke(id); } };
/** Orduları bir cepheye ya da (hedef yoksa) yurda yollar; panel ve harita birlikte güncellenir. */
function sevk(ids, hedef) { for (const id of ids) delete topYer[id]; if (ids.length) { if (hedef) g.hepsiniGonder(hedef, ids); else yurdaCek(ids); } esitle(); olayYaz(); kaydet(true); }
function cepheyeGonder(L, secilen) {
  if (!g) return null;
  const W = g.savaslar().filter(w => w.benim).sort((a, b) => (a.a === BEN ? a.ag - a.bg : a.bg - a.ag) - (b.a === BEN ? b.ag - b.bg : b.bg - b.ag));
  if (!W.length) { bilgi(tx('Aktif savaş cephesi yok.'), '', 2200); return null; }
  const hedef = W.some(w => w.a === secilen || w.b === secilen) ? secilen : W[0].a === BEN ? W[0].b : W[0].a;
  if (!g.sinirda(hedef)) { const u = g.ulke(hedef); bilgi(u.yol.gerek.length ? tx`Oraya yol yok. Geçiş izni gerek: ${u.yol.gerek.map(x => x.ad).join(', ')}.` : tx('Birliklerin oraya ulaşamıyor.'), '', 4200); return null; }
  const ids = L?.length ? L : g.ordular().map(o => o.id);
  if (!ids.length) { bilgi(tx('Gönderilecek ordun yok.'), '', 2200); return null; }
  for (const id of ids) delete topYer[id];
  const n = g.hepsiniGonder(hedef, ids);
  sec(null); esitle(); kaydet(true); if (n) ses.cal('emir'); if (W.length < 2) cepheOdak(hedef); // çok cephede harita yerinde kalır, sıradaki orduyu seçmek kolay olur
  bilgi(n ? tx`${n} ordu ${g.adi(hedef)} cephesine sevk edildi.` : tx('Seçilen ordular zaten bu cephede.'), n ? 'iyi' : '', 2800);
  return hedef;
}
function yurdaCek(L) {
  if (!g) return 0;
  const ids = L?.length ? L : g.ordular().map(o => o.id);
  if (!ids.length) return 0;
  const n = g.hepsiniGonder(null, ids);
  const B = ids.map(i => ordum[i]).filter(Boolean);
  const m = B.filter(b => b.tip !== 'firkateyn'), gm = B.filter(b => b.tip === 'firkateyn'), l = liman(BEN), [X, Z] = evYeri(BEN, 0);
  if (m.length) topla(m, X, Z);
  if (gm.length && l) topla(gm, l[0], l[1]);
  sec(null); esitle(); kaydet(true);
  bilgi(tx`${n || B.length} ordu yurda çekiliyor.`, '', 2400);
  return n;
}
const yolGoster = p => { if (!p || p.length < 2) { yolC.visible = false; return; } const L = []; for (let i = 1; i < p.length; i++) L.push(p[i - 1][0], yer(...p[i - 1]) + .08, p[i - 1][1], p[i][0], yer(...p[i]) + .08, p[i][1]); yolC.geometry.dispose(); yolC.geometry = new LineSegmentsGeometry().setPositions(L); yolC.computeLineDistances(); yolC.visible = true; };

/** Haritadan ordu emri: ülkenin üstüne bırakılan ordu cepheye gider, sınıra yığılır ya da savaş açar. */
function emir(L, x, y) {
  const h = YON.hedef(x, y), { X, Z, id } = h, kim = L.length > 1 ? tx`${L.length} ordu` : L[0].ad;
  if (!id) { const G = L.filter(b => b.tip === 'firkateyn'), l = liman(BEN); if (!G.length || !l) return bilgi(tx('Bir ülkeye ya da kendi toprağına dokun.'), '', 2500); if (Math.hypot(l[0] - X, l[1] - Z) > 45) return bilgi(tx('Donanma kendi kıyına yakın bir denizde toplanabilir.'), '', 2800); topla(G, X, Z); sec(null); return bilgi(tx('Donanma burada toplanıyor.'), '', 2500); }
  if (kok(id) === BEN) { const n = topla(L, X, Z); sec(null); if (n) ses.cal('emir'); return bilgi(n > 1 ? tx`${n} ordu burada toplanıyor.` : tx`${kim} buraya geliyor.`, '', 2500); }
  const u = g.ulke(id); if (u.yok) return;
  const git = () => { ses.cal('emir'); for (const b of L) { delete topYer[b.ordu]; g.gonder(b.ordu, id); } sec(null); esitle(); bilgi(u.savas ? tx`${kim}, ${u.ad} cephesine gidiyor.` : tx`${kim}, ${u.ad} sınırına yığılıyor.`, '', 3000); };
  if (u.savas && !g.sinirda(id)) { sec(null); panel.ulke(id); return bilgi(u.yol.gerek.length ? tx`Oraya yol yok. Geçiş izni gerek: ${u.yol.gerek.map(x => x.ad).join(', ')}.` : tx('Birliklerin oraya ulaşamıyor.'), '', 4200); }
  if (u.savas) return git(); savasSor(id, L, git);
}
let bekleyenOrdu = []; // haritadan hedefe sürülen ordular: savaş açılınca cepheye gider
/** Savaşı seçilen müttefiklerle açar; süren savaşta yalnız çağırır. */
function savasBaslat(id, L) {
  const vardi = !!g.ulke(id).savas, r = g.savasCagir(id, L); if (!r.ok) return r;
  if (!vardi) for (const b of bekleyenOrdu) { delete topYer[b.ordu]; g.gonder(b.ordu, id); }
  bekleyenOrdu = []; sec(null); esitle(); olayYaz(); panel.yenile(); kaydet(true); if (!vardi && g.ulke(id).savas) yeniSavasBak(id); return r;
}
function savasSor(id, L, git) {
  bekleyenOrdu = L ?? []; const H = g.savasHazirlik(id), gelir = H?.muttefikler.filter(m => !m.engel && (m.insan || m.secenek.some(s => s.olur && !s.engel))) ?? [], u = g.ulke(id), T = u.tehditYol, koal = '\n' + (T.simdi >= T.kurulur ? tx`Tehdit algın ${T.simdi}: Savunma Koalisyonu kurulu. ${T.dagilir} altına inince dağılır.` : T.sonra >= T.kurulur ? tx`Tehdit algın ${T.simdi} iken ${T.sonra} olur: dünya sana karşı Savunma Koalisyonu kurar.` : tx`Tehdit algın ${T.simdi} iken ${T.sonra} olur; ${T.kurulur} olursa dünya sana karşı birleşir.`), sin = g.sinirda(id), eb = u.eko ? '\n' + tx`Savaşın bedeli: günde sana ${u.eko.savas.ben}, ona ${u.eko.savas.o} hazine.` : '';
  sor(u.ad, tx`${u.arazi}: savunmaya %${u.araziBonus} katkı.` + koal + eb, [...(L ? [{ ad: tx('Sınıra yığ'), ana: 1, engel: sin ? '' : tx('sınırın yok'), f: git }] : []), { ad: gelir.length ? tx('Müttefiklerinle savaş aç') : tx('Savaş aç'), kirmizi: 1, engel: H?.engel || u.savasEngel || '', alt: gelir.length ? tx`${gelir.length} ülke gelir` : '', f: () => { if (H?.muttefikler.length) { sec(null); panel.ortak(id); } else savasBaslat(id, []); } }, { ad: tx('Ülkeyi incele'), ikincil: 1, f: () => { sec(null); panel.ulke(id); } }, { ad: tx('Vazgeç'), ikincil: 1, iptal: 1, f: () => sec(null) }], id, { ton: 'savas', gorsel: 'cephe', etiket: tx('Askeri karar'), html: u.tepki ? `<h4>${tx('Saldırırsan kim ne yapar')}</h4>${panel.tepkiYaz(u.tepki)}${panel.hesapYaz(id)}` : panel.hesapYaz(id) });
}
const c = $('c');
/** Ordunun bulunduğu yer: aynı cephedekiler ya da yurttakiler. */
const ayniYer = b => Object.values(ordum).filter(x => (x.hedef ?? '') === (b.hedef ?? ''));
/** Hızlı emirler: basılı tutulan ya da sağ tıklanan şeye göre yapılabilecekler. Her satır sonucunu yazar. */
function hizliEmir(x, y) {
  if (!g || soruAcik || !g.ozet().yasiyor) return false;
  const b = yakinB(x, y), C = g.cepheler(), sira = g.savaslar().filter(w => w.benim).map(w => w.a === BEN ? w.b : w.a), F = sira.map(id => C.find(c => c.id === id)).filter(Boolean), hep = g.ordular();
  const gonder = (ids, id) => cepheyeGonder(ids, id), ordular = n => tx`${n} ordu`, denge = (c, O) => tx`cephe gücü ${c.ben} → ${c.ben + eklenen(O, c.id)}, onunki ${c.o}`;
  if (b) {
    if (!secim.has(b)) sec(b, secimAc); const O = seciliOrdu(), ids = O.map(o => o.id), tek = O.length === 1, ayni = ayniYer(b);
    return YON.ac(x, y, { ad: tek ? O[0].ad : ordular(O.length), alt: tx`güç ${O.reduce((n, o) => n + o.guc, 0)}`, satir: [
      ...F.map((c, i) => ({ ulke: c.id, ad: tx`${c.ad} cephesine gönder`, alt: denge(c, O), ana: i === F.findIndex(q => q.id === C.find(z => z.ben < z.o && O.some(o => o.hedef !== z.id))?.id), tus: i < 9 ? i + 1 : '', engel: O.every(o => o.hedef === c.id) ? tx('zaten orada') : !g.sinirda(c.id) ? tx('oraya yol yok') : '', f: () => gonder(ids, c.id) })),
      O.some(o => o.hedef) && { ik: 'yurt', ad: tx('Yurda çek'), alt: tx('yurtta dinlenir ve yorgunluğu azalır'), tus: 'H', f: () => yurdaCek(ids) },
      ayni.length > O.length && { ik: 'ordu', ad: b.hedef ? tx`${g.adi(b.hedef)} cephesindekileri seç` : tx('Yurttakilerin hepsini seç'), alt: ordular(ayni.length), f: () => secL(ayni) },
      O.length > 1 && !(O.some(o => o.rol === 'fleet') && O.some(o => o.rol !== 'fleet')) && { ik: 'karma', ad: tx('Tek ordu yap'), alt: tx('seçilenler birleşir'), f: () => { const id = g.birlestir(ids); esitle(); kaydet(true); if (id && ordum[id]) sec(ordum[id]); } },
      tek && { ik: 'dengeli', ad: tx('İkiye böl'), alt: tx('iki ayrı cepheye gönderebilirsin'), f: () => { const v = g.bol(ids[0]); sec(null); esitle(); kaydet(true); bilgi(v ? tx('Ordu ikiye ayrıldı.') : tx('Bu ordu bölünemeyecek kadar küçük.'), '', 2600); } },
      tek && { ik: 'yildiz', ad: tx('Özelliklerini gör'), alt: tx('güçlü ve zayıf yanlar'), f: () => panel.karne(ROL_RESIM[O[0].rol] ?? 'infantry') },
      { ik: 'infantry', ad: tx('Ordu ayrıntısı'), f: () => { secimModu(false); panel.goster('ordu', 'ordu'); } }] });
  }
  const h = YON.hedef(x, y), { id, X, Z } = h, S = [...secim], O = seciliOrdu(), ids = O.map(o => o.id), bos = hep.filter(o => !o.hedef), bosI = bos.map(o => o.id);
  if (!id) { const G = S.filter(b => b.tip === 'firkateyn'); return G.length ? YON.ac(x, y, { ad: tx('Deniz bölgesi'), satir: [{ ik: 'navy', ad: tx('Donanmayı burada topla'), f: () => emir(G, x, y) }] }) : false; }
  if (kok(id) === BEN) return YON.ac(x, y, { ad: g.adi(BEN), alt: hep.length ? ordular(hep.length) : '', ulke: BEN, satir: [
    S.length && { ik: 'konum', ad: tx('Seçilenleri buraya topla'), alt: ordular(S.length), ana: 1, f: () => { const n = topla(S, X, Z); sec(null); if (n) ses.cal('emir'); } },
    bos.length && { ik: 'yurt', ad: tx('Yurttakilerin hepsini seç'), alt: `${ordular(bos.length)}, ${tx`güç ${bos.reduce((n, o) => n + o.guc, 0)}`}`, ana: !S.length && F.length > 0, f: () => secL(bosI.map(i => ordum[i])) },
    hep.length && { ik: 'ordu', ad: tx('Bütün orduları seç'), alt: ordular(hep.length), tus: 'Ctrl A', f: () => secL(hep.map(o => ordum[o.id])) },
    F.length > 1 && { ik: 'dengeli', ad: tx('Cephelere paylaştır'), alt: tx('bütün orduları düşman gücüne göre dağıtır'), f: paylastir },
    hep.length > 1 && { ik: 'ekran', ad: tx('Alan çizerek seç'), f: () => { secimModu(true); kutuMod = true; secYaz(); bilgi(tx('Parmağını sürükleyip orduların çevresini çiz.'), '', 3000); } },
    !hep.length && { ik: 'ordu', ad: tx('Ordu kur'), f: () => panel.goster('ordu', 'ordu') }] });
  const u = g.ulke(id); if (u.yok) return false; const c = F.find(q => q.id === id), yol = g.sinirda(id), engel = yol ? '' : tx('oraya yol yok');
  const gon = (ad, Q, ana) => Q.length && !Q.every(o => o.hedef === id) && { ik: 'taarruz', ad, alt: c ? denge(c, Q) : ordular(Q.length), ana, engel, f: () => { const I = Q.map(o => o.id); if (c) gonder(I, id); else { sevk(I, id); sec(null); ses.cal('emir'); bilgi(tx`${Q.length} ordu ${u.ad} sınırına yığılıyor.`, '', 3000); } } };
  const say = Q => tx`Seçilen ${Q.length} orduyu gönder`;
  return YON.ac(x, y, { ad: u.ad, alt: c ? tx`cephe ${c.ben} / ${c.o}` : tx`gücü ${u.guc}`, ulke: id, satir: [
    O.length && gon(c ? say(O) : tx`Seçilen ${O.length} orduyu sınıra yığ`, O, 1),
    gon(c ? tx('Yurttakileri gönder') : tx('Yurttakileri sınıra yığ'), bos, !O.length && !!c),
    c && hep.length > bos.length && gon(tx('Bütün orduları gönder'), hep, false),
    c && c.ordu > 0 && { ik: 'ordu', ad: tx`Bu cephedekileri seç`, alt: ordular(c.ordu), f: () => secL(hep.filter(o => o.hedef === id).map(o => ordum[o.id])) },
    c && { ik: 'savas', ad: tx('Cepheyi yönet'), alt: tx('emir, hedef ve takviye'), f: () => panel.komutaAc(id) },
    c && { ik: 'baris', ad: tx('Barış masası'), f: () => { sec(null); panel.barisAc(id); } },
    !c && !u.uydu && { ik: 'savas', ad: tx('Savaş hazırlığı'), alt: u.savasEngel || tx('güç, müttefik ve tepki'), f: () => savasSor(id, S.length ? S : null, () => { sevk(ids, id); sec(null); }) },
    { ulke: id, ad: tx('Ülke sayfası'), f: () => { sec(null); panel.ulke(id); } }] });
}
const paylastir = () => { const n = g.cepheDagit(); for (const k in topYer) delete topYer[k]; sec(null); esitle(); olayYaz(); kaydet(true); if (n) ses.cal('emir'); bilgi(n ? tx`${n} ordu cephelere paylaştırıldı.` : tx('Ordular zaten dengeli dağılmış.'), n ? 'iyi' : '', 2400); };
// Basılı tutma: parmak yerinden oynamazsa hızlı emirler açılır; ordudan sonra sürüklenirse sevk, boş yerden sürüklenirse alan seçimi olur
let basT = 0, basH = 0, sonDok = { b: null, t: 0 }, gezR = 0;
const basiliBirak = () => { clearTimeout(basT); clearTimeout(basH); basT = basH = 0; YON.birak(); };
const basiliBasla = e => { basiliBirak(); if (e.pointerType === 'mouse' || !g) return; const b = bas, { clientX: x, clientY: y } = e; basH = setTimeout(() => YON.basla(x, y), 130); basT = setTimeout(() => { YON.birak(); if (bas !== b || !b || b.uzak || b.kutu) return; if (hizliEmir(x, y)) { b.uzun = true; ses.cal('sec', { tr: 18 }); } }, BASILI_MS); };
c.addEventListener('pointerleave', () => { if (!pts.size) hedefOnizleGizle(); });
c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); ucus = null; hizK = [0, 0]; if (pts.size === 1) { const dn = e.button === 2; const b = dn || kutuMod || e.shiftKey ? null : yakinB(e.clientX, e.clientY); bas = { x: e.clientX, y: e.clientY, t: performance.now(), b, g: zemin(e.clientX, e.clientY), uzak: false, don: dn, kutu: !dn && (kutuMod || e.shiftKey), ek: e.ctrlKey || e.metaKey, kay: e.shiftKey, kap: e.button === 0 && YON.kapatti(e), tus: e.pointerType === 'mouse' ? 8 : 12 }; basiliBasla(e); } else { bas = null; basiliBirak(); YON.kapat(); hedefOnizleGizle(); const [a, b] = [...pts.values()]; cimdik = { m: Math.hypot(a[0] - b[0], a[1] - b[1]), d: K.d, a: [...a], b: [...b], tur: '', y: (a[1] + b[1]) / 2, ac: Math.atan2(b[1] - a[1], b[0] - a[0]), don: 0 }; $('kutu').style.display = 'none'; } });
c.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) { if (e.pointerType === 'mouse' && secim.size && !YON.acik() && !gezR) gezR = requestAnimationFrame(() => { gezR = 0; if (!pts.size && secim.size && g) hedefOnizleYaz(e.clientX, e.clientY); }); return; } pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size >= 2 && cimdik) { const [a, b] = [...pts.values()], q = cimdik, dya = a[1] - q.a[1], dyb = b[1] - q.b[1], fark = Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - q.m);
    if (!q.tur) { if (Math.max(Math.abs(dya), Math.abs(dyb), fark) < 14) return; q.tur = dya * dyb > 0 && Math.min(Math.abs(dya), Math.abs(dyb)) > 7 && fark < 14 && Math.abs(a[0] - q.a[0]) < Math.abs(dya) ? 'egim' : 'zum'; q.y = (a[1] + b[1]) / 2; }
    if (q.tur === 'egim') { const y = (a[1] + b[1]) / 2; elleBak((q.y - y) * .006, 0); q.y = y; return; }
    { const ac = Math.atan2(b[1] - a[1], b[0] - a[0]); let f = ac - q.ac; if (f > PI) f -= 2 * PI; if (f < -PI) f += 2 * PI; q.ac = ac; q.don += f; if (Math.abs(q.don) > .22 || q.acik) { q.acik = true; elleBak(0, f); } }
    const o = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], g = zemin(...o); K.d = cimdik.d * cimdik.m / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])); kamera(); const h = zemin(...o); K.x += g[0] - h[0]; K.z += g[1] - h[1]; return; }
  if (!bas) return; if (Math.hypot(e.clientX - bas.x, e.clientY - bas.y) > bas.tus && !bas.uzak) { bas.uzak = true; basiliBirak(); if (bas.uzun) { YON.kapat(); if (!bas.b) bas.kutu = true; } } if (!bas.uzak) return; if (bas.don) { elleBak(-(e.clientY - (bas.sy ?? bas.y)) * .005, -(e.clientX - (bas.sx ?? bas.x)) * .005); bas.sx = e.clientX; bas.sy = e.clientY; return; }
  if (bas.kutu) { const s = $('kutu').style; s.display = 'block'; s.left = Math.min(bas.x, e.clientX) + 'px'; s.top = Math.min(bas.y, e.clientY) + 'px'; s.width = Math.abs(e.clientX - bas.x) + 'px'; s.height = Math.abs(e.clientY - bas.y) + 'px'; return; }
  if (bas.b) { if (!secim.has(bas.b)) sec(bas.b, secimAc); yolC.visible = false; hedefOnizleYaz(e.clientX, e.clientY); return; } const g2 = zemin(e.clientX, e.clientY), dx = bas.g[0] - g2[0], dz = bas.g[1] - g2[1]; K.x += dx; K.z += dz; hizK = [lerp(hizK[0], dx * 60, .3), lerp(hizK[1], dz * 60, .3)]; kamera(); });
const birak = e => { if (!pts.delete(e.pointerId)) return; basiliBirak(); if (pts.size) { bas = null; hedefOnizleGizle(); return; } cimdik = null; const b = bas; bas = null; $('kutu').style.display = 'none'; hedefOnizleGizle(); if (!b || e.type === 'pointercancel' || !g || ((b.uzun || b.kap) && !b.uzak)) return;
  // Sağ tık: seçili ordu varsa hedefe yollar, yoksa ya da bir orduya basılırsa hızlı emirleri açar; sağ tuşla sürüklemek haritayı çevirir
  if (b.don) { if (b.uzak) return; if (secim.size && !yakinB(e.clientX, e.clientY)) emir([...secim], e.clientX, e.clientY); else hizliEmir(e.clientX, e.clientY); return; }
  if (b.kutu && b.uzak) { const [x0, x1] = [b.x, e.clientX].sort((p, q) => p - q), [y0, y1] = [b.y, e.clientY].sort((p, q) => p - q), L = birlikler.filter(q => { if (!q.ordu || !q.m.visible) return false; const [x, y] = ekran(q.x, q.y, q.z); return x >= x0 && x <= x1 && y >= y0 && y <= y1; }); kutuMod = false; if (!secimAc) secimModu(true); secL(L); if (!L.length) bilgi(tx('Bu alanda ordun yok.'), '', 2000); return; }
  if (b.b && b.uzak) { emir([...secim], e.clientX, e.clientY); return; } if (b.uzak) return; if (katmanAcik) { katmanMenuAc(false); return; } if (b.kay && !b.b) { const q = yakinB(e.clientX, e.clientY); if (q) { sec(q, true); return; } }
  if (!secim.size) { const nk = [...document.querySelectorAll('.hedef-nk')].find(n => ustunde(n, e.clientX, e.clientY, 0)), et = b.b && ustunde(b.b.et, e.clientX, e.clientY), uz = (x, y) => Math.hypot(x - e.clientX, y - e.clientY), nr = nk?.getBoundingClientRect(); if (nk && !et && !(b.b && uz(...ekran(b.b.x, b.b.y, b.b.z)) < uz(nr.x + nr.width / 2, nr.y + nr.height / 2))) { nk.click(); return; } const ce = !b.b && cepheEtiketi(e.clientX, e.clientY); if (ce && panel.komutaAc(ce.w.a === BEN ? ce.w.b : ce.w.a)) return; }
  if (b.b) { panel?.kapat(); const simdi = performance.now(), cift = sonDok.b === b.b && simdi - sonDok.t < 340; sonDok = { b: b.b, t: simdi }; if (cift) { const A = ayniYer(b.b); secL(A); bilgi(b.b.hedef ? tx`${g.adi(b.b.hedef)} cephesindeki ${A.length} ordu seçildi.` : tx`Yurttaki ${A.length} ordu seçildi.`, '', 2400); return; } if (secim.size === 1 && secim.has(b.b) && !b.ek) { const o = seciliOrdu()[0]; setTimeout(() => { if (sonDok.t === simdi && secim.size === 1 && secim.has(b.b)) panel.karne(ROL_RESIM[o?.rol] ?? 'infantry'); }, 345); return; } if (secimAc || b.ek || (e.pointerType !== 'mouse' && secim.size)) sec(b.b, true); else sec(b.b === secili ? null : b.b); return; } if (secili) { emir([...secim], e.clientX, e.clientY); return; } if (secimAc) return bilgi(tx('Önce aşağıdan ya da haritadan ordu seç.'), '', 2200); const id = ulkeAt(...zemin(e.clientX, e.clientY)); if (id) { ses.cal('sec', { v: .7 }); const [X, Z] = zemin(e.clientX, e.clientY); dalgaAt(X, yer(X, Z) + .1, Z, '#f8f4e9', K.d * .004, K.d * .035, .45, .8); const bol = katman === 'bolge' ? ST.bolge(id) : null; if (bol && panel.bolge) { panel.bolge(bol.id); return; } const t = parcaAt(id, X, Z), s = sahipAt(X, Z), cw = cepheAt(id, X, Z); if (cw && id === BEN && panel.komutaAc(cw.a === BEN ? cw.b : cw.a)) return; if (cw || s === id) panel.dokun(id, null, cw?.k); else panel.dokun(s, { kimden: id, pay: t?.pay ?? 100 }); } else panel.kapat(); };
c.addEventListener('pointerup', birak); c.addEventListener('pointercancel', birak);
c.addEventListener('contextmenu', e => e.preventDefault());
c.addEventListener('wheel', e => { e.preventDefault(); ucus = null; const g2 = zemin(e.clientX, e.clientY); K.d *= Math.exp(clamp(e.deltaY, -120, 120) * .0016); kamera(); const h = zemin(e.clientX, e.clientY); K.x += g2[0] - h[0]; K.z += g2[1] - h[1]; }, { passive: false });
let temizHarita = false, katmanAcik = false;
/** Hangi uyarının çıkacağı ve pil tasarrufu cihaza yazılır, sezon kaydına girmez. */
const UYARI_KEY = 'kuresel-denge-uyari-v1', PIL_KEY = 'kuresel-denge-pil-v1';
const uyariTur = { sinir: true, teklif: true, tedarik: true, bm: true, haber: true };
try { const a = JSON.parse(localStorage.getItem(UYARI_KEY) ?? 'null'); for (const k in uyariTur) if (typeof a?.[k] === 'boolean') uyariTur[k] = a[k]; } catch {}
const uyariAyarla = (k, v) => { uyariTur[k] = !!v; try { localStorage.setItem(UYARI_KEY, JSON.stringify(uyariTur)); } catch {} };
const pilAyarla = v => { pil = !!v; try { localStorage.setItem(PIL_KEY, pil ? '1' : '0'); } catch {} oran = tamOran(); fps = []; olcule(); };
let ayarlar = null, uyariSil = 0;
const OTO_DUR_KEY = 'kuresel-denge-otodur-v1';
let otoDuraklat = (() => { try { const v = localStorage.getItem(OTO_DUR_KEY); return v === null ? true : v === '1'; } catch { return true; } })();
const otoDuraklatAyarla = v => { otoDuraklat = !!v; try { localStorage.setItem(OTO_DUR_KEY, otoDuraklat ? '1' : '0'); } catch {} aracDurumYaz(); };
let uyariAksiyon = null, uyariOncekiHiz = 1, teklifDurduHiz = 0, izlenen = null;
const teklifKuyruk = [];
const PLAN_KEY = 'kd-plan-mola'; let planMola = (() => { try { return localStorage.getItem(PLAN_KEY) !== '0'; } catch { return true; } })(), planBekle = false, dun = null;
const planArt = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
const planMolaAyarla = v => { planMola = !!v; try { localStorage.setItem(PLAN_KEY, planMola ? '1' : '0'); } catch {} };
/** Her sezon gününün başında zaman durur: günün tablosu görünür, günü oyuncu başlatır. */
function planAc() {
  if (!planBekle || !planMola || !g || soruAcik || teklifKuyruk.length || panel?.komutaAcik() || !$('uyariBar')?.hidden) return false;
  planBekle = false; const o = g.ozet(), is = g.isler().length, w = g.savaslar().find(x => x.benim), id = w && (w.a === BEN ? w.b : w.a), ir = w && g.ulke(id).savas?.irade;
  otomatikDuraklat();
  uyariGoster('plan', tx`${gunNo(o.gun)}. gün: planını yap`, [dun && dun.g === g ? tx`Dün: hazine ${planArt(Math.round(o.para - dun.para))}, puan ${planArt(o.puan - dun.puan)}.` : '', is ? tx`${is} iş seni bekliyor.` : tx('Acil iş yok.'), ir ? tx`${g.adi(id)} savaşı: iraden ${ir[0].n}, onunki ${ir[1].n}.` : ''].filter(Boolean).join(' '), () => panel?.goster('sezon', 'ozet'), tx('İşleri gör'), tx('Günü başlat'));
  dun = { g, para: o.para, puan: o.puan }; return true;
}
const otomatikDuraklat = () => {
  if (hizi > 0) {
    if (!teklifDurduHiz) teklifDurduHiz = hizi;
    uyariOncekiHiz = teklifDurduHiz;
    hizAyarla(0, true);
  }
};
const otomatikDevam = () => {
  if (!g || soruAcik || teklifKuyruk.length || ayarlar?.acik() || panel?.komutaAcik()) return;
  if (teklifDurduHiz > 0 && hizi === 0) {
    const hedefHiz = teklifDurduHiz;
    teklifDurduHiz = 0;
    hizAyarla(hedefHiz, true);
  }
};
const teklifTurEtiket = tur => tur === 'peace' ? tx('Barış teklifi') : tur === 'blocInvite' ? tx('Birlik daveti') : tur === 'protect' ? tx('Koruma isteği') : tx('Anlaşma teklifi');
const uyariKapat = (devam = false) => {
  const b = $('uyariBar'); if (b) b.hidden = true;
  uyariAksiyon = null; clearTimeout(uyariSil);
  if (devam && hizi === 0) {
    const hedefHiz = teklifDurduHiz || uyariOncekiHiz || sonHiz || 1;
    teklifDurduHiz = 0;
    hizAyarla(hedefHiz, true);
  }
};
function uyariGoster(tur, baslik, alt, aks, dugme = tx('İncele'), devamAd = tx('Devam et')) {
  const b = $('uyariBar'), bs = $('ubBas'), al = $('ubAlt');
  if (!b || !bs || !al) return;
  if (otoDuraklat && hizi > 0) otomatikDuraklat();
  b.className = `ub-${tur}`;
  bs.textContent = baslik;
  al.textContent = alt;
  uyariAksiyon = aks; const inc = $('ubIncele'); if (inc) inc.textContent = dugme;
  b.hidden = false;
  const dv = $('ubDevam'); if (dv) { dv.hidden = hizi !== 0; dv.textContent = devamAd; }
  clearTimeout(uyariSil); if (hizi) uyariSil = setTimeout(() => uyariKapat(false), 9000); // zaman akarken eskimiş uyarı ekranda kalmaz
}
function siradakiTeklifAc() {
  if (!g || soruAcik) return false;
  const D = g.diplomasi();
  while (teklifKuyruk.length) {
    const siradaki = teklifKuyruk.shift();
    if (siradaki.tip === 'teklif') {
      const p = D.teklifler.find(x => x.id === siradaki.id);
      if (!p) continue;
      const barisMi = p.tur === 'peace';
      const relStr = (p.n > 0 ? '+' : '') + p.n;
      const meta = [
        { ad: tx`İlişki ${relStr}`, cls: p.n < -30 ? 'k' : p.n > 30 ? 'i' : '' },
        { ad: tx`Güç ${p.guc}`, cls: '' }, ...oyuncuMeta(p.kim),
      ];
      sor(p.ad, p.metin, [
        { ad: tx('Kabul et'), ana: 1, alt: p.puan ? tx`${(p.puan > 0 ? '+' : '') + p.puan} puan` : '', f: () => { g.teklifYanit(p.id, true); esitle(); olayYaz(); panel?.yenile(); kaydet(true); } },
        { ad: tx('Reddet'), f: () => { g.teklifYanit(p.id, false); esitle(); olayYaz(); panel?.yenile(); kaydet(true); } },
        { ad: tx('Ülkeyi incele'), ikincil: 1, duraklatKalsin: 1, f: () => { panel?.ulke(p.kim); ucUlke(p.kim); } },
        { ad: tx('Sonra karar ver'), ikincil: 1, iptal: 1 },
      ], p.kim, { ton: barisMi ? 'bilgi' : 'diplo', gorsel: TEKLIF[g.s.incomingProposals.find(x => x.id === p.id)?.treatyType] ?? TEKLIF[p.tur] ?? 'imza', etiket: teklifTurEtiket(p.tur), sure: zaman(p.kalan), meta, not: p.kazanc, cift: true });
      return true;
    }
    if (siradaki.tip === 'istek') {
      const i = D.istekler.find(x => x.id === siradaki.id);
      if (!i) continue;
      const relStr = (i.n > 0 ? '+' : '') + i.n;
      const meta = [
        { ad: tx`İlişki ${relStr}`, cls: i.n < -30 ? 'k' : i.n > 30 ? 'i' : '' },
        { ad: tx`Güç ${i.guc}`, cls: '' },
      ];
      const notMetin = [i.neden ? tx`Neden şimdi: ${i.neden}.` : '', i.red].filter(Boolean).join(' ');
      sor(i.ad, i.metin, [
        { ad: tx('Kabul et'), ana: 1, engel: i.engel, puan: i.puan, altH: sonucH(i.on, { ek: [i.on.ek, i.karsilik, i.uyari].filter(Boolean).join('. '), gun: g.s.day }), f: () => { if (!g.istekYanit(i.id, true)) bilgi(tx('Bu istek artık geçerli değil.'), '', 2400); esitle(); olayYaz(); panel?.yenile(); kaydet(true); } },
        { ad: tx('Reddet'), f: () => { g.istekYanit(i.id, false); esitle(); olayYaz(); panel?.yenile(); kaydet(true); } },
        { ad: tx('Ülkeyi incele'), ikincil: 1, duraklatKalsin: 1, f: () => { panel?.ulke(i.kim); ucUlke(i.kim); } },
        { ad: tx('Sonra karar ver'), ikincil: 1, iptal: 1 },
      ], i.kim, { ton: 'diplo', gorsel: ISTEK[i.tur] ?? 'masa', etiket: tx('Stratejik teklif'), sure: zaman(i.kalan), meta, not: notMetin, cift: true, genis: true });
      return true;
    }
  }
  return false;
}
function teklifYanitlandi() {
  const ub = $('uyariBar');
  if (ub && !ub.hidden && ub.classList.contains('ub-diplo')) uyariKapat(false);
  if (teklifKuyruk.length && !soruAcik) {
    siradakiTeklifAc();
    return;
  }
  otomatikDevam();
}
function izlenenSifirla() {
  if (!g) { izlenen = null; return; }
  const D = g.diplomasi(), bm = g.bm();
  izlenen = {
    savas: new Set(g.savaslar().filter(w => w.benim).map(w => w.k)),
    yiginak: new Set(g.yiginakUyari().map(x => x.id)),
    teklif: new Set(D.teklifler.map(t => t.id)),
    istek: new Set(D.istekler.map(i => i.id)),
    kaynak: new Set(g.kaynak().filter(k => k.kesik >= 10).map(k => k.id)),
    bm: new Set(bm.tasari ? [`${bm.tasari.hedef}|${bm.tasari.turAd}`] : []),
  };
}
/** Yeni başlayan savaşta zamanı durdurup cephe komutasını açar; savaşı kimin başlattığı fark etmez. */
function yeniSavasBak(once = '') {
  if (!g) return false; if (!izlenen) izlenenSifirla();
  const W = g.savaslar().filter(w => w.benim), Y = W.filter(w => !izlenen.savas.has(w.k)); izlenen.savas = new Set(W.map(w => w.k));
  if (once) { return !!panel?.komutaAc(once); }
  if (!Y.length) return false;
  const w = Y.find(w => w.b === BEN) ?? Y[0], id = w.a === BEN ? w.b : w.a;
  uyariKapat(false); if (otoDuraklat) otomatikDuraklat();
  return !!panel?.komutaAc(id, Y.length > 1 ? tx`${g.adi(id)} ve ${Y.length - 1} ülkeyle daha savaştasın.` : w.b === BEN ? tx`${g.adi(id)} sana savaş açtı.` : tx`${g.adi(id)} ile savaştasın.`);
}
function kritikKontrol() {
  if (!g) return;
  if (!izlenen) { izlenenSifirla(); return; }
  const D = g.diplomasi(), bm = g.bm(), Y = g.yiginakUyari(), Kk = g.kaynak();
  let yeniTeklifGeldi = false;
  if (uyariTur.teklif) for (const p of D.teklifler) {
    if (!izlenen.teklif.has(p.id) && !teklifKuyruk.some(q => q.tip === 'teklif' && q.id === p.id)) {
      teklifKuyruk.push({ tip: 'teklif', id: p.id });
      yeniTeklifGeldi = true;
    }
  }
  if (uyariTur.teklif) for (const i of D.istekler) {
    if (!izlenen.istek.has(i.id) && !teklifKuyruk.some(q => q.tip === 'istek' && q.id === i.id)) {
      teklifKuyruk.push({ tip: 'istek', id: i.id });
      yeniTeklifGeldi = true;
    }
  }
  let alarm = null;
  const savasAcildi = yeniSavasBak();
  if (!savasAcildi && uyariTur.sinir) {
    for (const wp of Y) {
      if (!izlenen.yiginak.has(wp.id)) {
        alarm = ['savas', tx('Sınır alarmı!'), tx`${wp.ad} sınırına birlik yığıyor (~${zaman(wp.kalan)}).`, () => { if (!panel?.komutaAc(wp.id)) { panel?.goster('ulke', wp.id); cepheOdak(wp.id); } }, tx('Ordu gönder')];
        break;
      }
    }
  }
  if (!alarm && !savasAcildi && uyariTur.tedarik) {
    for (const r of Kk) {
      if (r.kesik >= 10 && !izlenen.kaynak.has(r.id)) {
        alarm = ['kaynak', tx('Tedarik kesildi!'), tx`${r.ad}: ihtiyacının %${r.kesik} kadarı kesik.`, () => { panel?.goster('kaynak', 'tedarik'); }];
        break;
      }
    }
  }
  if (!alarm && !savasAcildi && uyariTur.bm && bm.tasari && bm.tasari.oyHakki && !bm.tasari.benimOy) {
    const bk = `${bm.tasari.hedef}|${bm.tasari.turAd}`;
    if (!izlenen.bm.has(bk)) {
      alarm = ['diplo', tx('BM Konseyi oylaması'), tx`${bm.tasari.turAd}: ${bm.tasari.hedefAd} (${zaman(bm.tasari.kalanGun)}).`, () => { panel?.goster('diplomasi', 'birlik'); }];
    }
  }
  izlenen.yiginak = new Set(Y.map(x => x.id));
  izlenen.teklif = new Set(D.teklifler.map(t => t.id));
  izlenen.istek = new Set(D.istekler.map(i => i.id));
  izlenen.kaynak = new Set(Kk.filter(k => k.kesik >= 10).map(k => k.id));
  izlenen.bm = new Set(bm.tasari ? [`${bm.tasari.hedef}|${bm.tasari.turAd}`] : []);
  if (alarm) { if (alarm[0] !== 'savas') ses.cal('haber'); uyariGoster(...alarm); }
  if (yeniTeklifGeldi) {
    ses.cal('teklif', { tr: 25 });
    otomatikDuraklat();
    if (!soruAcik) siradakiTeklifAc();
  }
}
$('ubIncele')?.addEventListener('click', () => { const fn = uyariAksiyon; uyariKapat(false); fn?.(); });
$('ubDevam')?.addEventListener('click', () => uyariKapat(true));
$('ubKapat')?.addEventListener('click', () => uyariKapat(false));

const katmanMenuAc = ac => { katmanAcik = !!ac; const m = $('haritaMenu'), bt = $('aracBt'); if (m) m.hidden = !katmanAcik; if (bt) bt.setAttribute('aria-expanded', String(katmanAcik)); };
const aracDurumYaz = () => {
  const it = KATMAN_LISTE.find(x => x.id === katman) ?? KATMAN_LISTE[0];
  const et = $('aracEtiket'), nk = $('aracNokta'), bt = $('aracBt'), gc = $('geceBt');
  const aktif = katman !== 'siyasi' || bakisAd !== '' || gece;
  if (et) et.textContent = katman !== 'siyasi' ? it.ad : tx('Harita');
  if (nk) nk.hidden = !aktif;
  if (bt) bt.classList.toggle('aktif', aktif);
  if (gc) gc.setAttribute('aria-pressed', String(gece));
  const sb = $('sesBt'); if (sb) { const a = ses.ayar(); sb.setAttribute('aria-pressed', String(a.efekt || a.muzik)); }
};
let sonHiz = 1;
const hizAyarla = (v, oto = false) => {
  if (cevrim?.acik()) { hizi = 1; return; } // çevrimiçi dünyanın saati durmaz
  if (!oto) teklifDurduHiz = 0;
  hizi = v;
  if (v > 0) {
    sonHiz = v;
    const ub = $('uyariBar');
    if (ub && !ub.hidden) uyariKapat(false);
  }
  const hz = $('hiz');
  if (hz) {
    hz.classList.toggle('durdu', v === 0);
    for (const x of hz.children) x.setAttribute('aria-pressed', String(+x.dataset.h === v));
  }
};
const savasDurumYaz = () => {
  const sb = $('savasBt'), sa = $('savasAd'); if (!sb || !g) return;
  const W = g.savaslar().filter(w => w.benim);
  sb.hidden = !W.length;
  if (sa) { const bos = W.some(w => !w.ordu), h = W.slice(0, 3).map(w => bayrak(w.a === BEN ? w.b : w.a, 'br-tab')).join(' ') + ' ' + (bos ? tx('Cephe boş!') : tx('Cephe')); sb.classList.toggle('bos', bos); if (sa._h !== h) { sa._h = h; sa.innerHTML = h; } }
};
const temizAyarla = ac => { temizHarita = !!ac; document.body.classList.toggle('temiz-harita', temizHarita); if (temizHarita) { panel?.kapat(); katmanMenuAc(false); if (secimAc) secimModu(false); } };
/** Klavye: Ctrl+A bütün ordular, 1–9 sıradaki cepheye, H yurda. */
function secimTusu(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { secL(g.ordular().map(o => ordum[o.id])); return true; }
  if (e.ctrlKey || e.metaKey || e.altKey || !secim.size) return false; const L = [...secim].map(b => b.ordu);
  if (e.key.toLowerCase() === 'h') { yurdaCek(L); return true; }
  const w = /^[1-9]$/.test(e.key) && g.savaslar().filter(w => w.benim)[+e.key - 1]; if (!w) return false; cepheyeGonder(L, w.a === BEN ? w.b : w.a); return true;
}
addEventListener('keydown', e => {
  const uc = q => !!e.target?.closest?.(q); if (uc('input,textarea')) return; // Android geri tuşu olayı pencereye yollar, onda closest yoktur
  const a = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (a && !uc('button')) { const s = Math.sin(A.yon), k = Math.cos(A.yon); K.x += (a[0] * k + a[1] * s) * K.d * .06; K.z += (a[1] * k - a[0] * s) * K.d * .06; }
  if (g && !soruAcik && !ayarlar?.acik() && !uc('button') && !document.body.classList.contains('acik') && secimTusu(e)) { e.preventDefault(); return; }
  if (e.key === '+') K.d *= .9;
  if (e.key === '-') K.d *= 1.1;
  if (e.key === ' ' && g && !soruAcik && !ayarlar?.acik() && !uc('button')) { e.preventDefault(); hizAyarla(hizi ? 0 : sonHiz || 1); bilgi(hizi ? tx('Zaman sürüyor.') : tx('Duraklatıldı.'), '', 1200); }
  // Her basış tek şeyi kapatır: en üstteki pencere kapanınca altındaki panel açık kalır
  if (panel?.karneAcik()) return;
  if (e.key === 'Escape' && !e.tuketildi) { const ub = $('uyariBar'); if (YON.acik()) { e.tuketildi = true; YON.kapat(); } else if (soruAcik) { e.tuketildi = true; soruKapatAksiyon?.(); } else if (ayarlar?.acik()) { e.tuketildi = true; ayarlar.kapat(); } else if (katmanAcik) { e.tuketildi = true; katmanMenuAc(false); } else if (document.body.classList.contains('acik')) return; else if (ub && !ub.hidden) { e.tuketildi = true; uyariKapat(false); } else if (panel?.komutaAcik()) return; else if (secimAc || secim.size > 0) secimModu(false); else if (secili) sec(null); else if (temizHarita) temizAyarla(false); }
});
const katmanYaz = () => {
  const it = KATMAN_LISTE.find(x => x.id === katman) ?? KATMAN_LISTE[0];
  const nt = $('katmanNot'), mn = $('katmanMenu'), hz = $('katmanHizli');
  if (mn) for (const b of mn.children) b.setAttribute('aria-pressed', String(b.dataset.k === katman));
  if (hz) for (const b of hz.children) b.setAttribute('aria-pressed', String(b.dataset.k === katman));
  if (nt) {
    nt.hidden = !it.anahtar;
    nt.innerHTML = it.anahtar ? `<span class="kn-ic">${it.anahtar.split(/ (?=<i )/).map(x => `<span>${x}</span>`).join('')}</span><button class="kn-sifir" type="button" aria-label="${tx('Siyasi')}">×</button>` : '';
  }
  aracDurumYaz();
};
const katmanSec = id => { katman = KATMAN_LISTE.some(x => x.id === id) ? id : 'siyasi'; katmanYaz(); katmanMenuAc(false); if (g) { stratejiCiz(); boyaHarita(); kaydet(true); } };
$('katmanHizli')?.addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (b && g) katmanSec(b.dataset.k); });
$('katmanNot')?.addEventListener('click', e => { if (e.target.closest('.kn-sifir') && g) katmanSec('siyasi'); });
$('ulkemHizli')?.addEventListener('click', () => { if (!g) return; katmanMenuAc(false); ucUlke(BEN, clamp(uzakUlke(BEN), 70, 150)); });
$('savasBt')?.addEventListener('click', () => {
  if (!g) return;
  if (panel?.komutaAcik()) { panel.komutaKapat(true); return; }
  const C = g.cepheler(); if (C.length) panel?.komutaAc(C[0].id);
});
$('birlikHizliBt')?.addEventListener('click', () => { if (!g) return; katmanMenuAc(false); if (secimAc || secim.size > 0) secimModu(false); else { panel?.kapat(); secimModu(true); } });
$('aracBt')?.addEventListener('click', () => { if (g) katmanMenuAc(!katmanAcik); });
$('kuzey')?.addEventListener('click', () => { if (!g) return; katmanMenuAc(false); A.hY = 0; bakisYaz(); });
$('birlikCikBt')?.addEventListener('click', () => { katmanMenuAc(false); secimModu(false); });
$('haritaMenu')?.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !g) return;
  if (b.dataset.k) return katmanSec(b.dataset.k);
  if (b.dataset.b) { katmanMenuAc(false); bakis(bakisAd === b.dataset.b ? '' : b.dataset.b); return; }
  if (b.id === 'dunyaBt') { katmanMenuAc(false); ucXZ(545, 400, 600); }
  else if (b.id === 'geceBt') { gece = !gece; aracDurumYaz(); katmanMenuAc(false); }
  else if (b.id === 'sesBt') { const a = ses.ayar(), v = !(a.efekt || a.muzik); ses.ayarla('muzik', v); ses.ayarla('efekt', v); aracDurumYaz(); }
});
addEventListener('click', e => { if (e.target.closest?.('button:not(:disabled)')) ses.cal('dokun'); }, true);
$('hudGizle')?.addEventListener('click', () => { if (g) temizAyarla(true); });
$('hudGoster')?.addEventListener('click', () => temizAyarla(false));

// ---------- Oyun durumu ve harita eşitleme ----------
const topA = {}; let topL = [];
const cep = cepheKur({ sahne, yer, U, halkalar: id => sekil[id]?.g ?? [], merkez }), fr = {}, ordum = {}, nobet = {}, gemiler = []; let bekleyen = [], sahipIz = '', panel = null, hizi = 1, sayac = 0, hudT = 0, tekrar = 0;
RENKLER.UCUNCU = '#8a7f6a'; const renkOf = id => RENKLER[kok(id)] ?? '#b08a4a';
const doku2 = (ad, ...a) => { siyasi(...a, U[ad].value); };
const benCiz = () => { if (cBen) { sahne.remove(cBen); cBen.geometry.dispose(); cBen.material.dispose(); } const L = ulkeler.C.filter(c => kok(c.id) === BEN).flatMap(c => halka(c.id)); cBen = cizgi(L, '#7fb0ff', 3.2, .95, 3); cBen.material.resolution.set(boyut[0], boyut[1]); };
/** Panelde açık ya da açılışta seçili ülkenin çevresi. */
const vurgula = id => { id = id && id !== BEN && sekil[id] ? id : ''; if (id === cSecId) return; cSecId = id; if (cSec) { sahne.remove(cSec); cSec.geometry.dispose(); cSec.material.dispose(); cSec = null; } if (!id) return; cSec = cizgi(ulkeler.C.filter(c => c.id === id || ilhakKok(c.id) === id).flatMap(c => halka(c.id)), '#f8f4e9', 3, .95, 4); cSec.material.resolution.set(boyut[0], boyut[1]); };
/** Ülkenin başkentinden yayılan halkalar: savaş, toprak ve yönetim değişince. */
const duyur = (id, renk) => { if (!sekil[id]) return; const [x, z] = merkez(id), r = clamp(uzakUlke(id) * .16, 5, 26); for (let i = 0; i < 3; i++) setTimeout(() => dalgaAt(x, yer(x, z) + .16, z, renk, r * .12, r, 1.1, .85), i * 220); };
const boyaHarita = () => { doku2('bP', 2048, 1344, ...siyR); setTimeout(() => doku2('dP', 2048, 1280, 0, WV[0], 1, WV[1]), 60); benCiz(); };
const evYeri = (id, i) => { const [x, z] = merkez(id); for (const r of [2.4, 1.8, 1.35, 1, .75, .57, .43, .32, 4, 6, 9, 13, 18, 25]) for (let k = 0; k < 8; k++) { const a = i * 2.1 + 1 + k * .8, X = x + Math.cos(a) * r * (1 + i * .12), Z = z + Math.sin(a) * r * (1 + i * .12); if (karaMi(X, Z) && kok(sahipAt(X, Z)) === kok(id)) return [X, Z]; } return [x, z]; };
/** Bir tarafın cephedeki yeri. Kazanan taraf çizginin gerisinde, kaybeden önünde durur. */
function cepheYeri(w, id, i, n, tip) {
  const f = fr[w.k]; if (!f) return null; const S = f.s, kay = w.kontrol >= 0 ? w.b : w.a, kaz = kay === w.a ? w.b : w.a, A = f.alan[kay]; if (!A) return null;
  if (tip === 'firkateyn') { const o = S.orta ?? liman(id); if (!o) return null; const t = id === w.a ? 1 : -1; return { x: o[0] + t * olc * .9, z: o[1] + (i - (n - 1) / 2) * olc * 1.3, yon: t > 0 ? PI : 0 }; }
  const d = A.der(); if (S.deniz && d < A.D * .04 && id === kaz) { const p = S[id][(S[id].length * (i + .5) / n) | 0], m = merkez(id), L = Math.hypot(m[0] - p[0], m[1] - p[1]) || 1; return { x: p[0] + (m[0] - p[0]) / L * .9, z: p[1] + (m[1] - p[1]) / L * .9, yon: Math.atan2(m[1] - p[1], p[0] - m[0]) }; }
  const y = A.yuva(i, n, d), t = id === kay ? 1 : -1, r = olc * .85 * t; return { x: y.x + y.yx * r, z: y.z + y.yz * r, yon: Math.atan2(y.yz * t, -y.yx * t) };
}
function yerlestir(b, p) { if (!p) return; b.hedYon = p.yon; const d = Math.hypot(p.x - b.x, p.z - b.z), eski = Math.hypot(p.x - b.hx, p.z - b.hz); b.hx = p.x; b.hz = p.z; if (b.tip === 'jet') return; if (d > 4 && (!b.yol || eski > 4)) { const yol = yolBul(b, p.x, p.z); if (yol) { b.yol = [[b.x, b.z], ...yol.slice(1)]; let u = 0; for (let i = 1; i < b.yol.length; i++) u += Math.hypot(b.yol[i][0] - b.yol[i - 1][0], b.yol[i][1] - b.yol[i - 1][1]); b.kat = Math.max(1, u / (b.hiz * 9)); } else { b.x = p.x; b.z = p.z; b.yol = null; } } }
/** Birliğin sınırdaki yeri; eski sınır el değiştirdiyse yeni sınırın kendi tarafında, o da yoksa yurtta. */
function sinirYeri(id, i, n, tip, biz = BEN) { const p = sinirHam(id, i, n, tip, biz); if (!p || tip === 'firkateyn' || kok(sahipAt(p.x, p.z)) === kok(biz)) return p; for (let k = 1; k < 8; k++) { const q = sinirHam(id, (i + k * n / 8) % n, n, tip, biz); if (kok(sahipAt(q.x, q.z)) === kok(biz)) return q; } const [x, z] = evYeri(biz, i); return { x, z, yon: .3 }; }
function sinirHam(id, i, n, tip, BEN) { if (tip === 'firkateyn') { const l = cep.sinir(BEN, id).orta ?? liman(id); return l && { x: l[0], z: l[1], yon: 0 }; } const S = cep.sinir(BEN, id), T_ = topL.find(t => (t.kimden === id && t.kime === BEN) || (t.kimden === BEN && t.kime === id)), A_ = T_ && topA[T_.anahtar]; if (A_) { const y = A_.yuva(i, n, A_.der()), t = T_.kime === BEN ? -1 : 1, r = olc * .85 * t; return { x: y.x + y.yx * r, z: y.z + y.yz * r, yon: Math.atan2(y.yz * t, -y.yx * t) }; } const P = S[BEN], p = P[Math.min(P.length - 1, (P.length * (i + .5) / n) | 0)], m = merkez(BEN), q = merkez(id), L = Math.hypot(m[0] - p[0], m[1] - p[1]) || 1, r = olc * .9; return { x: p[0] + (m[0] - p[0]) / L * r, z: p[1] + (m[1] - p[1]) / L * r, yon: Math.atan2(p[1] - q[1], q[0] - p[0]) }; }
/** Savaşla ilhak: kazananın rengi cepheden başlayıp bütün ülkeye yayılır, harita ancak o bitince yeniden boyanır. */
const yayilan = [];
function ilhakYay(f) {
  const w = f.w, kay = w.kontrol >= 0 ? w.b : w.a, kaz = kay === w.a ? w.b : w.a, A = f.alan[kay]; if (!A || kok(kay) !== kok(kaz) || Math.abs(w.kontrol) < 30) return null;
  const benim = kok(kaz) === BEN || kok(kay) === BEN, sn = sakin ? .01 : 2.4; A.goster(true); A.yayil(A.D, sn); yayilan.push({ A, id: kay, t: 0, son: false }); const y = A.yuva(0, 1, A.der()), [x, z] = merkez(kay), h = kok(kaz) === BEN ? '#7fb0ff' : benim ? '#ff6153' : '#f8f4e9';
  if (benim && !sakin) { const r = clamp(uzakUlke(kay) * .2, 6, 34); for (let i = 0; i < 3; i++) dalgaAt(y.x, yer(y.x, y.z) + .16, y.z, h, r * .1, r, 1.5, .9, i * .32); if (gorurMu(x, z, 0)) sarsG = Math.max(sarsG, .55); }
  return A;
}
function yayilTik(dt) { for (let i = yayilan.length; i--;) { const q = yayilan[i]; q.t += dt; if (!q.son) { if (q.A.tik(dt)) { q.son = true; q.t = 0; boyaHarita(); } continue; } q.A.saydam(Math.max(0, 1 - Math.max(0, q.t - .25) / .7)); if (q.t > .95) { q.A.sil(); yayilan.splice(i, 1); } } }
/** Motorun durumunu haritaya yansıtır: cepheler, ordular, nöbetçiler, renkler. */
function esitle() {
  if (!g) return; const W = g.savaslar().filter(w => sekil[w.a] && sekil[w.b]), var_ = new Set(W.map(w => w.k)); for (const w of W) w.ben = w.a === BEN || w.b === BEN;
  for (const k in fr) if (!var_.has(k)) { const dev = ilhakYay(fr[k]); for (const a of Object.values(fr[k].alan)) if (a !== dev) a.sil(); fr[k].b.forEach(sil); fr[k].et.remove(); delete fr[k]; }
  for (const w of W) { let f = fr[w.k]; if (!f) { if (!bekleyen.some(q => q.k === w.k)) bekleyen.push({ k: w.k, ben: w.ben }); continue; } f.w = w; }
  const O = g.ordular(), idler = new Set(O.map(o => o.id)); for (const id in ordum) if (!idler.has(id)) { sil(ordum[id]); delete ordum[id]; }
  const gr = {}; for (const o of O) { const t = TIP[o.rol], k = (o.hedef ?? 'ev') + (t === 'firkateyn' ? 'd' : t === 'jet' ? 'h' : 'k'); (gr[k] ??= []).push(o); }
  for (const L of Object.values(gr)) L.forEach((o, i) => { if (o.hedef) delete topYer[o.id]; const tip = TIP[o.rol], w = o.hedef && W.find(w => w.ben && (w.a === o.hedef || w.b === o.hedef)); const ev = () => { const q = topYer[o.id]; if (q && (tip === 'firkateyn' || kok(sahipAt(q[0], q[1])) === BEN)) return { x: q[0], z: q[1], yon: .3 }; delete topYer[o.id]; if (tip === 'firkateyn') { const l = liman(BEN); return l && { x: l[0] + i * 1.6, z: l[1] + i * .7, yon: .4 }; } const [x, z] = evYeri(BEN, i + (tip === 'firlatici' ? 3 : 0)); return { x, z, yon: .3 }; };
    const p = (o.hedef && (w ? cepheYeri(w, BEN, i, L.length, tip) : g.s.countries[o.hedef] && sinirYeri(o.hedef, i, L.length, tip))) || ev(); if (!p) return; let b = ordum[o.id]; if (!b) { const e = ev() ?? p; b = ordum[o.id] = birlik(tip, BEN, e.x, e.z, { ordu: o.id, guc: o.guc, rol: o.rol }); } b.ad = o.ad; b.guc = o.guc; b.rol = o.rol; b.hedef = o.hedef ?? null; b.cephede = !!w; if (b.et) { b.et.className = 'et guc tik rol-' + o.rol + (secim.has(b) ? ' sec' : ''); } yerlestir(b, p); }); panel?.birlikYaz(); birlikHizliYaz();
  for (const w of W) { const f = fr[w.k]; if (!f) continue; const ist = []; for (const id of [w.a, w.b]) if (id !== BEN) { const gc = id === w.a ? w.ag : w.bg, n = w.ben ? clamp(Math.round(gc / 35), 1, 3) : 1; for (let i = 0; i < n; i++) ist.push([id, i, n, w.deniz && Math.abs(w.kontrol) < 4 ? 'firkateyn' : 'tank', Math.round(gc / n)]); if (w.ben && gc > 20) ist.push([id, 0, 1, 'jet', null]); }
    ist.forEach(([id, i, n, tip, gc], j) => { let b = f.b[j]; if (b && (b.ulke !== id || b.tip !== tip)) { sil(b); b = null; } const p = cepheYeri(w, id, i, n, tip === 'jet' ? 'tank' : tip); if (!p) return; if (!b) { b = f.b[j] = birlik(tip, id, p.x, p.z, { guc: tip !== 'jet' ? gc : undefined, dusman: w.ben, yon: p.yon }); } b.guc = gc; b.cephede = true; b.hx = p.x; b.hz = p.z; b.hedYon = p.yon; }); while (f.b.length > ist.length) { const b = f.b.pop(); if (b.tip !== 'jet') CA.yikil(b); sil(b); } emirGoster(w, f); }
  // Nöbetçiler: komşular ve seçilebilir ülkeler; sınıra yığınak veya savaş hazırlığı yaparlarsa sınıra gelirler
  const wpSet = new Set(g.yiginakUyari().map(x => x.id));
  for (const id of nobetci) { const yasar = g.s.countries[id], b = nobet[id]; if (!yasar || W.some(w => (w.ben || !wpSet.has(id)) && fr[w.k] && (w.a === id || w.b === id))) { if (b) { sil(b); delete nobet[id]; } continue; } const gc = g.guc(id); let p = null; const haz = wpSet.has(id); if (!g.ulke) continue; if (komsular.has(id) && !(W.some(w => w.ben && (w.a === id || w.b === id)))) { const y = g.yigin(id, BEN); if (haz || y >= 8) p = { ...sinirYeri(BEN, 0, 1, 'tank', id), yon: 0 }; }
    if (!b) { const [x, z] = evYeri(id, 1); nobet[id] = birlik('tank', id, x, z, { guc: gc, ev: [x, z], yon: Math.random() * 6 }); } else { if (kok(sahipAt(...b.ev)) !== kok(id)) b.ev = evYeri(id, 1); b.guc = gc; b.et.className = haz ? 'et guc d uyari' : 'et guc ' + (g.iliski(id) < -30 ? 'd' : g.iliski(id) > 30 ? 'dost' : 'n'); yerlestir(b, p ?? { x: b.ev[0], z: b.ev[1], yon: b.yon }); } }
  const iz = JSON.stringify(g.sahip()) + ulkeler.C.map(c => g.uydu(c.id) ? c.id + g.uydu(c.id) : '').join('') + W.filter(w => w.ben).map(w => w.k).sort(); if (iz !== sahipIz) { dusmanlar = new Set(W.filter(w => w.ben).map(w => w.a === BEN ? w.b : w.a)); const ilk = !sahipIz, on = esitle.sahip ?? {}, ye = g.sahip(); sahipIz = iz; esitle.sahip = { ...ye }; adGuncelle(id => (g.bagliMi(id) ? id : ilhakKok(id))); if (ilk && dusmanlar.size) boyaHarita(); if (!ilk) { if (!yayilan.some(q => !q.son)) boyaHarita(); for (const k in ye) if (on[k] !== ye[k] && !yayilan.some(q => q.id === k)) duyur(k, ye[k] === BEN ? '#7fb0ff' : k === BEN || on[k] === BEN ? '#ff6153' : '#f8f4e9'); } }
  for (const b of birlikler) if (b.ordu || b.cephede || !b.svVar || sayac % 24 === 0) { seviyeYaz(b); b.svVar = true; }
  stratejiCiz(); kusatmaCiz(); savasDurumYaz();
}
/** Günün emirleri açılınca sonucu cephede görünür: üstün gelen yöne ok dalgası, geri kalan tarafta enkaz. */
function emirGoster(w, f) {
  const t = g.s.wars[w.k]?.round; if (!t || f.tur === t.day) return; const ilk = f.tur === undefined; f.tur = t.day; if (ilk || !t.win || K.d > 260) return;
  const ust = t.win > 0 ? w.a : w.b, kay = w.kontrol >= 0 ? w.b : w.a; CA.hamle(f, ust === kay ? -1 : 1, ust === BEN ? [.4, .72, 1] : w.ben ? [1, .36, .26] : [1, .8, .4]);
  const Y = birlikler.filter(b => b.cephede && b.tip !== 'jet' && b.ulke !== ust && (f.b.includes(b) || (w.ben && b.ordu))); if (Y.length) CA.yikil(Y[Math.random() * Y.length | 0], true);
}

let nobetci = [], komsular = new Set();
// Barışta el değiştiren topraklar: yeni sahibinin rengiyle kalıcı boyanır, sonraki cephe oradan başlar
let topIz = '', topHazir = false; const topGor = new Set(); function toprakCiz() {
  topL = g.topraklar().filter(x => sekil[x.kimden] && sekil[x.kime]).map(x => ({ ...x, renk: katman === 'bolge' && g.bolgeHarita ? bolgeBoya(x.kimden)?.k ?? renkOf(x.kime) : parcaRenk(x.kime) })); for (const x of topL) x.anahtar = `${x.kimden}|${x.kime}|${x.pay}|${x.renk}`;
  const var_ = new Set(topL.map(x => x.anahtar)); for (const k in topA) if (!var_.has(k)) { topA[k].sil(); delete topA[k]; }
  for (const x of topL) if (!topA[x.anahtar]) { const a = topA[x.anahtar] = cep.alan(x.kimden, cep.sinir(x.kimden, x.kime)[x.kimden], x.renk, true, x.pay / 100); a.ayarla(a.derinlik(x.pay / 100)); a.goster(kok(x.kimden) !== kok(x.kime)); const im = `${x.kimden}|${x.kime}|${x.pay}`; if (topHazir && !topGor.has(im) && !sakin) a.yayil(a.derinlik(x.pay / 100), 1.8); topGor.add(im); return; }
  for (const x of (ortL = ortakListe())) if (!ortA[x.anahtar]) { const a = ortA[x.anahtar] = cep.alan(x.ulke, cep.sinir(x.kim, x.ulke)[x.ulke], x.renk, true, 1); a.ayarla(1e3); a.tara(x.bas, x.son); return; }
  topHazir = true;
  const iz = topL.map(x => x.anahtar).join(); if (iz !== topIz) { topIz = iz; esitle(); }
}
const ortA = {}; let ortL = [];
/** Ortak yönetilen uydular: yönetenin rengi zemindir, öteki ortaklar payı genişliğinde şerit olur. */
function ortakListe() {
  const L = katman === 'siyasi' ? (g.ortakUydu?.() ?? []).filter(o => sekil[o.id]).flatMap(o => { const up = kok(o.id); let t = 0; return o.pay.filter(x => x.id !== up && sekil[x.id]).map(x => { const bas = t; t += x.n / 100; return { ulke: o.id, kim: x.id, renk: renkOf(x.id), bas, son: t, anahtar: `${o.id}|${x.id}|${bas.toFixed(2)}|${x.n}|${renkOf(x.id)}` }; }); }) : [];
  const var_ = new Set(L.map(x => x.anahtar)); for (const k in ortA) if (!var_.has(k)) { ortA[k].sil(); delete ortA[k]; } return L;
}
/** Parça, açık harita katmanında sahibinin rengini alır. */
const parcaRenk = id => (katman !== 'siyasi' && g.katmanRenk(katman, id)) || renkOf(id);
const derin = (f, A) => { const kay = f.w.kontrol >= 0 ? f.w.b : f.w.a, kaz = kay === f.w.a ? f.w.b : f.w.a, v = (topL.find(x => x.kimden === kay && x.kime === kaz)?.pay ?? 0) / 100; return A.derinlik(v + (1 - v) * Math.abs(f.w.kontrol) / 100); };
function cepheAc() { const q = bekleyen.sort((a, b) => b.ben - a.ben).shift(); if (!q) return; const w = g.savaslar().find(w => w.k === q.k); if (!w) return; w.ben = q.ben; cep.kapi(w.a, w.b, w.kapi); fr[w.k] = { w, s: cep.sinir(w.a, w.b), alan: {}, b: [], et: etiket('ceph', '') }; fr[w.k].et.className = 'et ceph' + (w.ben ? '' : ' yad'); { const [s1, s2] = w.b === BEN ? [w.b, w.a] : [w.a, w.b]; fr[w.k].et.innerHTML = `<b>${bayrak(s1, 'g-br')}<span></span></b><i>${bayrak(s2, 'g-br')}<span></span></i>`; } alanKur(fr[w.k]); { const A = fr[w.k].alan[w.kontrol >= 0 ? w.b : w.a]; A.ayarla(derin(fr[w.k], A)); } if (w.ben) duyur(w.a === BEN ? w.b : w.a, '#ff6153'); esitle(); }
const alanAl = (f, kay) => { const w = f.w, kaz = kay === w.a ? w.b : w.a; if (!f.alan[kay]) { f.alan[kay] = cep.alan(kay, f.s[kay], kaz === BEN ? BEN_RENK : w.ben ? DUSMAN_RENK : renkOf(kaz), w.ben, 0, kaz); f.alan[kay].goster(false); } return f.alan[kay]; };
function alanKur(f) { const w = f.w, kay = w.kontrol >= 0 ? w.b : w.a; alanAl(f, kay); for (const id in f.alan) f.alan[id].goster(id === kay); return f.alan[kay]; }
function gemiKur() { const L = g.yollar().filter(y => y.status !== 'cut' && !y.land).slice(0, 5), iste = new Set(L.map(y => y.seller)); for (let i = gemiler.length; i--;) if (!iste.has(gemiler[i].satici)) { sil(gemiler[i]); gemiler.splice(i, 1); } const l = liman(BEN); if (!l) return; const y = L.find(y => !gemiler.some(q => q.satici === y.seller) && !gemiYok.has(y.seller)); if (!y) return; const s = liman(y.seller), p = s && yolBul({ tip: 'yuk', x: s[0], z: s[1] }, l[0], l[1]); if (!p) { gemiYok.add(y.seller); return; } gemiler.push(birlik('yuk', 'X', s[0], s[1], { tur: p, u: Math.random() * p.length, satici: y.seller, ticaret: true })); }
const gemiYok = new Set(), MALR = { energy: '#ffb347', food: '#9be36b', industry: '#d9d2c4', chips: '#62d6ff' };
// Kuşatma ve sınır baskısı: yaylar, ablukacı filo, kapalı boğaz ve yığınak okları baski.js içinde. Bana yapılan kızıl, benimki turkuaz.
const BA = baskiKur({ sahne, yer, karaMi, acik: (x, z) => okyanus[GD.hz(z) * GD.gw + GD.hx(x)], liman, merkez, E, model, boya, sakin, olc: () => olc, gorur: gorurMu, etiket, ik, xy, sinir: (a, b) => cep.sinir(a, b), sekil,
  cizgi: L => { kusC.visible = L.length > 0; if (!L.length) return; const P = [], C = [], k = new T.Color(); for (const [x, z, X, Z, h] of L) { P.push(x, yer(x, z) + .12, z, X, yer(X, Z) + .12, Z); k.set(h); C.push(k.r, k.g, k.b, k.r, k.g, k.b); } kusC.geometry.dispose(); kusC.geometry = new LineSegmentsGeometry().setPositions(P).setColors(C); } });
/** Strateji sistemleri: ortak harekât, kıskaç, cephe hedefleri ve bölge nüfuzu. Motor vermiyorsa hiçbiri çizilmez. */
const ST = stratejiKur({ sahne, yer, E, model, boya, sakin, olc: () => olc, gorur: gorurMu, etiket, ik, zaman, merkez, sekil, alanAl, derinPay: (f, kay, puan) => { const kaz = kay === f.w.a ? f.w.b : f.w.a, v = (topL.find(x => x.kimden === kay && x.kime === kaz)?.pay ?? 0) / 100; return v + (1 - v) * puan / 100; },
  dokun: (id, tur, bende) => { if (!g || soruAcik) return; katmanMenuAc(false); if (panel.hedefeDokun) panel.hedefeDokun(id, tur, bende); else panel.komutaAc(id); } });
bolgeBoya = id => { if (!g?.bolgeHarita) return null; const b = ST.bolge(id); return !b ? { k: null, a: 1 } : !b.lider ? { k: '#8d8a80', a: .3 } : { k: b.lider === BEN ? BEN_RENK : RENKLER[kok(b.lider)] ?? '#b08a4a', a: .35 + 1.35 * Math.min(1, b.pay) }; };
function stratejiCiz() { ST.planYaz(g.planlar?.() ?? []); ST.kiskacYaz(g.kiskac?.() ?? []); ST.hedefYaz(g.savaslar(), fr, BEN); if (ST.bolgeYaz(katman === 'bolge' ? g.bolgeHarita?.() : null, g.zirve?.() ?? null, katman === 'bolge') && katman === 'bolge') boyaHarita(); }
const kusatmaCiz = () => BA.yaz(g.s, BEN, g.kusatmaHarita(), g.yiginakUyari().map(x => x.id).filter(id => sekil[id] && !ST.planVar(id, true)), [...new Set(Object.values(ordum).filter(b => b.hedef && !b.cephede && sekil[b.hedef] && kok(b.hedef) !== BEN && !ST.planVar(b.hedef, false)).map(b => b.hedef))]);
// Ticaret: solgun hat üstünde satıcıdan sana akan çizgiler; kesilen hat kızıl ve durgun
const hatYap = (o, kal) => { const m = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({ vertexColors: true, linewidth: kal, transparent: true, opacity: o, depthTest: false })); m.renderOrder = 5; m.visible = false; m.frustumCulled = false; sahne.add(m); return m; }, ticB = hatYap(.3, 3), ticK = hatYap(.9, 2.6);
function ticaretGoster(ac) {
  ticC.visible = ticB.visible = ticK.visible = false; if (!ac) return; const A = [[], []], C = [[], []], k = new T.Color(), yay = (s, h) => { const a = merkez(s), c = merkez(h), n = 24, u = Math.hypot(c[0] - a[0], c[1] - a[1]) * .1; return Array.from({ length: n + 1 }, (_, i) => [lerp(a[0], c[0], i / n), lerp(a[1], c[1], i / n) - Math.sin(i / n * PI) * u]); };
  // Silah alışverişi: mavi yay satıcıdan sana, yeşil yay senden alıcıya akar
  if (ac === 'silah') for (const o of g.silahTicaret().ortaklar.slice(0, 12)) for (const [v, s, h, r] of [[o.alN, o.id, BEN, '#8fb4ff'], [o.satN, BEN, o.id, '#6ee7a0']]) { if (!v || !sekil[o.id]) continue; const p = yay(s, h); k.set(r); for (let i = 1; i < p.length; i++) { A[0].push(p[i - 1][0], yer(...p[i - 1]) + .1, p[i - 1][1], p[i][0], yer(...p[i]) + .1, p[i][1]); C[0].push(k.r, k.g, k.b, k.r, k.g, k.b); } }
  else for (const y of g.yollar()) { const b = gemiler.find(q => q.satici === y.seller), kes = y.status === 'cut' ? 1 : 0, p = b?.tur ?? yay(y.seller, BEN); k.set(kes ? '#ff3b30' : MALR[y.good] ?? '#fff'); for (let i = 1; i < p.length; i++) { if (kes && i % 2) continue; A[kes].push(p[i - 1][0], yer(...p[i - 1]) + .1, p[i - 1][1], p[i][0], yer(...p[i]) + .1, p[i][1]); C[kes].push(k.r, k.g, k.b, k.r, k.g, k.b); } }
  const kur = (o, i) => { o.geometry.dispose(); o.geometry = new LineSegmentsGeometry().setPositions(A[i]).setColors(C[i]); o.computeLineDistances(); o.visible = true; }; if (A[0].length) { kur(ticC, 0); ticB.geometry.dispose(); ticB.geometry = ticC.geometry; ticB.visible = true; } if (A[1].length) kur(ticK, 1);
}

// ---------- Zaman ve Kayıt ----------
const SEZON = 720, ADIM_SN = 3; // 1× hızda bir sezon günü 72 saniye
let cevrim = null, listeYaz = null;
let sezonBitti = false, sonKayitGun = -1, silindi = false;
// Sayfa kapanırken de kayıt yapılır; silinen sezon o anda geri yazılmasın
const sezonuSil = () => { silindi = true; kayitSil(); location.reload(); };
function kaydet(sessiz = true) {
  if (!g || silindi) return false;
  if (cevrim?.acik()) return true; // çevrimiçi dünya kendi kaydını tutar
  const o = g.ozet(), h = g.hedef();
  const ok = kayitYaz({ surum: KAYIT_SURUM, kaydedildi: Date.now(), sezonBitti, hizi: hizi || teklifDurduHiz, gece, katman, sayac, kamera: { x: K.x, z: K.z, d: K.d }, topYer: { ...topYer }, kapilar: { ...cep.kapiler }, olayGecmisi: panel?.kayitlar?.() ?? [], ozet: { ad: o.ad, karakterAd: h.ad, gun: o.gun, puan: o.puan, guc: o.guc }, motor: g.disaAktar() });
  if (ok) sonKayitGun = o.gun;
  if (!sessiz) bilgi(ok ? tx('Oyun kaydedildi.') : tx('Kayıt yapılamadı.'), ok ? 'iyi' : 'kotu', 2200);
  return ok;
}
/** Dünyanın hali: sezon başında ve panelden açılır. */
/** Müzik: savaştaysan davullu, son perdede gergin, yoksa sakin. */
const muzikBak = () => ses.muzik(...muzikHali({ yasiyor: !!g?.ozet().yasiyor, savas: g?.savaslar().filter(w => w.benim), ben: BEN, son: g?.perde().no === 2, uyari: izlenen?.yiginak.size, gun: (g?.ozet().gun ?? 0) / 24 }));
/** Sezonun ritmi: perde açılışı, dünya krizi ve koalisyon. Biri kapanınca sıradaki açılır. */
function perdeAc() {
  const p = g.sezonPencere(); if (!p) return false;
  const no = g.perde().no, ilk = p.tur === 'perde' && !no; // ilk pencere yalnız görevleri söyler; dünya hali, krizler ve iddialı ülkeler Sezon sayfasında
  ses.cal(p.tur === 'perde' ? 'perde' : p.tur === 'ikili' ? 'teklif' : 'kriz', { tr: p.tur === 'perde' ? 'perde' : p.tur === 'ikili' ? '' : 'kriz' });
  if (p.ulke && p.ulke !== BEN) duyur(p.ulke, '#ff9489');
  sor(p.ad, ilk ? tx('Bu 10 günde üç görevin var. Hangisini yaparsan puanını alırsın.') : p.metin, p.secenek.map((s, i) => ({ ad: s.ad, alt: s.alt, engel: s.engel, ana: p.tur === 'perde', f: () => { g.sezonSec(i); esitle(); olayYaz(); panel?.yenile(); kaydet(true); perdeAc(); } })), p.ulke, { gorsel: sezonSahne(p), ton: p.tur === 'perde' ? `perde pn${no}` : p.tur === 'ikili' ? 'diplo' : 'savas', etiket: p.etiket, meta: p.meta, not: ilk ? '' : p.not });
  return true;
}
/** Ordun çökünce imzalanan barış: ne imzalandı, neye mal oluyor, şimdi ne yapmalı. */
const yenilgiler = [];
function yenilgiAc() {
  const o = yenilgiler.shift(); if (!o) return false;
  const b = o.baris, z = g.ozet(), net = g.icYonetim()?.gunNet ?? 0, cephe = g.cepheler().find(c => c.savas), isaretli = n => (n > 0 ? '+' : '') + n;
  const isler = [cephe && { ad: tx`${cephe.ad} cephesine bak`, alt: tx`orada ${cephe.ben} güce karşı ${cephe.o}`, f: () => panel.komutaAc(cephe.id) }, net < 0 && z.para < -5 * net && { ad: tx('Bütçeni düzelt'), alt: tx`hazine günde ${isaretli(net)}, kasada ${z.para}`, f: () => panel.goster('kaynak', 'genel') }, { ad: tx('Ordunu yeniden kur'), alt: tx`gücün ${z.guc}, yedekte ${z.yedek}`, f: () => panel.goster('ordu', 'ordu') }].filter(Boolean).slice(0, 2);
  sor(tx`${g.adi(o.ulke)} barışı dayattı`, [tx('Ordun çöktü, savaş onun şartıyla bitti.'), [b.ad, b.sonuc].filter(Boolean).join(': ')].join('\n'), [...isler.map((x, i) => ({ ...x, ana: !i, duraklatKalsin: 1 })), { ad: tx('Tamam'), ikincil: 1, iptal: 1, f: () => {} }], o.ulke, { ton: 'savas', gorsel: 'isgal', etiket: tx('Yenilgi'),
    meta: [b.puan ? { ad: tx`${isaretli(b.puan)} puan`, cls: 'k' } : 0, b.gunluk ? { ad: tx`günde ${isaretli(b.gunluk)} hazine`, cls: 'k' } : 0, b.sure && b.sure < SEZON - z.gun ? { ad: tx`${zaman(b.sure)} sürer` } : 0].filter(Boolean) });
  ses.cal('yenilgi', { tr: 'yenilgi' }); return true;
}
/** Ortak, birlikte yenilen ülke için masaya oturmak istiyor: isteği, payları ve sonucu bir pencerede. */
const gorulenOneri = new Set(), paylasimlar = [];
function masaOneriAc() {
  const t = g.masaOneriler().find(x => x.olur && !gorulenOneri.has(x.anahtar)); if (!t) return false; gorulenOneri.add(t.anahtar);
  const isaretli = n => (n > 0 ? '+' : '') + n, yap = f => () => { f(); esitle(); olayYaz(); panel?.yenile(); kaydet(true); };
  sor(tx`${t.ad} masaya oturmak istiyor`, `${tx`${t.hedefAd} için ${t.istek} istiyor.`} ${t.insan ? tx('Yanıt vermezsen kabul sayılır.') : tx('Yanıt vermezsen öneri düşer.')}`, [
    { ad: tx('Kabul et'), ana: 1, puan: t.puan, alt: t.insan ? tx('savaş biter') : tx`savaş biter, ilişki +${t.evet}`, f: yap(() => g.masaYanit(t.hedef, true)) },
    { ad: tx('Öteki şartları gör'), duraklatKalsin: 1, f: () => panel.barisAc(t.hedef) },
    { ad: tx('Savaş sürsün'), alt: t.insan ? '' : tx`ilişki ${t.hayir}`, f: yap(() => g.masaYanit(t.hedef, false)) },
    { ad: tx('Sonra karar ver'), ikincil: 1, iptal: 1 }], t.kim, { ton: 'diplo', gorsel: 'masa', etiket: tx('Barış masası'), sure: zaman(t.kalan), html: panel.payTablo(t.paylar), meta: oyuncuMeta(t.kim) });
  return true;
}
/** Paylaşım bitti: kim ne aldı ve ortak yönetim nereden yürütülür. */
function paylasimAc() {
  const o = paylasimlar.shift(); if (!o) return false; const y = g.ulke(o.paylasim).ortakYonetim;
  sor(tx`${g.adi(o.paylasim)} paylaşıldı`, o.metin, [...(y?.benim ? [{ ad: tx('Yönetim kurulunu aç'), ana: 1, duraklatKalsin: 1, alt: tx('haraç, askerlik ve özerklik oyla belirlenir'), f: () => panel.yonetimAc(y.k) }] : []), { ad: tx('Tamam'), ikincil: !!y, iptal: 1, f: () => {} }], o.paylasim, { ton: 'diplo', gorsel: 'imza', etiket: tx('Barış masası'), html: y ? panel.payTablo(y.paylar) : '' });
  return true;
}
let ortakBekle = false, zorBekle = '';
/** Ülke işgal altındayken: sezonun bitmediği, bundan sonra ne olacağı ve çıkış yolları tek pencerede yazar. */
function zorAc(kim = '') {
  const z = g.zorDurum(); if (!z) return false; const c = z.cephe.find(x => x.id === kim) ?? z.cephe[0], isaretli = n => (n > 0 ? '+' : '') + n, ucuz = [...c.sart].sort((a, b) => b.puan - a.puan)[0];
  const gelir = c.yardim.length ? tx`Yanında savaşanlar: ${c.yardim.join(', ')}.` : c.gelecek.length ? tx`Bugün yardıma gelecek: ${c.gelecek.join(', ')}.` : c.cagri ? tx`Yardıma gelebilecek ${c.cagri} müttefikin var, onu çağır.` : c.savunan ? tx('Şu an gücü yeten ve ulaşabilen müttefikin yok. Her gün yeniden bakarlar.') : tx('Savaşı sen açtın: müttefiklerin ancak çağırırsan gelir.'), dunya = !c.savunan ? '' : c.bm ? tx('BM ateşkes istedi: rakip barışa daha yakın.') : c.dunya ? tx('Dünya devreye girdi, büyük güçler sana silah gönderdi.') : c.pay >= z.dunyaEsik ? tx('Dünya bugün devreye giriyor.') : tx`İşgal %${z.dunyaEsik} olursa dünya devreye girer.`;
  const sonra = c.dayatma === null ? tx('Direnirsen: iraden düşmüyor, savaş sürer. Halkın direnişi işgalciyi her gün eritir.') : tx`Direnirsen: halkın direnişi işgalciyi eritir ama iraden düşüyor. ${zaman(Math.max(1, c.dayatma))} sonra ülkenin tamamı işgaldeyse rakip barışı dayatabilir.`;
  sor(tx`Topraklarının %${c.pay} kadarı ${c.ad} işgalinde`, [tx`Ülken haritadan silinmez, sezonun da bitmez. Kalan ${zaman(z.kalan)} boyunca oynar ve puan toplarsın.`, `${gelir} ${dunya}`.trim(), sonra].join('\n'), [
    { ad: tx('Müttefik çağır'), ana: c.cagri > 0, duraklatKalsin: 1, engel: c.cagri ? '' : tx('gelecek müttefik yok'), alt: c.cagri ? tx`${c.cagri} ülke gelir` : '', f: () => panel.ortak(c.id) },
    ...(ucuz ? [{ ad: tx('Teslim şartlarını gör'), duraklatKalsin: 1, ana: !c.cagri, alt: tx`onunla savaş hemen biter, ${isaretli(ucuz.puan)} puan`, f: () => panel.barisAc(c.id) }] : []),
    { ad: tx('Diren'), ikincil: 1, iptal: 1, f: () => {} }], c.id, { ton: 'savas', gorsel: 'isgal', etiket: tx('İşgal'), meta: [{ ad: tx`savaş iraden ${c.irade}`, cls: c.irade <= c.esik ? 'k' : '' }, ...(z.cephe.length > 1 ? [{ ad: tx`${z.cephe.length} işgalci`, cls: 'k' }] : [])] });
  return true;
}
function sorular() { if (soruAcik) return true; if (!g.ozet().yasiyor) return sezonSonu(); if (yenilgiAc() || paylasimAc() || masaOneriAc()) return true; if (zorBekle) { const k = zorBekle; zorBekle = ''; if (zorAc(k)) { ses.cal('alarm', { tr: 'alarm' }); return true; } } if (ortakBekle) { ortakBekle = false; if (panel.tehditAc()) { ses.cal('alarm', { tr: 'alarm' }); return true; } } if (teklifKuyruk.length) { siradakiTeklifAc(); return true; } const c = g.cagri(); if (c) { sor(tx('Savaş çağrısı'), c.saldiri ? tx`Müttefikin ${c.muttefik}, ${c.saldiran} (güç ${c.guc}) ile savaşında seni yanına çağırıyor.` : tx`${c.saldiran} (güç ${c.guc}), koruman altındaki ${c.muttefik} ülkesine saldırdı. Ne yapacaksın?`, c.secenek.map(x => ({ ad: x.ad, alt: x.alt, engel: x.engel, ana: x.id === 'join' && !x.engel, kirmizi: x.id === 'refuse', f: () => { g.cagriYanit(x.id); olayYaz(); esitle(); panel?.yenile(); kaydet(true); if (x.id === 'join') yeniSavasBak(); } })), c.id, { ton: 'savas', gorsel: 'cephe', etiket: tx('Müttefik çağrısı') }); ses.cal('alarm', { tr: 'alarm' }); return true; } if (perdeAc()) return true; const k = g.karar(); if (k) { sor(k.ad, k.metin + (k.ulke ? ` (${k.ulke})` : ''), k.ayrinti.map((s, i) => ({ ad: s.ad, altH: sonucH(s, { sart: s.sart, gun: g.s.day }), puan: k.puanlar[i], f: () => { g.kararVer(i); olayYaz(); esitle(); panel?.yenile(); kaydet(true); } })), k.ulkeId || '', { ton: 'diplo', gorsel: OLAY[g.s.pendingDecision?.kind] ?? 'meclis', not: k.neden ? tx`Neden şimdi: ${k.neden}` : '', etiket: tx('Gündem kararı') }); ses.cal('haber'); return true; }
  const yr = g.yillikKarne().okunmamis; if (yr) { const ozet = tx`Notun ${yr.not} (100 üzerinden ${yr.puan}). Büyüme %${yr.buyume} (dünya %${yr.dunyaBuyume}), ekonomi sırası ${yr.siraOnce}. → ${yr.siraSonra}.` + (yr.olaylar.length ? ' ' + tx`Öne çıkanlar: ${yr.olaylar.slice(0, 3).join(' ')}` : ''); sor(tx('Yarı sezon karnesi'), ozet, [{ ad: tx('Tamam'), ana: 1, iptal: 1, f: () => { g.yillikOkundu(); kaydet(true); } }, { ad: tx('Sezon karnesini aç'), f: () => { g.yillikOkundu(); kaydet(true); panel.goster('sezon', 'strateji'); } }], BEN, { ton: 'bilgi', gorsel: 'buyume', etiket: tx('Sezonun yarısı') }); return true; }
  return sezonSonu(); }
/** Sezon sonu penceresi. Oyuncu yanıtlayana kadar "bitti" sayılmaz: uygulama o sırada kapanırsa açılışta yeniden sorulur. */
function sezonSonu() {
  const o = g.ozet(); if (o.yasiyor && (sezonBitti || (o.gun < SEZON && !o.duzenZafer))) return false;
  const son = g.sonuc(), pd = g.perde(), tur = o.yasiyor ? 'zafer' : 'yenilgi';
  kaydet(true); sezonSonucuYaz(son); panel?.kapat(); ses.muzik(''); ses.cal(o.yasiyor ? 'derece' : 'yenilgi', { sira: son.sira, tr: tur });
  sor(o.duzenZafer ? tx('Yeni Dünya Düzeni Kuruldu') : o.yasiyor ? tx('Sezon Tamamlandı') : tx('Ülken düştü'), (o.duzenZafer ? tx('Üç küresel şartı 3 gün boyunca koruyup büyük zaferi kazandın.') + ' ' : '') + tx`${o.alinan.length} ilhak, ${o.uydular.length} uydu, ${o.guc} güç.`,
    [{ ad: tx('Yeni sezon'), ana: 1, f: () => cevrim?.acik() ? location.reload() : sor(tx('Yeni sezon'), tx('Bu sezonun oyunu silinir. Puanın ve sıran geçmiş sezonlarında kalır.'), [{ ad: tx('Yeni sezona geç'), ana: 1, f: sezonuSil }, { ad: tx('Vazgeç'), iptal: 1, f: sezonSonu }], '', { ton: 'savas' }) }, ...(o.yasiyor && !cevrim?.acik() ? [{ ad: tx('Oynamayı sürdür'), iptal: 1, f: () => { sezonBitti = true; kaydet(true); } }] : [])],
    BEN, { ton: o.yasiyor ? 'diplo' : 'savas', gorsel: o.yasiyor ? 'kutlama' : 'isgal', html: panel.sezonSonuc(son), meta: pd.dereceler.flatMap((n, i) => n ? [{ ad: tx`${pd.adlar[i]}: ${n}. sıra` }] : []) });
  return true;
}
const oyuncuMeta = i => { const a = cevrim?.oyuncuAdi(i); return a ? [{ ad: tx`Oyuncu: ${a}`, cls: 'i' }] : []; };
function gunGec() { if (sorular() || planAc()) return; gunIsle(); }
function gunIsle() { if (dun?.g !== g) { const o = g.ozet(); dun = { g, para: o.para, puan: o.puan }; } g.ilerle(); if (g.ozet().gun % 24 === 0 && g.ozet().gun < SEZON) planBekle = true; sayac++; esitle(); olayYaz(); { const n = SEZON - g.ozet().gun; if (n > 0 && n <= 10 && !sezonBitti) ses.cal('sayim', { n }); } if (!g.ozet().yasiyor) { teklifKuyruk.length = 0; panel.kapat(); sezonSonu(); return; } kritikKontrol(); if (sayac % 12 === 0) gemiKur(); if (katman !== 'siyasi' && sayac % 15 === 0) boyaHarita(); if (sayac % 10 === 0) kaydet(true); panel.gun(sayac); planAc(); }
function olayYaz() { fuzeEfektGoster(); const L = g.olaylar(); for (const o of L) { if (o.paylasim) continue; panel.kayit(o); if (o.konu === 'zorDurum') zorBekle = o.ulke; if (o.sessiz) continue; if (o.puan || o.tur !== 'bilgi' || (uyariTur.haber && o.ulke && komsular.has(o.ulke))) bilgi(o.puan ? tx`${o.metin} ${o.puan > 0 ? '+' : ''}${o.puan} puan` : o.metin, o.tur === 'bilgi' ? '' : o.tur, o.tur === 'bilgi' ? 2200 : 3400); } olaylariCal(ses, L); muzikBak(); if (L.some(o => o.konu === 'ortakTehdit')) ortakBekle = true; yenilgiler.push(...L.filter(o => o.baris)); paylasimlar.push(...L.filter(o => o.paylasim)); }
const donguDurum = dur => {
  duraklatildi = !!dur; ses.duraklat(duraklatildi || document.hidden);
  if (duraklatildi) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  } else if (!baglamKayip && !document.hidden && !rafId) {
    son = 0; olcule(); rafId = requestAnimationFrame(dongu);
  }
};
document.addEventListener('visibilitychange', () => { ses.duraklat(document.hidden || duraklatildi); if (document.hidden) { kaydet(true); if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } } else if (!duraklatildi && !baglamKayip && !rafId) { son = 0; olcule(); rafId = requestAnimationFrame(dongu); } });
addEventListener('pagehide', () => { kaydet(true); if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } });
window.__kureselKaydet = () => kaydet(true);
window.__kureselDuraklat = donguDurum;

// ---------- Döngü ----------
let gece = false, geceH = 0, geceOr = 0, son = 0, tt = 0, aT = 0, rT = 3, fps = []; const renkG = [new T.Color('#fff1d6'), new T.Color('#8fb0ff'), new T.Color('#ff9a52')];
function yolla(b, dt, h) { let m = b.hiz * (b.kat ?? 1) * h * dt; while (m > 0 && b.yol.length > 1) { const n = b.yol[1], d = Math.hypot(n[0] - b.x, n[1] - b.z); if (d > 1e-4) b.hy = Math.atan2(-(n[1] - b.z), n[0] - b.x); if (d <= m) { b.x = n[0]; b.z = n[1]; m -= d; b.yol.splice(1, 1); } else { b.x += (n[0] - b.x) / d * m; b.z += (n[1] - b.z) / d * m; m = 0; } } b.yol[0] = [b.x, b.z]; if (b.yol.length < 2) b.yol = null; }
const don = (b, h, dt, k = 4) => { let d = (h - b.yon) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; b.yon += d * Math.min(1, dt * k); return d; }, dik = new T.Vector3(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), YU = new T.Vector3(0, 1, 0);
function kare(dt) {
  tt += dt; U.t.value = tt; geceH = clamp(geceH + (gece ? 1 : -1) * dt / (sakin ? .3 : 2.6), 0, 1); const gz = ss(0, 1, geceH), gb = 4 * gz * (1 - gz); U.geceZ.value = gz; U.gun.value = K.x / 1000 + .06; geceOr = gz; gunes.intensity = lerp(3.1, .9, geceOr); gunes.color.lerpColors(renkG[0], renkG[1], geceOr).lerp(renkG[2], gb * .8); gok.intensity = lerp(2.3, .75, geceOr); bina.material.emissiveIntensity = geceOr * 1.1;
  if (ucus) { ucus.t += dt / ucus.om; const f = ss(0, 1, ucus.t), { a, b } = ucus; K.x = lerp(a.x, b.x, f); K.z = lerp(a.z, b.z, f); const zip = Math.hypot(b.x - a.x, b.z - a.z) * .5 * Math.sin(f * PI) * (a.d < 300 && b.d < 300 ? 1 : 0); K.d = Math.exp(lerp(Math.log(a.d), Math.log(b.d), f)) + zip; if (ucus.t >= 1) ucus = null; } else if (!bas && (hizK[0] || hizK[1])) { K.x += hizK[0] * dt; K.z += hizK[1] * dt; const s = Math.exp(-dt * 5); hizK = hizK.map(h => Math.abs(h * s) < .05 ? 0 : h * s); }
  bakTik(dt); if ((gorus.t -= dt) <= 0) { gorus.t = .15; gorusAl(); } { const k = sakin ? 1 : 1 - Math.exp(-dt * 9); gorus.x += (gorus.hx - gorus.x) * k; gorus.y += (gorus.hy - gorus.y) * k; } kamera(); olc = 1.3 * (Math.max(K.d, 24) / 40) ** .25; const uzak = K.d > 300; agac.visible = K.d < 105; bina.visible = K.d < 165; cAcik.material.opacity = lerp(.85, .5, ss(200, 600, K.d));
  parcaTik(dt); siyasiGez(dt); agacDik();
  if (g) { if (!cevrim?.acik() && hizi && !soruAcik && (hudT += dt * hizi) > ADIM_SN) { hudT = 0; gunGec(); } else { cepheAc(); toprakCiz(); } }
  for (const k in fr) { const f = fr[k], A = alanKur(f), h = derin(f, A), d = A.der(); A.ayarla(d + (h - d) * Math.min(1, dt * 1.2)); A.tik(dt); }
  for (const k in topA) topA[k].tik(dt); if (yayilan.length) yayilTik(dt);
  const gorunur = (x, y, on, p) => on && x > -p && x < boyut[0] + p && y > -p && y < boyut[1] + p;
  const etYer = []; // güç etiketleri üst üste binmesin: dolu yere gelen etiket alta kayar
  for (const b of birlikler) { const h = clamp(olc / 3.4, .6, 1.5); let eg = 0;
    if (b.ticaret) { b.u += (b.ters ? -1 : 1) * dt * .8; const n = b.tur.length; if (b.u >= n - 1.01) { b.ters = true; b.u = n - 1.02; } else if (b.u <= 0) { b.ters = false; b.u = .01; } const j = clamp(b.u | 0, 0, n - 2), f = b.u - j, a = b.tur[j], c = b.tur[j + 1]; b.x = lerp(a[0], c[0], f); b.z = lerp(a[1], c[1], f); const s = b.ters ? -1 : 1; don(b, Math.atan2(-(c[1] - a[1]) * s, (c[0] - a[0]) * s), dt, 2.5); }
    else if (b.tip === 'jet') { const a = tt * .45 + b.faz, r = 3 + olc, X = b.hx + Math.cos(a) * r, Z = b.hz + Math.sin(a) * r * .7, d = Math.hypot(X - b.x, Z - b.z), v = Math.min(1, dt * (d > r * 2 ? .8 : 4)), ox = b.x, oz = b.z; b.x += (X - b.x) * v; b.z += (Z - b.z) * v; don(b, Math.atan2(-(b.z - oz), b.x - ox), dt, 6); eg = -.5; }
    else if (b.yol) { const n = b.yol.length, e = b.yol[n - 1], kal = n < 7 ? Math.hypot(e[0] - b.x, e[1] - b.z) : 9; b.v += (clamp(kal / (olc * 1.1), .22, 1) - b.v) * Math.min(1, dt * 2.2); yolla(b, dt, h * 1.6 * b.v); don(b, b.hy ?? b.yon, dt, 3.4); if (!b.yol && secili === b) yolC.visible = false; const su = !!b.gemiyle && !!b.yol && !karaMi(b.x, b.z); if (su !== !!b.su) { b.su = su; b.m.geometry = b.s.geometry = su ? model('yuk', b.mk) : model(b.tip, b.mk, b.sv); } }
    else { b.v *= Math.exp(-dt * 3); if (b.nisanT > 0) b.nisanT -= dt; const s = b.cephede ? .07 * olc : 0; b.x += (b.hx + Math.sin(tt * .8 + b.faz) * s - b.x) * Math.min(1, dt * 1.5); b.z += (b.hz + Math.cos(tt * .6 + b.faz) * s - b.z) * Math.min(1, dt * 1.5); if (b.nisanT > 0 || b.hedYon != null) don(b, b.nisanT > 0 ? b.nisan : b.hedYon, dt, b.nisanT > 0 ? 3.5 : 2); }
    const [ex, ey, on] = ekran(b.x, b.y, b.z), go = gorunur(ex, ey, on, 60) && !(uzak && (b.ticaret || !b.ordu)) && !(b === nobet[b.ulke] && K.d > 210); b.m.visible = b.s.visible = go; if (b.iz) { const u = b.iz.material.uniforms.a; u.value += ((b.yol || b.ticaret ? .8 : 0) - u.value) * Math.min(1, dt * 2); b.iz.visible = go; }
    if (go) { const olck = olc * b.boy * (b.ticaret ? .8 : 1), kk = b.tip === 'tank' || b.tip === 'firlatici' ? olck * .3 : 0, y0 = b.tip === 'jet' ? 1.4 + olc * 1.1 : kk ? Math.max(yer(b.x, b.z), (yer(b.x - kk, b.z) + yer(b.x + kk, b.z)) / 2, (yer(b.x, b.z - kk) + yer(b.x, b.z + kk)) / 2) : yer(b.x, b.z); b.y = b.tip === 'jet' || b.y0 == null ? y0 : lerp(b.y0, y0, Math.min(1, dt * 6)); b.y0 = b.y; const gt = b.tep > .01 ? b.tep * olck * .11 : 0; b.tep *= Math.exp(-dt * 6); b.m.position.set(b.x - Math.cos(b.yon) * gt, b.y + (b.iz ? -.02 * olck + Math.sin(tt * 1.3 + b.x) * .008 * olck : b.v > .1 ? Math.abs(Math.sin(tt * 13 + b.faz)) * .012 * olck * b.v : 0), b.z + Math.sin(b.yon) * gt); if (K.d < 130) CA.izBirak(b, dt); q1.setFromAxisAngle(YU, b.yon); if (b.tip === 'jet') { q2.setFromAxisAngle(dik.set(1, 0, 0), eg); q1.multiply(q2); } else if (kk) { const e = .5; dik.set(yer(b.x - e, b.z) - yer(b.x + e, b.z), 2 * e, yer(b.x, b.z - e) - yer(b.x, b.z + e)).normalize(); q2.setFromUnitVectors(YU, dik); q1.premultiply(q2); } b.m.quaternion.copy(q1); b.m.scale.setScalar(olck); b.s.position.copy(b.m.position); b.s.quaternion.copy(q1); b.s.scale.copy(b.m.scale); b.s.material.uniforms.y.value = b.tip === 'jet' ? yer(b.x, b.z) : b.y; b.s.material.uniforms.a.value = lerp(.36, .2, geceOr); if (b.iz) { b.iz.position.set(b.x, .03, b.z); b.iz.rotation.y = b.yon; b.iz.scale.setScalar(olc * b.boy * .55); } }
    if (b.et) { const gr = go && !uzak && (b.cephede ? K.d < 120 : b.ordu ? K.d < 230 : K.d < 170); if (gr !== b.etG) { b.et.style.display = gr ? '' : 'none'; b.etG = gr; } if (gr) { /* cephede etiket birliğin arkasında durur: çarpışma çizgisi açık kalır */ const us = b.cephede && Math.sin(b.hedYon ?? 0) < -.25 ? -1 : 1; let ky = us < 0 ? ey - 26 - 820 / K.d : ey + 6 + 420 / K.d; const y0 = ky; for (let n = 0; n < 9; n++) { const c = etYer.find(q => Math.abs(q[0] - ex) < 58 && Math.abs(q[1] - ky) < 31); if (!c) break; ky = c[1] + 31.5 * us; } etYer.push([ex, ky]); b.etK = b.etK == null || sakin ? ky - y0 : lerp(b.etK, ky - y0, Math.min(1, dt * 8)); b.et.style.transform = `translate(${ex.toFixed(1)}px,${(y0 + b.etK).toFixed(1)}px) translateX(-50%)`; const gKey = etAnahtar(b); if (b.gor !== gKey) { b.gor = gKey; birlikEtiketYaz(b); } } } }
  BA.etiketler(ekran, boyut, K.d, etYer); ST.etiketler(ekran, boyut, K.d, etYer);
  const gorCephe = []; for (const k in fr) { const f = fr[k], w = f.w, A = f.alan[w.kontrol >= 0 ? w.b : w.a], y = A.yuva(0, 1, A.der()), [x, yy, on] = ekran(y.x, yer(y.x, y.z), y.z), gr = gorunur(x, yy, on, 20); f.ekr = gr ? [x, yy] : null; if (gr) gorCephe.push(f); const e = gr && K.d >= 120 && K.d < (w.ben ? 420 : 300); if (e !== f.etG) { f.et.style.display = e ? '' : 'none'; f.etG = e; } if (e) { f.et.style.transform = `translate(${x.toFixed(1)}px,${(yy + 16).toFixed(1)}px) translateX(-50%)`; const b = w.b !== BEN; const s = `${b ? w.ag : w.bg}|${b ? w.bg : w.ag}`; if (f.yz !== s) { f.yz = s; [f.et.children[0].lastChild.textContent, f.et.children[1].lastChild.textContent] = s.split('|'); } } }
  const dolu = []; for (const s of sehirEt) { const lim = [0, 88, 135, 200][s.b]; let gr = K.d < lim, x, y, on; if (gr) { [x, y, on] = ekran(s.x, s.y, s.z); gr = gorunur(x, y, on, 0) && y > 60; } if (gr) { const w = s.ad.length * 7 + 14; gr = !dolu.some(q => x < q[0] + q[2] && q[0] < x + w && Math.abs(y - q[1]) < 17); if (gr) dolu.push([x, y, w]); } if (gr !== s.g) { s.e.style.display = gr ? '' : 'none'; s.g = gr; } if (gr) s.e.style.transform = `translate(${(x + 12).toFixed(1)}px,${(y - 10).toFixed(1)}px)`; }
  if (secili) { halkaM.visible = true; halkaM.position.set(secili.x, secili.y + .06, secili.z); halkaM.scale.setScalar(olc * secili.boy * (1 + Math.sin(tt * 5) * .04)); halkaDis.visible = true; halkaDis.position.set(secili.x, secili.y + .07, secili.z); halkaDis.scale.setScalar(olc * secili.boy * (1.06 + Math.sin(tt * 3.2) * .05)); if (!sakin) halkaDis.rotation.y = tt * .85; if (secili.yol && !(bas && bas.b)) { yolC.material.color.set(yolRenk(secili.hedef)); yolGoster(secili.yol); yolC.material.dashOffset = -tt * 1.5; yolC.material.dashSize = olc * .16; yolC.material.gapSize = olc * .12; } else if (!(bas && bas.uzak)) yolC.visible = false; } else { halkaM.visible = false; halkaDis.visible = false; if (!(bas && bas.b)) yolC.visible = false; }
  { let i = 0; for (const b of secim) { if (b === secili || !b.m.visible) continue; const h = (halkaL[i] ??= (() => { const q = halkaM.clone(); sahne.add(q); return q; })()); i++; h.visible = true; h.position.set(b.x, b.y + .06, b.z); h.scale.setScalar(olc * b.boy); } for (; i < halkaL.length; i++) halkaL[i].visible = false; }
  // Savaş görüntüsü: yalnız ekrandaki cepheler
  if (!uzak && hizi && gorCephe.length) CA.savas(dt, tt, gorCephe, birlikler.filter(b => b.cephede && !b.yol && b.m.visible), K.d, BEN); else CA.savasYok();
  if (g) { BA.tik(dt, tt, K.d, BEN, hizi); ST.tik(dt, tt, K.d, hizi); } if (ticC.visible) { const m = ticC.material, u = K.d * .016; m.dashSize = u; m.gapSize = u * 1.3; m.dashOffset = sakin ? 0 : -(tt * u * 1.5) % (u * 2.3); }
  CA.tik(dt); E.tik(!!g);
  if (sarsG > .004) { const k = sarsG * sarsG * K.d * .0065; kam.position.x += Math.sin(tt * 47) * k; kam.position.z += Math.cos(tt * 39) * k; kam.updateMatrixWorld(); sarsG *= Math.exp(-dt * 4.2); }
  if (!baglamKayip && !duraklatildi && !document.hidden && !panel?.karneAcik() && boyut[0] >= 2 && boyut[1] >= 2) ren.render(sahne, kam);
}
function dongu(n) { rafId = 0; if (baglamKayip || duraklatildi || document.hidden) return; rafId = requestAnimationFrame(dongu); if (pil && son && n - son < 31) return; if (boyut[0] < 2 || boyut[1] < 2) olcule(); const g = son ? (n - son) / 1000 : .016; son = n; kare(Math.min(.05, g)); if (g < .25) { fps.push(g); if (fps.length === 90) { const o = fps.sort((a, b) => a - b)[45]; if (o > .03 && oran > 1 && !pil) { oran = Math.max(1, oran * .8); olcule(); } fps = []; } } }
const onizle = id => { const [x, z] = merkez(id), d = clamp(uzakUlke(id) * 1.35, 80, 340); ucXZ(x, z, d); };
cevrim = cevrimKur({ $, onizle, ses, sor, bilgi, ulkeAd: i => countryName(i, sekil[i]?.ad ?? i), listeCiz: () => listeYaz?.(),
  soruAcik: () => soruAcik, uyariTeklif: () => uyariTur.teklif,
  basla: (oyun, id, yokken) => { oyunAc(id, () => { g = oyun; }); hizi = 1; ayarlar?.kapat(); panel.gun(0); olayYaz(); aracDurumYaz(); muzikBak(); if (!yokken?.(perdeAc)) perdeAc(); },
  degisti: sebep => { if (sebep === 'saat') { hudT = 0; gunIsle(); } else { esitle(); olayYaz(); boyaHarita(); panel.yenile(); } },
  sezonBitti: () => { esitle(); olayYaz(); sezonSonu(); }, ayrildi: () => sor(tx('Bu dünyadan ayrıldın'), tx('İki gün boyunca girilmeyen ülkeyi yapay zekâ devralır. Yeni bir dünyaya katılabilirsin.'), [{ ad: tx('Girişe dön'), ana: 1, f: () => location.reload() }], '', { ton: 'savas' }) });
function oyunAc(id, kurucu) { panel.komutaKapat(); BEN = id; katman = 'siyasi'; katmanYaz(); katmanMenuAc(false); temizAyarla(false); uyariKapat(false); teklifKuyruk.length = 0; teklifDurduHiz = 0; if (id !== 'TUR') { RENKLER.TUR = '#b8638a'; delete RENK.TUR; } RENKLER[id] = BEN_RENK; for (const k in RENKLER) if (k !== id) delete RENK[k]; RENK[id] = benRENK(); kurucu(); komsular = new Set(g.s.neighbors[id] ?? []); nobetci = [...new Set([...komsular, ...Object.keys(PROFILLER)])].filter(i => i !== id && sekil[i]); izlenenSifirla(); esitle(); toprakCiz(); boyaHarita(); for (let i = 0; i < 5; i++) setTimeout(gemiKur, 1500 + i * 350); ucUlke(id, clamp(uzakUlke(id), 70, 150)); }
panel = panelKur({ $, cevrim, savasCagir: savasBaslat, zorAc, listeCizBagla: f => { listeYaz = f; }, g: () => g, ben: () => BEN, KARAKTER, PROFILLER, SEZON, IMZA_PUAN, KARAKTER_CARPAN_AD, imzaHedefAl, ulkeOnizle, VERGI_SECENEK, BUTCE_KADEME_AD, PARA_POL_SECENEK, SIYASI_TONLAR, ONCELIK_AD, BAKAN_TANIM, KATMAN_LISTE, katman: () => katman, katmanSec, katmanMenuAc, ses, sesDegis: () => aracDurumYaz(), otoDuraklat: () => otoDuraklat, otoDuraklatAyarla, teklifYanitlandi, temizAyarla, ucUlke, ucXZ, esitle, olayYaz, bilgi, sor, savasSor, sekil, ticaretGoster, vurgula, sec: (id, ekle) => sec(ordum[id] ?? null, ekle), secL: L => secL(L.map(i => ordum[i])), secili: () => [...secim].map(b => b.ordu), secimModu, secimAcik: () => secimAc || secim.size > 0, kutu: v => { kutuMod = v; }, kutuAcik: () => kutuMod, cepheyeGonder, yurdaCek, paylastir, sevk, otomatikDevam, devam: () => { const h = teklifDurduHiz || sonHiz || 1; teklifDurduHiz = 0; hizAyarla(h, true); },
  topla: L => { const B = L.map(i => ordum[i]).filter(Boolean); if (!B.length) return; const m = B.filter(b => b.tip !== 'firkateyn'), gm = B.filter(b => b.tip === 'firkateyn'), l = liman(BEN), [X, Z] = evYeri(BEN, 0); if (m.length) topla(m, X, Z); if (gm.length && l) topla(gm, l[0], l[1]); ucXZ(m.length ? X : l[0], m.length ? Z : l[1], Math.min(K.d, 75)); }, git: id => { const b = ordum[id]; if (b) { sec(b); ucXZ(b.x, b.z, Math.min(K.d, 90)); } }, cephe: cepheOdak, hiz: hizAyarla, get hizi() { return hizi; }, gece: () => { gece = !gece; aracDurumYaz(); return gece; }, dunya: () => ucXZ(545, 400, 600),
  onizle,
  rehberBitti: tamam => { if (!hizi) hizAyarla(1, true); kaydet(true); bilgi(tamam ? tx('Rehber bitti, zaman akıyor. Günün işleri hep burada, haritanın altında.') : tx('Rehber kapandı. Ayarlar içinden yeniden açabilirsin.'), 'iyi', 4200, true); },
  ayarAc: () => ayarlar.ac(), kaydet, gecmis: sezonGecmisi, kayitOzet: () => kayitOzetOku(SEZON), sonKayitGun: () => sonKayitGun,
  ustuneYazSor: (f) => sor(tx('Kayıtlı sezon var'), tx('Yeni bir sezona başlarsan mevcut kaydın silinecek.'), [{ ad: tx('Yeni sezona başla'), kirmizi: 1, f: () => { kayitSil(); f(); } }, { ad: tx('Vazgeç'), iptal: 1 }], '', { ton: 'savas' }),
  basla(id) { oyunAc(id, () => { g = dunyaKur(id, 1 + (Math.random() * 1e6 | 0)); }); if (panel.rehber.basla(true)) hizAyarla(0, true); panel.gun(0); kaydet(true); muzikBak(); perdeAc(); },
  devamEt() {
    const k = kayitOku(); if (!k) return false;
    const id = k.motor.ben; BEN = id; if (id !== 'TUR') { RENKLER.TUR = '#b8638a'; delete RENK.TUR; } RENKLER[id] = BEN_RENK; for (const x in RENKLER) if (x !== id) delete RENK[x]; RENK[id] = benRENK();
    g = dunyaYukle(k.motor); sezonBitti = !!k.sezonBitti; hizi = k.hizi ?? 1; gece = !!k.gece; katman = k.katman ?? 'siyasi'; katmanYaz(); katmanMenuAc(false); temizAyarla(false); uyariKapat(false); teklifKuyruk.length = 0; teklifDurduHiz = 0; sayac = k.sayac ?? 0; sonKayitGun = g.s.day;
    for (const x in topYer) delete topYer[x]; Object.assign(topYer, k.topYer ?? {}); for (const q of Object.values(k.kapilar ?? {})) if (q.every(x => sekil[x])) cep.kapi(...q);
    hizAyarla(hizi);
    komsular = new Set(g.s.neighbors[id] ?? []); nobetci = [...new Set([...komsular, ...Object.keys(PROFILLER)])].filter(i => i !== id && sekil[i]);
    izlenenSifirla();
    panel.kayitYukle(k.olayGecmisi ?? []);
    esitle(); toprakCiz(); boyaHarita(); for (let i = 0; i < 5; i++) setTimeout(gemiKur, 1500 + i * 350);
    if (k.kamera) { ucus = null; K.x = k.kamera.x; K.z = k.kamera.z; K.d = k.kamera.d; kamera(); } else ucUlke(id, clamp(uzakUlke(id), 70, 150));
    if (panel.rehber.basla(false)) hizAyarla(0, true); panel.gun(sayac); aracDurumYaz(); muzikBak(); if (!sezonSonu()) bilgi(tx('Kayıtlı sezondan devam ediliyor.'), 'iyi', 2400); return true;
  } });
const yeniSezonSor = () => sor(tx('Yeni sezon'), tx('Bu sezonun oyunu silinir ve ülke seçimine dönersin. Yarım kalan sezon geçmişe yazılmaz.'), [{ ad: tx('Yeni sezona geç'), kirmizi: 1, f: sezonuSil }, { ad: tx('Vazgeç'), iptal: 1 }], '', { ton: 'savas' });
ayarlar = ayarlarKur({ $, cevrim, ses, sor, kaydet, yeniSezonSor, oyunda: () => g, kayitOzet: () => kayitOzetOku(SEZON), degisti: aracDurumYaz,
  uyari: () => uyariTur, uyariAyarla, otoDuraklat: () => otoDuraklat, otoDuraklatAyarla, planMola: () => planMola, planMolaAyarla, pil: () => pil, pilAyarla, geceMi: () => gece, gece: () => { gece = !gece; aracDurumYaz(); },
  durdur: () => { const d = !!g && hizi > 0; if (d) otomatikDuraklat(); return d; }, surdur: otomatikDevam,
  kayitDene: k => { try { return !!sekil[k.motor.ben] && dunyaYukle(structuredClone(k.motor)).ozet().yasiyor !== undefined; } catch { return false; } },
  kayitBirak: () => { silindi = true; }, kayitSurdur: () => { silindi = false; },
  rehberAc: () => { panel.kapat(); panel.rehber.basla(true, true); hizAyarla(0); panel.yenile(); } });
/** Üst şeritteki gün ve puan: sayı büyüyünce kesilmez, sığana dek harf küçülür. */
const gunSigdir = () => { const e = $('gun'); if (!e) return; e.style.transition = 'none'; e.style.fontSize = ''; for (let p = 12.5; p >= 10 && e.scrollWidth > e.clientWidth; p -= .5) e.style.fontSize = p + 'px'; };
if ($('gun')) new MutationObserver(gunSigdir).observe($('gun'), { childList: true, characterData: true, subtree: true }); addEventListener('resize', gunSigdir);
$('ayarBt').onclick = () => { katmanMenuAc(false); ayarlar.ac(); }; $('girisAyar').onclick = () => ayarlar.ac();
window.__s = { savasSor, K, yolBul, sahipAt, nobet, ordum, kok, sorular, teklifAc: (id, tip = 'istek') => { teklifKuyruk.push({ tip, id }); return siradakiTeklifAc(); }, cevrim, ayarlar, birlikler, ekran, zemin, yolBul, xy, emir, kare, ren, fr, ordum, nobet, gemiler, esitle, gunGec, CA, E, merkez, ulkeAt, sahipAt, topA, liman, kaydet, get g() { return g; }, get panel() { return panel; }, get fps() { return fps; }, parcalar, get ag() { return agac.count; }, get oran() { return oran; }, ses, set hizi(v) { hizi = v; }, sec, secim, topYer, A, bakis, kam, yer };
kare(.016); ilerle(ADIM_AD[5], 4); const yk = $('yukle'); yk?.classList.add('hazir'); setTimeout(() => { yk?.classList.add('bitti'); setTimeout(() => yk?.remove(), sakin ? 120 : 750); }, sakin ? 0 : 120); if (!document.hidden && !duraklatildi) rafId = requestAnimationFrame(dongu); panel.secim();
}
