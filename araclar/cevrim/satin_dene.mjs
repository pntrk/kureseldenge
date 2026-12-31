// Satın alma işlevini sahte bir Google ve sahte bir veritabanıyla dener; dışarıya hiçbir istek çıkmaz. node araclar/cevrim/satin_dene.mjs
import { generateKeyPairSync, createHash, createVerify } from 'node:crypto';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }), ORT = { SUPABASE_URL: 'http://sb', SUPABASE_SERVICE_ROLE_KEY: 'servis', SUPABASE_ANON_KEY: 'acik' };
let isleyici, ok = 0, hata = 0; const T = (a, x) => { if (x) ok++; else { hata++; console.log('YANLIŞ', a); } };
globalThis.Deno = { env: { get: (a) => ORT[a] }, serve: (f) => { isleyici = f; } }; console.error = () => {};
const U = 'kisi-1', oz = createHash('sha256').update(U).digest('hex'), M = { iyi: { purchaseState: 0, consumptionState: 0, obfuscatedExternalAccountId: oz, orderId: 'GPA.1' }, bekleyen: { purchaseState: 2, obfuscatedExternalAccountId: oz }, iptal: { purchaseState: 1, obfuscatedExternalAccountId: oz }, baska: { purchaseState: 0, obfuscatedExternalAccountId: 'x' }, kimliksiz: { purchaseState: 0 } };
const yazilan = [], tuketilen = []; let imza = false, tuketOk = true; const J = (k, j) => new Response(JSON.stringify(j), { status: k });
globalThis.fetch = async (u, o = {}) => {
  if (u.startsWith('https://oauth2.googleapis.com/token')) { const [a, b, c] = new URLSearchParams(o.body).get('assertion').split('.'); imza = createVerify('RSA-SHA256').update(a + '.' + b).verify(publicKey, c, 'base64url'); return J(200, { access_token: 'g', expires_in: 3600 }); }
  if (u === 'http://sb/auth/v1/user') return o.headers.Authorization === 'Bearer kullanici' ? J(200, { id: U }) : J(401, {});
  if (u.startsWith('http://sb/rest/v1/rpc/')) { const ad = u.split('/').pop(), p = JSON.parse(o.body); if (ad === 'cv_anahtar') return J(200, p.p_anahtar === 'gizli'); if (ad === 'cv_iade_yaz') return J(200, p.p_belirtecler.length); if (p.p_sku === 'jeton_9') return J(400, { message: 'urun' }); yazilan.push(p); return J(200, { jeton: 500 }); }
  if (o.headers.Authorization !== 'Bearer g' || !u.startsWith('https://androidpublisher.googleapis.com/androidpublisher/v3/applications/kuresel.denge/')) return J(401, {});
  if (u.includes('/voidedpurchases')) return u.includes('token=') ? J(200, { voidedPurchases: [{ purchaseToken: 'b' }] }) : J(200, { voidedPurchases: [{ purchaseToken: 'a' }], tokenPagination: { nextPageToken: 's2' } });
  if (u.endsWith(':consume')) { tuketilen.push(u); return tuketOk ? new Response('', { status: 200 }) : J(500, {}); }
  const b = u.split('/').pop().replace(/-+$/, ''); return M[b] ? J(200, M[b]) : J(404, {});
};
await import('../../supabase/functions/satinal/index.ts');
const cagir = async (g, h = { authorization: 'Bearer kullanici' }) => { const r = await isleyici(new Request('http://f/', { method: 'POST', headers: h, body: JSON.stringify(g) })); return [r.status, await r.json()]; }, al = (b, sku = 'jeton_500') => cagir({ sku, belirtec: b.padEnd(12, '-') });
let r = await al('iyi'); T('anahtar yokken kapalı', r[0] === 503 && !yazilan.length); ORT.GOOGLE_PLAY_ANAHTAR = JSON.stringify({ client_email: 'a@b', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
r = await al('iyi'); T('geçerli makbuz', r[0] === 200 && r[1].kasa.jeton === 500 && r[1].tuketildi && yazilan.length === 1 && yazilan[0].p_oyuncu === U && tuketilen.length === 1); T('Google imzası', imza);
r = await al('bekleyen'); T('bekleyen ödeme jeton vermez', r[0] === 202 && yazilan.length === 1); r = await al('iptal'); T('iptal', r[1].hata === 'makbuz'); r = await al('baska'); T('başka hesap', r[1].hata === 'baskasi'); r = await al('kimliksiz'); T('kimliksiz makbuz', r[1].hata === 'baskasi'); r = await al('uydurma'); T('uydurma makbuz', r[1].hata === 'makbuz' && yazilan.length === 1);
r = await cagir({ sku: 'jeton_500', belirtec: 'iyi---------' }, {}); T('girişsiz', r[0] === 401); r = await cagir({ sku: '../x', belirtec: 'iyi---------' }); T('kötü ürün adı', r[0] === 400); r = await cagir({ sku: 'jeton_500', belirtec: 'a/../../b/c/d' }); T('kötü belirteç', r[0] === 400);
tuketOk = false; r = await al('iyi'); T('tüketilemezse jeton yine yazılır, sonra denenir', r[0] === 200 && !r[1].tuketildi); T('ürün sunucuda yoksa', (await al('iyi', 'jeton_9'))[1].hata === 'urun');
r = await cagir({}, { 'x-anahtar': 'yanlis' }); T('iade yanlış anahtar', r[0] === 401); r = await cagir({}, { 'x-anahtar': 'gizli' }); T('iadeler bütün sayfalar', r[1].iade === 2);
console.log(ok, 'doğru', hata, 'hata'); process.exit(hata ? 1 : 0);
