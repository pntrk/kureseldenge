import { num, tx } from '../i18n';
import { zaman } from '../sim/clock';

// Bağlı topraklar ve toparlanma planı ekranı. Her seçenek kazancını ve direnişe etkisini basmadan önce gösterir.
const isaret = n => (n > 0 ? '+' : n < 0 ? '−' : '') + num(Math.abs(n));
const VERGI = { low: tx('Düşük'), mid: tx('Orta'), high: tx('Yüksek') };
const ASKER = { none: tx('Yok'), open: tx('Gönüllü'), forced: tx('Zorunlu') };
const GARNIZON = { 0: tx('Yok'), 50: tx('Yarım'), 100: tx('Tam'), 150: tx('Takviyeli') };

/** Ortak yönetimde seçeneğin altında onu isteyen ülkelerin bayrağı ve toplam payı durur. */
const isteyen = (p, alan, id, br) => { if (!p.kurul) return ''; const L = p.kurul.oylar.filter(o => o[{ tax: 'vergi', draft: 'asker', autonomy: 'ozerk' }[alan]] === id); return L.length ? `<span class="oy">${L.map(o => br(o.id)).join('')}<em>${tx`%${L.reduce((n, o) => n + o.pay, 0)}`}</em></span>` : '<span class="oy bos"></span>'; };
const sec = (ad, alan, p, L, adlar, simdi, birim, br) => `<div class="yon-s"><h4>${ad}<em>${birim}</em></h4><div class="yon-d" style="--n:${L.length}">${L.map(o => `<button aria-pressed="${o.id === simdi}"${p.kurul?.sen && br && p.kurul.sen[alan] === o.id ? ' class="oyum"' : ''} data-f="yonet" data-a="${p.k}|${alan}|${o.id}"><b>${adlar[o.id]}</b><span>${alan === 'guard' ? num(o.n) : isaret(o.n)}</span><small class="${o.direnis > 0 ? 'k' : o.direnis < 0 ? 'i' : ''}">${tx`direniş ${isaret(o.direnis)}`}</small>${br ? isteyen(p, alan, o.id, br) : ''}</button>`).join('')}</div></div>`;
const olcu = (ad, n, alt, renk) => `<div class="yon-o"><div><b>${n}</b><span>${ad}</span></div><div class="cb"><i style="width:${n}%;background:${renk}"></i></div><small>${alt}</small></div>`;
const olculer = p => `<div class="yon-iki">${olcu(tx('Direniş'), p.direnis, tx`günde ${isaret(p.gun)}`, p.direnis >= 60 ? 'var(--kizil)' : 'var(--teal)')}${olcu(tx('Halkın rızası'), p.riza, tx`${p.rizaHedef} olmaya gidiyor`, 'var(--yesil)')}</div>`;

/** İsyanın durumu: ne zaman çözülür ve bugünkü garnizonla ne olur. */
function isyan(p, sahip) {
  if (p.isyanKalan) {
    const son = p.geriDoner ? (p.uydu ? tx('ülke bağımsız olur') : tx`%${p.geriDoner} toprak eski sahibine döner`) : tx('isyan bastırılır');
    return `<p class="yon-i ${(p.geriDoner > 0) === sahip ? 'k' : 'i'}"><b>${tx`İsyan ${zaman(p.isyanKalan)} sonra çözülür`}</b>${tx`Bugünkü garnizonla ${son}.`}</p>`;
  }
  if (p.isyanTahmin) return `<p class="yon-i">${tx`Bu gidişle isyan ${zaman(p.isyanTahmin)} sonra çıkar. Direniş 100 olunca başlar.`}</p>`;
  return `<p class="yon-i">${sahip ? tx('Bu yönetimle isyan çıkmaz.') : tx('Sahibi direnişi tutuyor. Büyümesi için bir yol seç.')}</p>`;
}
const nedenler = p => `<table class="hes yon-t">${p.nedenler.map(x => `<tr><th>${x.ad}</th><td class="${x.n > 0 ? 'k' : 'i'}">${isaret(x.n)}</td></tr>`).join('')}</table>`;

/** Ortak yönetilen ülkenin pay sahipleri; yöneten, ötekilerin payını satın alabilir. */
const ortaklarH = (p, { bt, bf }) => !p.ortaklar ? '' : `<h4>${tx('Pay sahipleri')}</h4><div class="pay-t">${p.ortaklar.map(x => `<div class="pay-r">${bf(x.id, x.ad, 'br-sm')}<span>${x.yonetir ? tx('yönetir') : ''}</span><em>${tx`%${x.pay}`}</em></div>${x.al ? bt(tx`${x.ad} payını satın al`, 'payAl', `${p.id}|${x.id}`, { engel: x.al.engel, alt: tx`${x.al.hazine} hazine · ${x.al.sorulur ? tx('oyuncu karar verir') : tx('kabul eder')}` }) : ''}`).join('')}</div>`;
const kurulNot = p => p.kurul ? `<p class="dip kurul-not">${tx`Kararlar pay çoğunluğuyla alınır: en çok payın istediği uygulanır. Senin oyun %${p.kurul.sen?.pay ?? 0}. Garnizonu asker yönetenin olduğu için yalnız o seçer.`}</p>` : '';
/** Özerklik oyu: kaç pay istiyor ve senin oyun. */
function ozerkBt(p, bt, br) {
  const iste = p.kurul?.sen ? p.kurul.sen.autonomy : p.ozerk, L = p.kurul?.oylar.filter(o => o.ozerk) ?? [], oy = L.length ? ` · ${tx`%${L.reduce((n, o) => n + o.pay, 0)} istiyor`}` : '';
  return bt(p.kurul ? (iste ? tx('Özerkliğe karşı oy ver') : tx('Özerkliğe oy ver')) : p.ozerk ? tx('Özerkliği geri al') : tx('Özerklik ver'), 'yonet', `${p.k}|autonomy|${iste ? 0 : 1}`, { s: p.isyanKalan && !iste && p.geriDoner ? 'ana' : '', alt: (iste ? tx`direniş hemen +${p.ozerklik.direnis}, gelir tam` : tx`direniş hemen −${p.ozerklik.direnis}, gelir %${p.ozerklik.gelir}`) + oy });
}
/** Başkasının yönettiği uydudaki payım. */
function ortak(p, arac) {
  const { bt, bolKat, bf, ilk, br } = arac;
  const h = `${p.teklif ? `<div class="yon-tek"><p>${tx`${p.yoneten} payına ${p.teklif.bedel} hazine öneriyor. Yanıt için ${zaman(p.teklif.kalan)} var.`}</p><div class="iki2">${bt(tx('Kabul et'), 'payYanit', `${p.id}|1`, { alt: tx`+${p.teklif.bedel} hazine` })}${bt(tx('Reddet'), 'payYanit', `${p.id}|0`, { alt: tx('payın kalır') })}</div></div>` : ''}<p>${tx`Ülkeyi ${p.yoneten} yönetiyor. Payın kadar haraç alır, garnizon giderini ödersin.`}</p>${p.isyanKalan ? `<p class="yon-i k"><b>${tx`İsyan ${zaman(p.isyanKalan)} sonra çözülür`}</b></p>` : ''}<table class="hes"><tr><th>${tx('Haraç')}</th><td class="i">${isaret(p.gelir)}</td></tr><tr><th>${tx('Garnizon gideri')}</th><td class="k">${isaret(-p.gider)}</td></tr><tr><th>${tx('Direniş')}</th><td>${p.direnis}</td></tr></table>${ortaklarH(p, arac)}${p.secenek && p.kurul ? `<h4>${tx('Yönetim kurulu')}</h4>${kurulNot(p)}${sec(tx('Haraç'), 'tax', p, p.secenek.vergi, VERGI, p.vergi, tx('sana günde hazine'), br)}${sec(tx('Askerlik'), 'draft', p, p.secenek.asker, ASKER, p.asker, tx('sana günde güç'), br)}${ozerkBt(p, bt, br)}` : ''}<p class="dip">${tx('Giderini ödeyemezsen payın her gün 2 azalır. Yönetenle ya da bu ülkeyle savaşırsan payın biter.')}</p>`;
  return bolKat('yon-' + p.k, bf(p.id, p.ad, 'br-sm'), h, tx`%${p.pay} pay, günde ${isaret(p.net)}`, '', '', ilk);
}

function elde(p, { bt, bolKat, ilk, bf, br }) {
  const B = p.kurul ? br : null;
  const uyari = [p.baski && tx`Dünya baskısı günde ${num(p.baski.kayip)} hazine götürüyor, ${zaman(p.baski.kalan)} daha sürer.`, p.orgut && !p.uydu && tx`Halk vergiye direniyor: ${zaman(p.orgut)} boyunca yarısı toplanır.`].filter(Boolean);
  const h = `${isyan(p, true)}${p.teklif ? `<div class="yon-tek"><p>${tx`${p.ad} toprağını geri almak için ${p.teklif.bedel} hazine öneriyor. Yanıt için ${zaman(p.teklif.kalan)} var.`}</p><div class="iki2">${bt(tx('Kabul et'), 'satYanit', `${p.k}|1`, { alt: p.uydu ? tx`+${p.teklif.bedel} hazine` : tx`+${p.teklif.bedel} hazine, −${p.pay} puan` })}${bt(tx('Reddet'), 'satYanit', `${p.k}|0`)}</div></div>` : ''}
    ${olculer(p)}${ortaklarH(p, { bt, bf })}${p.kurul ? `<h4>${tx('Yönetim kurulu')}</h4>${kurulNot(p)}` : ''}${uyari.map(u => `<p class="k">${u}</p>`).join('')}
    ${sec(p.uydu ? tx('Haraç') : tx('Vergi'), 'tax', p, p.secenek.vergi, VERGI, p.vergi, tx('günde hazine'), B)}
    ${sec(tx('Askerlik'), 'draft', p, p.secenek.asker, ASKER, p.asker, tx('günde güç'), B)}
    ${sec(tx('Garnizon'), 'guard', p, p.secenek.garnizon, GARNIZON, p.duzey, tx('ayrılan güç'))}
    <p class="dip">${tx`Garnizonda ${num(p.garnizon)} güç var, gereken ${num(p.gereken)}. Asker ordundan ayrılır, düzeyi indirince geri döner.`}</p>
    ${p.karsila < Math.min(100, p.duzey) - 5 ? bt(tx('Garnizonu tamamla'), 'yonet', `${p.k}|guard|${p.duzey}`, { s: 'ana', alt: tx`%${p.karsila} dolu` }) : ''}
    ${ozerkBt(p, bt, B)}
    ${bolKat('yn-' + p.k, tx('Direniş neden değişiyor'), nedenler(p), tx`günde ${isaret(p.gun)}`)}`;
  return bolKat('yon-' + p.k, bf(p.id, p.ad, 'br-sm'), h, p.kurul ? tx`ortak yönetim, payın %${p.kurul.sen?.pay ?? 0}` : p.uydu ? tx('uydu') : tx`%${p.pay}, günde ${isaret(p.net)}`, '', '', ilk);
}

const YOL_ETKI = {
  arms: y => tx`direniş +${y.n}`,
  rally: y => tx`direniş +${y.direnis}, ${y.gun} gün yarım vergi`,
  raid: y => tx`garnizon −%${y.n}`,
  world: y => tx`${y.gun} gün, günde −${num(y.n)} hazine`,
};
function giden(p, { bt, bolKat, ilk, bf }) {
  const bedel = y => [y.hazine && tx`${y.hazine} hazine`, y.diplomasi && tx`${y.diplomasi} diplomasi`, y.guc && tx`${num(y.guc)} güç`].filter(Boolean).join(', ');
  const h = `${isyan(p, false)}${olculer(p)}<p class="dip">${tx`Garnizonu gerekenin %${p.karsila} kadarı. İsyan günü eksikse toprağın döner; ne kadar eksikse o kadar çoğu.`}</p>
    <h4>${tx('Geri almanın yolları')}</h4><div class="liste yon-y">${p.yollar.map(y => bt(`<span>${y.ad}</span><i>${YOL_ETKI[y.id](y)}</i>`, 'direnis', `${p.k}|${y.id}`, { s: p.isyanKalan && y.id === 'raid' && !y.engel ? 'ana' : '', engel: y.engel, alt: bedel(y) })).join('')}
    ${bt(`<span>${p.uydu ? tx('Bağımsızlığını satın al') : tx('Geri satın al')}</span><i>${p.uydu ? '' : tx`+${p.pay} puan`}</i>`, 'geriAl', p.k, { engel: p.teklifEngel, alt: tx`${p.bedel} hazine · ${p.satar === null ? tx('oyuncu karar verir') : p.satar ? tx('kabul eder') : tx`direniş ${p.satEsik} olunca kabul eder`}` })}</div>`;
  return bolKat('yon-' + p.k, bf(p.id, p.uydu ? tx`${p.ad} ülkesine bağlısın` : tx`${p.ad} elindeki toprağın`, 'br-sm'), h, p.uydu ? '' : tx`%${p.pay}`, '', '', ilk);
}

/** Sezon panelinin Topraklar sekmesi. */
export function yonetimH(y, arac) {
  if (!y.elde.length && !y.giden.length && !y.ortak.length) return `<p class="soluk">${tx('Bağlı toprağın yok. Barışta aldığın toprak ve uydun olan ülke burada yönetilir: vergisini, askerini ve garnizonunu sen seçersin.')}</p>`;
  const net = Math.round([...y.elde, ...y.ortak].reduce((n, p) => n + p.net, 0) * 10) / 10, gar = Math.round(y.elde.reduce((n, p) => n + p.garnizon, 0) * 10) / 10, asker = Math.round(y.elde.reduce((n, p) => n + p.askerGun, 0) * 10) / 10;
  const ust = y.elde.length ? `<div class="kunye"><div><b class="${net < 0 ? 'k' : 'i'}">${isaret(net)}</b><span>${tx('günde hazine')}</span></div><div><b class="${asker ? 'i' : ''}">${isaret(asker)}</b><span>${tx('günde güç')}</span></div><div><b>${num(gar)}</b><span>${tx('garnizondaki güç')}</span></div></div>` : '';
  const tek = y.elde.length + y.giden.length + y.ortak.length === 1;
  return ust + y.giden.map(p => giden(p, { ...arac, ilk: tek || p.isyanKalan > 0 })).join('') + y.elde.map(p => elde(p, { ...arac, ilk: tek || p.isyanKalan > 0 || !!p.teklif })).join('') + y.ortak.map(p => ortak(p, { ...arac, ilk: tek || !!p.teklif || p.isyanKalan > 0 })).join('');
}

/** Ordu panelindeki toparlanma kartı: yalnız açılabilirken ya da sürerken görünür. */
export function toparlaH(t, { bt, bol, cubuk }) {
  if (!t || (!t.suren && t.engel)) return '';
  const madde = [tx`Ordunun gideri %${t.gider} düşer, borç faizi ve tazminat durur.`, tx('Siparişlerin süresi üçte bir kısalır.'), tx('Yedekler her gün orduya döner.'), tx('Bu sürede savaş açamazsın; sana açılırsa savunursun.')];
  return bol(tx('Toparlanma planı'), t.suren ? `<p>${tx`${zaman(t.kalan)} kaldı. Asker mevcudun başlangıcın %${t.mevcut} kadarı.`}</p>${cubuk(100 - (t.kalan / (t.gun * 24)) * 100)}` : `<p>${tx`Asker mevcudun başlangıcın %${t.mevcut} kadarına indi. ${t.gun} gün boyunca:`}</p><ul class="yon-m">${madde.map(m => `<li>${m}</li>`).join('')}</ul>${bt(tx('Planı başlat'), 'toparla', '', { s: 'ana', alt: tx`bu sezon ${t.hak} hakkın var` })}`, t.suren ? tx('sürüyor') : '', 'uretim');
}
