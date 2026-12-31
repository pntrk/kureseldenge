// Mağaza ekranları: jeton paketleri, görünümler, sezon sekmesindeki günlük kaynak desteği. Fiyatı yalnız Google Play söyler.
import { locale, tx } from '../i18n';
import { DESTEK_BEDEL, GORUNUM, PAKETLER } from '../cevrim/magaza';
import { bayrak } from './bayrak';

const sayi = n => Number(n).toLocaleString(locale());
const AD = { c_celik: () => tx('Çelik çerçeve'), c_defne: () => tx('Defne çerçeve'), c_pusula: () => tx('Pusula çerçeve'), c_kale: () => tx('Kale çerçeve'), u_diplomat: () => tx('Diplomat'), u_stratejist: () => tx('Stratejist'), u_sanayici: () => tx('Sanayici'), u_muzaffer: () => tx('Muzaffer'), u_baskomutan: () => tx('Başkomutan') };
export const gorunumAd = id => AD[id]?.() ?? '';
/** Çerçeveli bayrak; çerçevesi olmayan oyuncuda düz bayrak. */
export const cerceveli = (ulke, cls, c) => (AD[c] && c[0] === 'c' ? `<span class="cr cr-${c.slice(2)}">${bayrak(ulke, cls)}</span>` : bayrak(ulke, cls));
export const unvanH = u => (AD[u] && u[0] === 'u' ? `<span class="unv">${AD[u]()}</span>` : '');

const DAD = { hazine: n => [tx('Hazine'), `+${n}`], ikmal: n => [tx('Cephane ve yakıt'), tx`+${n} gün`], diplomasi: n => [tx('Diplomasi'), `+${n}`], arastirma: n => [tx('Süren araştırma'), tx`${n} saat ileri`] };
export const destekAd = (id, n) => DAD[id](n).join(' ');
const NEDEN = { az: () => tx('Jeton yetersiz'), dolu: () => tx('Bugünlük doldu') };
/** `L`: motorun verdiği dört destek, `d`: hak, jeton, az ya da dolu. `bt` panelin düğmesidir. */
export function destekH(L, kasa, d, bt) {
  return `<div class="mg-d">${L.map(x => { const [a, v] = DAD[x.id](x.n); return `<div><span><b>${a}</b><small>${v}</small></span>${bt(tx('Al'), 'destekAl', x.id, { engel: x.engel || NEDEN[d]?.() || '', alt: d === 'hak' ? tx('ücretsiz') : tx`${DESTEK_BEDEL} jeton` })}</div>`; }).join('')}</div><p class="soluk">${tx`Her gün bir ücretsiz hak gelir, en çok iki birikir. Hakkın bitince günde bir kez ${DESTEK_BEDEL} jetonla alabilirsin.`}</p>`;
}
export const kasaYazi = k => (k ? `${tx`${k.hak} ücretsiz hak`} · ${tx`${sayi(k.jeton)} jeton`}` : '');

/** Mağazanın içi. `fiyat`: { sku: "₺49,99" }; `onay`: ikinci kez basılması beklenen ürün; `engel`: jeton neden satılmıyor. */
export function magazaH(k, ulke, fiyat, { onay = '', engel = '', mesaj = '' } = {}) {
  const gor = tur => GORUNUM.filter(g => g.tur === tur).map(g => {
    const var_ = k.sahip.includes(g.id), takili = k[tur] === g.id, az = !var_ && k.jeton < g.bedel;
    const b = takili ? `<button class="b" data-mg="cikar" data-a="${tur}">${tx('Çıkar')}</button>` : var_ ? `<button class="b" data-mg="tak" data-a="${tur}|${g.id}">${tx('Kullan')}</button>` : `<button class="b${onay === g.id ? ' ana' : ''}" data-mg="al" data-a="${g.id}"${az ? ' disabled' : ''}>${onay === g.id ? tx`Onayla: ${g.bedel} jeton` : tx`${g.bedel} jeton`}</button>`;
    return `<div class="${takili ? 'ben' : ''}">${tur === 'cerceve' ? cerceveli(ulke, 'br-bas', g.id) : ''}<span><b>${AD[g.id]()}</b>${takili ? `<small>${tx('Kullanıyorsun')}</small>` : var_ ? `<small>${tx('Senin')}</small>` : ''}</span>${b}</div>`;
  }).join('');
  return `<div class="mg-k"><b>${sayi(k.jeton)}</b><span>${tx('jeton')}</span></div>${mesaj ? `<p class="mg-m" role="status">${mesaj}</p>` : ''}`
    + `<h4>${tx('Jeton al')}</h4>${engel ? `<p class="soluk">${engel}</p>` : `<div class="mg-p">${PAKETLER.map(p => `<button class="b" data-mg="satin" data-a="${p.sku}"${fiyat[p.sku] ? '' : ' disabled'}><b>${sayi(p.jeton)}</b><small>${tx('jeton')}</small><em>${fiyat[p.sku] ?? '…'}</em></button>`).join('')}</div>`}`
    + `<p class="soluk">${tx`Jetonun sonraki sezonlara geçer. ${DESTEK_BEDEL} jeton, günde bir kez kaynak desteği verir. Asker, silah ve puan satılmaz.`}</p>`
    + `<h4>${tx('Bayrak çerçevesi')}</h4><div class="mg-g">${gor('cerceve')}</div><h4>${tx('Unvan')}</h4><div class="mg-g">${gor('unvan')}</div><p class="soluk">${tx('Çerçeve ve unvan, adının göründüğü her listede öteki oyunculara da görünür. Güç vermez.')}</p>`;
}
