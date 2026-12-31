// Lig ekranları: girişteki lig şeridi, lig penceresi, oyundaki günlük görev ve haftalık rakip, sezon sonu hesabı.
import { tx } from '../i18n';
import { GECEN_PUAN, GOREV_PUAN, KURSU, KURSU_EN_AZ, LIGLER, ligNo, RAKIP_PUAN } from '../cevrim/lig';
import { bayrak } from './bayrak';
import { ik } from './ikon';
import { cerceveli, unvanH } from './magazaUi';

const kac = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const AD = { bronz: () => tx('Bronz'), gumus: () => tx('Gümüş'), altin: () => tx('Altın'), elmas: () => tx('Elmas') };
export const ligAd = n => AD[LIGLER[n].id]();
const isaret = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
/** Lig nişanı: kademe sayısı kadar çizgi, renge bakmadan da ayrılır. */
export const nisan = (n, cls = '') => `<svg class="lg-n lg-${LIGLER[n].id} ${cls}" viewBox="0 0 28 32" aria-hidden="true"><path d="M14 1.5 26 6v10.5c0 6.500-4.800 11.300-12 14-7.200-2.700-12-7.500-12-14V6Z" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>${[...Array(n + 1)].map((_, i) => `<path d="M8 ${21.5 - i * 4.2}l6-3.400 6 3.400" fill="none" stroke="currentColor" stroke-width="2.200"/>`).join('')}</svg>`;
const cubuk = p => `<i class="lg-c"><i style="width:${Math.round(Math.max(0, Math.min(1, p)) * 100)}%"></i></i>`;
const ilerleme = p => { const n = ligNo(p), l = LIGLER[n], u = LIGLER[n + 1]; return { n, oran: u ? (p - l.alt) / (u.alt - l.alt) : 1, yazi: u ? tx`${AD[u.id]()} ligine ${u.alt - p} puan` : tx('En üst ligdesin') }; };

/** Girişteki şerit: dokununca lig penceresi açılır. */
export const ligSerit = p => { const x = ilerleme(p); return `<button class="lg-serit" data-c="lig">${nisan(x.n)}<span><b>${tx`${ligAd(x.n)} lig`}</b><small>${x.yazi}</small>${cubuk(x.oran)}</span><em>${p}<small>${tx('lig puanı')}</small></em></button>`; };

const GOREV = { puan: h => tx`Bugün ${h} puan kazan`, guc: h => tx`Genel gücünü ${h} artır`, anlasma: () => tx('Yeni bir anlaşma imzala'), uret: () => tx('Birlik üretimi başlat'), elci: () => tx('Bir ülkeye elçi gönder') };
export const gorevAd = g => GOREV[g.tur](g.hedef);
/** Günün üç görevi. `bol` panelin bölüm kutusudur. */
export const gorevH = L => `<div class="lg-g">${L.map(g => `<div class="${g.tamam ? 'tamam' : ''}">${g.tamam ? ik('tamam', 'm-ik') : '<i class="lg-bos"></i>'}<span>${gorevAd(g)}${!g.tamam && g.hedef > 1 ? `<small>${g.simdi} / ${g.hedef}</small>` : ''}</span><em>${tx`+${GOREV_PUAN} lig`}</em></div>`).join('')}</div>`;
export function rakipH(r, son, adim, ad, ulkeAd, gor = () => null) {
  const sat = (i, n, ben) => `<div class="${ben ? 'ben' : ''}">${cerceveli(i, 'br-tab', gor(i)?.cerceve)}<span><b>${kac(ad(i) || ulkeAd(i))}</b><small>${unvanH(gor(i)?.unvan)}${kac(ulkeAd(i))}</small></span><em>${n === null ? tx('ayrıldı') : isaret(n)}</em></div>`;
  if (r) { const k = Math.max(1, Math.ceil((r.son - adim) / 24)), on = r.o === null || r.ben > r.o; return { h: `<div class="lg-r">${sat(r.benId, r.ben, 1)}${sat(r.ulke, r.o)}</div><p class="soluk">${on ? tx`Öndesin. Böyle biterse +${RAKIP_PUAN} lig puanı.` : r.ben === r.o ? tx`Berabersiniz. Kazanmak için rakibinden çok puan topla: +${RAKIP_PUAN} lig puanı.` : tx`Geçmek için ${r.o - r.ben + 1} puan daha topla: +${RAKIP_PUAN} lig puanı.`}</p>`, not: tx`${k} gün kaldı` }; }
  if (adim < 72) return { h: `<p class="soluk">${tx('İlk rakibin 4. gün belli olur: sıralamada sana en yakın oyuncu.')}</p>`, not: '' };
  return son ? null : { h: `<p class="soluk">${tx('Bu dünyada başka oyuncu yok, rakip eşleşmedi.')}</p>`, not: '' };
}

const satir = (a, n, cls = '') => `<div class="${cls}"><span>${a}</span><b>${isaret(n)}</b></div>`;
export const farkH = n => `<div class="lg-h">${satir(tx('Bu sezondan lig puanı'), n, 'top')}</div>`;
/** Sezonun lig hesabı. `bitti` değilse "şimdi bitse" anlamına gelir. */
export function hesapH(s, puan) {
  const b = LIGLER[ligNo(puan)].bedel, f = Math.max(-puan, s.ham - b);
  return `<div class="lg-h">${satir(tx`Geçtiğin ${s.n - s.sira} oyuncu`, s.gecen)}${s.kursu ? satir(tx`${s.sira}. sıra kupası`, s.kursu) : ''}${satir(tx('Günlük görevler'), s.gorev)}${satir(tx('Haftalık rakip'), s.rakip)}${b ? satir(tx`${ligAd(ligNo(puan))} ligin bedeli`, -b) : ''}${satir(tx('Toplam'), f, 'top')}</div>`;
}
export function sonucH(s, puan) { const f = Math.max(-puan, s.ham - LIGLER[ligNo(puan)].bedel), y = puan + f, a = ligNo(puan), n = ligNo(y); return `<h4>${tx('Lig')}<em>${tx`${puan} → ${y}`}</em></h4><div class="lg-son">${nisan(n)}<b>${n > a ? tx`${ligAd(n)} lige yükseldin` : n < a ? tx`${ligAd(n)} lige düştün` : tx`${ligAd(n)} ligdesin`}</b></div>${hesapH(s, puan)}<p class="soluk">${tx('Sunucu sonucu doğrulayınca lig puanın işlenir. Bu en çok birkaç saat sürer.')}</p>`; }

/** Lig penceresinin içi: durum, kupalar, puan kuralları, sıralama, geçmiş. */
export function pencereH(ben, tablo, simdi, ulkeAd) {
  const p = ben?.lig ?? 0, x = ilerleme(p), k = ben?.kupa ?? [0, 0, 0], G = ben?.gecmis ?? [];
  return `<div class="lg-bas">${nisan(x.n, 'buyuk')}<div><b>${tx`${ligAd(x.n)} lig`}</b><span>${tx`${p} lig puanı`}${tablo?.yer ? ` · ${tx`${tablo.yer}. sıra`}` : ''}</span>${cubuk(x.oran)}<small>${x.yazi}</small></div></div>`
    + `<div class="lg-k">${[tx('Birincilik'), tx('İkincilik'), tx('Üçüncülük')].map((a, i) => `<div><b>${k[i]}</b><span>${a}</span></div>`).join('')}</div>`
    + (simdi ? `<h4>${tx('Sezon şimdi bitse')}</h4>${hesapH(simdi, p)}` : '')
    + `<h4>${tx('Lig puanı nasıl kazanılır')}</h4><div class="lg-h">${satir(tx('Sezon sonunda geçtiğin her oyuncu'), GECEN_PUAN)}${KURSU.map((n, i) => satir(tx`${i + 1}. olmak`, n)).join('')}${satir(tx('Biten her günlük görev'), GOREV_PUAN)}${satir(tx('Haftalık rakibini geçmek'), RAKIP_PUAN)}</div><p class="soluk">${tx`İlk üç ödülü ve kupa, sezonu en az ${KURSU_EN_AZ} oyuncu bitirdiyse verilir. Lig puanı oyunda güç vermez.`}</p>`
    + `<h4>${tx('Ligler')}</h4><div class="lg-l">${LIGLER.map((l, i) => `<div class="${i === x.n ? 'ben' : ''}">${nisan(i)}<span><b>${ligAd(i)}</b><small>${i ? tx`${l.alt} puandan başlar` : tx('Herkes burada başlar')}</small></span><em>${l.bedel ? tx`sezon başına −${l.bedel}` : tx('bedelsiz')}</em></div>`).join('')}</div><p class="soluk">${tx('Dünyadan ayrılan ya da iki gün girmeyen, sezon sonunda puan kazanmaz ama liginin bedelini öder.')}</p>`
    + `<h4>${tx('En iyi oyuncular')}</h4>${!tablo ? `<p class="soluk">${ben ? tx('Sıralama yüklenemedi. Biraz sonra yeniden aç.') : tx('Sıralamayı görmek için giriş yap.')}</p>` : tablo.ilk.length ? `<div class="lg-t">${tablo.ilk.map((y, i) => `<div class="${y.ben ? 'ben' : ''}"><i>${i + 1}</i>${nisan(ligNo(y.puan))}<b>${kac(y.ad)}${y.unvan ? `<small>${unvanH(y.unvan)}</small>` : ''}</b><em>${y.puan}</em></div>`).join('')}</div>` : `<p class="soluk">${tx('Henüz sezon bitiren yok. İlk sıra boş.')}</p>`}`
    + (G.length ? `<h4>${tx('Bitirdiğin sezonlar')}</h4><div class="lg-t">${G.map(y => `<div>${bayrak(y.ulke, 'br-tab')}<b>${kac(ulkeAd(y.ulke))}<small>${y.ayrildi ? tx('ayrıldın') : tx`${y.n} oyuncu içinde ${y.yer}. · ${y.puan} puan`}</small></b><em>${isaret(y.fark)}</em></div>`).join('')}</div>` : '');
}
