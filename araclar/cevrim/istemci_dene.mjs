// Ekransız gerçek istemci: katılır, oynar, gün özetlerini yazar. node istemci_dene.mjs <ülke> <süre sn> <ad> [kopuk]  (yerel.mjs çalışırken)
const depo = new Map(); globalThis.localStorage = { getItem: (k) => depo.get(k) ?? null, setItem: (k, v) => depo.set(k, String(v)), removeItem: (k) => depo.delete(k) };
globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} }; globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
const { baglan, cagir } = await import('./istemci/istemci.mjs'), [, , U, SURE, AD, KOP] = process.argv, uyu = (ms) => new Promise((r) => setTimeout(r, ms));
await cagir('cv_ben', { p_ad: AD }, true); const { dunya } = await cagir('cv_katil', { p_ulke: U, p_surum: 2 }); let duz = 0, ozet = {}, enUzun = 0;
let c = await baglan(await cagir('cv_dunya', { p_dunya: dunya }), U, { degisti: (x) => { if (x === 'duzeltme') duz++; }, durum() {}, bitti: (x) => console.log(U, 'BİTTİ', x) }); await c.esitle();
const t0 = Date.now(), asil = globalThis.fetch; let i = 0;
while (Date.now() - t0 < +SURE * 1000) {
  const g = c.oyun, K = Object.keys(g.s.countries).filter((x) => x !== U), h = K[(i * 7 + U.charCodeAt(0)) % K.length], a = performance.now();
  g.anlas(h, 'trade'); g.uret('armor', 10 + i); if (i % 5 === 2) g.elci(h); if (i === 6) g.savasAc(g.s.neighbors[U].find((x) => g.s.countries[x])); for (const w of g.savaslar().filter((w) => w.benim)) g.emirVer(w.a === U ? w.d ?? w.b : w.a, ['breach', 'hold', 'flank'][i % 3]); if (g.sezonPencere()) g.sezonSec(0); if (g.karar()) g.kararVer(0);
  enUzun = Math.max(enUzun, performance.now() - a); if (KOP && i === 12) { globalThis.fetch = () => Promise.reject(new Error('kopuk')); } if (KOP && i === 20) globalThis.fetch = asil;
  if (KOP && i === 28) { c.kapat(); c = await baglan(await cagir('cv_dunya', { p_dunya: dunya }), U, { degisti() {}, durum() {}, bitti() {} }); await c.esitle(); } // yeni telefon: kayıt yok, dünya baştan ya da sunucudan
  Object.assign(ozet, c.izler()); i++; await uyu(1000);
}
Object.assign(ozet, c.izler()); console.log(U, 'adım', c.adim, 'düzeltme', duz, 'özet', JSON.stringify(ozet), 'hamle anı en uzun', enUzun.toFixed(0), 'ms'); process.exit(0);
