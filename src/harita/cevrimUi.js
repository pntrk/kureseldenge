// Çevrimiçi sezonun ekranları: girişteki sekme, oyuncu adı, bekleme odası, üst şeritteki saat ve bağlantı durumu, hesap ayarları.
import { locale, tx } from '../i18n';
import { SURUM } from '../cevrim/dunya';
import { baglan } from '../cevrim/istemci';
import { anlikSil, depoTemizle } from '../cevrim/depo';
import { cagir, cagirAcik, oturumSil, oturumVar } from '../cevrim/sunucuBagi';
import { bayrak } from './bayrak';
import { ik } from './ikon';

const YER = 'kd_giris_kip', kac = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const HATA = {
  ag: () => tx('Sunucuya ulaşılamadı. İnternetini kontrol edip yeniden dene.'), cok: () => tx('Şu anda çok fazla yeni oyuncu var. Birkaç dakika sonra yeniden dene.'), oturum: () => tx('Oturumun kapandı. Yeniden katılman gerekiyor.'),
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
  function baslikYaz() {
    for (const b of $('gkip').children) b.setAttribute('aria-pressed', String(b.dataset.k === kip));
    B.classList.toggle('cevrim', kip === 'cevrim'); B.classList.toggle('odada', kip === 'cevrim' && !!(ben?.dunya || hata || !lobi));
    const p = B.querySelector('.giris-baslik p'), dg = $('bbas');
    if (kip === 'tek') { p.textContent = tx('Herkes aynı güç, ekonomi ve orduyla başlar. Farkı büyük hedefin ve komşuların yaratır.'); dg.textContent = tx('Sezona başla'); dg.disabled = false; return; }
    if (lobi) { const n = lobi.dolu.length; p.textContent = lobi.durum === 'suruyor' ? tx`Sezonun ${1 + Math.floor(lobi.adim / 24)}. günü, ${n} oyuncu var. Boş bir ülkeyi ilk üç gün devralabilirsin.` : lobi.baslar > 0 ? tx`${n} oyuncu hazır. Sezon ${saatAd(lobi.baslar)} başlıyor.` : n ? tx`${n} oyuncu bekliyor. 8 oyuncu olunca, en geç yarın, başlama saati belli olur.` : tx('Bir dünyada en çok 20 oyuncu, 30 gerçek gün. İlk ülkeyi sen seç.'); }
    const ad = dolu().get(sec); dg.textContent = mesgul || (ad !== undefined ? tx('Bu ülke dolu') : tx('Bu ülkeyle katıl')); dg.disabled = !!mesgul || ad !== undefined;
  }
  function odaYaz() {
    if (kip !== 'cevrim') { oda.innerHTML = ''; return; }
    if (hata) { oda.innerHTML = `<div class="cv-bos"><p>${kac(hata)}</p><button class="b" data-c="yenile">${tx('Yeniden dene')}</button></div>`; return; }
    if (!lobi && !ben?.dunya) { oda.innerHTML = `<div class="cv-bos" role="status"><p>${tx('Dünyalar yükleniyor…')}</p></div>`; return; }
    if (!ben?.dunya) { oda.innerHTML = ''; return; }
    const L = bilgi?.oyuncular ?? [], suruyor = bilgi?.durum === 'suruyor', bn = L.find(x => x.ben), gun = bilgi ? 1 + Math.floor(bilgi.adim / 24) : 1;
    oda.innerHTML = `<div class="cv-ust">${bayrak(ben.dunya.ulke, 'br-bas')}<div><b>${kac(S.ulkeAd(ben.dunya.ulke))}</b><span>${!bilgi ? tx('Dünyalar yükleniyor…') : suruyor ? `${tx`${gun}. gün / 30`}${bn ? ` · ${tx`${bn.puan} puan`}` : ''}` : bilgi.baslar > 0 ? tx`Sezon ${saatAd(bilgi.baslar)} başlıyor.` : tx`${L.length} oyuncu bekliyor. 8 oyuncu olunca, en geç yarın, başlama saati belli olur.`}</span></div></div>`
      + `<div class="cv-liste" role="list">${L.map((x, i) => `<div role="listitem" class="cv-sat${x.ben ? ' ben' : ''}${x.ayrildi ? ' yok' : ''}"><i>${suruyor ? i + 1 : ''}</i>${bayrak(x.ulke, 'br-tab')}<span><b>${kac(x.ad ?? tx('Yapay zekâ'))}</b><small>${kac(S.ulkeAd(x.ulke))}</small></span>${suruyor ? `<em>${x.puan}</em>` : ''}</div>`).join('')}</div>`
      + `<div class="cv-aks">${suruyor ? `<button class="b ana" data-c="gir"${mesgul ? ' disabled' : ''}>${mesgul || tx('Dünyaya gir')}</button>` : `<button class="b" data-c="yenile">${tx('Listeyi yenile')}</button><button class="b" data-c="vazgec">${tx('Ülkeden vazgeç')}</button>`}</div>`;
  }
  const yaz = () => { baslikYaz(); odaYaz(); S.listeCiz?.(); };
  async function yukle() {
    if (kip !== 'cevrim') return; clearTimeout(bakT);
    try {
      hata = ''; if (oturumVar()) ben = await cagir('cv_ben').catch(e => { if (e.kod === 'oturum') return null; throw e; });
      if (ben?.dunya) { bilgi = await cagir('cv_dunya', { p_dunya: ben.dunya.id }); lobi = null; } else { bilgi = null; lobi = await cagirAcik('cv_lobi', { p_surum: SURUM }); }
    } catch (e) { hata = hataAd(e); }
    if (B.classList.contains('on')) { yaz(); bakT = setTimeout(() => { if (!document.hidden && !mesgul && B.classList.contains('on')) void yukle(); }, 60000); }
  }
  const kipSec = k => { kip = k; try { localStorage.setItem(YER, k); } catch {} yaz(); if (k === 'cevrim' && !lobi && !bilgi) void yukle(); };
  /** Oyuncu adını sorar. İlk katılışta misafir hesabı bu adla açılır; e-posta ya da telefon istenmez. */
  const adSor = (ilk = '') => new Promise(coz => {
    const el = $('cvAd'), f = el.querySelector('form'), g = f.querySelector('input'), h = f.querySelector('.cv-hata'), d = f.querySelector('[type=submit]');
    g.value = ilk; h.textContent = ''; el.classList.add('on'); setTimeout(() => g.focus(), 60);
    const bit = v => { el.classList.remove('on'); f.onsubmit = null; coz(v); };
    f.querySelector('[data-vaz]').onclick = () => bit(null); el.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); bit(null); } };
    f.onsubmit = async e => { e.preventDefault(); d.disabled = true; h.textContent = ''; try { const r = await cagir('cv_ben', { p_ad: g.value }, true); bit(r); } catch (x) { h.textContent = hataAd(x); } d.disabled = false; };
  });
  async function katil(ulke) {
    if (mesgul) return;
    if (!ben?.ad) { const r = await adSor(); if (!r) return; ben = r; if (ben.dunya) { yaz(); return void yukle(); } }
    mesgul = tx('Katılıyorsun…'); baslikYaz();
    try { await cagir('cv_katil', { p_ulke: ulke, p_surum: SURUM }); S.ses.cal('imza', {}); } catch (e) { S.bilgi(hataAd(e), 'kotu', 4200); }
    mesgul = ''; lobi = null; bilgi = null; yaz(); await yukle();
    if (bilgi?.durum === 'suruyor') void gir();
  }
  async function gir() {
    if (mesgul || !ben?.dunya) return; mesgul = tx('Dünya hazırlanıyor…'); odaYaz();
    try {
      bilgi = await cagir('cv_dunya', { p_dunya: ben.dunya.id }); const ulke = ben.dunya.ulke, ay = { ilk: true };
      const yeni = await baglan(bilgi, ulke, {
        degisti: x => { if (o && !ay.ilk) S.degisti(x); }, durum: (d, r) => { durum = d; oran = r ?? 0; if (!o || ay.ilk) { const e = oda.querySelector('[data-c=gir]'); if (e && d === 'yetisiyor') e.textContent = tx`Kaçırdığın saatler işleniyor: ${yuz(oran)}`; } saatYaz(); },
        bitti: x => { if (x === 'sezon') { void anlikSil(bilgi.id); S.sezonBitti(); } else S.ayrildi(); },
      });
      o = yeni; await yeni.esitle(); if (!yeni.hazir()) throw Object.assign(new Error(), { kod: 'ag' }); ay.ilk = false; mesgul = ''; clearTimeout(bakT); clearInterval(tik); tik = setInterval(saatYaz, 1000);
      B.classList.remove('on'); document.body.classList.add('oyunda', 'cevrimici'); S.basla(yeni.oyun, ulke); saatYaz();
    } catch (e) { mesgul = ''; o?.kapat(); o = null; S.bilgi(hataAd(e), 'kotu', 4200); yaz(); }
  }
  const yuz = r => `%${Math.round(r * 100)}`;
  oda.onclick = async e => { const c = e.target.closest('[data-c]')?.dataset.c; if (c === 'yenile') { hata = ''; void yukle(); } else if (c === 'gir') void gir(); else if (c === 'vazgec') { try { await cagir('cv_ayril', { p_dunya: ben.dunya.id }); } catch (x) { S.bilgi(hataAd(x), 'kotu', 3600); } ben.dunya = null; bilgi = null; yaz(); void yukle(); } };
  $('gkip').onclick = e => { const b = e.target.closest('[data-k]'); if (b) kipSec(b.dataset.k); };

  // ---------- Oyundaki saat ----------
  const DURUM = { iyi: () => tx('Dünya güncel'), gonderiyor: () => tx('Hamlen gönderiliyor'), kopuk: () => tx('Bağlantı yok, hamlelerin sırada bekliyor'), yetisiyor: () => tx('Kaçırdığın saatler işleniyor') };
  function saatYaz() {
    const e = $('cvSaat'); if (!e || !o) return; const k = o.sonrakiSaat ? Math.max(0, Math.ceil((o.sonrakiSaat - Date.now()) / 1000)) : 0, m = Math.floor(k / 60);
    e.dataset.d = durum; e.querySelector('b').textContent = durum === 'yetisiyor' ? yuz(oran) : k ? `${m}:${String(k % 60).padStart(2, '0')}` : '…'; e.title = DURUM[durum](); e.setAttribute('aria-label', `${tx`Sonraki saate ${m} dakika`}. ${DURUM[durum]()}`);
  }
  $('cvSaat').onclick = () => { S.bilgi(`${DURUM[durum]()}. ${tx('Dünya her saat başı bir adım ilerler; bir sezon günü 24 saattir.')}`, durum === 'kopuk' ? 'kotu' : '', 4200); if (durum === 'kopuk') void o?.esitle(); };

  // ---------- Hesap ayarları ----------
  const sil = () => S.sor(tx('Hesabın silinsin mi?'), tx('Oyuncu adın, sezon geçmişin ve bu telefondaki çevrimiçi kayıt kalıcı olarak silinir. Süren sezondaki ülkeni yapay zekâ devralır. Geri alınamaz.'), [{ ad: tx('Hesabımı sil'), kirmizi: 1, f: async () => { try { await cagir('cv_hesap_sil'); oturumSil(); await depoTemizle(); location.reload(); } catch (e) { S.bilgi(hataAd(e), 'kotu', 4200); } } }, { ad: tx('Vazgeç'), iptal: 1 }], '', { ton: 'savas' });
  const birak = () => S.sor(tx('Dünyadan ayrılıyor musun?'), tx('Ülkeni yapay zekâ devralır, bu dünyaya geri dönemezsin ve bu sezonun puanı sayılmaz.'), [{ ad: tx('Dünyadan ayrıl'), kirmizi: 1, f: async () => { try { await o.ayril(); location.reload(); } catch (e) { S.bilgi(hataAd(e), 'kotu', 4200); } } }, { ad: tx('Vazgeç'), iptal: 1 }], '', { ton: 'savas' });
  const ayar = {
    ciz: () => !oturumVar() ? `<p class="ay-not">${tx('Çevrimiçi hesabın yok. Bir dünyaya ilk katıldığında yalnız bir oyuncu adıyla açılır.')}</p>` : `<div class="ay-kayit"><div><b>${kac(ben?.ad ?? tx('Oyuncu'))}</b><span>${tx('Misafir hesabı, yalnız bu telefonda açık')}</span></div></div><button class="b" data-f="cvAd">${tx('Adımı değiştir')}</button>${o ? `<button class="b" data-f="cvBirak">${tx('Dünyadan ayrıl')}</button>` : ''}<button class="b ay-sil" data-f="cvSil">${tx('Hesabımı sil')}</button>`,
    F: { async cvAd() { const r = await adSor(ben?.ad ?? ''); if (r) { ben = r; S.bilgi(tx('Adın değişti.'), 'iyi', 2400); } }, cvBirak: birak, cvSil: sil },
    hazir: async () => { if (oturumVar() && !ben) ben = await cagir('cv_ben').catch(() => null); },
  };
  return {
    ayar, oturum: () => o, acik: () => !!o, kip: () => kip, dolu: i => kip === 'cevrim' ? dolu().get(i) : undefined, doluMu: i => kip === 'cevrim' && dolu().has(i), secildi: i => { sec = i; if (kip === 'cevrim') baslikYaz(); }, katil,
    ac: () => { yaz(); if (kip === 'cevrim') void yukle(); }, oyuncuAdi: i => o?.bilgi.oyuncular.find(x => x.ulke === i && !x.ayrildi)?.ad ?? '', puanlar: () => o?.puanlar() ?? [], simge: ik,
  };
}
