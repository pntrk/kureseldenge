// Satın almayı Google'a doğrulatır, jetonu bir kez yazar, ürünü tüketir. Google anahtarı yalnız sunucunun gizli ayarlarındadır
// (GOOGLE_PLAY_ANAHTAR: hizmet hesabının JSON dosyası). Anahtar yoksa hiçbir şey satılmaz.
// Oyuncudan: { sku, belirtec } ve oturum. Veritabanının zamanlayıcısından: x-anahtar ile, iadeleri işlemek için.
const E = (a: string) => Deno.env.get(a) ?? '', PAKET = 'kuresel.denge', G = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/' + PAKET;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST' };
const yanit = (kod: number, j: unknown) => new Response(JSON.stringify(j), { status: kod, headers: { ...CORS, 'Content-Type': 'application/json' } });
const b64 = (x: ArrayBuffer | string) => btoa(typeof x === 'string' ? x : String.fromCharCode(...new Uint8Array(x))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
const rpc = async (ad: string, p: unknown) => { const K = E('SUPABASE_SERVICE_ROLE_KEY'), r = await fetch(`${E('SUPABASE_URL')}/rest/v1/rpc/${ad}`, { method: 'POST', headers: { apikey: K, Authorization: `Bearer ${K}`, 'Content-Type': 'application/json' }, body: JSON.stringify(p) }), j = await r.json().catch(() => null); if (!r.ok) throw new Error(j?.message ?? ad + r.status); return j; };

let jt = { t: '', bitis: 0 };
async function googleJeton(): Promise<string> {
  if (jt.bitis > Date.now() + 60_000) return jt.t;
  const h = JSON.parse(E('GOOGLE_PLAY_ANAHTAR')), sn = Math.floor(Date.now() / 1000), der = Uint8Array.from(atob(h.private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const k = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const m = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64(JSON.stringify({ iss: h.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: sn, exp: sn + 3600 }));
  const s = b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k, new TextEncoder().encode(m)));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${m}.${s}` });
  if (!r.ok) throw new Error('google jeton ' + r.status); const j = await r.json(); jt = { t: j.access_token, bitis: Date.now() + j.expires_in * 1000 }; return jt.t;
}
const google = async (yol: string, yontem = 'GET') => fetch(G + yol, { method: yontem, headers: { Authorization: `Bearer ${await googleJeton()}` } });
/** Oyuncu kimliğinin özeti: satın alma ekranına bu yazılır, makbuzdaki ile karşılaştırılır. */
const ozet = async (x: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function iadeler(anahtar: string) {
  if (await rpc('cv_anahtar', { p_anahtar: anahtar }) !== true) return yanit(401, { hata: 'yok' });
  let n = 0, sayfa = '';
  for (let i = 0; i < 10; i++) {
    const r = await google(`/purchases/voidedpurchases?maxResults=1000${sayfa ? '&token=' + encodeURIComponent(sayfa) : ''}`); if (!r.ok) throw new Error('google iade ' + r.status);
    const j = await r.json(), L = (j.voidedPurchases ?? []).map((x: { purchaseToken: string }) => x.purchaseToken); if (L.length) n += await rpc('cv_iade_yaz', { p_belirtecler: L });
    sayfa = j.tokenPagination?.nextPageToken ?? ''; if (!sayfa) break;
  }
  return yanit(200, { iade: n });
}
Deno.serve(async (q: Request) => {
  if (q.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    if (q.method !== 'POST') return yanit(405, { hata: 'yok' });
    if (!E('GOOGLE_PLAY_ANAHTAR')) return yanit(503, { hata: 'kapali' });
    const a = q.headers.get('x-anahtar'); if (a) return await iadeler(a);
    const o = await fetch(`${E('SUPABASE_URL')}/auth/v1/user`, { headers: { apikey: E('SUPABASE_ANON_KEY'), Authorization: q.headers.get('authorization') ?? '' } }); if (!o.ok) return yanit(401, { hata: 'oturum' });
    const u = (await o.json()).id as string, { sku, belirtec } = await q.json().catch(() => ({}));
    if (typeof sku !== 'string' || !/^[a-z0-9_]{3,40}$/.test(sku) || typeof belirtec !== 'string' || !/^[\w.-]{10,1000}$/.test(belirtec)) return yanit(400, { hata: 'urun' });
    const yol = `/purchases/products/${sku}/tokens/${encodeURIComponent(belirtec)}`, r = await google(yol);
    if (r.status === 400 || r.status === 404 || r.status === 410) return yanit(400, { hata: 'makbuz' }); if (!r.ok) throw new Error('google ' + r.status);
    const m = await r.json();
    if (m.purchaseState === 2) return yanit(202, { hata: 'bekliyor' }); if (m.purchaseState !== 0) return yanit(400, { hata: 'makbuz' });
    if (m.obfuscatedExternalAccountId !== await ozet(u)) return yanit(403, { hata: 'baskasi' });
    const kasa = await rpc('cv_satin_yaz', { p_oyuncu: u, p_sku: sku, p_belirtec: belirtec, p_siparis: m.orderId ?? null });
    // Tüketilmezse Google üç gün içinde parayı geri verir; başarısız olursa uygulama bir sonraki açılışta yeniden yollar, jeton iki kez yazılmaz
    let tuketildi = m.consumptionState === 1; if (!tuketildi) { const t = await google(yol + ':consume', 'POST'); tuketildi = t.ok; if (!t.ok) console.error('tüketilemedi', t.status); }
    return yanit(200, { kasa, tuketildi });
  } catch (e) { const m = String((e as Error).message ?? e); console.error(m); return ['baskasi', 'urun', 'ad'].includes(m) ? yanit(403, { hata: m }) : yanit(500, { hata: 'ag' }); }
});
