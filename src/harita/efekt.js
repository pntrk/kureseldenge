// Harita efektleri: duman, alev, izli mermi, şok dalgası, yer işareti ve füze izi. İki çizim çağrısı bütün efektleri çizer.
// Hareket ekran kartında hesaplanır: işlemci yalnız doğan parçayı yazar, sonraki karelerde ona dokunmaz.
import * as T from 'three';
export const DUMAN = 0, PARILTI = 1, IZLI = 2, HALKA = 3, YERLEKE = 4, OK = 5, ALEV = 6, YERISIK = 7;
const SAYI = 1400, BOY = 20, KAVIS = 48, KB = 20;

export function efektKur({ sahne, U, sakin }) {
  const kose = new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]);
  // ---------- Parçacıklar ----------
  const d = new Float32Array(SAYI * BOY), ib = new T.InstancedInterleavedBuffer(d, BOY).setUsage(T.DynamicDrawUsage), G = new T.InstancedBufferGeometry();
  G.setAttribute('position', new T.BufferAttribute(kose, 3)); G.setIndex([0, 1, 2, 0, 2, 3]); ['pa', 'pb', 'pc', 'pd', 'pe'].forEach((ad, i) => G.setAttribute(ad, new T.InterleavedBufferAttribute(ib, 4, i * 4))); G.instanceCount = SAYI;
  for (let i = 0; i < SAYI; i++) { d[i * BOY + 3] = -1e4; d[i * BOY + 7] = 1; }
  const M = new T.ShaderMaterial({ uniforms: { nz: U.nz, t: U.t, geceZ: U.geceZ }, transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 pa,pb,pc,pd,pe;uniform float t;varying vec2 u;varying vec4 c;varying vec3 z;flat varying float tur;
vec3 yol(float s){float k=pd.w>0.?(1.-exp(-pd.w*s))/pd.w:s;vec3 q=pa.xyz+pb.xyz*k;q.y-=.5*pe.x*s*s;return q;}
void main(){float y=t-pa.w,f=y/pb.w;if(f<0.||f>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
tur=pd.z;c=pc;u=position.xy;z=vec3(f,pe.z,pe.w);vec3 q=yol(y);float s=mix(pd.x,pd.y,tur<.5||tur>2.5?sqrt(f):f);
if(tur>1.5&&tur<2.5){vec4 a=viewMatrix*vec4(q,1.),b=viewMatrix*vec4(yol(max(0.,y-pe.w)),1.);vec2 w=a.xy-b.xy;float L=length(w);w=L>1e-4?w/L:vec2(1.,0.);vec4 m=mix(b,a,position.x+.5);m.xy+=vec2(-w.y,w.x)*position.y*s+w*position.x*s*.6;gl_Position=projectionMatrix*m;return;}
if(tur>2.5&&tur<5.5||tur>6.5){if(tur<3.5)z.z=clamp(3.4/s,.1,1.);float a=pe.y,C=cos(a),S=sin(a);vec2 g=vec2(position.x*C-position.y*S,-position.x*S-position.y*C)*s;gl_Position=projectionMatrix*viewMatrix*vec4(q+vec3(g.x,0.,g.y),1.);return;}
if(tur<.5)q+=vec3(.16,0.,-.05)*y*step(.01,abs(pb.y));float a=pe.z*6.28+(tur<.5?(pe.z-.5)*y*.9:0.),C=cos(a),S=sin(a);vec4 m=viewMatrix*vec4(q,1.);m.xy+=mat2(C,S,-S,C)*position.xy*s;u=position.xy;z.y=pe.z;gl_Position=projectionMatrix*m;}`,
    fragmentShader: `uniform sampler2D nz;uniform float geceZ;varying vec2 u;varying vec4 c;varying vec3 z;flat varying float tur;
void main(){float r=length(u)*2.,f=z.x;vec4 o=vec4(0.);
if(tur<.5){if(r>1.)discard;vec4 n=texture2D(nz,u*.42+z.y*vec2(7.3,3.1));float k=n.r*.65+n.g*.35;float m=smoothstep(1.05,.25,r+(k-.5)*1.25+f*.3);float a=c.a*m*min(1.,f*9.)*(1.-f)*(1.-f*.35);float an=z.y*6.28;vec2 g=vec2(cos(an)*u.x-sin(an)*u.y,sin(an)*u.x+cos(an)*u.y);float is=.8+(k-.5)*.75+(g.y-g.x)*.42;vec3 q=c.rgb*is*mix(1.,.3,geceZ);float h=z.z*max(0.,1.-f*2.6)*smoothstep(.75,.1,r+(k-.5)*.6);q+=vec3(1.,.42,.09)*h*1.6;o=vec4(q*a,a*(1.-h*.5));}
else if(tur<1.5){float m=max(0.,1.-r);m*=m;float a=c.a*(1.-f)*(1.-f*.4);o=vec4(mix(c.rgb,vec3(1.),m*m*.85)*m*a*1.7,0.);}
else if(tur<2.5){float e=1.-abs(u.y)*2.,b=smoothstep(-.5,.42,u.x);float a=c.a*e*e*b*b*(1.-f*f*f);o=vec4(mix(c.rgb,vec3(1.,.98,.9),e*b*.7)*a*1.5,0.);}
else if(tur<3.5){float w=mix(.2,.045,f)*z.z,m=smoothstep(w,0.,abs(r-(1.-w)))+smoothstep(1.-w,.2,1.-r)*0.;float ic=smoothstep(.35,1.,r)*step(r,1.-w)*.2*z.z;float a=c.a*(1.-f)*(1.-f);o=vec4(c.rgb*(m+ic)*a,0.);}
else if(tur<4.5){float n=texture2D(nz,u*.5+z.y*5.).r;float a=c.a*smoothstep(1.,.25,r+(n-.5)*.9)*min(1.,(1.-f)*2.5)*min(1.,f*30.);o=vec4(c.rgb*a,a);}
else if(tur<5.5){vec2 q=u*2.;float s=q.x*1.15+abs(q.y)*1.05;float m=smoothstep(.0,.1,.62-s)*smoothstep(.0,.1,s+.02)*step(abs(q.y),.86);float a=c.a*sin(min(1.,f*1.02)*3.1416);o=vec4(c.rgb*m*a,m*a*.55);}
else if(tur<6.5){if(r>1.)discard;float n=texture2D(nz,u*.4+z.y*vec2(5.,9.)).b;float m=smoothstep(1.,.1,r+(n-.5)*1.1+f*.55);float a=c.a*m*(1.-f);vec3 q=mix(vec3(1.,.93,.66),c.rgb,smoothstep(.0,.3,f+r*.3));q=mix(q,vec3(.75,.16,.03),smoothstep(.35,.95,f+r*.15));o=vec4(q*a*1.5,a*.32);}
else{float m=max(0.,1.-r);o=vec4(c.rgb*m*m*c.a*(1.-f)*(1.-f),0.);}
gl_FragColor=o;}` });
  const P = new T.Mesh(G, M); P.frustumCulled = false; P.renderOrder = 12; P.visible = false; sahne.add(P);
  let s = 0, son = 0, a0 = 1e9, a1 = -1;
  /** Tek parça doğurur; `bas` ileri bir andaysa parça o ana kadar görünmez (salvo, izli mermi dizisi). */
  function koy(tur, x, y, z, vx, vy, vz, om, r, g, b, o, s0, s1, surtunme = 1.4, cekim = 0, aci = 0, ek = 0, gec = 0) {
    const i = s * BOY, bas = U.t.value + gec; d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = bas; d[i + 4] = vx; d[i + 5] = vy; d[i + 6] = vz; d[i + 7] = om; d[i + 8] = r; d[i + 9] = g; d[i + 10] = b; d[i + 11] = o; d[i + 12] = s0; d[i + 13] = s1; d[i + 14] = tur; d[i + 15] = surtunme; d[i + 16] = cekim; d[i + 17] = aci; d[i + 18] = Math.random(); d[i + 19] = ek;
    if (s < a0) a0 = s; if (s > a1) a1 = s; s = (s + 1) % SAYI; if (bas + om > son) son = bas + om;
  }
  // ---------- Kavisler: füze izi, önleyici ve baskı akışı ----------
  const kd = new Float32Array(KAVIS * KB), kb = new T.InstancedInterleavedBuffer(kd, KB).setUsage(T.DynamicDrawUsage), KG = new T.InstancedBufferGeometry(), BOL = 44; { const p = [], ix = []; for (let i = 0; i <= BOL; i++) { p.push(i / BOL, -1, 0, i / BOL, 1, 0); if (i < BOL) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } KG.setAttribute('position', new T.Float32BufferAttribute(p, 3)); KG.setIndex(ix); }
  ['ka', 'kb', 'kc', 'kd', 'ke'].forEach((ad, i) => KG.setAttribute(ad, new T.InterleavedBufferAttribute(kb, 4, i * 4))); KG.instanceCount = KAVIS;
  // ka: başlangıç, doğuş anı; kb: varış, süre; kc: tepe, bitiş payı, tür (0 füze, 1 bana gelen füze, 2 akış, 3 hazırlanan akış), sönme; kd: renk, kalınlık; ke: boy
  const KM = new T.ShaderMaterial({ uniforms: { nz: U.nz, t: U.t, uz: U.uz, geceZ: U.geceZ }, transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 ka,kb,kc,kd,ke;uniform float t,uz;varying vec3 v;varying vec3 c;flat varying vec4 k;flat varying float boy;
vec3 P(float s){return mix(ka.xyz,kb.xyz,s)+vec3(0.,4.*s*(1.-s)*kc.x,0.);}
void main(){float bas=(t-ka.w)/kb.w,akis=step(1.5,kc.z);if(kb.w<=0.||bas<0.||(akis<.5&&(bas-kc.y)*kb.w>kc.w)){gl_Position=vec4(2.,2.,2.,1.);return;}
float s=position.x;if(akis<.5&&kc.z<.5)s*=min(1.,min(bas,kc.y)+.002);vec4 a=viewMatrix*vec4(P(s),1.),b=viewMatrix*vec4(P(s+.01),1.);vec2 w=b.xy/-b.z-a.xy/-a.z;w=normalize(w+vec2(1e-6,0.));float yas=max(0.,bas-s)*kb.w,g=kd.w*(akis>.5?1.:.4+min(1.5,yas*.95));a.xy+=vec2(-w.y,w.x)*position.y*g;v=vec3(s,position.y,yas);c=kd.rgb;k=vec4(bas,kc.yzw);boy=ke.x;gl_Position=projectionMatrix*a;}`,
    fragmentShader: `uniform sampler2D nz;uniform float t,geceZ;varying vec3 v;varying vec3 c;flat varying vec4 k;flat varying float boy;
void main(){float e=abs(v.y),s=v.x;if(k.z>1.5){float h=fract(s*boy-t*.55+e*.16),m=smoothstep(.0,.08,h)*smoothstep(.62,.5,h)*smoothstep(1.,.72,e);float u=smoothstep(0.,.06,s)*smoothstep(1.,.94,s);float a=(m*.95+smoothstep(1.,.5,e)*.16)*u*(k.z>2.5?.42:1.);gl_FragColor=vec4(c*a,a*.72);return;}
float on=min(k.x,k.y);if(s>on){float a=k.x<k.y?step(.5,fract(s*boy))*smoothstep(1.,.2,e)*.6*smoothstep(on,on+.05,s):0.;gl_FragColor=vec4(c*a,a*.4);return;}
float y=v.z+(k.x>k.y?0.:0.),n=texture2D(nz,vec2(s*boy*.16+y*.03,v.y*.22+s)).r;float so=clamp(1.-y/k.w,0.,1.);float m=smoothstep(1.,.25,e+(n-.5)*1.1*smoothstep(.05,.6,y));float sicak=exp(-y*7.);float a=m*so*so*.72;vec3 q=mix(vec3(.93,.91,.88)*mix(1.,.38,geceZ)*(.75+n*.45),c,.18);gl_FragColor=vec4(mix(q*a,mix(c,vec3(1.,.95,.8),(1.-e)*.8)*(1.-e*e)*1.4,sicak),a*(1.-sicak));}` });
  const KA = new T.Mesh(KG, KM); KA.frustumCulled = false; KA.renderOrder = 11; KA.visible = false; sahne.add(KA);
  let ks = 0, kSon = 0; const AKIS = 28; let akisN = 0, akisW = 0; const grupL = {}, kat = new Float32Array(AKIS).fill(1); // ilk 28 yer kalıcı akışların, kalanı füzelerin
  const kavisYaz = (i, ax, ay, az, bx, by, bz, bas, om, tepe, bitis, tur, sonme, r, g, b, w, boy) => { const j = i * KB; kd.set([ax, ay, az, bas, bx, by, bz, om, tepe, bitis, tur, sonme, r, g, b, w, boy, 0, 0, 0], j); kb.addUpdateRange(j, KB); kb.needsUpdate = true; };
  const renk = new T.Color();
  return {
    koy, sayi: () => SAYI,
    halka(x, y, z, hex, r0, r1, om, op = .8, gec = 0) { if (sakin) return; renk.set(hex).convertLinearToSRGB(); koy(HALKA, x, y, z, 0, 0, 0, om, renk.r, renk.g, renk.b, op, r0 * 2, r1 * 2, 0, 0, 0, 0, gec); },
    /** Füze izi: atış anından varışa kadar kendi uzar, sonra incelip dağılır. */
    iz(ax, ay, az, bx, by, bz, om, tepe, bitis, bana, hex, w, gec = 0, sonme = 3.2) { renk.set(hex).convertLinearToSRGB(); const i = AKIS + ks; ks = (ks + 1) % (KAVIS - AKIS); kavisYaz(i, ax, ay, az, bx, by, bz, U.t.value + gec, om, tepe, bitis, bana ? 1 : 0, sonme, renk.r, renk.g, renk.b, w, Math.hypot(bx - ax, bz - az) * .55); kSon = Math.max(kSon, U.t.value + gec + om + sonme); },
    /** Kalıcı akış yayları (kuşatma): liste her değiştiğinde baştan yazılır. */
    akis(liste, grup = 'baski') { grupL[grup] = liste; const L = Object.values(grupL).flat().slice(0, AKIS); akisN = L.length; akisW = 0; for (let i = 0; i < AKIS; i++) { const q = L[i]; if (!q) { kavisYaz(i, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0); continue; } renk.set(q.hex).convertLinearToSRGB(); kavisYaz(i, ...q.a, ...q.b, -1, 1, q.tepe, 1, q.aktif ? 2 : 3, 0, renk.r, renk.g, renk.b, q.kat ?? 1, Math.max(4, Math.hypot(q.b[0] - q.a[0], q.b[2] - q.a[2]) / (3.4 * (q.kat ?? 1)))); kat[i] = q.kat ?? 1; } },
    akisKalin(w) { if (!akisN || Math.abs(akisW - w) < w * .08) return; akisW = w; for (let i = 0; i < akisN; i++) kd[i * KB + 15] = w * kat[i]; kb.addUpdateRange(0, akisN * KB); kb.needsUpdate = true; },
    tik(akisGor = true) { const t = U.t.value; P.visible = t < son; if (a1 >= 0) { ib.addUpdateRange(a0 * BOY, (a1 - a0 + 1) * BOY); ib.needsUpdate = true; a0 = 1e9; a1 = -1; } KA.visible = t < kSon || (akisN > 0 && akisGor); },
    /** Ekran kartı belleği boşaldıysa bütün parçalar yeniden yüklenir. */
    sifirla() { ib.needsUpdate = kb.needsUpdate = true; },
  };
}
