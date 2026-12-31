// İlk adımlar: yeni oyuncunun ilk beş dakikası. Dört iş, her biri gerçek bir hamle; zaman bu sırada durur.
// Bir adımın bittiği oyunun durumundan anlaşılır, bu yüzden kayda bir şey eklenmez. Cihazda bir kez gösterilir, istenince yeniden açılır.
import { tx } from '../i18n';
const YER = 'kd_rehber', oku = () => { try { return localStorage.getItem(YER) ?? ''; } catch { return 'bitti'; } }, yaz = v => { try { localStorage.setItem(YER, v); } catch { /* depolama kapalı: rehber yalnız bu oturumda sürer */ } };
const TESIS = { energy: 'energyPlant', food: 'agriComplex', industry: 'heavyIndustry', chips: 'chipFab' }, MENU = ['diplomasi', 'kaynak', 'ordu', 'sezon'];

/** Hazır anlaşmalar: önce komşular, sonra günlük kazancı en yüksek olan. */
export const firsatSira = (g, L) => { const N = new Set(g.s.neighbors[g.ben] ?? []); return [...L].sort((a, b) => N.has(b.id) - N.has(a.id) || b.kazanc - a.kazanc || a.bedel - b.bedel); };
/** S: { g, menu, ac(adim, hedef), kapat, bitti(tamam) } */
export function rehberKur(S) {
  let adim = -1, sezonGoruldu = false;
  const gerginKomsu = g => (g.s.neighbors[g.ben] ?? []).filter(x => g.s.countries[x] && !g.s.countries[x].overlordId && g.sinirda(x)).map(x => ({ id: x, ad: g.adi(x), n: Math.round(g.ulke(x).iliski) })).sort((a, b) => a.n - b.n)[0];
  /** Adımın içeriği; yapılabilecek bir şey yoksa boş döner ve adım atlanır. */
  const ADIM = [
    { bitti: g => g.diplomasi().anlasmalar.length > 0, al: g => { const f = firsatSira(g, g.diplomasi().firsatlar)[0]; return f && { ulke: f.id, isaret: `[data-f="anlas"][data-a="${f.id}|${f.tur}"]`, ad: tx('İlk anlaşmanı imzala'), metin: tx`${f.ad} kabul etmeye hazır: ${f.turAd}. ${f.bedel} diplomasi harcarsın, günde ${f.kazanc} hazine kazanırsın.`, dugme: tx('Diplomasiyi aç') }; } },
    { bitti: g => g.tesisler().insaatlar.length > 0, al: g => { const T = g.tesisler().liste.filter(t => !t.engel), m = g.kaynak().filter(k => T.some(t => t.id === TESIS[k.id])).sort((a, b) => a.yerli - b.yerli)[0], t = m && T.find(x => x.id === TESIS[m.id]); return t && { isaret: `[data-f="tesisKurUlusal"][data-a="${t.id}"]`, ad: tx('İlk yatırımını yap'), metin: tx`${m.ad} ihtiyacının yalnız %${m.yerli} kadarını kendin üretiyorsun. ${t.ad} bunu artırır, ${t.bedel} hazine tutar.`, dugme: tx('Tesisleri aç') }; } },
    { bitti: g => g.ordular().some(o => o.hedef), al: g => { const k = g.ordular().length ? gerginKomsu(g) : null; return k && { ulke: k.id, isaret: '#komuta [data-f="ordu"]:not(.rol-fleet)', ad: tx('Sınırını koru'), metin: tx`${k.ad} ile ilişkin ${k.n} ve sınırında ordun yok. Boş sınır saldırıyı davet eder, bir ordu gönder.`, dugme: tx('Sınırı aç') }; } },
    { bitti: () => sezonGoruldu, al: () => ({ isaret: '', ad: tx('Nasıl kazanacağını gör'), metin: tx('Sezon 60 gün ve üç dönemdir. Amacın en çok puanı toplamak. Dönem görevleri puan verir. Dünya sıran genel gücüne göre belirlenir, üst sıralar da puan getirir.'), dugme: tx('Görevleri gör') }) },
  ];
  const menuYaz = () => { document.body.classList.toggle('rehber', adim >= 0); [...S.menu.children].forEach(b => { const i = MENU.indexOf(b.dataset.t); b.classList.toggle('rh-sonra', adim >= 0 && (i < 0 || i > adim)); }); };
  const bitir = tamam => { adim = -1; yaz('bitti'); menuYaz(); S.bitti(tamam); };
  /** Durumu tartar, biten adımı geçer. Gösterilecek kart varsa döner. */
  function kart() {
    const g = S.g(); if (adim < 0 || !g || !g.ozet().yasiyor) return null;
    const once = adim; let k = null;
    while (adim < ADIM.length && (ADIM[adim].bitti(g) || !(k = ADIM[adim].al(g)))) { adim++; k = null; }
    if (adim >= ADIM.length) { bitir(true); return null; }
    if (adim !== once) { yaz(String(adim)); S.kapat(adim, k); }
    menuYaz(); return { ...k, no: adim + 1, kac: ADIM.length };
  }
  return {
    kart, acik: () => adim >= 0, gec: () => bitir(false), sezonAcildi: () => { if (adim === ADIM.length - 1) sezonGoruldu = true; },
    ac: () => { const k = kart(); if (k) S.ac(adim, k); },
    /** Yeni oyun: ilk kez oynuyorsa baştan başlar. Kayıttan devam: yarım kaldıysa sürer. */
    basla: (yeni, zorla = false) => { const v = oku(); sezonGoruldu = false; adim = zorla || (yeni && v !== 'bitti') ? 0 : !yeni && /^[0-3]$/.test(v) ? +v : -1; if (adim >= 0) yaz(String(adim)); menuYaz(); return adim >= 0; },
    isaret: () => { for (const x of document.querySelectorAll('.rh-isaret')) x.classList.remove('rh-isaret'); const s = adim >= 0 && S.g() ? ADIM[adim].al(S.g())?.isaret : ''; const e = s && document.querySelector(s); if (e && !e.disabled) e.classList.add('rh-isaret'); return e; },
  };
}
