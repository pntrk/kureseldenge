// Telefon bildirimi planı. Oyun her saat ve ekrandan çıkarken Android kabuğuna bir plan bırakır: saati belli hatırlatmalar ve
// "neyi zaten biliyor" listesi. Kabuk sunucuya yalnız birkaç saatte bir sorar; metinler burada, oyuncunun dilinde hazırlanır.
import { countryName, tx } from '../i18n';
import { zaman } from '../sim/clock';
import { SUNUCU } from '../cevrim/sunucuBagi';

const YER = 'kd_bildirim', SAAT = 3600e3, GECE = [23, 8];
export const kabuk = () => (window.KureselAndroid?.bildirimPlan ? window.KureselAndroid : null);
const oku = () => { try { return { acik: true, gece: true, ...JSON.parse(localStorage.getItem(YER) ?? '{}') }; } catch { return { acik: true, gece: true }; } };
export const bildirimAyar = () => { const a = oku(), k = kabuk(); return { ...a, var: !!k, izin: !!k?.bildirimAcik() }; };
export const bildirimAyarla = (k, v) => { const a = { ...oku(), [k]: v }; try { localStorage.setItem(YER, JSON.stringify(a)); } catch {} if (k === 'acik' && !v) kabuk()?.bildirimSil(); };
/** İzin sorar; oyuncunun yanıtını döndürür. */
export const izinIste = () => new Promise(coz => { const k = kabuk(); if (!k) return coz(false); window.__kureselBildirim = v => { window.__kureselBildirim = null; coz(!!v); }; k.bildirimIste(); });

/** Acil olmayan hatırlatma geceye denk gelirse sabaha alınır. */
export function sabahaAl(t) { const d = new Date(t), h = d.getHours(); if (h < GECE[0] && h >= GECE[1]) return t; if (h >= GECE[0]) d.setDate(d.getDate() + 1); d.setHours(GECE[1], 5, 0, 0); return +d; }

const metinler = () => ({
  savas: tx('{u} ile savaştasın. Cephene bak ve günün emrini ver.'), ilan: tx('{u} sana savaş ilan etti. Savaş {n} saat sonra başlıyor.'), yiginak: tx('{u} sınırına birlik yığıyor. {n} saat içinde saldırabilir.'),
  teklif: tx('{u} sana bir teklif gönderdi.'), baris: tx('{u} sana barış teklif etti.'), basladi: tx('Sezon başladı. İlk kararlarını ver.'), bitti: tx('Sezon bitti. {n}. sırada tamamladın.'), bittiYok: tx('Sezon bitti. Sonucunu gör.'),
  devraldi: tx('Ülkeni yapay zekâ devraldı. Yeni bir dünyaya katılabilirsin.'), kanalSavas: tx('Savaş ve saldırı'), kanalOyun: tx('Teklifler ve hatırlatmalar'),
});
const temel = (kod, teklif) => ({ kod, url: SUNUCU.url, anahtar: SUNUCU.anahtar, baslik: tx('Küresel Denge'), m: metinler(), teklif, gece: oku().gece });
const hazir = kod => { const a = bildirimAyar(); return a.var && a.acik && a.izin && kod; };

/** Bekleme odası: başlama saati belliyse telefon kendisi çalar, değilse yoklamada öğrenir. */
export function planBekle(kod, baslarSn, teklif) {
  if (!hazir(kod)) return;
  const m = metinler(); kabuk().bildirimPlan(JSON.stringify({ ...temel(kod, teklif), adim: 0, bekliyor: true, adlar: {}, bilinen: [], zamanli: baslarSn > 0 ? [{ t: Date.now() + baslarSn * 1000, m: m.basladi, acil: true }] : [] }));
}
/** Süren dünya: `an(k)` k. saatin gerçek zamanı. */
export function planKur(kod, g, ben, an, teklif, simdi = Date.now()) {
  if (!hazir(kod)) return null;
  const p = planYap(g, ben, an, teklif, simdi); if (p) kabuk().bildirimPlan(JSON.stringify({ ...temel(kod, teklif), ...p })); else kabuk().bildirimSil();
  return p;
}
export function planYap(g, ben, an, teklif, simdi) {
  const s = g.s, adim = s.day; if (!g.ozet().yasiyor || adim >= 720) return null;
  const gece = oku().gece, Z = [], ekle = (t, m, acil = false) => { const z = acil || !gece ? t : sabahaAl(t); if (z > simdi + 60e3) Z.push({ t: Math.round(z), m, acil }); };
  const savas = Object.values(s.wars).filter(w => w.attacker === ben || w.defender === ben).map(w => (w.attacker === ben ? w.defender : w.attacker));
  // Savaş günü dönmeden üç saat önce: bugünün emri verilmişse ilk hatırlatma yarına kalır
  if (savas.length) { const bos = savas.filter(id => { const e = g.emirler(id); return e && !e.bitti && !e.bos && !e.secili; }); for (let i = 0; i < 3; i++) { const k = (Math.floor(adim / 24) + 1 + i) * 24; if (k > 720 || (!i && !bos.length)) continue; const L = i ? savas : bos; ekle(an(k) - 3 * SAAT, L.length === 1 ? tx`Savaş günü üç saat sonra dönüyor. ${countryName(L[0], g.adi(L[0]))} cephesi emir bekliyor.` : tx`Savaş günü üç saat sonra dönüyor. ${L.length} cephen emir bekliyor.`, true); } }
  const Y = g.yiginakUyari(); for (const y of Y) if (y.kalan > 3) ekle(an(adim + y.kalan) - 3 * SAAT, tx`${countryName(y.id, y.ad)} üç saat sonra saldırabilir. Savunmanı son kez gözden geçir.`, true);
  // Bağlı toprakta isyan: başlayanı çözülmeden üç saat önce, yaklaşanı başlayacağı saatte haber verir
  const T = g.yonetimler?.(); for (const p of T?.elde ?? []) { const ad = countryName(p.id, p.ad); if (p.isyanKalan > 3 && p.geriDoner) ekle(an(adim + p.isyanKalan) - 3 * SAAT, tx`${ad} bölgesindeki isyan üç saat sonra çözülür. Garnizonun yetmiyor.`, true); else if (p.isyanTahmin && p.isyanTahmin < 96) ekle(an(adim + p.isyanTahmin), tx`${ad} bölgesinde isyan başlıyor. Garnizonunu ve vergini gözden geçir.`, true); }
  for (const p of T?.giden ?? []) if (p.isyanKalan > 6) ekle(an(adim + p.isyanKalan) - 6 * SAAT, tx`${countryName(p.id, p.ad)} elindeki toprağındaki isyan altı saat sonra çözülür. Garnizonu yıpratmanın tam zamanı.`, true);
  const A = g.arastirma(), ilk = [...A.suren].sort((a, b) => a.gun - b.gun)[0]; if (ilk) ekle(an(adim + ilk.gun), tx`${ilk.ad} araştırması tamamlandı. Yenisini seç.`); else ekle(simdi + 6 * SAAT, tx('Araştırma merkezin boş. Bir teknoloji seç.'));
  ekle(simdi + 40 * SAAT, tx('Ülken 40 saattir başsız. 8 saat içinde girmezsen yapay zekâ devralır.'), true);
  Z.sort((a, b) => a.t - b.t);
  const adlar = {}; for (const id in s.countries) adlar[id] = countryName(id, g.adi(id));
  return { adim, zamanli: Z.slice(0, 10), adlar, bilinen: [...savas.map(i => `s:${i}`), ...savas.map(i => `y:${i}`), ...Y.map(y => `y:${y.id}`), ...s.incomingProposals.map(p => `${p.kind === 'peace' ? 'b' : 't'}:${p.from}`)] };
}

// ---------- Sen yokken ----------
const kac = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const anOzet = (g, puanlar, ben) => { const o = g.ozet(), p = puanlar.find(x => x.ulke === ben); return { adim: g.s.day, puan: Math.round(o.puan), guc: Math.round(o.guc), para: Math.round(o.para), yer: p?.sira ?? 0 }; };
/** Oyuncuyu ilgilendiren en önemli altı olay, oluş sırasıyla. */
export function onemliler(L) {
  const gor = new Set(), O = L.filter(o => (o.puan || o.tur !== 'bilgi') && !gor.has(o.metin) && gor.add(o.metin)).map((o, i) => ({ ...o, i }));
  return O.sort((a, b) => (Math.abs(b.puan ?? 0) + (b.tur === 'kotu' ? 40 : 0)) - (Math.abs(a.puan ?? 0) + (a.tur === 'kotu' ? 40 : 0)) || b.i - a.i).slice(0, 6).sort((a, b) => a.i - b.i);
}
/** Şu an yanıt bekleyenler. Uzun aradan sonra olay geçmişi inmez; bunlar dünyanın kendisinden okunur. */
export function bekleyenler(g, ben) {
  const s = g.s, savas = Object.values(s.wars).filter(w => w.attacker === ben || w.defender === ben).map(w => (w.attacker === ben ? w.defender : w.attacker)), n = s.incomingProposals.length;
  return [...savas.map(i => ({ tur: 'kotu', metin: tx`${countryName(i, g.adi(i))} ile savaştasın.` })),
    ...g.yiginakUyari().map(y => { const ad = countryName(y.id, y.ad); return { tur: 'kotu', metin: y.ilan ? tx`${ad} sana savaş ilan etti. Savaş ${zaman(y.kalan)} sonra başlıyor.` : tx`${ad} sınırına birlik yığıyor. Saldırıya kalan süre ${zaman(y.kalan)}.` }; }),
    ...(n ? [{ tur: 'bilgi', metin: tx`${n} teklif yanıtını bekliyor.` }] : [])];
}
export function yokkenHtml(once, simdi, olaylar, bekleyen = []) {
  const sat = (ad, a, b, ters) => { const f = b - a; return `<div><span>${ad}</span><b>${b}</b><em class="${!f ? '' : (f > 0) !== !!ters ? 'i' : 'k'}">${!f ? tx('aynı') : ters ? (f < 0 ? tx`${-f} basamak yukarı` : tx`${f} basamak aşağı`) : (f > 0 ? '+' : '') + f}</em></div>`; };
  const L = [...bekleyen, ...onemliler(olaylar.filter(o => o.konu !== 'alarm'))].slice(0, 8);
  return `<div class="yk-say">${sat(tx('Puan'), once.puan, simdi.puan)}${once.yer && simdi.yer ? sat(tx('Sıra'), once.yer, simdi.yer, true) : ''}${sat(tx('Güç'), once.guc, simdi.guc)}${sat(tx('Hazine'), once.para, simdi.para)}</div>`
    + (L.length ? `<ul class="yk-l">${L.map(o => `<li class="${o.tur === 'kotu' ? 'k' : o.tur === 'iyi' ? 'i' : ''}"><span>${kac(o.metin)}</span>${o.puan ? `<b>${o.puan > 0 ? '+' : ''}${o.puan}</b>` : ''}</li>`).join('')}</ul>` : once.puan === simdi.puan ? `<p class="ay-not">${tx('Seni ilgilendiren yeni bir olay olmadı.')}</p>` : '');
}
