// E-posta ve şifreyle giriş penceresi: giriş, hesap açma, e-postaya gelen kod, şifre yenileme.
import { tx } from '../i18n';
import { eposta, gir, kaydol, kodGir, kodYolla, misafirMi, sifreYaz } from '../cevrim/sunucuBagi';

const kac = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const EN_AZ_SIFRE = 8;
const POSTA = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Pencereyi açar; giriş tamamlanınca `true`, vazgeçilince `false` döner.
 * @param {HTMLElement} el @param {(e: any) => string} hataAd @param {'gir' | 'ac'} [ilk]
 */
export const girisAc = (el, hataAd, ilk = 'ac') => new Promise(coz => {
  const f = el.querySelector('form'), odak = document.activeElement;
  // `tur`: beklenen kodun türü. Şifre yalnız bellekte durur, hiçbir yere yazılmaz.
  let ekran = ilk, tur = 'signup', posta = eposta() ?? '', sifre = '', mesgul = false, bekle = 0, dogru = false; // `dogru`: kod kabul edildi, yalnız şifre yazılacak
  const bit = v => { sifre = ''; el.classList.remove('on'); f.onsubmit = f.onclick = el.onkeydown = null; f.innerHTML = ''; odak?.focus?.(); coz(v); };
  const alan = (ad, tip, oto, etiket, ek = '') => `<label class="cvg-a"><span>${etiket}</span>${tip === 'password' ? `<span class="cvg-s"><input name="${ad}" type="password" autocomplete="${oto}" required maxlength="72" ${ek}><button type="button" class="cvg-goz" data-g="goz" aria-pressed="false">${tx('Göster')}</button></span>` : `<input name="${ad}" type="${tip}" autocomplete="${oto}" required ${ek}>`}</label>`;
  const EP = () => alan('eposta', 'email', 'username', tx('E-posta'), `inputmode="email" autocapitalize="none" spellcheck="false" maxlength="120" value="${kac(posta)}"`);
  const YENI = () => alan('sifre', 'password', 'new-password', tx`Yeni şifre (en az ${EN_AZ_SIFRE} karakter)`), KOD = () => alan('kod', 'text', 'one-time-code', tx('E-postana gelen kod'), 'inputmode="numeric" maxlength="10"');
  const sek = () => `<div class="iki-sek cvg-sek" role="group" aria-label="${tx('Hesap')}"><button type="button" data-g="ac" aria-pressed="${ekran === 'ac'}">${tx('Hesap aç')}</button><button type="button" data-g="gir" aria-pressed="${ekran === 'gir'}">${tx('Giriş yap')}</button></div>`;
  const EKRAN = {
    ac: () => [tx('Çevrimiçi hesap'), tx('Hesap aç'), `${sek()}<p>${misafirMi() ? tx('Şimdiki hesabına e-posta ve şifre eklenir. Ülken ve puanın aynen kalır.') : tx('Ülken ve puanın hesabında durur, başka telefondan da girebilirsin.')}</p>${EP()}${alan('sifre', 'password', 'new-password', tx`Şifre (en az ${EN_AZ_SIFRE} karakter)`)}<p class="cvg-not">${tx('E-postan yalnız giriş ve şifre yenileme için kullanılır.')} <a href="gizlilik.html">${tx('Gizlilik Politikası')}</a></p>`],
    gir: () => [tx('Çevrimiçi hesap'), tx('Giriş yap'), `${sek()}${misafirMi() ? `<p>${tx('Başka bir hesaba girersen bu telefondaki misafir hesabına dönemezsin.')}</p>` : ''}${EP()}${alan('sifre', 'password', 'current-password', tx('Şifre'))}<button type="button" class="cvg-bag" data-g="unut">${tx('Şifremi unuttum')}</button>`],
    unut: () => [tx('Şifreni yenile'), tx('Kod gönder'), `<p>${tx('E-postana bir kod göndeririz. Kodla yeni bir şifre belirlersin.')}</p>${EP()}`],
    kod: () => [tx('E-postanı doğrula'), tx('Doğrula'), `<p>${tx`${`<b>${kac(posta)}</b>`} adresine gelen kodu yaz. Gelmediyse istenmeyen kutusuna bak.`}</p>${KOD()}<button type="button" class="cvg-bag" data-g="tekrar">${tx('Kodu yeniden gönder')}</button>`],
    yeni: () => [tx('Şifreni yenile'), tx('Şifreyi değiştir'), `<p>${tx`${`<b>${kac(posta)}</b>`} adresi kayıtlıysa kod birkaç dakikada gelir.`}</p>${KOD()}${YENI()}<button type="button" class="cvg-bag" data-g="tekrar">${tx('Kodu yeniden gönder')}</button>`],
  };
  const hata = m => { const h = f.querySelector('.cv-hata'); if (h) h.textContent = m; };
  function ciz() {
    const [b, dugme, ic] = EKRAN[ekran]();
    f.innerHTML = `<h2 id="cvGirisBas">${b}</h2>${ic}<p class="cv-hata" role="alert"></p><div class="cv-aks"><button type="button" class="b" data-g="vaz">${ekran === 'ac' || ekran === 'gir' ? tx('Vazgeç') : tx('Geri')}</button><button type="submit" class="b ana">${dugme}</button></div>`;
    setTimeout(() => [...f.querySelectorAll('input')].find(x => !x.value)?.focus(), 60);
  }
  const git = e => { ekran = e; ciz(); };
  const al = () => { const g = n => f.elements[n]?.value ?? ''; if (f.elements.eposta) posta = g('eposta').trim(); if (f.elements.sifre) sifre = g('sifre'); return g('kod').replace(/\D/g, ''); };
  async function yap(is) {
    if (mesgul) return; mesgul = true; hata(''); const d = f.querySelector('[type=submit]'); if (d) { d.disabled = true; d.setAttribute('aria-busy', 'true'); }
    try { await is(); } catch (e) { if (e?.kod === 'onaysiz') { tur = 'signup'; git('kod'); } hata(hataAd(e)); } finally { mesgul = false; const y = f.querySelector('[type=submit]'); if (y) { y.disabled = false; y.removeAttribute('aria-busy'); } }
  }
  f.onsubmit = e => {
    e.preventDefault(); const kod = al(), yeniSifre = ekran === 'ac' || ekran === 'yeni';
    if (f.elements.eposta && !POSTA.test(posta)) return hata(tx('Geçerli bir e-posta adresi yaz.'));
    if (f.elements.kod && kod.length < 6) return hata(tx('Kod en az 6 rakamdır.'));
    if (f.elements.sifre && !sifre) return hata(tx('Şifreni yaz.'));
    if (yeniSifre && sifre.length < EN_AZ_SIFRE) return hata(tx`Şifre en az ${EN_AZ_SIFRE} karakter olmalı.`);
    void yap(async () => {
      if (ekran === 'gir') { await gir(posta, sifre); bit(true); }
      else if (ekran === 'ac') { const r = await kaydol(posta, sifre); if (r.tamam) bit(true); else { tur = r.tur; bekle = Date.now(); git('kod'); } }
      else if (ekran === 'unut') { await kodYolla(posta, 'recovery'); tur = 'recovery'; bekle = Date.now(); git('yeni'); }
      else { if (!dogru) { await kodGir(posta, kod, tur); dogru = true; } if (tur !== 'signup') await sifreYaz(sifre); bit(true); }
    });
  };
  f.onclick = e => {
    const b = e.target.closest('[data-g]'); if (!b) return; const g = b.dataset.g;
    if (g === 'goz') { const i = b.previousElementSibling, ac = i.type === 'password'; i.type = ac ? 'text' : 'password'; b.textContent = ac ? tx('Gizle') : tx('Göster'); b.setAttribute('aria-pressed', String(ac)); return; }
    if (mesgul) return;
    if (g === 'vaz') { if (dogru) return bit(true); if (ekran === 'ac' || ekran === 'gir') return bit(false); return git(ekran === 'kod' ? 'ac' : 'gir'); }
    if (g === 'tekrar') { const k = 60 - Math.floor((Date.now() - bekle) / 1000); if (k > 0) return hata(tx`Yeni kod için ${k} saniye bekle.`); return void yap(async () => { await kodYolla(posta, tur); bekle = Date.now(); hata(tx('Yeni kod gönderildi.')); }); }
    al(); git(g);
  };
  el.onkeydown = e => { if (e.key === 'Escape' && !mesgul) { e.stopPropagation(); bit(false); } };
  el.classList.add('on'); ciz();
});
