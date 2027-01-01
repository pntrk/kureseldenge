// Ayarlar penceresi: ses, uyarılar, kayıt, dil ve görünüm. Giriş ekranından da oyun içinden de açılır.
import { countryName, currentLang, LANGS, locale, tx } from '../i18n';
import { saveLang } from '../i18n/preference';
import { yedekCoz, yedekMetni, yedekYukle } from '../motor/kayit';
import { bayrak } from './bayrak.js';
import { bildirimAyar, bildirimAyarla } from './haberci.js';
import { ik } from './ikon.js';

/** Sayfa yeniden açılınca giriş ekranında beklemeden kayıtlı sezona dönülür. */
export const DEVAM_ISARET = 'kuresel-denge-devam';
const EN_BUYUK_YEDEK = 12e6;

const kac = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function ayarlarKur(S) {
  const el = S.$('ayarlar'), sek = el.querySelector('.ay-sek'), ic = el.querySelector('.ay-ic'), alt = el.querySelector('.ay-alt');
  const dosya = el.querySelector('input[type=file]');
  let ac = false, bol = 'ses', donus = null, durdurdu = false, not = null;
  const BOL = [['ses', tx('Ses'), 'hoparlor'], ['uyari', tx('Bildirim'), 'zil'], ['kayit', tx('Kayıt'), 'disket'], ['dil', tx('Dil'), 'diplomasi'], ['gorunum', tx('Görünüm'), 'ekran'], ['kontrol', tx('Kontroller'), 'konum']], CV = ['hesap', tx('Hesap'), 'karne'];
  const bolumler = () => S.cevrim?.acik() ? [...BOL.filter(([k]) => k !== 'kayit'), CV] : [...BOL, CV];

  const anahtar = (f, a, acik, ad, aciklama) => `<button class="ay-anahtar" role="switch" aria-checked="${!!acik}" data-f="${f}" data-a="${a}"><span><b>${ad}</b>${aciklama ? `<small>${aciklama}</small>` : ''}</span><i aria-hidden="true"></i></button>`;
  const kaydirak = (k, ad, a) => {
    const v = a[k] ? a[`${k}Ses`] : 0;
    return `<div class="ay-ses${a[k] ? '' : ' kapali'}" data-k="${k}"><div class="ay-ses-ust"><b id="ay-${k}">${ad}</b><em>${a[k] ? `${v}` : tx('Kapalı')}</em></div><div class="ay-ses-sat"><button data-f="sustur" data-a="${k}" aria-pressed="${!!a[k]}" aria-label="${kac(a[k] ? tx`${ad}: sustur` : tx`${ad}: aç`)}">${ik(a[k] ? 'hoparlor' : 'sessiz')}</button><input type="range" min="0" max="100" step="5" value="${v}" data-ses="${k}" aria-labelledby="ay-${k}" style="--v:${v}%"></div></div>`;
  };

  const CIZ = {
    hesap() { return S.cevrim.ayar.ciz(); },
    ses() {
      const a = S.ses.ayar();
      return kaydirak('efekt', tx('Sesler'), a) + kaydirak('muzik', tx('Müzik'), a) + anahtar('dugme', '', a.dugme, tx('Düğme sesleri'), tx('Düğmeye basınca ve sayfa açılınca kısa ses çıkar.')) + anahtar('titre', '', a.titre, tx('Titreşim'), tx('Patlama, alarm ve imza anında telefon titrer.'));
    },
    uyari() {
      const u = S.uyari(), t = bildirimAyar(), tel = t.izin && t.acik;
      return (t.var ? anahtar('telefon', '', tel, tx('Telefon bildirimleri'), tx('Çevrimiçi sezonda oyun kapalıyken saldırıyı, savaş gününü ve biten araştırmayı haber verir.')) + (tel ? anahtar('geceSes', '', t.gece, tx('Gece sessizliği'), tx('23.00–08.00 arasında yalnız savaş ve saldırı bildirilir.')) : '') : '')
        + anahtar('uyari', 'sinir', u.sinir, tx('Sınır alarmı'), tx('Bir ülke sınırına birlik yığınca uyarır.'))
        + anahtar('uyari', 'teklif', u.teklif, tx('Teklif ve istekler'), tx('Kapalıyken teklifler pencere açmaz, Diplomasi sekmesinde bekler.'))
        + anahtar('uyari', 'tedarik', u.tedarik, tx('Tedarik kesintisi'), tx('İhtiyacının onda biri ve fazlası kesilince uyarır.'))
        + anahtar('uyari', 'bm', u.bm, tx('BM oylaması'), tx('Oy hakkın olan bir tasarı gelince uyarır.'))
        + anahtar('uyari', 'haber', u.haber, tx('Dünya haberleri'), tx('Komşularının haberleri ekranın altında kısaca görünür.'))
        + (S.cevrim?.acik() ? '' : anahtar('duraklat', '', S.otoDuraklat(), tx('Akıllı duraklatma'), tx('Uyarı gelince zamanı durdurur.'))
        + anahtar('plan', '', S.planMola(), tx('Günlük plan molası'), tx('Her günün başında zaman durur, günü sen başlatırsın.')))
        + `<p class="ay-not">${S.cevrim?.acik() ? tx('Savaş ilanı, müttefik çağrısı ve gündem kararı her zaman gösterilir. Dünya sen yokken de ilerler.') : tx('Savaş ilanı, müttefik çağrısı ve gündem kararı her zaman gösterilir. Tek başına oynarken uygulama kapalıysa sezon durur ve telefona bildirim gelmez.')}</p>`;
    },
    kayit() {
      const o = S.kayitOzet(), oyunda = !!S.oyunda();
      const zamanAd = o && new Date(o.kaydedildi).toLocaleString(locale(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
      return (o ? `<div class="ay-kayit">${bayrak(o.ben, 'br-bas')}<div><b>${kac(countryName(o.ben, o.ad))}</b><span>${tx`${o.sezonGun}. gün / 30 · ${o.puan} puan · ${o.guc} güç`}</span><small>${tx`Son kayıt: ${zamanAd}`}</small></div></div>` : `<p class="ay-not">${tx('Kayıtlı sezon yok. Yeni bir sezon başlat ya da yedekten yükle.')}</p>`)
        + (oyunda ? `<button class="b" data-f="kaydet">${ik('disket')}${tx('Şimdi kaydet')}</button>` : '')
        + `<div class="ay-iki"><button class="b" data-f="yedekAl"${o ? '' : ' disabled'}>${tx('Yedek dosyası al')}</button><button class="b" data-f="yedekSec">${tx('Yedekten yükle')}</button></div>`
        + (not ? `<p class="ay-sonuc ${not[1]}" role="status">${not[0]}</p>` : '')
        + `<p class="ay-not">${tx('Oyun ilerledikçe ve uygulamadan çıkarken kendiliğinden kaydedilir. Yedek dosyası sezonunu ve geçmiş sezonlarını başka bir telefona taşır.')}</p>`
        + (oyunda ? `<button class="b ay-sil" data-f="yeniSezon">${tx('Yeni sezon')}</button>` : '');
    },
    dil() {
      return `<div class="ay-iki">${LANGS.map(l => `<button class="cip" lang="${l.id}" aria-pressed="${l.id === currentLang()}" data-f="dil" data-a="${l.id}">${l.name}</button>`).join('')}</div><p class="ay-not">${S.oyunda() ? tx('Oyun kaydedilir ve seçtiğin dilde kaldığı yerden açılır.') : tx('Oyun seçtiğin dilde yeniden açılır.')}</p>`;
    },
    kontrol() {
      const t = (ad, L) => `<h4>${ad}</h4><dl class="ay-kon">${L.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
      const dok = t(tx('Dokunmatik ekran'), [[tx('Orduya dokun'), tx('Seçer. Başka orduya dokununca o da eklenir.')], [tx('Orduya iki kez dokun'), tx('Aynı cephedekilerin hepsini seçer.')], [tx('Seçili orduya yeniden dokun'), tx('Özelliklerini ve puanlarını açar.')], [tx('Orduyu sürükle'), tx('Bıraktığın ülkeye, cephe etiketine ya da alttaki cephe kartına gider.')], [tx('Basılı tut'), tx('Ordu, ülke ya da kendi toprağın için hızlı emirleri açar.')], [tx('Basılı tut, sonra sürükle'), tx('Boş yerde alan çizip orduları topluca seçer.')]]);
      const far = t(tx('Fare ve klavye'), [[tx('Sol tık'), tx('Orduyu seçer. Ctrl ya da Shift ile eklenir.')], [tx('Seçili orduya yeniden tıkla'), tx('Özelliklerini ve puanlarını açar.')], [tx('Shift ile sürükle'), tx('Alan çizip topluca seçer.')], [tx('Sağ tık'), tx('Seçili orduları hedefe yollar. Seçim yoksa hızlı emirleri açar.')], [tx('Sağ tuşla sürükle'), tx('Haritayı çevirir.')], ['1–9', tx('Seçilenleri o sıradaki cepheye yollar.')], ['H', tx('Seçilenleri yurda çeker.')], ['Ctrl + A', tx('Bütün orduları seçer.')], ['Esc', tx('Seçimi bırakır.')]]);
      const fare = matchMedia('(any-pointer:fine)').matches, parmak = matchMedia('(any-pointer:coarse)').matches;
      return matchMedia('(pointer:fine)').matches ? far + (parmak ? dok : '') : dok + (fare ? far : '');
    },
    gorunum() {
      return anahtar('gece', '', S.geceMi(), tx('Gece görünümü'), tx('Haritayı gece ışıklarıyla gösterir.'))
        + anahtar('pil', '', S.pil(), tx('Pil tasarrufu'), tx('Çözünürlüğü düşürür ve saniyede 30 kareyi aşmaz. Telefon ısınıyorsa aç.'));
    },
  };

  function ciz() {
    if (!bolumler().some(([k]) => k === bol)) bol = 'ses'; sek.innerHTML = bolumler().map(([k, ad, i]) => `<button role="tab" id="aysek-${k}" aria-selected="${k === bol}" aria-controls="ayIc" data-b="${k}">${ik(i)}<span>${ad}</span></button>`).join('');
    ic.setAttribute('aria-labelledby', `aysek-${bol}`);
    const od = document.activeElement?.closest?.('#ayIc [data-f]'), iz = od && [od.dataset.f, od.dataset.a ?? ''];
    ic.innerHTML = CIZ[bol]();
    if (iz) [...ic.querySelectorAll('[data-f]')].find(b => b.dataset.f === iz[0] && (b.dataset.a ?? '') === iz[1])?.focus({ preventScroll: true });
    { const s = sek.querySelector('[aria-selected=true]'); if (s) sek.scrollLeft = s.offsetLeft - (sek.clientWidth - s.offsetWidth) / 2; }
    alt.innerHTML = `${S.oyunda() ? `<button data-f="rehber">${tx('İlk adımlar rehberi')}</button>` : ''}<a href="gizlilik.html">${tx('Gizlilik Politikası')}</a>`;
  }

  function kapat() {
    if (!ac) return;
    ac = false; not = null; el.classList.remove('on'); donus?.focus?.({ preventScroll: true }); donus = null;
    if (durdurdu) { durdurdu = false; S.surdur(); }
  }

  const devamIsaretle = () => { try { sessionStorage.setItem(DEVAM_ISARET, '1'); } catch {} };
  const yenidenAc = () => { devamIsaretle(); location.reload(); };
  const bildir = (m, t = 'iyi') => { not = [m, t]; if (ac && bol === 'kayit') ciz(); };
  // Android kabuğu dosyayı kendisi yazar, sonucu buradan bildirir
  window.__kureselYedek = tamam => bildir(tamam ? tx('Yedek dosyası kaydedildi.') : tx('Yedek kaydedilmedi.'), tamam ? 'iyi' : 'kotu');

  const F = {
    cvAd: () => S.cevrim.ayar.F.cvAd().then(() => { if (ac) ciz(); }), cvBirak: () => { kapat(); S.cevrim.ayar.F.cvBirak(); }, cvSil: () => { kapat(); S.cevrim.ayar.F.cvSil(); }, cvCik: () => { kapat(); S.cevrim.ayar.F.cvCik(); }, cvGir: () => { kapat(); void S.cevrim.ayar.F.cvGir(); },
    sustur(k) { S.ses.ayarla(k, !S.ses.ayar()[k]); if (k === 'muzik') S.ses.dene(k); S.degisti(); },
    dugme() { S.ses.ayarla('dugme', !S.ses.ayar().dugme); },
    titre() { S.ses.ayarla('titre', !S.ses.ayar().titre); },
    uyari(k) { S.uyariAyarla(k, !S.uyari()[k]); },
    telefon() { const t = bildirimAyar(); if (t.izin && t.acik) bildirimAyarla('acik', false); else void S.cevrim.bildirimAc().then(() => { if (ac) ciz(); }); },
    geceSes() { bildirimAyarla('gece', !bildirimAyar().gece); void S.cevrim.planla(); },
    plan() { S.planMolaAyarla(!S.planMola()); },
    duraklat() { S.otoDuraklatAyarla(!S.otoDuraklat()); },
    gece() { S.gece(); },
    pil() { S.pilAyarla(!S.pil()); },
    kaydet() { const ok = S.kaydet(true); bildir(ok ? tx('Oyun kaydedildi.') : tx('Kayıt yapılamadı.'), ok ? 'iyi' : 'kotu'); },
    yedekAl() {
      S.kaydet(true);
      const o = S.kayitOzet(), metin = yedekMetni(); if (!o || !metin) return bildir(tx('Kayıt yapılamadı.'), 'kotu');
      const ad = `kuresel-denge-${o.ben}-${o.sezonGun}.json`;
      if (window.KureselAndroid?.yedekYaz) return window.KureselAndroid.yedekYaz(ad, metin);
      const a = document.createElement('a'), u = URL.createObjectURL(new Blob([metin], { type: 'application/json' }));
      a.href = u; a.download = ad; a.click(); setTimeout(() => URL.revokeObjectURL(u), 20000);
      bildir(tx`Yedek dosyası indirildi: ${ad}`);
    },
    yedekSec() { dosya.value = ''; dosya.click(); },
    yeniSezon() { S.yeniSezonSor(); },
    dil(id) { if (id === currentLang()) return; if (S.oyunda()) S.kaydet(true); saveLang(id); if (S.oyunda()) yenidenAc(); else location.reload(); },
    rehber() { durdurdu = false; kapat(); S.rehberAc(); },
  };

  dosya.addEventListener('change', async () => {
    const f = dosya.files?.[0]; if (!f) return;
    const y = f.size <= EN_BUYUK_YEDEK ? yedekCoz(await f.text().catch(() => '')) : null;
    if (!y || !S.kayitDene(y.kayit)) return bildir(tx('Bu dosya geçerli bir Küresel Denge yedeği değil.'), 'kotu');
    const yukle = () => { S.kayitBirak(); if (yedekYukle(y)) yenidenAc(); else { S.kayitSurdur(); bildir(tx('Yedek yüklenemedi, telefonda yer kalmamış olabilir.'), 'kotu'); } };
    if (!S.kayitOzet()) return yukle();
    const m = y.kayit.motor;
    S.sor(tx('Yedek yüklensin mi?'), tx`${countryName(m.ben, y.kayit.ozet?.ad ?? m.ben)}, ${Math.min(30, 1 + Math.floor(m.s.day / 24))}. gün, ${Math.round(m.puan)} puan. Şu anki sezonunun yerine geçer.`, [{ ad: tx('Yedeği yükle'), kirmizi: 1, f: yukle }, { ad: tx('Vazgeç'), iptal: 1 }], '', { ton: 'savas' });
  });

  el.addEventListener('click', e => {
    if (e.target === el || e.target.closest('.ay-kapat')) return kapat();
    if (e.target.closest('a') && S.oyunda()) { S.kaydet(true); devamIsaretle(); }
    const s = e.target.closest('[data-b]'); if (s) { bol = s.dataset.b; not = null; ciz(); ic.scrollTop = 0; sek.querySelector('[aria-selected=true]')?.focus({ preventScroll: true }); return; }
    const b = e.target.closest('[data-f]'); if (!b || b.disabled) return;
    F[b.dataset.f](b.dataset.a ?? ''); if (ac) ciz();
  });
  // Sürüklerken yalnız sayı ve ses değişir; liste yeniden çizilirse parmak kaydıracı kaybeder
  el.addEventListener('input', e => {
    const k = e.target.dataset?.ses; if (!k) return;
    const v = +e.target.value, k2 = e.target.closest('.ay-ses'); S.ses.seviye(k, v); S.degisti();
    e.target.style.setProperty('--v', `${v}%`); k2.classList.toggle('kapali', !v); k2.querySelector('em').textContent = v ? String(v) : tx('Kapalı');
    k2.querySelector('button').innerHTML = ik(v ? 'hoparlor' : 'sessiz');
  });
  // Parmak kalkınca yeni düzey duyulur: oyunda müzik çalmıyorsa birkaç saniyelik önizleme gelir
  el.addEventListener('change', e => { const k = e.target.dataset?.ses; if (k && +e.target.value) S.ses.dene(k); });
  el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.tuketildi = true; kapat(); } });

  return {
    acik: () => ac, kapat,
    ac(b = bol) { if (ac) return; ac = true; bol = b; not = null; donus = document.activeElement; durdurdu = S.durdur(); ciz(); el.classList.add('on'); ic.scrollTop = 0; if (S.cevrim) void S.cevrim.ayar.hazir().then(() => { if (ac && bol === 'hesap') ciz(); }); el.querySelector('.ay-kapat').focus({ preventScroll: true }); },
  };
}
