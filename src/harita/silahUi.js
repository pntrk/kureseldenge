import { num, tx } from '../i18n';
import { zaman } from '../sim/clock';
import { KOL_RESIM, resim } from './grafik.js';
import { ik } from './ikon.js';

// Silah ve teknoloji alışverişi. Tek dil: aldığın mavi ve kutuya giren ok, sattığın yeşil ve kutudan çıkan ok; yön her zaman yazıyla da söylenir.
const PAKET = { armor: n => tx`${n} zırhlı araç`, air: n => tx`${n} savaş uçağı`, navy: n => tx`${n} savaş gemisi`, drones: n => tx`${n} İHA` };
const YON = { al: tx('Aldın'), sat: tx('Sattın') }, SN = { al: 'gln', sat: 'gdn' }, YON_IK = { al: 'gelen', sat: 'giden' };
const gorsel = (kol, tur) => `<span class="alv-r${kol ? ` kol-${kol}` : ''}">${tur === 'tech' || tur === 'gift' ? ik('arastirma') : tur === 'supply' || !KOL_RESIM[kol] ? ik('savunma') : resim(KOL_RESIM[kol])}</span>`;
const kalem = (im, yazi, not = '') => `<li>${ik(im)}<span>${yazi}${not ? `<small>${not}</small>` : ''}</span></li>`;
const isAdi = x => x.tur === 'arms' ? PAKET[x.kol]?.(x.adet) ?? x.mal : x.tur === 'license' ? tx`${x.mal} üretim lisansı` : x.tur === 'supply' ? tx('Savunma paketi') : x.mal;

/** Tek anlaşma: ne verirsin, ne alırsın. Alımda da satışta da aynı düzen. */
const kart = ({ yon, bas, alt, kol, tur, ver, al, engel, dugme }) => `<div class="alv ${SN[yon]}${engel ? ' kapali' : ''}"><div class="alv-b">${gorsel(kol, tur)}<div><b>${bas}</b>${alt ? `<small>${alt}</small>` : ''}</div>${dugme}</div>${engel ? `<p class="alv-e">${engel}</p>` : ''}<div class="alv-d"><div><h5>${tx('Verirsin')}</h5><ul>${ver.join('')}</ul></div><div class="alv-a"><h5>${tx('Alırsın')}</h5><ul>${al.join('')}</ul></div></div></div>`;

/** Yan yana iki ülke ve aralarındaki iki ok: ondan sana gelen, senden ona giden. */
function ikili(T, ben, id, bayrak) {
  const enb = Math.max(1, T.al, T.sat), ok = (yon, n, para, ad) => `<div class="akk ${SN[yon]}${n ? '' : ' bos'}"><span>${ad}</span><i style="--k:${n ? Math.round(4 + para / enb * 10) : 2}px"></i><b>${n ? `${yon === 'al' ? '−' : '+'}${num(para)}` : tx('yok')}</b></div>`;
  return `<div class="iki-u"><span>${bayrak(ben, 'br-cip')}<small>${tx('sen')}</small></span><div>${ok('al', T.alN, T.al, tx('ondan aldığın'))}${ok('sat', T.satN, T.sat, tx('ona sattığın'))}</div><span>${bayrak(id, 'br-cip')}</span></div>`;
}

/** Ülke sayfasındaki bölüm. `yon`: açık olan taraf. */
export function silahUlkeH(id, ds, yon, { g, ben, bt, bf, bayrak }) {
  const T = g.silahTicaret(id), B0 = g.silahBagi(id), B = { kimden: B0.kimden.filter(x => x.id !== ben), kime: B0.kime.filter(x => x.id !== ben) }, P = g.kesinPuan, liste = L => L.map(x => bf(x.id, x.ad, 'br-sm')).join(', ');
  const al = yon === 'al', dip = n => n ? kalem('diplomasi', tx`${n} diplomasi`) : '', destek = x => x.gunluk ? kalem('hazine', tx`günde ${num(x.gunluk)} hazine`, tx`bakım ve destek, ${ds.destekGun} gün`) : '', para = n => kalem('hazine', tx`${n} hazine`);
  const dugme = (x, f, a, ad) => bt(ad, f, a, { s: x.olur ? 'ana' : '', engel: x.olur ? '' : ' ' }).replace('<small> </small>', '');
  const silah = (al ? ds.alim : ds.ihrac).map(x => ({ engel: x.engel, h: engel => kart({ yon, bas: PAKET[x.tip](x.adet), alt: x.model, kol: x.tip, tur: 'arms', engel,
    ver: al ? [para(x.bedel), dip(x.dip), destek(x)] : [kalem(x.tip, PAKET[x.tip](x.adet), tx('ordundan çıkar')), dip(x.dip)],
    al: al ? [kalem(x.tip, PAKET[x.tip](x.adet), tx`${zaman(ds.teslimGun)} sonra gelir`), kalem('elci', tx('ilişki +6'))] : [para(x.bedel), kalem('yildiz', tx`+${P.silah} puan`), kalem('elci', tx('ilişki +6'))],
    dugme: dugme(x, al ? 'silahAl' : 'silahSat', `${id}|${x.tip}`, al ? tx('Satın al') : tx('Sat')) }) }));
  const lisans = !al ? [] : ds.lisans.map(x => ({ engel: x.engel, h: engel => kart({ yon, bas: tx`${x.ad} üretim lisansı`, alt: tx`Nesil ${x.nesil}`, kol: x.kol, tur: 'license', engel,
    ver: [para(x.bedel), dip(x.dip), destek(x)], al: [kalem('uretim', tx('Kendi fabrikanda üretme hakkı')), kalem('yildiz', tx`+${P.silah} puan`)],
    dugme: dugme(x, 'lisansAl', `${id}|${x.model}`, tx('Satın al')) }) }));
  const tek = al ? ds.satilik.map(x => ({ engel: x.engel, h: engel => kart({ yon, bas: x.ad, tur: 'tech', engel, ver: [para(x.bedel), dip(x.dip), destek(x)], al: [kalem('arastirma', tx('Teknoloji hemen senin'), x.ozet)], dugme: dugme(x, 'tekAl', `${id}|${x.id}`, tx('Satın al')) }) }))
    : ds.teknoloji.engel ? [] : ds.teknoloji.adaylar.map(x => ({ engel: '', h: () => kart({ yon, bas: x.ad, tur: 'gift', ver: [kalem('arastirma', tx('Teknolojinin bilgisi'), tx('sende de kalır')), dip(ds.teknoloji.bedel)], al: [kalem('yildiz', tx`+${P.tekPaylas} puan`), kalem('elci', tx('ilişki artar'))], dugme: dugme({ olur: true }, 'tekPaylas', `${id}|${x.id}`, tx('Ver')) }) }));
  // Hepsi aynı nedenle kapalıysa neden bir kez yazılır
  const grup = (ad, L, bos = '') => { if (!L.length) return bos ? `<h4>${ad}</h4><p class="soluk">${bos}</p>` : ''; const ort = L.length > 1 && L[0].engel && L.every(x => x.engel === L[0].engel) ? L[0].engel : ''; return `<h4>${ad}</h4>${ort ? `<p class="k">${ort}</p>` : ''}<div class="alv-l">${L.map(x => x.h(ort ? '' : x.engel)).join('')}</div>`; };
  const tepki = al ? ds.tepki : ds.tepkiSat;
  return `${ikili(T, ben, id, bayrak)}${B.kimden.length || B.kime.length ? `<p class="dip alv-n">${[B.kimden.length && tx`Silah aldığı öteki ülkeler: ${liste(B.kimden)}.`, B.kime.length && tx`Silah sattığı öteki ülkeler: ${liste(B.kime)}.`].filter(Boolean).join(' ')}</p>` : ''}
    <div class="uclu iki3 alv-s">${['al', 'sat'].map(k => `<button aria-pressed="${yon === k}" data-f="silahYon" data-a="${k}">${ik(YON_IK[k], 's-ik')}<span>${k === 'al' ? tx('Ondan satın al') : tx('Ona sat')}</span></button>`).join('')}</div>
    ${tepki.length ? `<div class="alv-t"><b>${al ? tx('Ondan her alımının tepkisi') : tx('Ona her satışının tepkisi')}</b>${tepki.map(x => `<span>${x}</span>`).join('')}</div>` : ''}
    ${grup(tx('Silah'), silah)}${grup(tx('Üretim lisansı'), lisans)}${grup(al ? tx('Teknoloji') : tx('Teknoloji ver'), tek, al ? '' : ds.teknoloji.engel ? `${ds.teknoloji.engel}.` : '')}`;
}

/** Akış şeması: solda sana satanlar, ortada sen, sağda senden alanlar. Bandın kalınlığı ödenen paradır. */
function akis(T, ben, bayrak) {
  const kes = (k, n) => { const L = T.ortaklar.filter(o => o[n]).sort((a, b) => b[k] - a[k]), ust = L.slice(0, L.length > 4 ? 3 : 4), kal = L.slice(ust.length); return kal.length ? [...ust, { id: '', ad: tx`${kal.length} ülke daha`, [k]: kal.reduce((t, o) => t + o[k], 0) }] : ust; };
  const A = kes('al', 'alN'), S = kes('sat', 'satN'), n = Math.max(A.length, S.length, 2), H = n * 46, enb = Math.max(1, ...A.map(o => o.al), ...S.map(o => o.sat)), w = p => 3 + p / enb * 17;
  const bant = (L, k) => { const top = L.reduce((t, o) => t + w(o[k]), 0); let y = H / 2 - top / 2; return `<svg class="ak-s ${SN[k]}" width="46" height="${H}" viewBox="0 0 46 ${H}" aria-hidden="true">${L.map((o, i) => { const q = w(o[k]), a = (i + .5) * H / L.length, b = y + q / 2; y += q; const [x0, y0, x1, y1] = k === 'al' ? [0, a, 38, b] : [0, b, 38, a], u = Math.max(5, q / 2 + 2);
    return `<path d="M${x0} ${y0}C19 ${y0} 19 ${y1} ${x1} ${y1}" stroke-width="${q}"/>${k === 'al' ? '' : `<path class="uc" d="M37 ${y1 - u}L46 ${y1}L37 ${y1 + u}Z"/>`}`; }).join('')}${k === 'al' && L.length ? `<path class="uc" d="M37 ${H / 2 - top / 2 - 4}L46 ${H / 2}L37 ${H / 2 + top / 2 + 4}Z"/>` : ''}</svg>`; };
  const uc = (L, k, bos) => `<div class="ak-u ${SN[k]}" style="height:${H}px">${L.length ? L.map(o => `<${o.id ? 'button' : 'div'}${o.id ? ` data-f="silahAc" data-a="${o.id}|${k}"` : ''}>${o.id ? bayrak(o.id, 'br-tab') : ''}<span>${o.ad}</span><b>${o[k] ? num(o[k]) : tx('bedelsiz')}</b></${o.id ? 'button' : 'div'}>`).join('') : `<p>${bos}</p>`}</div>`;
  return `<div class="ak"><div class="ak-bas"><b class="gln">${ik('gelen')}${tx('Sana satanlar')}</b><b class="gdn">${tx('Senden alanlar')}${ik('giden')}</b></div><div class="ak-g">${uc(A, 'al', tx('Kimseden almadın'))}${bant(A, 'al')}<div class="ak-o">${bayrak(ben, 'br-cip')}<small>${tx('sen')}</small></div>${bant(S, 'sat')}${uc(S, 'sat', tx('Kimseye satmadın'))}</div></div>`;
}
const satir = (x, bf) => `<div class="als ${SN[x.yon]}"><span class="als-y">${ik(YON_IK[x.yon])}${x.tur === 'gift' ? tx('Verdin') : YON[x.yon]}</span><div><b>${isAdi(x)}</b><small>${x.tur === 'arms' && x.mal ? `${x.mal}, ` : ''}${x.yon === 'al' ? tx`satan: ${bf(x.kim, x.ad, 'br-sm')}` : tx`alan: ${bf(x.kim, x.ad, 'br-sm')}`}</small>${x.kalan ? `<div class="cb"><i style="width:${Math.max(4, Math.min(100, x.once / Math.max(1, x.once + x.kalan) * 100))}%"></i></div><small>${x.yon === 'al' ? tx`Yolda, ${zaman(x.kalan)} sonra ordunda` : tx`Yolda, ${zaman(x.kalan)} sonra ona ulaşır`}</small>` : ''}</div><em class="${x.para ? (x.yon === 'al' ? 'k' : 'i') : ''}">${x.para ? `${x.yon === 'al' ? '−' : '+'}${num(x.para)}` : tx('bedelsiz')}<small>${x.once >= 1 ? tx`${zaman(x.once)} önce` : tx('şimdi')}</small></em></div>`;

/** Diplomasi panelinin Silah sekmesi. */
export function silahEkranH({ g, ben, bol, bolKat, bt, bf, bayrak, KOL_AD, hepsi, katBt }) {
  const T = g.silahTicaret(), D = g.silahDunya(), F = g.silahFirsat(), var_ = T.alN + T.satN > 0, fark = T.sat - T.al;
  const cumle = !var_ ? tx('Henüz silah ya da teknoloji alıp satmadın.') : !T.alN ? tx('Yalnız satıyorsun, dışarıdan silah almıyorsun.') : !T.satN ? tx('Yalnız alıyorsun, kimseye silah satmıyorsun.') : fark > 0 ? tx`Aldığından ${fark} hazine fazla sattın.` : fark < 0 ? tx`Sattığından ${-fark} hazine fazla aldın.` : tx('Aldığın kadar sattın.');
  const isr = n => (n > 0 ? '+' : n < 0 ? '−' : '') + num(Math.abs(n));
  const ozet = `<p class="alv-c">${cumle}</p>${var_ ? `<div class="kunye"><div><b>${isr(-T.al)}</b><span>${tx('aldıkların, hazine')}</span></div><div><b>${isr(T.sat)}</b><span>${tx('sattıkların, hazine')}</span></div><div><b class="${fark < 0 ? 'k' : fark > 0 ? 'i' : ''}">${isr(fark)}</b><span>${tx('fark')}</span></div></div>` : ''}${akis(T, ben, bayrak)}<p class="dip">${tx('Bandın kalınlığı ödenen paradır. Aynı yollar haritada da çizilir: mavi sana gelen, yeşil senden giden.')}</p>
    ${T.destekVer || T.destekAl ? `<p>${[T.destekVer && tx`Aldıklarının bakım ve desteği için günde ${num(T.destekVer)} hazine ödüyorsun.`, T.destekAl && tx`Sattıklarının desteği sana günde ${num(T.destekAl)} hazine getiriyor.`].filter(Boolean).join(' ')}</p>` : ''}`;
  const yolda = T.liste.filter(x => x.kalan).length, L = hepsi ? T.liste.slice(0, 30) : T.liste.slice(0, 5);
  const firsat = (k, ad, bos) => `<h4>${ad}</h4>${F[k].length ? `<div class="alf">${F[k].map(x => `<button class="b" data-f="silahAc" data-a="${x.id}|${k}">${gorsel(x.kol)}<span>${bf(x.id, x.ad, 'br-sm')}<small>${PAKET[x.kol](x.adet)}${x.mal ? `, ${x.mal}` : ''}</small></span><b class="${k === 'sat' ? 'i' : ''}">${k === 'sat' ? '+' : '−'}${num(x.para)}</b></button>`).join('')}</div>` : `<p class="soluk">${bos}</p>`}`;
  const enb = Math.max(1, ...D.flatMap(x => [x.al, x.sat]));
  return bol(tx('Alıyor musun, satıyor musun?'), ozet, '', 'piyasa') +
    (L.length ? bol(tx('Alışverişlerin'), `<div class="als-l">${L.map(x => satir(x, bf)).join('')}</div>${T.liste.length > 5 ? katBt('sl-hep', tx('Daha eskiler'), hepsi, `${Math.min(30, T.liste.length) - 5}`) : ''}`, yolda ? tx`${yolda} yolda` : '', 'tedarik') : '') +
    bol(tx('Bugün yapabileceklerin'), firsat('sat', tx('Satabileceklerin'), tx('Şu an silahını alacak ülke yok. İlişkini geliştir ya da orduna silah ekle.')) + firsat('al', tx('Satın alabileceklerin'), tx('Şu an sana kendi silahını satacak ülke yok. Hazine, diplomasi ve ilişki gerekir.')), '', 'hedef') +
    (T.yabanci.length || T.lisans.length ? bol(tx('Ordundaki yabancı silah'), `${T.yabanci.map(x => `<div class="yb kol-${x.kol}"><span>${ik(x.kol)}${KOL_AD[x.kol]}</span><div class="cb"><i style="width:${x.pay}%"></i></div><b>${tx`%${x.pay}`}</b></div>`).join('')}${T.lisans.length ? `<p>${tx`Lisansla kendin ürettiklerin: ${T.lisans.join(', ')}.`}</p>` : ''}`, '', 'ordu') : '') +
    (D.length ? bolKat('sl-dunya', tx('Dünyada kim alıyor, kim satıyor'), `<div class="dny"><div class="dny-b"><span class="gln">${tx('aldığı')}</span><i></i><span class="gdn">${tx('sattığı')}</span></div>${D.map(x => `<div class="dny-s"><div class="gln"><em>${x.al || ''}</em><i style="width:${x.al / enb * 70}%"></i></div>${bf(x.id, x.id === ben ? tx('Sen') : x.ad, 'br-sm')}<div class="gdn"><i style="width:${x.sat / enb * 70}%"></i><em>${x.sat || ''}</em></div></div>`).join('')}</div>`, '', 'diplomasi', '', true) : '');
}
