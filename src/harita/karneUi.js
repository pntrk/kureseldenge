// Birlik karnesi: araç modeline dokununca açılan pencere. Döner üç boyutlu model, 0–100 özellik çubukları, kıyas ve teknolojinin kattığı puan.
// Sayılar src/motor/karne.ts dosyasından gelir.
import * as T from 'three';
import { num, tx } from '../i18n';
import { karne, karnePuan, OZELLIK } from '../motor/karne.ts';
import { aracModel, aracUnut, studyo } from './aracModel.js';
import { bayrak } from './bayrak.js';
import { goz, resim } from './grafik.js';
import { ik } from './ikon.js';

const SINIF = ['infantry', 'tank', 'artillery', 'airDefense', 'fighter', 'helicopter', 'drone', 'warship', 'submarine'];
const OZ = { piyade: [tx('Piyadeye karşı'), 'infantry'], tank: [tx('Tanka karşı'), 'armor'], hava: [tx('Hava hedefine karşı'), 'air'], deniz: [tx('Gemiye karşı'), 'navy'], dayanik: [tx('Dayanıklılık'), 'savunma'], deger: [tx('Bedeline göre güç'), 'hazine'] };
const kac = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** Resmin gösterdiği araç sınıfı; tesis ve füze resimlerinde boş. */
export const resimSinif = el => { const m = /birim\/([A-Za-z]+)\.webp/.exec(el?.getAttribute?.('src') ?? '')?.[1]; return SINIF.includes(m) ? m : ''; };

/** Döner sahne: sürükleyince döner, bırakınca yavaşça sürer. Çizim açılamazsa resim kalır. */
function sahneKur(tuval, sakin) {
  let r; try { r = new T.WebGLRenderer({ canvas: tuval, antialias: true, alpha: true, powerPreference: 'low-power' }); } catch { return null; }
  r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.5; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
  const s = new T.Scene(), kam = new T.PerspectiveCamera(26, 1, .1, 20), don = new T.Group(); s.add(don); studyo(r, s);
  const su = new T.Mesh(new T.CircleGeometry(.715, 64), new T.MeshStandardMaterial({ color: '#0f5a6b', transparent: true, opacity: .62, roughness: .12, metalness: .3, depthWrite: false })); su.rotation.x = -Math.PI / 2; su.visible = false; s.add(su);
  const yer = new T.Mesh(new T.CircleGeometry(1.5, 48), new T.ShadowMaterial({ opacity: .5 })); yer.rotation.x = -Math.PI / 2; yer.receiveShadow = true; s.add(yer);
  const halka = (a, b, o) => { const m = new T.Mesh(new T.RingGeometry(a, b, 72), new T.MeshBasicMaterial({ color: '#4fd0c4', transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .002; s.add(m); return m; }; halka(.72, .73, .75); halka(.8, .803, .35);
  const cen = new T.Group(); for (let i = 0; i < 36; i++) { const m = new T.Mesh(new T.PlaneGeometry(i % 9 ? .03 : .07, .008), new T.MeshBasicMaterial({ color: '#4fd0c4', transparent: true, opacity: i % 9 ? .4 : .9 })); const a = i * Math.PI / 18; m.rotation.set(-Math.PI / 2, 0, a); m.position.set(Math.cos(a) * .765, .003, -Math.sin(a) * .765); cen.add(m); } s.add(cen);
  let m = null, aci = -.72, son_ = '', hiz = .35, tut = null, don_ = 0, son = 0, hava = false, gir = 1, surer = false;
  const boy = () => { const k = tuval.parentElement, w = k.clientWidth, h = k.clientHeight; if (!w || !h) return; r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.setSize(w, h, false); kam.aspect = w / h; const u = Math.max(.86, 1.06 / kam.aspect); kam.position.set(0, 1.25 * u, 3.5 * u); kam.lookAt(0, .19, 0); kam.updateProjectionMatrix(); };
  const kare = t => { if (!surer) return; don_ = requestAnimationFrame(kare); const dt = Math.min(.05, (t - son) / 1000 || 0); son = t; if (!tut) { aci += hiz * dt; hiz += ((sakin ? 0 : .35) - hiz) * Math.min(1, dt * 1.5); } gir = sakin ? 1 : Math.min(1, gir + dt * 2.6); const e = 1 - (1 - gir) ** 3; don.rotation.y = aci - (1 - e) * 1.1; don.scale.setScalar(.82 + e * .18); don.position.y = hava ? .16 + (sakin ? 0 : Math.sin(t / 900) * .018) : 0; cen.rotation.y = -aci * .25; if (m && !sakin) for (const p of m.userData.donen) p.rotation[p.userData.eksen] += p.userData.hiz * dt; r.render(s, kam); };
  tuval.addEventListener('pointerdown', e => { tut = [e.clientX, performance.now()]; tuval.setPointerCapture(e.pointerId); }); tuval.addEventListener('pointermove', e => { if (!tut) return; const d = (e.clientX - tut[0]) * .011, t = performance.now(); aci += d; hiz = Math.max(-6, Math.min(6, d / Math.max(.008, (t - tut[1]) / 1000))); tut = [e.clientX, t]; }); for (const n of ['pointerup', 'pointercancel']) tuval.addEventListener(n, () => { tut = null; });
  addEventListener('resize', () => surer && boy());
  let bek = 0; const kur = (ad, sv) => { if (ad !== son_) aci = ad === 'infantry' ? -1.2 : -.72; son_ = ad; if (m) don.remove(m); m = aracModel(ad, sv); aracUnut(); m.scale.setScalar(1); m.position.set(0, 0, 0); m.updateMatrixWorld(true); const b = new T.Box3().setFromObject(m.children[0]); for (const c of m.children) if (!c.userData.eksen) b.expandByObject(c); const o = b.getCenter(new T.Vector3()), q = b.getSize(new T.Vector3()), k = Math.min(1.22 / Math.max(q.x, q.z), .74 / q.y), dz = m.userData.su; su.visible = dz != null; su.position.y = dz != null ? (dz - b.min.y) * k : 0; yer.visible = dz == null; m.scale.setScalar(k); m.position.set(-o.x * k, -b.min.y * k, -o.z * k); don.add(m); hava = !!m.userData.hava; gir = 0; };
  // Pencere önce açılır, model bir kare sonra kurulur: yavaş telefonda dokunuş takılmasın
  return { yaz(ad, sv) { clearTimeout(bek); if (m && ad !== son_) { don.remove(m); m = null; su.visible = false; } bek = setTimeout(() => kur(ad, sv), 40); }, ac() { boy(); surer = true; cancelAnimationFrame(don_); son = performance.now(); don_ = requestAnimationFrame(kare); }, kapat() { surer = false; clearTimeout(bek); cancelAnimationFrame(don_); } };
}

export function karneKur(S) {
  let sahneYaz = () => {};
  const el = document.createElement('div'); el.id = 'karne'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'knAd');
  el.innerHTML = `<div class="krn-kart"><button class="krn-kapat" data-k="kapat" aria-label="${kac(tx('Kapat'))}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg></button><div class="krn-sol"><div class="krn-sahne"><canvas aria-hidden="true"></canvas><div class="krn-yedek"></div></div><div class="krn-bas"></div></div><div class="krn-sag"><div class="krn-serit" role="tablist" aria-label="${kac(tx('Birlikler'))}"></div><div class="krn-ic"><div class="krn-s" aria-live="polite" hidden></div><div class="krn-oz"></div><div class="krn-alt"></div></div></div></div>`;
  document.body.append(el); const q = s => el.querySelector(s), bas = q('.krn-bas'), serit = q('.krn-serit'), oz = q('.krn-oz'), alt = q('.krn-alt'), ic = q('.krn-ic');
  oz.innerHTML = `<div class="krn-l"><span><i class="h"></i>${tx('teknolojisiz')}</span><span><i class="g"></i>${tx('teknolojinin kattığı')}</span><span class="krn-lk" hidden><i class="k"></i><b></b></span></div>` + OZELLIK.map(o => `<div class="krn-o" data-o="${o}"><div class="krn-u">${ik(OZ[o][1])}<span>${OZ[o][0]}</span><small></small><em></em><b></b></div><div class="krn-c"><i class="h"></i><i class="g"></i><i class="o"></i></div><div class="krn-k"><i></i></div></div>`).join('');
  const sat = Object.fromEntries([...oz.querySelectorAll('.krn-o')].map(e => [e.dataset.o, e]));
  let sh, k = '', K = null, tek = '', kiyas = '', donus = null, hepTek = false;
  const g = () => S.g(), rakipler = () => g().savaslar().filter(w => w.benim).map(w => w.a === S.ben() ? w.b : w.a);
  const acik = () => el.classList.contains('on');
  const farkYaz = (L, isaret = '+') => L.map(x => `<span>${OZ[x.id][0]} <b class="${x.n > 0 ? 'i' : 'k'}">${x.n > 0 ? isaret : '−'}${Math.abs(x.n)}</b></span>`).join('');
  /** Seçili geliştirmenin çubuklara etkisi: yoksa gelecek olan, varsa içindeki payı. */
  const secili = () => tek === 'nesil' ? K.nesil && { var: false, fark: K.nesil.fark } : K.tek.find(t => t.id === tek);
  function cubukYaz() {
    const s = secili(), kp = kiyas ? kiyas.includes(':') ? karnePuan(g().s, kiyas.split(':')[1])[k] : karnePuan(g().s, S.ben())[kiyas] : null;
    for (const p of K.puanlar) {
      const e = sat[p.id], d = s?.fark.find(x => x.id === p.id)?.n ?? 0, [h, a, o] = e.querySelectorAll('.krn-c i'), t = Math.min(p.ham, p.n), v = s?.var; // mavi: teknolojisiz puan, yeşil: teknolojinin payı
      h.style.width = t + '%'; a.style.left = t + '%'; a.style.width = Math.max(0, p.n - p.ham) + '%';
      o.className = 'o' + (v ? ' var' : d < 0 ? ' eksi' : ''); o.style.left = (v ? p.n - Math.max(0, d) : d < 0 ? p.n + d : p.n) + '%'; o.style.width = Math.abs(d) + '%';
      e.querySelector('.krn-u b').textContent = p.n; e.querySelector('.krn-u em').textContent = d ? (v ? tx`${d} puanı bundan` : `${d > 0 ? '+' : '−'}${Math.abs(d)}`) : ''; e.querySelector('.krn-u em').className = d < 0 ? 'k' : 'i';
      e.querySelector('.krn-u small').textContent = p.n && p.sira === 1 ? tx('en iyisi') : ''; e.classList.toggle('sol', !p.n); e.classList.toggle('etki', !!d);
      const kk = e.querySelector('.krn-k'); kk.hidden = !kp; if (kp) { kk.firstChild.style.width = kp[p.id] + '%'; kk.dataset.n = kp[p.id]; e.classList.toggle('geri', kp[p.id] > p.n); } else e.classList.remove('geri');
      e.setAttribute('aria-label', `${OZ[p.id][0]}: ${p.n} / 100`); e.setAttribute('role', 'img');
    }
    const S_ = q('.krn-s'), ad = tek === 'nesil' ? tx`${K.nesil?.n}. nesil model` : s?.ad; S_.hidden = !s; if (s) S_.innerHTML = `<div><b>${ad}</b><span>${!s.fark.length ? tx('Tek başına puan artırmaz, sonraki seviyeye yaklaştırır.') : s.var ? tx('Çizgili bölüm bu teknolojinin kattığı puan.') : tx('Çizgili bölüm kazanacağın puan.')}</span></div>${s.var ? '' : `<button class="b ana" data-k="git" data-a="${tek}">${tek === 'nesil' ? tx('Nasıl geliştirilir') : tx('Teknolojiyi aç')}</button>`}<button class="b" data-k="tek" data-a="${tek}" aria-label="${kac(tx('Seçimi kaldır'))}">${ik('boz')}</button>`;
    const lk = q('.krn-lk'); lk.hidden = !kp; if (kp) lk.querySelector('b').textContent = kiyas.includes(':') ? `${g().adi(kiyas.split(':')[1])}: ${K.ad}` : K.siniflar.find(x => x.id === kiyas).ad;
  }
  function altYaz() {
    const s = secili(), satir = t => `<button class="krn-t${t.id === tek ? ' sec' : ''}${t.var ? ' var' : ''}" data-k="tek" data-a="${t.id}" aria-pressed="${t.id === tek}">${ik(t.var ? 'tamam' : t.id === 'nesil' ? 'uretim' : 'arastirma')}<span><b>${t.ad}</b><small>${t.fark.length ? farkYaz(t.fark) : ''}${t.seviye ? `<span>${t.fark.length ? '' : t.var ? tx('birlik seviyesine katkısı') : tx('puan ancak seviye atlayınca artar')} <b class="i">${tx`seviye +${num(t.seviye)}`}</b></span>` : ''}</small></span></button>`;
    const yok = [...(K.nesil ? [{ id: 'nesil', ad: tx`${K.nesil.n}. nesil model`, fark: K.nesil.fark, seviye: 0 }] : []), ...K.tek.filter(t => !t.var)], vr = K.tek.filter(t => t.var), rk = rakipler(), cip = (a, gor, ad) => `<button class="krn-ci" data-k="kiyas" data-a="${a}" aria-pressed="${kiyas === a}">${gor}<span>${ad}</span></button>`;
    const resL = L => L.length ? `<div class="krn-res">${L.map(x => `<button data-k="sinif" data-a="${x.id}">${resim(x.id)}<span>${x.ad}</span></button>`).join('')}</div>` : `<p>${tx('yok')}</p>`, av = (c, b, L) => `<div class="krn-av ${c}"><h4>${b}</h4>${resL(L)}</div>`;
    alt.innerHTML = `<section><h3>${tx('Kıyasla')}</h3><div class="krn-cs">${rk.map(i => cip(`u:${i}`, bayrak(i, 'br-tab'), kac(g().adi(i)))).join('')}${K.siniflar.filter(x => x.id !== k).map(x => cip(x.id, resim(x.id), x.ad)).join('')}</div></section>`
      + `<section class="krn-iki">${av('iyi', tx('Bunlara üstün'), K.guclu)}${av('kotu', tx('Bunlara zayıf'), K.zayif)}</section>`
      + `<section><h3>${tx('Geliştirirsen')}</h3>${yok.length ? `<p class="dip">${tx('Birine dokun, kazanacağın puanı çubukların üstünde gör.')}</p>${(hepTek ? yok : yok.slice(0, 4)).map(satir).join('')}${yok.length > 4 && !hepTek ? `<button class="b" data-k="hep">${tx`${yok.length - 4} seçenek daha`}</button>` : ''}` : `<p class="dip">${tx('Bu birliği geliştiren bütün teknolojilere sahipsin.')}</p>`}</section>`
      + `<section><h3>${tx('Araştırdığın teknolojilerin kattığı')}</h3>${vr.length ? vr.map(satir).join('') : `<p class="dip">${tx('Henüz bu birliği güçlendiren bir teknolojin yok.')}</p>`}</section>`
      + `<p class="dip">${tx('Puanlar savaş hesabından gelir ve aynı sayıda personelle ölçülür: 25 asker ile 25 kişilik bir tank takımı gibi. 0 hedefi hiç vuramaz, 50 olağandır, 70 ve üstü çok iyidir.')}</p>`;
  }
  function yaz(ilk) {
    K = karne(g().s, S.ben(), k); const en = K.puanlar.filter(p => p.id !== 'deger').sort((a, b) => b.n - a.n)[0];
    bas.innerHTML = `<h2 id="knAd">${K.ad}</h2><div class="krn-bil"><span>${goz(K.sv, 5)}${tx`Seviye ${K.sv}`}</span><span>${K.sayi ? tx`${num(K.sayi)} elinde` : tx('elinde yok')}</span></div>${K.model.length ? `<p>${K.model.map(m => `${kac(m.ad)} <em>${tx`N${m.nesil}`}</em>`).join(', ')}</p>` : ''}<p class="krn-en">${ik(OZ[en.id][1])}<span>${tx`En güçlü yanı: ${OZ[en.id][0]}, ${en.n} puan`}</span></p>${K.pay.length ? `<div class="krn-pay"><h4>${tx`Temel gücüne göre ${(K.toplam >= 0 ? '+' : '−') + tx`%${Math.abs(K.toplam)}`}`}</h4>${K.pay.map(p => `<span><i class="${p.n < 0 ? 'k' : ''}" style="width:${Math.min(100, Math.abs(p.n) / Math.max(40, ...K.pay.map(x => Math.abs(x.n))) * 100)}%"></i><u>${p.ad}</u><b class="${p.n < 0 ? 'k' : 'i'}">${p.n < 0 ? '−' : '+'}${tx`%${Math.abs(p.n)}`}</b></span>`).join('')}</div>` : ''}<div class="krn-yt">${K.yetenek.map(y => `<span class="${y.var ? 'd' : ''}"><b>${y.sv}</b>${y.ad}</span>`).join('')}</div>`;
    serit.innerHTML = K.siniflar.map(x => `<button role="tab" aria-selected="${x.id === k}" data-k="sinif" data-a="${x.id}">${resim(x.id)}<span>${x.ad}</span></button>`).join(''); { const s = serit.querySelector('[aria-selected=true]'); serit.scrollTo({ left: s.offsetLeft - (serit.clientWidth - s.offsetWidth) / 2, behavior: ilk || S.sakin ? 'auto' : 'smooth' }); }
    sahneYaz = () => { sh?.yaz(k, K.sv); q('.krn-yedek').innerHTML = sh ? '' : resim(k); }; sahneYaz(); cubukYaz(); altYaz();
  }
  function ac(ad) {
    if (!g() || !SINIF.includes(ad)) return; const ilk = !acik(); if (ilk) donus = document.activeElement; k = ad; tek = ''; kiyas = ''; hepTek = false; el.classList.add('on'); if (sh === undefined) setTimeout(() => { if (sh !== undefined || !acik()) return; sh = sahneKur(q('canvas'), S.sakin); sh?.ac(); sahneYaz(); }, 50); if (ilk) sh?.ac(); yaz(ilk); ic.scrollTop = 0; if (ilk) { q('.krn-kart').scrollTop = 0; q('.krn-kapat').focus({ preventScroll: true }); }
  }
  function kapat() { if (!acik()) return; el.classList.remove('on'); sh?.kapat(); donus?.focus?.({ preventScroll: true }); donus = null; }
  const F = {
    kapat, sinif: a => { k = a; tek = ''; if (kiyas === a) kiyas = ''; S.ses?.cal('sec', { v: .6 }); yaz(); },
    kiyas: a => { kiyas = kiyas === a ? '' : a; cubukYaz(); tazele(); if (kiyas) goster(); }, hep: () => { hepTek = true; altYaz(); },
    tek: a => { tek = tek === a ? '' : a; cubukYaz(); tazele(); if (tek) goster(); }, git: a => { const u = K.kol; kapat(); a === 'nesil' ? S.gelis(u) : S.tekGit(a); },
  };
  /** Çubuklar görünürde değilse oraya kaydırır. */
  const goster = () => { const kp = q('.krn-s').hidden ? oz : q('.krn-s'), r = kp.getBoundingClientRect(), ust = serit.getBoundingClientRect().bottom, alan = el.querySelector(innerWidth < 860 ? '.krn-kart' : '.krn-ic'), son = oz.getBoundingClientRect().bottom; if (r.top < ust - 2 || son > innerHeight) alan.scrollBy({ top: r.top - ust - 10, behavior: S.sakin ? 'auto' : 'smooth' }); };
  /** Alt bölümü kaydırma yerini koruyarak yeniler. */
  const tazele = () => { const cs = alt.querySelector('.krn-cs')?.scrollLeft ?? 0, f = document.activeElement?.dataset, i = f?.k && [f.k, f.a]; altYaz(); alt.querySelector('.krn-cs').scrollLeft = cs; if (i) [...alt.querySelectorAll('[data-k]')].find(b => b.dataset.k === i[0] && b.dataset.a === i[1])?.focus({ preventScroll: true }); };
  el.addEventListener('click', e => { if (e.target === el) return kapat(); const b = e.target.closest('[data-k]'); if (b) F[b.dataset.k](b.dataset.a); });
  el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.tuketildi = true; kapat(); } else if (e.key === 'Tab') { const B = [...el.querySelectorAll('button:not(:disabled)')].filter(b => b.offsetParent), i = B.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === B.length - 1) { e.preventDefault(); B[e.shiftKey ? B.length - 1 : 0].focus(); } } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && e.target.closest('.krn-serit')) { e.stopPropagation(); F.sinif(SINIF[(SINIF.indexOf(k) + (e.key === 'ArrowRight' ? 1 : 8)) % 9]); serit.querySelector('[aria-selected=true]').focus({ preventScroll: true }); } });
  addEventListener('keydown', e => { if (e.key === 'Escape' && acik() && !e.tuketildi) { e.tuketildi = true; kapat(); } }, true); // Android geri tuşu pencereye Escape yollar
  return { ac, kapat, acik };
}
