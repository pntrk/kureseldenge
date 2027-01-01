// Çevrimiçi sezonun ekranları: girişteki sekme, oyuncu adı, bekleme odası, üst şeritteki saat ve bağlantı durumu, hesap ayarları.
import { locale, tx } from '../i18n';
import { SURUM } from '../cevrim/dunya';
import { baglan } from '../cevrim/istemci';
import { anlikSil, depoTemizle } from '../cevrim/depo';
import { cagir, cagirAcik, cik, eposta, hesapOzeti, makbuzYolla, misafirMi, oturumSil, oturumVar } from '../cevrim/sunucuBagi';
import { DESTEK_BEDEL, destekDurum, PAKETLER } from '../cevrim/magaza';
import { girisAc } from './giris';
import { bayrak } from './bayrak';
import { anOzet, bekleyenler, bildirimAyar, bildirimAyarla, izinIste, planBekle, planKur, yokkenHtml } from './haberci';
import { ik } from './ikon';
import { cerceveli, destekAd, destekH, kasaYazi, magazaH, unvanH } from './magazaUi';
import { farkH, gorevAd, gorevH, ligSerit, pencereH, rakipH, sonucH } from './ligUi';

const YER = 'kd_giris_kip', kac = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const HATA = {
  ag: () => tx('Sunucuya ulaşılamadı. İnternetini kontrol edip yeniden dene.'), cok: () => tx('Şu anda çok fazla yeni oyuncu var. Birkaç dakika sonra yeniden dene.'), oturum: () => tx('Oturumun kapandı. Yeniden giriş yap.'),
  jeton_az: () => tx('Jetonun yetmiyor.'), destek_dolu: () => tx('Bugünkü desteğini aldın. Yarın yeniden gel.'),
  hesap: () => tx('Katılmak için e-posta ve şifreyle hesap açman gerekiyor.'), giris_yanlis: () => tx('E-posta ya da şifre yanlış.'), onaysiz: () => tx('Bu hesabın e-postası doğrulanmamış. Kodu yaz ya da yeniden iste.'), eposta_var: () => tx('Bu e-postayla bir hesap var. Giriş yap ya da şifreni yenile.'), eposta_kotu: () => tx('Bu e-posta adresi kabul edilmedi. Başka bir adres dene.'),
  sifre_zayif: () => tx('Şifre çok kolay. Daha uzun bir şifre seç.'), posta_yok: () => tx('E-posta şu anda gönderilemiyor. Daha sonra yeniden dene.'), posta_cok: () => tx('Çok sık kod istendi. Bir süre sonra yeniden dene.'), kod_yanlis: () => tx('Kod yanlış ya da süresi dolmuş.'), kayit_kapali: () => tx('Yeni hesap açma şu anda kapalı.'), giris_kotu: () => tx('Bilgiler kabul edilmedi. E-postayı ve şifreyi kontrol et.'),
  ad: () => tx('Ad 3–18 karakter olmalı; harf, rakam, boşluk, nokta ve tire kullanabilirsin.'), ad_dolu: () => tx('Bu ad alınmış. Başka bir ad dene.'), ulke_dolu: () => tx('Bu ülkeyi az önce başka bir oyuncu aldı.'),
  zaten: () => tx('Zaten bir dünyadasın.'), dolu: () => tx('Bütün dünyalar dolu. Biraz sonra yeniden dene.'), surum: () => tx('Bu dünya oyunun başka bir sürümüyle oynanıyor. Oyunu güncelle.'),
};
const hataAd = e => (HATA[e?.kod] ?? HATA.ag)();
const saatAd = sn => { const t = new Date(Date.now() + sn * 1000), b = new Date(), ay = (x, y) => x.toDateString() === y.toDateString(), y = new Date(b); y.setDate(b.getDate() + 1); const s = t.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }); return ay(t, b) ? tx`bugün ${s}` : ay(t, y) ? tx`yarın ${s}` : t.toLocaleString(locale(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); };

export function cevrimKur(S) {
  const { $ } = S; let kip = 'tek', ben = null, lobi = null, bilgi = null, hata = '', mesgul = '', o = null, tik = 0, durum = 'iyi', oran = 0, bakT = 0, sec = null;
  try { kip = localStorage.getItem(YER) === 'cevrim' ? 'cevrim' : 'tek'; } catch {}

  // ---------- Giriş ekranı ----------
  const B = $('basla'), oda = $('bcevrim');
  const dolu = () => new Map((lobi?.dolu ?? []).map(x => [x.ulke, x.ad]));
  /** İlk adımda çevrimiçi satırının altı: süren dünyan varsa onun durumu. */
  function kipCvYaz() { const bn = bilgi?.oyuncular?.find(x => x.ben); $('kipCv').textContent = !ben?.dunya ? tx('En çok 20 oyuncu, 30 gerçek gün') : [S.ulkeAd(ben.dunya.ulke), bilgi?.durum === 'suruyor' ? tx`${1 + Math.floor(bilgi.adim / 24)}. gün / 30` : bilgi?.baslar > 0 ? tx`Sezon ${saatAd(bilgi.baslar)} başlıyor.` : tx('başlamayı bekliyor'), bilgi?.durum === 'suruyor' && bn ? tx`${bn.puan} puan` : ''].filter(Boolean).join(', '); $('basla').classList.toggle('dunyali', !!ben?.dunya); }
  function baslikYaz() {
    for (const b of $('gkip').children) b.classList.toggle('ana', b.dataset.k === (ben?.dunya ? 'cevrim' : $('bdevam').classList.contains('on') ? '' : 'tek')); kipCvYaz();
    B.classList.toggle('cevrim', kip === 'cevrim'); B.classList.toggle('odada', kip === 'cevrim' && !!(ben?.dunya || hata || !lobi)); B.classList.toggle('lobide', kip === 'cevrim' && !!lobi && !ben?.dunya && !hata);
    const p = B.querySelector('.giris-baslik p'), dg = $('bbas');
    if (kip === 'tek') { p.textContent = tx('Herkes aynı güç, ekonomi ve orduyla başlar. Farkı büyük hedefin ve komşuların yaratır.'); dg.textContent = tx('Sezona başla'); dg.disabled = false; return; }
    if (lobi) { const n = lobi.dolu.length; p.textContent = lobi.durum === 'suruyor' ? tx`Sezonun ${1 + Math.floor(lobi.adim / 24)}. günü, ${n} oyuncu var. Boş bir ülkeyi ilk üç gün devralabilirsin.` : lobi.baslar > 0 ? tx`${n} oyuncu hazır. Sezon ${saatAd(lobi.baslar)} başlıyor.` : n ? tx`${n} oyuncu bekliyor. 8 oyuncu olunca, en geç yarın, başlama saati belli olur.` : tx('Bir dünyada en çok 20 oyuncu, 30 gerçek gün. İlk ülkeyi sen seç.'); }
    const ad = dolu().get(sec); dg.textContent = mesgul || (ad !== undefined ? tx('Bu ülke dolu') : tx('Bu ülkeyle katıl')); dg.disabled = !!mesgul || ad !== undefined;
  }
  function odaYaz() {
    if (kip !== 'cevrim') { oda.innerHTML = ''; return; }
    if (hata) { oda.innerHTML = `<div class="cv-bos"><p>${kac(hata)}</p><button class="b" data-c="yenile">${tx('Yeniden dene')}</button></div>`; return; }
    if (!lobi && !ben?.dunya) { oda.innerHTML = `<div class="cv-bos" role="status"><p>${tx('Dünyalar yükleniyor…')}</p></div>`; return; }
    if (!ben?.dunya) { const uye = oturumVar() && !misafirMi(); oda.innerHTML = `<div class="lg-ust">${ligSerit(ben?.lig ?? 0)}${uye ? '' : `<button class="b" data-c="giris">${tx('Giriş yap')}</button>`}</div>`; return; }
    const L = bilgi?.oyuncular ?? [], suruyor = bilgi?.durum === 'suruyor', bn = L.find(x => x.ben), gun = bilgi ? 1 + Math.floor(bilgi.adim / 24) : 1;
    oda.innerHTML = ligSerit(ben.lig ?? 0) + `<div class="cv-ust">${bayrak(ben.dunya.ulke, 'br-bas')}<div><b>${kac(S.ulkeAd(ben.dunya.ulke))}</b><span>${!bilgi ? tx('Dünyalar yükleniyor…') : suruyor ? `${tx`${gun}. gün / 30`}${bn ? ` · ${tx`${bn.puan} puan`}` : ''}` : bilgi.baslar > 0 ? tx`Sezon ${saatAd(bilgi.baslar)} başlıyor.` : tx`${L.length} oyuncu bekliyor. 8 oyuncu olunca, en geç yarın, başlama saati belli olur.`}</span></div></div>`
      + `<div class="cv-liste" role="list">${L.map((x, i) => `<div role="listitem" class="cv-sat${x.ben ? ' ben' : ''}${x.ayrildi ? ' yok' : ''}"><i>${suruyor ? i + 1 : ''}</i>${cerceveli(x.ulke, 'br-tab', x.cerceve)}<span><b>${kac(x.ad ?? tx('Yapay zekâ'))}</b><small>${unvanH(x.unvan)}${kac(S.ulkeAd(x.ulke))}</small></span>${suruyor ? `<em>${x.puan}</em>` : ''}</div>`).join('')}</div>`
      + `<div class="cv-aks">${suruyor ? `<button class="b ana" data-c="gir"${mesgul ? ' disabled' : ''}>${mesgul || tx('Dünyaya gir')}</button>` : `<button class="b" data-c="yenile">${tx('Listeyi yenile')}</button><button class="b" data-c="vazgec">${tx('Ülkeden vazgeç')}</button>`}</div>${!suruyor && bilgi && bildirimAyar().var && !(bildirimAyar().izin && bildirimAyar().acik) ? `<button class="b ana cv-zil" data-c="bildir">${tx('Başlayınca bana bildir')}</button>` : ''}`;
  }
  const yaz = () => { baslikYaz(); odaYaz(); S.listeCiz?.(); };
  async function yukle() {
    if (kip !== 'cevrim') return; clearTimeout(bakT);
    try {
      hata = ''; if (oturumVar()) ben = await cagir('cv_ben').catch(e => { if (e.kod === 'oturum') return null; throw e; });
      if (ben?.dunya) { const ilk = !bilgi; bilgi = await cagir('cv_dunya', { p_dunya: ben.dunya.id }); lobi = null; if (ilk && B.classList.contains('on')) S.onizle(ben.dunya.ulke); void planla(); } else { bilgi = null; lobi = await cagirAcik('cv_lobi', { p_surum: SURUM }); }
    } catch (e) { hata = hataAd(e); }
    if (B.classList.contains('on')) { yaz(); if (!hata && !ben?.dunya) sonucBak(); bakT = setTimeout(() => { if (!document.hidden && !mesgul && B.classList.contains('on')) void yukle(); }, 60000); }
  }
  // ---------- Bildirim ve "sen yokken" ----------
  let kodlar = null;
  /** Koltuğun haber kodu dünya başına bir kez istenir. */
  async function kodAl(id) { if (kodlar?.id === id) return kodlar.kod; const a = bildirimAyar(); if (!a.var || !a.acik || !a.izin) return null; const kod = await cagir('cv_haber_kodu', { p_dunya: id }).catch(() => null); if (kod) kodlar = { id, kod }; return kod; }
  async function planla() {
    const d = o?.bilgi ?? bilgi; if (!d) return; const kod = await kodAl(d.id); if (!kod) return; const teklif = S.uyariTeklif();
    if (o) planKur(kod, o.oyun, ben.dunya.ulke, o.an, teklif); else if (bilgi?.durum === 'bekliyor') planBekle(kod, bilgi.baslar ?? 0, teklif);
  }
  async function bildirimAc() { const v = await izinIste(); if (v) { bildirimAyarla('acik', true); await planla(); } S.bilgi(v ? tx('Bildirimler açık.') : tx('Bildirim izni verilmedi. Ayarlar içinden açabilirsin.'), v ? 'iyi' : '', 3600); return v; }
  const sonYer = () => `kd_cevrim_son_${o.bilgi.id}`, YOKKEN = 3;
  const sonYaz = () => { if (o && !document.hidden) try { localStorage.setItem(sonYer(), JSON.stringify(anOzet(o.oyun, o.puanlar(), ben.dunya.ulke))); } catch {} };
  /** Üç saatten uzun ayrılıktan sonra bir kez: ne değişti, seni ilgilendiren ne oldu. */
  function yokkenAc(olaylar, sonra) {
    let once = null; try { once = JSON.parse(localStorage.getItem(sonYer()) ?? 'null'); } catch {}
    const simdi = anOzet(o.oyun, o.puanlar(), ben.dunya.ulke), saat = once ? simdi.adim - once.adim : 0; sonYaz(); if (saat < YOKKEN) return false;
    const a = bildirimAyar(), iste = a.var && !(a.izin && a.acik);
    S.sor(tx('Sen yokken'), tx`Dünya ${Math.floor(saat / 24) ? tx`${Math.floor(saat / 24)} gün ${saat % 24} saat` : tx`${saat} saat`} ilerledi.`, [{ ad: tx('Devam et'), ana: 1, iptal: 1, f: sonra }, ...(iste ? [{ ad: tx('Saldırıları bana bildir'), ikincil: 1, f: () => { void bildirimAc(); sonra?.(); } }] : [])], ben.dunya.ulke, { gorsel: 'dunya', ton: 'diplo', html: yokkenHtml(once, simdi, olaylar, bekleyenler(o.oyun, ben.dunya.ulke)) });
    return true;
  }
  let bekT = 0;
  function saatGecti(x) {
    const L = o.haberler(); S.degisti(x); if (x !== 'saat') return; void planla(); clearInterval(bekT);
    if (S.soruAcik()) { let n = 0; bekT = setInterval(() => { if (!o || ++n > 120) clearInterval(bekT); else if (!S.soruAcik()) { clearInterval(bekT); yokkenAc(L); } }, 1000); } else yokkenAc(L);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) void planla(); });

  const kipSec = k => { kip = k; try { localStorage.setItem(YER, k); } catch {} yaz(); if (k === 'cevrim' && !lobi && !bilgi) void yukle(); };
  /** Oyuncu adını sorar; hesap açıldıktan sonra bir kez. */
  const adSor = (ilk = '') => new Promise(coz => {
    const el = $('cvAd'), f = el.querySelector('form'), g = f.querySelector('input'), h = f.querySelector('.cv-hata'), d = f.querySelector('[type=submit]');
    g.value = ilk; h.textContent = ''; el.classList.add('on'); setTimeout(() => g.focus(), 60);
    const bit = v => { el.classList.remove('on'); f.onsubmit = null; coz(v); };
    f.querySelector('[data-vaz]').onclick = () => bit(null); el.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); bit(null); } };
    f.onsubmit = async e => { e.preventDefault(); d.disabled = true; h.textContent = ''; try { const r = await cagir('cv_ben', { p_ad: g.value }); bit(r); } catch (x) { h.textContent = hataAd(x); } d.disabled = false; };
  });
  /** Hesabı ve oyuncu adı olmayanı girişe götürür. Hesap hazırsa `true`. */
  async function hesapGerek(ilk) {
    if (!oturumVar() || misafirMi()) { if (!await girisAc($('cvGiris'), hataAd, ilk)) return false; ben = null; bilgi = null; lobi = null; hata = ''; }
    if (!ben?.ad) { try { ben = await cagir('cv_ben'); } catch (e) { S.bilgi(hataAd(e), 'kotu', 4200); return false; } }
    if (!ben?.ad) { const r = await adSor(); if (!r) { yaz(); void yukle(); return false; } ben = r; }
    if (!lobi) { yaz(); await yukle(); }
    return true;
  }
  async function katil(ulke) {
    if (mesgul) return;
    if (!await hesapGerek() || ben?.dunya) return;
    mesgul = tx('Katılıyorsun…'); baslikYaz();
    try { await cagir('cv_katil', { p_ulke: ulke, p_surum: SURUM }); S.ses.cal('imza', {}); } catch (e) { S.bilgi(hataAd(e), 'kotu', 4200); }
    mesgul = ''; lobi = null; bilgi = null; yaz(); await yukle();
    if (bilgi?.durum === 'suruyor') void gir();
  }
  async function gir() {
    if (mesgul || !ben?.dunya) return; mesgul = tx('Dünya hazırlanıyor…'); odaYaz();
    try {
      bilgi = await cagir('cv_dunya', { p_dunya: ben.dunya.id }); const ulke = ben.dunya.ulke, ay = { ilk: true, son: '' }; // `son`: dünya ben yokken bitmiş, ekran kurulunca söylenir
      const bittiIsle = x => { kabukSil(); if (x === 'sezon') { sonucGoruldu(bilgi.id); void anlikSil(bilgi.id); S.sezonBitti(); } else S.ayrildi(); };
      const yeni = await baglan(bilgi, ulke, {
        degisti: x => { if (o && !ay.ilk) saatGecti(x); }, durum: (d, r) => { durum = d; oran = r ?? 0; if (!o || ay.ilk) { const e = oda.querySelector('[data-c=gir]'); if (e && d === 'yetisiyor') e.textContent = tx`Kaçırdığın saatler işleniyor: ${yuz(oran)}`; } saatYaz(); },
        bitti: x => { if (ay.ilk) { ay.son = x; return; } bittiIsle(x); },
      });
      o = yeni; await yeni.esitle(); if (ay.son === 'ayrildi') { mesgul = ''; o = null; return bittiIsle('ayrildi'); } if (!yeni.hazir()) throw Object.assign(new Error(), { kod: 'ag' }); ay.ilk = false; mesgul = ''; clearTimeout(bakT); clearInterval(tik); tik = setInterval(() => { saatYaz(); gorevBak(); }, 1000);
      B.classList.remove('on'); document.body.classList.add('oyunda', 'cevrimici'); { const L = yeni.haberler(); S.basla(yeni.oyun, ulke, ay.son ? undefined : sonra => yokkenAc(L, sonra)); } saatYaz(); if (ay.son) bittiIsle(ay.son); else void planla();
    } catch (e) { mesgul = ''; o?.kapat(); o = null; S.bilgi(hataAd(e), 'kotu', 4200); yaz(); }
  }
  // ---------- Lig ----------
  const GOR = 'kd_cevrim_sonuc', sonucGoruldu = id => { try { localStorage.setItem(GOR, String(Math.max(id, +(localStorage.getItem(GOR) ?? 0)))); } catch {} };
  /** Sezon ben yokken bittiyse sonucu girişte bir kez gösterir. */
  function sonucBak() {
    const x = ben?.gecmis?.[0]; let g = null; try { g = localStorage.getItem(GOR); } catch {} if (!x || (g !== null && x.dunya <= +g)) return; sonucGoruldu(x.dunya);
    S.sor(tx('Sezonun bitti'), x.ayrildi ? tx('Bu dünyadan ayrılmıştın, sezon puanı sayılmadı.') : tx`${x.n} oyuncu içinde ${x.yer}. · ${x.puan} puan`, [{ ad: tx('Devam et'), ana: 1, iptal: 1 }], x.ulke, { gorsel: 'kutlama', ton: 'diplo', html: ligSerit(ben.lig ?? 0).replace('data-c="lig"', 'disabled') + farkH(x.fark) });
  }
  let tablo = null, tabloAn = 0, gorevOnce = null;
  async function ligAc() {
    if (oturumVar() && Date.now() - tabloAn > 600_000) { tablo = await cagir('cv_lig').catch(() => null); if (tablo) tabloAn = Date.now(); }
    S.sor(tx('Lig'), '', [{ ad: tx('Kapat'), ana: 1, iptal: 1 }], '', { ton: 'diplo', html: pencereH(oturumVar() ? ben : null, tablo, o?.lig().sonuc, S.ulkeAd) });
  }
  /** Biten görevi bir kez duyurur. */
  function gorevBak() { if (!o) return; const L = o.lig().gorev, b = L.filter(g => g.tamam).map(g => g.tur); if (gorevOnce) for (const g of L) if (g.tamam && !gorevOnce.includes(g.tur)) S.bilgi(`${tx('Günün görevi bitti')}: ${gorevAd(g)}. ${tx`+${1} lig puanı`}`, 'iyi', 3200); gorevOnce = b; }
  const ligPanel = () => { if (!o) return null; const x = o.lig(), r = x.rakip; return { gorev: gorevH(x.gorev), biten: x.gorev.filter(g => g.tamam).length, rakip: rakipH(r && { ...r, benId: ben.dunya.ulke }, x.sonRakip, o.adim, i => o.bilgi.oyuncular.find(y => y.ulke === i)?.ad, S.ulkeAd, oyuncuGor) }; };
  const ligSonuc = () => { const s = o?.lig().sonuc; return s ? sonucH(s, ben?.lig ?? 0) : ''; };
  // ---------- Jeton, destek, mağaza ----------
  const A = () => window.KureselAndroid, odemeVar = () => typeof A()?.odemeUrunler === 'function', oyuncuGor = i => { const x = o?.bilgi.oyuncular.find(y => y.ulke === i && !y.ayrildi); return x?.ben && ben ? ben : x; };
  let fiyat = {}, onay = '', mMesaj = '', mAcik = false;
  const kasaYaz = k => { if (k && ben) Object.assign(ben, k); };
  const gunu = () => Math.floor((o?.adim ?? 0) / 24), destekHal = () => destekDurum(ben, o?.bilgi.destekGun ?? -1, gunu());
  const destekPanel = bt => o && ben ? { h: destekH(o.oyun.destekGor(), ben, destekHal(), bt), not: kasaYazi(ben) } : null;
  let destekte = false;
  async function destekYap(id) {
    if (destekte || !o) return; destekte = true; const odedi = destekHal() === 'jeton', gun = gunu();
    try { const k = await o.destek(id); if (odedi && k.jeton < ben.jeton) o.bilgi.destekGun = gun; kasaYaz(k); S.bilgi(`${tx('Destek geldi')}: ${destekAd(id, o.oyun.destekGor().find(x => x.id === id).n)}`, 'iyi', 3200); S.ses.cal('imza', {}); }
    catch (e) { S.bilgi(hataAd(e), 'kotu', 4200); kasaYaz(await cagir('cv_kasa').catch(() => null)); }
    destekte = false; S.degisti('duzeltme');
  }
  function destekAl(id) {
    if (destekHal() !== 'jeton') return void destekYap(id);
    const x = o.oyun.destekGor().find(y => y.id === id);
    S.sor(tx`${DESTEK_BEDEL} jeton harcansın mı?`, tx`${destekAd(id, x.n)} hemen gelir. Kalan jetonun ${ben.jeton - DESTEK_BEDEL} olur. Geri alınamaz.`, [{ ad: tx`${DESTEK_BEDEL} jeton harca`, ana: 1, f: () => void destekYap(id) }, { ad: tx('Vazgeç'), iptal: 1 }], '', { ton: 'diplo' });
  }
  const satisEngel = () => !ben.magaza ? tx('Jeton satışı henüz açık değil.') : !odemeVar() ? tx('Jeton, Android uygulamasından alınır.') : misafirMi() ? tx('Jeton almak için hesabına e-posta ve şifre ekle.') : '';
  const magazaIc = () => magazaH(ben, ben.dunya?.ulke ?? sec ?? 'TUR', fiyat, { onay, engel: satisEngel(), mesaj: mMesaj });
  const magazaYenile = m => { if (m !== undefined) mMesaj = m; const e = document.querySelector('#soru .soru-ek'); if (mAcik && e?.querySelector('.mg-k')) e.innerHTML = magazaIc(); };
  async function magazaAc() {
    if (!await hesapGerek('gir')) return; kasaYaz(await cagir('cv_kasa').catch(() => null)); if (!Array.isArray(ben.sahip)) return S.bilgi(HATA.ag(), 'kotu', 3600);
    onay = ''; mMesaj = ''; mAcik = true; S.sor(tx('Mağaza'), '', [{ ad: tx('Kapat'), ana: 1, iptal: 1, f: () => { mAcik = false; if (o) S.degisti('duzeltme'); else yaz(); } }], '', { ton: 'diplo', html: magazaIc() });
    if (!satisEngel()) { A().odemeUrunler(PAKETLER.map(p => p.sku).join()); A().odemeBekleyen(); }
  }
  /** Google Play'den gelen: fiyatlar, biten ya da yarım kalan satın alma. Jetonu telefon değil sunucu yazar. */
  window.__kureselOdeme = async x => {
    if (x.tur === 'fiyat') { fiyat = x.fiyat; if (!Object.keys(fiyat).length) mMesaj = tx('Fiyatlar Google Play’den alınamadı. Biraz sonra yeniden aç.'); return magazaYenile(); }
    if (x.tur === 'vazgecti') return magazaYenile(''); if (x.tur === 'bekliyor') return magazaYenile(tx('Ödemen onay bekliyor. Onaylanınca jetonun kendiliğinden gelir.')); if (x.tur === 'hata') return magazaYenile(tx('Ödeme tamamlanamadı. Paran çekildiyse jetonun mağazayı yeniden açınca gelir.'));
    if (x.tur !== 'alindi' || !oturumVar()) return; magazaYenile(tx('Satın alma doğrulanıyor…'));
    try { const r = await makbuzYolla(x.sku, x.belirtec); const n = r.kasa.jeton - (ben?.jeton ?? 0); kasaYaz(r.kasa); magazaYenile(n > 0 ? tx`${n} jeton hesabına geçti.` : ''); if (!mAcik && n > 0) S.bilgi(tx`${n} jeton hesabına geçti.`, 'iyi', 4200); }
    catch (e) { magazaYenile({ bekliyor: () => tx('Ödemen onay bekliyor. Onaylanınca jetonun kendiliğinden gelir.'), baskasi: () => tx('Bu satın alma başka bir hesapla yapılmış. O hesapla giriş yap.') }[e.kod]?.() ?? tx('Satın alma doğrulanamadı. Mağazayı yeniden açınca tekrar denenir, ikinci kez ödeme alınmaz.')); }
  };
  $('soru').addEventListener('click', async e => {
    const b = e.target.closest('[data-mg]'); if (!b || b.disabled) return; const [a, c] = b.dataset.a.split('|'), t = b.dataset.mg;
    if (t === 'al' && onay !== a) { onay = a; return magazaYenile(''); } b.disabled = true; onay = '';
    try { if (t === 'satin') return void A().odemeAl(a, await hesapOzeti()); kasaYaz(t === 'al' ? await cagir('cv_gorunum_al', { p_id: a }) : await cagir('cv_gorunum_tak', t === 'tak' ? { p_tur: a, p_id: c } : { p_tur: a })); magazaYenile(''); } catch (x) { magazaYenile(hataAd(x)); } finally { b.disabled = false; }
  });
  const kabukSil = () => { kodlar = null; window.KureselAndroid?.bildirimSil?.(); };
  const yuz = r => `%${Math.round(r * 100)}`;
  oda.onclick = async e => { const c = e.target.closest('[data-c]')?.dataset.c; if (c === 'yenile') { hata = ''; void yukle(); } else if (c === 'lig') void ligAc(); else if (c === 'giris') void ayar.F.cvGir(); else if (c === 'gir') void gir(); else if (c === 'bildir') { await bildirimAc(); odaYaz(); } else if (c === 'vazgec') { try { await cagir('cv_ayril', { p_dunya: ben.dunya.id }); kabukSil(); } catch (x) { S.bilgi(hataAd(x), 'kotu', 3600); } ben.dunya = null; bilgi = null; yaz(); void yukle(); } };
  $('gkip').onclick = e => { const b = e.target.closest('[data-k]'); if (b) kipSec(b.dataset.k); };

  // ---------- Oyundaki saat ----------
  const DURUM = { iyi: () => tx('Dünya güncel'), gonderiyor: () => tx('Hamlen gönderiliyor'), kopuk: () => tx('Bağlantı yok, hamlelerin sırada bekliyor'), yetisiyor: () => tx('Kaçırdığın saatler işleniyor') };
  function saatYaz() {
    const e = $('cvSaat'); if (!e || !o) return; const k = o.sonrakiSaat ? Math.max(0, Math.ceil((o.sonrakiSaat - Date.now()) / 1000)) : 0, m = Math.floor(k / 60);
    e.dataset.d = durum; e.querySelector('b').textContent = durum === 'yetisiyor' ? yuz(oran) : k ? `${m}:${String(k % 60).padStart(2, '0')}` : '…'; e.title = DURUM[durum](); e.setAttribute('aria-label', `${tx`Sonraki saate ${m} dakika`}. ${DURUM[durum]()}`);
  }
  $('cvSaat').onclick = () => { S.bilgi(`${DURUM[durum]()}. ${tx('Dünya her saat başı bir adım ilerler; bir sezon günü 24 saattir.')}`, durum === 'kopuk' ? 'kotu' : '', 4200); if (durum === 'kopuk') void o?.esitle(); };

  // ---------- Hesap ayarları ----------
  const sil = () => S.sor(tx('Hesabın silinsin mi?'), tx('Oyuncu adın, sezon geçmişin, jetonların ve bu telefondaki çevrimiçi kayıt kalıcı olarak silinir. Süren sezondaki ülkeni yapay zekâ devralır. Geri alınamaz.'), [{ ad: tx('Hesabımı sil'), kirmizi: 1, f: async () => { try { await cagir('cv_hesap_sil'); kabukSil(); oturumSil(); await depoTemizle(); location.reload(); } catch (e) { S.bilgi(hataAd(e), 'kotu', 4200); } } }, { ad: tx('Vazgeç'), iptal: 1 }], '', { ton: 'savas' });
  const cikis = () => S.sor(tx('Çıkış yapılsın mı?'), o ? tx('Ülken dünyada kalır. İki gün içinde girmezsen yapay zekâ devralır.') : tx('Aynı e-posta ve şifreyle yeniden girebilirsin.'), [{ ad: tx('Çıkış yap'), ana: 1, f: async () => { try { if (o?.bekleyen) await o.esitle(); } catch {} o?.kapat(); kabukSil(); await cik(); await depoTemizle(); location.reload(); } }, { ad: tx('Vazgeç'), iptal: 1 }], '', { ton: 'diplo' });
  const birak = () => S.sor(tx('Dünyadan ayrılıyor musun?'), tx('Ülkeni yapay zekâ devralır, bu dünyaya geri dönemezsin ve bu sezonun puanı sayılmaz.'), [{ ad: tx('Dünyadan ayrıl'), kirmizi: 1, f: async () => { try { await o.ayril(); kabukSil(); location.reload(); } catch (e) { S.bilgi(hataAd(e), 'kotu', 4200); } } }, { ad: tx('Vazgeç'), iptal: 1 }], '', { ton: 'savas' });
  const ayar = {
    ciz: () => !oturumVar() ? `<p class="ay-not">${tx('Çevrimiçi sezona e-posta ve şifreyle girilir. Tek başına oynamak için hesap gerekmez.')}</p><button class="b" data-f="cvGir">${tx('Giriş yap ya da hesap aç')}</button>`
      : `<div class="ay-kayit"><div><b>${kac(ben?.ad ?? tx('Oyuncu'))}</b><span>${misafirMi() ? tx('Misafir hesabı, yalnız bu telefonda açık') : kac(eposta())}</span></div></div>${misafirMi() ? `<button class="b" data-f="cvGir">${tx('E-posta ve şifre ekle')}</button>` : ''}<button class="b" data-f="cvMagaza">${tx('Mağaza')}</button><button class="b" data-f="cvAd">${tx('Adımı değiştir')}</button>${misafirMi() ? '' : `<button class="b" data-f="cvCik">${tx('Çıkış yap')}</button>`}${o ? `<button class="b" data-f="cvBirak">${tx('Dünyadan ayrıl')}</button>` : ''}<button class="b ay-sil" data-f="cvSil">${tx('Hesabımı sil')}</button>`,
    F: { async cvAd() { const r = await adSor(ben?.ad ?? ''); if (r) { ben = r; S.bilgi(tx('Adın değişti.'), 'iyi', 2400); } }, cvMagaza: () => void magazaAc(), cvBirak: birak, cvSil: sil, cvCik: cikis, async cvGir() { if (!await hesapGerek('gir')) return; S.bilgi(tx('Giriş yapıldı.'), 'iyi', 2400); if (o) return location.reload(); B.classList.remove('ana'); kip = 'cevrim'; yaz(); void yukle(); } },
    hazir: async () => { if (oturumVar() && !ben) ben = await cagir('cv_ben').catch(() => null); },
  };
  return {
    destekPanel, destekAl, magazaAc, oyuncuGor, ayar, ligAc, ligPanel, ligSonuc, bildirimAc, planla, oturum: () => o, acik: () => !!o, kip: () => kip, ulkem: () => ben?.dunya?.ulke, dolu: i => kip === 'cevrim' ? dolu().get(i) : undefined, doluMu: i => kip === 'cevrim' && dolu().has(i), secildi: i => { sec = i; if (kip === 'cevrim') baslikYaz(); }, katil,
    ac: () => { yaz(); if (kip === 'cevrim') void yukle(); }, oyuncuAdi: i => o?.bilgi.oyuncular.find(x => x.ulke === i && !x.ayrildi)?.ad ?? '', puanlar: () => o?.puanlar() ?? [], simge: ik,
  };
}
