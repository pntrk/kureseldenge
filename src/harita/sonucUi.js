// Seçimin sonucu: önce → sonra sayıları, süren etkiler ve sonradan gelecekler. Pencere, teklif kartı ve karar kaydı aynı görünüşü kullanır.
import { num, tx } from '../i18n';
import { zaman } from '../sim/clock';
import { bayrak } from './bayrak.js';

const satir = (s, cls = '') => `<span class="sn-s ${cls}">${s}</span>`;
/** x: { etki, suren, sonra, savas }, sart: seçimin şartı, ek: sayıyla anlatılamayan kazanç. */
export function sonucH(x, { sart = '', ek = '', gun = 0 } = {}) {
  const deger = x.etki.map(e => `<span class="sn ${e.iyi ? 'i' : 'k'}"><u>${e.ad}</u><b>${num(e.once)} → ${num(e.sonra)}</b></span>`).join('');
  const h = (sart ? satir(sart, 'sart') : '') + (deger ? `<span class="sn-l">${deger}</span>` : '') + (ek ? satir(ek) : '') + x.savas.map(s => satir(s, 'k')).join('')
    + x.suren.map(s => satir(s.metin, s.iyi ? 'i' : 'k')).join('') + x.sonra.map(s => satir(tx`${zaman(Math.max(1, s.gun - gun))} sonra ${s.ad}: ${s.metin}`, 'k')).join('');
  return `<span class="sonuc">${h || satir(tx('Hiçbir şey değişmez.'))}</span>`;
}
/** Karar kaydı: ne seçtin, ne değişti, ne sürüyor, ne gelecek. */
export const kararlarH = L => L.map(k => {
  const canli = k.suren.filter(s => s.kalan > 0), bekler = k.sonra.filter(s => !s.oldu), oldu = k.sonra.filter(s => s.oldu);
  return `<div class="kk${canli.length || bekler.length ? ' canli' : ''}"><div class="kk-u">${k.ulke && bayrak(k.ulke) ? bayrak(k.ulke, 'br-tab') : ''}<b>${k.ad}</b><em>${tx`${k.gunNo}. gün`}</em></div><p>${k.secim}</p>${sonucH({ etki: k.etki, savas: k.savas, suren: [], sonra: [] })}`
    + canli.map(s => `<span class="sn-s ${s.iyi ? 'i' : 'k'}">${s.metin}${k.yeni ? '' : ` <em>${tx`${zaman(s.kalan)} kaldı`}</em>`}</span>`).join('') + bekler.map(s => `<span class="sn-s k">${tx`${zaman(Math.max(1, s.kalan))} sonra ${s.ad}: ${s.metin}`}</span>`).join('') + oldu.map(s => `<span class="sn-s k">${tx`Gerçekleşti. ${s.ad}: ${s.metin}`}</span>`).join('') + '</div>';
}).join('');
