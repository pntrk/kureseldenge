// Ses ve titreşim: çalma, karışım, ayar ve pil. Çalgılar sesCalgi.js, beste sesMuzik.js içindedir; dosya ve indirme yoktur.
//
// cal(ad, { v, p | yon, uzak, tr, n, sira, gec })
//   v: güç 0–1 · p ya da yon: -1 sol, 1 sağ · uzak: 0–1, uzaklaştıkça boğuklaşır (verilmezse v'den bulunur) · tr: titreşim adı ya da süresi
//   n: puan miktarı (puan, kayip) ya da kalan süre (sayim) · sira: sezon sırası (derece) · gec: saniye sonra çal
// Adlar  arayüz: dokun sec sayfa engel emir sayim · haber: haber teklif puan kayip bulus tesis birlik · diplomasi: muhur ittifak bozuldu baris
//        uyarı: alarm siren kriz perde · savaş: ilan firlat roket top onleme patlama ilerleme gerileme kusatma kopus ilhak · son: zafer yenilgi derece
//        takma ad: teknoloji=bulus fetih=ilhak anlasma=muhur koalisyon=kriz tik=sayim kusatmaKoptu=kopus ittifakBozuldu=bozuldu
// muzik(hal, gerilim): hal '' sakin kriz savas son hesap · gerilim 0–1 katman ekler. Bilinmeyen ad sessizce geçilir.
// `dokun` basılan düğmeye göre renk alır: sekme ve menü sayfa, emir veren düğme emir gibi duyulur; kapalı düğmeye basınca `engel` çalar.
import { EFEKT, TAKMA, pisir } from './sesCalgi.js';
import { muzikKur, SIRA } from './sesMuzik.js';

const ANAHTAR = 'kuresel-denge-ses-v1';
/** Kaydıraç 80'deyken bu düzeyler çalar. */
const SES = 0.8, MUZIK = 0.54, OLAGAN = 80;
const TITRE = { ilan: [70, 50, 70, 50, 180], siren: [220, 120, 220], patlama: 70, patlamaBen: [120, 40, 160], muhur: 28, alarm: [60, 60, 60], perde: [40, 70, 90], kriz: [90, 60, 90], zafer: [40, 40, 40, 40, 140], yenilgi: 320, emir: 18, engel: [16, 40, 16], ilhak: [50, 40, 50, 40, 160], kusatma: [80, 40, 120], kopus: [30, 30, 60], ittifak: [30, 50, 60], bozuldu: [100, 40, 40], tesis: [25, 60, 25] };
/** Aynı anda çalan efekt sınırı ve pişmiş seslerin bellek sınırı (bayt). */
const DOKUNMATIK = globalThis.matchMedia?.('(pointer:coarse)').matches ?? false, EN_COK = DOKUNMATIK ? 7 : 10, BELLEK = DOKUNMATIK ? 12e6 : 24e6;
/** Müzik kapalıyken bu kadar saniye ses çıkmazsa ses aygıtı uyutulur. */
const UYKU = 12;
/** Gerilen müzik en az bu kadar sürer (ms): kısa bir alarm müziği ileri geri çevirmesin. */
const SEBAT = 20000;
/** İlk dokunuştan sonra sırayla pişen, sık duyulan sesler. */
const ON_PISEN = [['dokun'], ['perde'], ['sayfa'], ['sec'], ['engel'], ['emir'], ['haber'], ['puan', 0], ['puan', 1], ['puan', 2], ['muhur'], ['alarm'], ['teklif'], ['top', 0], ['top', 1], ['top', 2], ['roket', 0], ['roket', 1], ['kayip', 0], ['kayip', 1], ['ilan'], ['patlama', 0], ['patlama', 1], ['patlamaUzak', 0], ['siren'], ['firlat'], ['onleme'], ['bulus'], ['kriz'], ['ilhak'], ['ittifak'], ['zafer'], ['yenilgi']];

/** Son kat: -4 dB'ye kadar dokunmaz, üstünü yumuşatır, çıkış hiçbir zaman ±0,97'yi geçmez. */
const sinirEgri = () => Float32Array.from({ length: 4097 }, (_, i) => { const x = (i / 2048 - 1) * 4, a = Math.abs(x), k = 0.63; return Math.sign(x) * (a <= k ? a : k + (0.97 - k) * Math.tanh((a - k) / (0.97 - k))); });
/** Karışım masası: efekt ve müzik yolu, kısma, sıkıştırıcı ve sınırlayıcı. Çevrimdışı ölçümde de aynısı kurulur. */
export function masaKur(c) {
  const ana = c.createGain(), ef = c.createGain(), mz = c.createGain(), kis = c.createGain(), sik = c.createDynamicsCompressor(), telafi = c.createGain(), pay = c.createGain(), sinir = c.createWaveShaper();
  sik.threshold.value = -15; sik.knee.value = 12; sik.ratio.value = 4; sik.attack.value = 0.004; sik.release.value = 0.18;
  telafi.gain.value = 0.72; // sıkıştırıcının kendi verdiği yükseltmeyi geri alır
  pay.gain.value = 0.25; sinir.curve = sinirEgri();
  ef.connect(sik); mz.connect(kis).connect(sik); sik.connect(telafi).connect(ana).connect(pay).connect(sinir).connect(c.destination);
  let derin = 1, bit = 0;
  return { ana, ef, mz, sik,
    /** Müziği `d` oranına kısar, `sure` sn sonra yavaşça geri açar. Üst üste gelen kısmalarda derin ve uzun olan kalır. */
    kis(d, sure, t = c.currentTime) { if (t < bit) { d = Math.min(d, derin); sure = Math.max(sure, bit - t); } derin = d; bit = t + sure; const p = kis.gain; p.cancelScheduledValues(t); p.setTargetAtTime(d, t, 0.035); p.setTargetAtTime(1, bit, 0.4); },
  };
}

const SEKME = new Set(['usek', 'ssek', 'dsek', 'ksek', 'osek', 'dal', 'kat', 'suz', 'ilSuz', 'sirala', 'hedef']);
const EMIR = new Set(['gonder', 'hepsiniGonder', 'cepheCek', 'dagit', 'takviye', 'takviyeTum', 'kur', 'uret', 'modernize', 'program', 'modelYukselt', 'doktrin', 'arastir', 'tesisKurUlusal', 'tesisKur', 'hamle', 'emir', 'yerli', 'stokDoldur', 'tedarikDuzelt', 'acilIkmal', 'silahAl', 'lisansAl', 'onar', 'birlestir', 'bol', 'cephe', 'yurda', 'topla', 'ordu', 'hepsi', 'cek', 'yaptirim']);
/** Düğmenin tınısı: sekme çeviren, emir veren, sıradan. */
export const dugmeTini = b => { const f = b?.dataset?.f; return !b ? 'dokun' : b.getAttribute('role') === 'tab' || SEKME.has(f) || (!f && b.dataset.t) ? 'sayfa' : EMIR.has(f) ? 'emir' : 'dokun'; };

const ITTIFAK_PUANI = 40;
/** Motor olayının sesi: { ad, o (cal seçenekleri), on (önem) } ya da null. Aynı anda gelen olaylardan önemi en büyük olan çalınır. */
export function olaySesi(o) {
  const n = o.puan ?? 0, y = (ad, on, tr = '', ek = {}) => ({ ad, on, o: { tr, ...ek } }), k = o.konu;
  if (k === 'ilan') return y('ilan', 100, 'ilan');
  if (n > 0) switch (k) {
    case 'duzen': case 'hedef': case 'imza': return y('zafer', 95, 'zafer');
    case 'ilhak': case 'uydu': return y('ilhak', 90, 'ilhak');
    case 'savas': return n >= 60 ? y('zafer', 88, 'zafer') : y('ilerleme', 60);
    case 'toprakAl': return y('ilhak', 80, 'ilhak');
    case 'kusatma': return y('kusatma', 78, 'kusatma');
    case 'anlasma': return n >= ITTIFAK_PUANI ? y('ittifak', 72, 'ittifak') : y('muhur', 62, 'muhur');
    case 'birlik': case 'garanti': return y('ittifak', 70, 'ittifak');
    case 'bm': return y('muhur', 64, 'muhur');
    case 'teknoloji': case 'model': case 'tekPaylas': case 'yukselt': return y('bulus', 58);
    case 'tesis': return y('tesis', 56, 'tesis');
    case 'caydir': case 'koalisyon': return y('kopus', 66, 'kopus');
    default: return y('puan', 40, '', { n });
  }
  if (n < 0) return k === 'anlasma' || k === 'birlik' ? y('bozuldu', 76, 'bozuldu') : k === 'savas' && n > -60 ? y('gerileme', 74) : y('kayip', 65, '', { n });
  switch (k) {
    case 'alarm': return y('alarm', 68, 'alarm'); case 'tesisBitti': return y('tesis', 50); case 'birlikHazir': return y('birlik', 44); case 'baris': return y('baris', 75);
    case 'kusatma': return o.tur === 'kotu' ? y('kusatma', 77, 'kusatma') : y('kusatma', 54); case 'kusatmaKoptu': return y('kopus', 55); case 'emir': return o.tur === 'iyi' ? y('ilerleme', 42) : o.tur === 'kotu' ? y('gerileme', 43) : null;
    default: return null;
  }
}
/** Bir adımda gelen olaylardan en önemlisini çalar; onu gölgelemeyen puan sesi yarım saniye arkadan gelir. */
export function olaylariCal(ses, L) {
  let en = null, puan = 0; for (const o of L) { if (o.puan > 0) puan += o.puan; const s = olaySesi(o); if (s && (!en || s.on > en.on)) en = s; }
  if (!en) return null; ses.cal(en.ad, en.ad === 'puan' ? { ...en.o, n: puan } : en.o); if (puan > 0 && en.ad !== 'puan' && en.on < 80 && !['kayip', 'bozuldu', 'gerileme'].includes(en.ad)) ses.cal('puan', { n: puan, v: 0.7, gec: 0.55 }); return en.ad;
}

/** Oyunun durumundan müziğin hâli ve gerilimi. savas: oyuncunun savaşları ({ a, kontrol }), uyari: sınırına yığılan ülke sayısı, gun: 0–30. */
export function muzikHali({ yasiyor = true, savas = [], ben = '', son = false, uyari = 0, gun = 0 } = {}) {
  if (!yasiyor) return ['', 0];
  if (savas.length) { const Y = savas.map(w => (w.a === ben ? 1 : -1) * w.kontrol), kotu = Math.min(...Y), en = Math.max(...Y.map(Math.abs)); return [son ? 'hesap' : 'savas', Math.min(1, 0.4 + 0.15 * (savas.length - 1) + 0.4 * Math.max(0, -kotu) / 100 + 0.2 * Math.min(1, en / 75))]; }
  if (uyari) return ['kriz', Math.min(1, 0.4 + 0.2 * uyari)];
  return son ? ['son', 0.3 + 0.6 * Math.max(0, Math.min(1, (gun - 22) / 8))] : ['sakin', 0.15 + 0.45 * Math.min(1, gun / 24)];
}

export function sesKur() {
  const ayar = { efekt: true, muzik: true, titre: true, dugme: true, efektSes: OLAGAN, muzikSes: OLAGAN };
  try { const a = JSON.parse(localStorage.getItem(ANAHTAR) ?? 'null'); for (const k in ayar) if (typeof a?.[k] === 'boolean' && typeof ayar[k] === 'boolean') ayar[k] = a[k]; else if (typeof ayar[k] === 'number' && a?.[k] >= 5 && a[k] <= 100) ayar[k] = a[k]; } catch {}
  const sakla = () => { try { localStorage.setItem(ANAHTAR, JSON.stringify(ayar)); } catch {} };
  const efDuzey = () => SES * ayar.efektSes / OLAGAN, mzDuzey = () => MUZIK * ayar.muzikSes / OLAGAN;
  let c = null, M = null, Z = null, durdu = false, hal = '', gerilim = 0.4, istek = ['', 0.4], halT = 0, deneme = 0, sayim = 0, saat = 0, sonSes = 0, uykuT = 0, isindi = false, sonDugme = null, bellek = 0;
  const son = {}, sakli = new Map(), calan = new Set();

  const kur = () => { if (c || durdu || document.hidden || !(ayar.efekt || ayar.muzik)) return; const S = window.AudioContext ?? window.webkitAudioContext; if (!S) return; try { c = new S({ latencyHint: 'interactive' }); M = masaKur(c); M.ef.gain.value = efDuzey(); M.mz.gain.value = ayar.muzik ? mzDuzey() : 0; M.ana.gain.value = 1; c.onstatechange = bak; } catch { c = null; } };
  const muzikVar = () => ayar.muzik && !!(hal || deneme > performance.now());
  /** Ses aygıtının çalışıp çalışmayacağına yalnız burada karar verilir: gizliyken ve uzun sessizlikte uyur. */
  const bak = () => {
    clearInterval(saat); saat = 0; if (!c) return; const dur = durdu || document.hidden;
    if (dur) { if (c.state === 'running') { const p = M.ana.gain, t = c.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(0, t, 0.012); clearTimeout(uykuT); uykuT = setTimeout(() => { if (durdu || document.hidden) c.suspend().catch(() => {}); }, 70); } return; }
    if (c.state !== 'running') return;
    { const p = M.ana.gain, t = c.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(1, t, 0.06); }
    isit(); const m = muzikVar(); if (!m) sonSes = Math.max(sonSes, performance.now() - (UYKU - 4) * 1000); // sönmekte olan müzik yarıda kesilmesin
    if (m && !Z) Z = muzikKur(c, M.mz, { enCok: DOKUNMATIK ? 38 : 44 }); Z?.hal(m ? hal || 'sakin' : '', gerilim);
    const tik = () => { if (Z) { if (istek[0] !== hal) halUygula(); if (deneme && deneme < performance.now()) { deneme = 0; sonSes = performance.now(); if (!hal) Z.hal(''); } Z.tik(); } if (!muzikVar() && !calan.size && performance.now() - sonSes > UYKU * 1000) { clearInterval(saat); saat = 0; c.suspend().catch(() => {}); } };
    saat = setInterval(tik, m ? 200 : 1000); tik();
  };
  const uyan = () => { kur(); if (c && !durdu && !document.hidden && c.state !== 'running' && (ayar.efekt || muzikVar())) { sonSes = performance.now(); c.resume().catch(() => {}); } };
  const hazir = () => c && !durdu && c.state === 'running';

  // ----- Pişmiş sesler -----
  const getir = (ad, k) => {
    const id = `${ad}:${k}`, v = sakli.get(id); if (v) { sakli.delete(id); sakli.set(id, v); return v; }
    const o = { b: null, soz: null }; o.soz = pisir(EFEKT[ad], k).then(b => { o.b = b; if (b) { bellek += b.length * b.numberOfChannels * 4; for (const [i, x] of sakli) { if (bellek <= BELLEK) break; const y = x.b ? x.b.length * x.b.numberOfChannels * 4 : 0; if (y > 130e3 && x !== o) { bellek -= y; // düğme sesleri küçüktür, atılmaz
      sakli.delete(i); } } } return b; }).catch(() => { sakli.delete(id); return null; });
    sakli.set(id, o); return o;
  };
  const isit = () => { if (isindi || !ayar.efekt) return; isindi = true; void (async () => { for (const [ad, k = 0] of ON_PISEN) { if (!hazir()) { isindi = false; return; } if (bellek > BELLEK * 0.75) return; await getir(ad, k).soz; await new Promise(r => setTimeout(r, 25)); } })(); };
  /** Yer kalmadıysa en önemsiz ve en eski ses kısa sönerek yerini bırakır; yeni gelen daha önemsizse o çalmaz. */
  const yerAc = on => { if (calan.size < EN_COK) return true; let en = null; for (const x of calan) if (!en || x.on < en.on) en = x; if (en.on > on) return false; sustur(en); return true; };
  const sustur = x => { calan.delete(x); const t = c.currentTime; x.g.gain.cancelScheduledValues(t); x.g.gain.setTargetAtTime(0, t, 0.008); try { x.s.stop(t + 0.05); } catch {} };
  const baslat = (T, b, { v, p, uzak, gec }) => {
    if (!hazir() || !yerAc(T.on)) return; const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime + 0.004 + gec; s.buffer = b; if (T.cesit) s.playbackRate.value = 0.94 + Math.random() * 0.12;
    g.gain.value = v; let u = s; if (uzak > 0.05) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 9000 * (1 - uzak) ** 1.6 + 420; f.Q.value = 0.5; u.connect(f); u = f; } u.connect(g);
    if (p && c.createStereoPanner) { const y = c.createStereoPanner(); y.pan.value = Math.max(-1, Math.min(1, p)); g.connect(y).connect(M.ef); } else g.connect(M.ef);
    const x = { s, g, on: T.on }; calan.add(x); s.onended = () => { calan.delete(x); s.disconnect(); g.disconnect(); }; s.start(t); sayim++; if (T.kis && v > 0.25) M.kis(1 - (1 - T.kis[0]) * Math.min(1, v), T.kis[1], t);
  };

  const titre = d => { if (ayar.titre && !durdu && !document.hidden) try { navigator.vibrate?.(TITRE[d] ?? d); } catch {} };
  const muzikDuzey = sure => { if (M) M.mz.gain.setTargetAtTime(ayar.muzik ? mzDuzey() : 0, c.currentTime, sure); };
  // Düğme olayları burada yalnız izlenir: hangi düğmeye basıldığı `dokun` sesinin rengini belirler
  addEventListener('pointerdown', e => { uyan(); const b = e.target?.closest?.('button'); if (b?.disabled) A.cal('engel', { v: 0.8 }); }, true); addEventListener('keydown', uyan, true); addEventListener('click', e => { uyan(); sonDugme = e.target?.closest?.('button') ?? null; }, true);
  document.addEventListener('visibilitychange', () => { bak(); if (!document.hidden) uyan(); });

  /** İstenen hâli uygular. Sakinleşme, gerilen müzik en az SEBAT kadar çalana dek bekler; susma beklemez. */
  const halUygula = () => {
    const s = performance.now(); let [h, g] = istek; if (h && hal && SIRA.indexOf(h) < SIRA.indexOf(hal) && s - halT < SEBAT) h = hal; if (h === hal && g === gerilim) return;
    const ilk = !hal !== !h; if (h !== hal) halT = s; hal = h; gerilim = g; if (ilk || !Z) bak(); else if (hazir() && muzikVar()) Z.hal(hal, gerilim);
  };

  const A = {
    /** Sesi çalar; tr verilirse titreşim de verir. */
    cal(ad, { v = 1, p = 0, yon = p, uzak, tr = '', gec = 0, ...o } = {}) {
      if (ad === 'dokun') { ad = dugmeTini(sonDugme); sonDugme = null; }
      ad = TAKMA[ad] ?? ad; const T = Object.hasOwn(EFEKT, ad) ? EFEKT[ad] : null, s = performance.now(); if (s - (son[ad] ?? -1e9) < (T?.ara ?? 120)) return; son[ad] = s;
      if (tr) titre(tr);
      if (!T || !ayar.efekt || !(v > 0.01) || (!ayar.dugme && T.on === 0) || durdu || document.hidden) return;
      sonSes = s; uyan(); if (!c) return; const uz = Math.max(0, Math.min(1, uzak ?? (T.cesit ? 1 - Math.min(1, v) : 0)));
      if (ad === 'patlama' && uz > 0.55) return A.cal('patlamaUzak', { v: Math.min(1, v * 1.4), p: yon, uzak: 0, gec });
      const k = T.sec ? T.sec(o) : T.cesit ? Math.random() * T.cesit | 0 : 0, h = getir(ad, k), ek = { v: Math.min(1.4, v), p: +yon || 0, uzak: uz, gec };
      // Henüz pişmediyse ya da aygıt uyanıyorsa biraz beklenir; çok geciken ses hiç çalınmaz
      if (h.b && c.state === 'running') return baslat(T, h.b, ek); void (async () => { const b = await h.soz; for (let i = 0; i < 12 && c.state !== 'running'; i++) await new Promise(r => setTimeout(r, 25)); if (b && performance.now() - s < [350, 350, 900, 2500, 4000][T.on]) baslat(T, b, ek); })();
    },
    /** Müziğin hâli ve gerilimi. Aynı değerler yinelenirse iş yapılmaz. */
    muzik(h, g) { if (g !== undefined) g = Math.round(Math.max(0, Math.min(1, +g || 0)) * 20) / 20; else g = gerilim; if (!SIRA.includes(h)) h = ''; if (h === istek[0] && g === istek[1]) return; istek = [h, g]; halUygula(); },
    duraklat(d) { durdu = !!d; if (durdu) try { navigator.vibrate?.(0); } catch {} bak(); if (!durdu) uyan(); },
    ayar: () => ({ ...ayar }),
    ayarla(k, v) { if (typeof ayar[k] !== 'boolean') return; ayar[k] = !!v; sakla(); uyan(); if (k === 'muzik') { muzikDuzey(0.25); bak(); } if (k === 'titre' && v) titre(40); if (k === 'efekt' && v) { isit(); delete son.haber; A.cal('haber'); } },
    /** Düzey 0–100; 0 kapatır, sonraki açılış son düzeyden çalar. */
    seviye(k, n) { const v = Math.max(0, Math.min(100, Math.round(n))), once = ayar[k]; ayar[k] = v > 0; if (v) ayar[`${k}Ses`] = v; sakla(); uyan(); if (k === 'muzik') { muzikDuzey(0.08); if (once !== ayar.muzik) bak(); } else if (M) M.ef.gain.setTargetAtTime(efDuzey(), c.currentTime, 0.03); },
    /** Ayar penceresindeki önizleme: müzik çalmıyorsa birkaç saniye duyurur. */
    dene(k) { if (k !== 'muzik') { delete son.puan; return A.cal('puan', { n: 40 }); } if (!ayar.muzik || hal) return; deneme = performance.now() + 9000; uyan(); bak(); },
    durum: () => ({ hal, gerilim, sayim, ctx: c?.state ?? 'yok', calan: calan.size, saat: !!saat, bellek, pisen: sakli.size, muzik: Z?.durum() ?? null }),
  };
  return A;
}
