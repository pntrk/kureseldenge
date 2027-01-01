import { num, tx } from '../i18n';
import { zaman } from '../sim/clock';
import { KOL_RESIM, resim } from './grafik.js';
import { ik } from './ikon.js';

// Ordu sayfasının kuvvet bölümü: beş durak, süren işler, bir kuvvetin elindeki modeller. Renkler: üretim mavi, yedek camgöbeği, yenileme yeşil, yıpranma turuncu.
const gorsel = (sinif, kol, n = 0) => `<span class="hat-g kol-${kol}">${resim(sinif || KOL_RESIM[kol])}${n ? `<em>${tx`N${n}`}</em>` : ''}</span>`;
const serit = (n, c) => `<div class="hat-c ${c}"><i style="width:${Math.max(2, Math.min(100, n))}%"></i></div>`;
const is = (gor, ad, yuzde, renk, son, c = '') => `<div class="hat-r">${gor}<div><b>${ad}</b>${serit(yuzde, renk)}<small class="${c}">${son}</small></div><strong>${tx`%${Math.round(yuzde)}`}</strong></div>`;
const yipranan = m => m.hazir < 95 && !m.onarim.kalan; // birkaç puanlık yıpranma kendiliğinden toparlar, uyarı sayılmaz

/** Siparişten emekliliğe beş durak; dokununca ilgili yer açılır. */
export function durakH(H, { yedekGuc, orduGuc }) {
  const bakim = H.model.filter(m => m.suren || m.onarim.kalan || yipranan(m)), eski = H.model.filter(m => m.eski), yip = bakim.find(yipranan);
  const durak = (im, n, ad, git, c) => `<button data-f="hatGit" data-a="${git}" class="${n ? c : 'bos'}"${n ? '' : ' disabled'}>${ik(im)}<b>${n}</b><span>${ad}</span></button>`;
  return `<div class="hat-y">${durak('uretim', H.siparis.length, tx('Üretimde'), 'uretim', 'm')}${durak('takviye', yedekGuc, tx('Yedek güç'), 'ordu', 't')}${durak('ordu', orduGuc, tx('Ordulardaki güç'), 'ordu', 't')}${durak('uyum', bakim.length, tx('Bakımlık'), `kol-${(yip ?? bakim[0])?.kol}`, yip ? 'o' : 'y')}${durak('yurt', eski.length, tx('Eskiyen'), `kol-${eski[0]?.kol}`, 'o')}</div>`;
}

/** Süren üretim ve model geliştirme; iş yoksa bölüm hiç çizilmez. */
/** Mürettebat çubuğu: araç toplamı piyadenin onda birini geçemez. */
export function muretH(M, sayi) {
  const y = M.sinir > 0 ? Math.min(100, M.arac / M.sinir * 100) : M.arac ? 100 : 0, z = M.sinir > 0 ? Math.min(100 - y, M.yolda / M.sinir * 100) : 0, dar = M.issiz || M.bos < 1;
  return `<div class="murettebat"><div class="hat-h"><span>${tx('Mürettebat')}</span><div class="hat-c ${M.issiz ? 'k' : dar ? 'o' : 'y'}"><i style="width:${y}%"></i><i class="t" style="width:${z}%"></i></div><b>${tx`${sayi(M.arac)} / ${sayi(M.sinir)} araç`}</b></div><small class="${M.issiz ? 'k' : 'soluk'}">${M.issiz ? tx`${sayi(M.issiz)} aracın mürettebatı yok, savaşta kullanılamıyor. Piyade üret.` : M.bos < 1 ? tx('Mürettebat doldu. Yeni araç için önce piyade üret.') : tx('Her 10 piyade bir araca mürettebat verir: tank, uçak, gemi ve İHA toplamı bu sınırı geçemez.')}</small></div>`;
}

export function surenH(H, { bol, sayi }) {
  const L = [...H.siparis.map(r => is(gorsel(r.sinif, r.kol, r.nesil), `${sayi(r.adet)} ${r.ad}${r.guc ? ` · ${tx`+${r.guc} güç`}` : ''}`, r.yuzde, r.bekler ? 'o' : 'm', r.bekler ? tx`Bekliyor: ${r.bekler} gelmiyor` : r.egitim ? tx`${zaman(r.kalan)} sonra eğitimi biter` : tx`${zaman(r.kalan)} sonra yedeğe katılır`, r.bekler ? 'k' : '')),
    ...H.program.map(p => is(gorsel('', p.kol, p.nesil), p.ad, p.yuzde, p.durdu ? 'o' : 'm', p.durdu ? tx`Durdu: günde ${num(p.gunluk)} hazine gerek` : p.guclendirme ? tx`${zaman(p.kalan)} sonra eldekiler de güçlenir` : tx`${zaman(p.kalan)} sonra üretime açılır`, p.durdu ? 'k' : ''))];
  return L.length ? bol(tx('Süren işler'), `<div data-hat="uretim"></div>${L.join('')}`, `${L.length}`, 'uretim') : '';
}

/** Kapalı satırda görünen durum: o an en önemli olan tek not. */
export function kolNot(H, id) {
  const M = H.model.filter(m => m.kol === id), sip = H.siparis.filter(r => r.kol === id), pr = H.program.find(p => p.kol === id), yip = M.find(yipranan), L = [];
  if (yip) L.push(['o', tx`hazırlık %${yip.hazir}`]); if (pr?.durdu) L.push(['o', tx('yeni model durdu')]);
  if (H.hazirModel.some(m => m.kol === id)) L.push(['i', tx('yeni model hazır')]); if (sip.length) L.push(['m', tx`${zaman(sip[0].kalan)} sonra yeni birlik`]);
  if (pr) L.push(['m', tx`yeni model %${pr.yuzde}`]); if (M.some(m => m.eski)) L.push(['o', tx('eski model var')]);
  return L.slice(0, 1).map(([c, t]) => `<em class="${c}">${t}</em>`).join('');
}

/** Açılan kuvvetin elindekiler: orduda mı yedekte mi, modeller, yenileme, onarım, emeklilik. */
export function eldekiH(H, id, { bt, katAcik, katBt, sayi, BIRIM, onay }) {
  const k = H.kol.find(x => x.id === id), M = H.model.filter(m => m.kol === id), pi = H.piyade;
  const neden = m => m.satici ? tx`${m.satici} yedek parça vermiyor` : m.parca ? tx`${m.parca} dışarıdan gelmiyor` : m.kisik ? tx('bakım kısık') : '';
  const emekliH = (esya, L, engel) => katAcik('em-' + esya) ? `<div class="hat-e">${L.map(x => bt(onay === `${esya}|${x.oran}` ? tx('Emin misin?') : x.oran === 100 ? tx('Hepsi') : tx`%${x.oran}`, 'terhis', `${esya}|${x.oran}`, { s: onay === `${esya}|${x.oran}` ? 'kirmizi' : '', engel: engel || (x.adet ? '' : tx('Elde yok')), alt: `${sayi(x.adet)} ${BIRIM[id] ?? ''}, ${tx`güç ${x.guc ? '−' + -x.guc : 0}`}, ${tx`günlük gider −${num(Math.abs(x.gider))}`}${x.hurda >= .1 ? `, ${tx`hurda +${num(x.hurda)}`}` : ''}` })).join('')}<p class="dip">${tx('Emekli edilen hemen hizmetten çıkar. Savaşta kapalıdır.')}</p></div>` : '';
  const model = m => {
    const p = n => n / Math.max(1, m.adet) * 100, y = m.yenile, o = m.onarim, n4 = m.nesil > 3;
    const bar = `<div class="hat-c"><i class="y" style="width:${p(m.yeni)}%"></i><i class="sr" style="width:${p(m.suren)}%"></i><i class="d" style="width:${p(m.duz)}%"></i></div><small>${[m.yeni ? tx`${sayi(m.yeni)} yenilendi` : '', m.suren ? tx`${sayi(m.suren)} yenileniyor` : '', m.duz ? n4 ? tx`${sayi(m.duz)} en üst düzeyde` : tx`${sayi(m.duz)} yenilenmedi` : ''].filter(Boolean).join(', ')}</small>`;
    const hz = m.hazir < 95 || m.hedef < 95 ? `<div class="hat-h"><span>${tx('Hazırlık')}</span>${serit(m.hazir, 'o')}<b class="k">${tx`%${m.hazir}`}</b></div><small class="${m.hedef < 95 ? 'k' : ''}">${[neden(m), m.hedef > m.hazir ? tx`kendiliğinden %${m.hedef} olur` : m.hedef < m.hazir ? tx`böyle kalırsa %${m.hedef} olur` : ''].filter(Boolean).join(', ')}</small>` : '';
    const isler = (m.suren ? `<div class="hat-i">${serit(m.surenYuzde, 'y')}<small>${tx`Yenileme ${zaman(m.surenKalan)} sonra biter, bu sırada görevde kalır`}</small></div>` : '') + (o.kalan ? `<div class="hat-i">${serit(o.yuzde, 'o')}<small>${tx`Onarım ${zaman(o.kalan)} sonra biter`}</small></div>` : '');
    const dug = [yipranan(m) ? bt(tx('Onar'), 'araconar', m.id, { engel: o.engel, alt: tx`${num(o.bedel)} hazine, ${zaman(o.gun)}, +${o.guc} güç` }) : '', !m.suren && m.duz && !n4 ? y.engel && y.tek ? bt(tx('Yenile'), 'tekGit', y.tek, { alt: y.engel }) : bt(tx('Yenile'), 'modernize', m.id, { engel: y.engel, alt: tx`${num(y.bedel)} hazine, ${zaman(y.gun)}, +${y.guc} güç` }) : '', katBt('em-' + m.id, tx('Emekli et'), katAcik('em-' + m.id))].join('');
    return `<div class="hat-m"><div class="hat-k">${gorsel(m.sinif, m.kol, m.nesil)}<div><b>${m.ad}</b>${m.eski ? `<small class="o">${tx`Eskidi, yerine ${m.yerine} üretiliyor`}</small>` : ''}${bar}</div><strong>${sayi(m.adet)}</strong></div>${hz}${isler}<div class="iki2">${dug}</div>${emekliH(m.id, m.emekli, m.emekliEngel)}</div>`;
  };
  const yer = k ? `<div class="hat-yer"><div class="hat-c"><i class="t" style="width:${k.ordu / Math.max(1, k.toplam) * 100}%"></i><i class="s" style="width:${k.yedek / Math.max(1, k.toplam) * 100}%"></i></div><small>${tx`orduda ${sayi(k.ordu)}, yedekte ${sayi(k.yedek)}`}</small></div>` : '';
  return yer + (id === 'infantry' ? pi.adet ? `<div class="hat-m">${katBt('em-infantry', tx('Terhis et'), katAcik('em-infantry'))}${emekliH('infantry', pi.emekli, pi.engel)}</div>` : '' : M.map(model).join(''));
}
