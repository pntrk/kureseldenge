/** Sunucuyla konuşan ince katman: e-posta ve şifreyle giriş, oturum yenileme ve işlev çağrıları. Dış kitaplık kullanmaz. */
const URL_ = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_CEVRIM_URL ?? 'https://coiqckygtlgypxqhxvfa.supabase.co', ANAHTAR = 'sb_publishable_GxTbz-wm9UCzamyq00GPTQ_5C-PofK2'; // herkese açık anahtar: yetki vermez, yalnız projeyi tanıtır
export const SUNUCU = { url: URL_, anahtar: ANAHTAR };
const YER = 'kd_cevrim_oturum';
interface Oturum { access_token: string; refresh_token: string; bitis: number; eposta?: string | null }
/** `kod`: 'ag' bağlantı yok; 'oturum' giriş düştü; ötekiler sunucunun yanıtı (ad, ad_dolu, ulke_dolu, zaten, dolu, yok…). */
export class BagHata extends Error { constructor(public kod: string) { super(kod); } }

let oturum: Oturum | null = null, suren: Promise<Oturum> | null = null;
const oku = (): Oturum | null => { if (oturum) return oturum; try { oturum = JSON.parse(localStorage.getItem(YER) ?? 'null') as Oturum | null; } catch { oturum = null; } return oturum; };
export const oturumVar = (): boolean => !!oku();
export const oturumSil = () => { oturum = null; try { localStorage.removeItem(YER); } catch { /* depo kapalı */ } };

async function iste(yol: string, govde: unknown, jeton?: string, yontem = 'POST'): Promise<{ kod: number; j: any }> {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
  try {
    const r = await fetch(URL_ + yol, { method: yontem, signal: c.signal, headers: { apikey: ANAHTAR, 'Content-Type': 'application/json', ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) }, body: JSON.stringify(govde ?? {}) });
    const m = await r.text();
    return { kod: r.status, j: m ? JSON.parse(m) : null };
  } catch { throw new BagHata('ag'); } finally { clearTimeout(t); }
}
const yaz = (j: any): Oturum => { oturum = { access_token: j.access_token, refresh_token: j.refresh_token, bitis: Date.now() + (j.expires_in ?? 3600) * 1000, eposta: j.user ? j.user.email || null : (oku()?.eposta ?? null) }; try { localStorage.setItem(YER, JSON.stringify(oturum)); } catch { /* bu açılış için yeter */ } return oturum; };
async function jeton(): Promise<string> {
  const o = oku();
  if (o && o.bitis - Date.now() > 60_000) return o.access_token;
  suren ??= (async () => {
    if (o) {
      const r = await iste('/auth/v1/token?grant_type=refresh_token', { refresh_token: o.refresh_token });
      if (r.kod < 300) return yaz(r.j);
      if (r.kod >= 500 || r.kod === 429) throw new BagHata('ag');
      oturumSil();
    }
    throw new BagHata('oturum');
  })().finally(() => { suren = null; });
  return (await suren).access_token;
}
/** Oturum gerektirmeyen okuma: lobi, hesabı olmayana da görünür. */
export async function cagirAcik<T>(ad: string, p: Record<string, unknown> = {}): Promise<T> {
  if (oku()) return cagir<T>(ad, p).catch((e: unknown) => { if (e instanceof BagHata && e.kod === 'oturum') return cagirAcik<T>(ad, p); throw e; });
  const r = await iste(`/rest/v1/rpc/${ad}`, p); if (r.kod < 300) return r.j as T; throw new BagHata('ag');
}
/** Sunucu işlevini çağırır. Giriş yapılmamışsa 'oturum' hatası verir. */
export async function cagir<T>(ad: string, p: Record<string, unknown> = {}): Promise<T> {
  const r = await iste(`/rest/v1/rpc/${ad}`, p, await jeton());
  if (r.kod < 300) return r.j as T;
  if (r.kod === 401) { if (oturum) oturum.bitis = 0; throw new BagHata('oturum'); }
  throw new BagHata(r.kod >= 500 || r.kod === 429 ? 'ag' : String(r.j?.message ?? 'ag'));
}

/** Oyuncunun kimliği ve özeti: satın alma ekranına özet yazılır, sunucu makbuzda aynısını arar. */
export async function hesapOzeti(): Promise<string> {
  const u = (JSON.parse(atob((await jeton()).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { sub: string }).sub;
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(u)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** Makbuzu sunucuya yollar. `kod`: 'bekliyor' ödeme sürüyor, 'baskasi' başka hesabın makbuzu, 'makbuz' geçersiz, 'kapali' satış kapalı. */
export async function makbuzYolla<T>(sku: string, belirtec: string): Promise<T> {
  const r = await iste('/functions/v1/satinal', { sku, belirtec }, await jeton());
  if (r.kod === 200) return r.j as T; throw new BagHata(String(r.j?.hata ?? 'ag'));
}

// ---------- Hesap ----------
/** Açık oturumun e-postası. Boşsa eski bir misafir hesabıdır: e-posta eklenince aynı hesap olarak sürer. */
export const eposta = (): string | null => oku()?.eposta ?? null;
export const misafirMi = (): boolean => oturumVar() && !eposta();
/** `kod`: hesap, e-postaya gelen kod girilince açılır. `tur` doğrulamada geri verilir. */
export type GirisSonuc = { tamam: true } | { tamam: false; tur: 'signup' | 'email_change' };
const AUTH: Record<string, string> = { invalid_credentials: 'giris_yanlis', email_not_confirmed: 'onaysiz', user_already_exists: 'eposta_var', email_exists: 'eposta_var', weak_password: 'sifre_zayif', email_address_invalid: 'eposta_kotu', email_address_not_authorized: 'posta_yok', over_email_send_rate_limit: 'posta_cok', over_request_rate_limit: 'cok', otp_expired: 'kod_yanlis', same_password: 'sifre_ayni', signup_disabled: 'kayit_kapali', email_provider_disabled: 'kayit_kapali' };
async function kimlik(yol: string, govde: unknown, jt?: string, yontem?: string): Promise<any> {
  const r = await iste('/auth/v1' + yol, govde, jt, yontem); if (r.kod < 300) return r.j;
  throw new BagHata(AUTH[String(r.j?.error_code)] ?? (r.kod === 429 ? 'cok' : /confirmation email|recovery email|email change email/i.test(String(r.j?.msg)) ? 'posta_yok' : r.kod === 422 || r.kod === 400 ? 'giris_kotu' : 'ag'));
}
const duz = (e: string) => e.trim().toLowerCase();
const tazele = async () => { const o = oku(); if (o) yaz(await kimlik('/token?grant_type=refresh_token', { refresh_token: o.refresh_token })); };
/** Hesap açar. Bu telefonda misafir hesabı varsa yenisi açılmaz, ona e-posta ve şifre eklenir: ülke ve puan yerinde kalır. */
export async function kaydol(e: string, sifre: string): Promise<GirisSonuc> {
  if (misafirMi()) {
    const u = await kimlik('/user', { email: duz(e) }, await jeton(), 'PUT');
    if (duz(u?.email ?? '') !== duz(e)) return { tamam: false, tur: 'email_change' };
    await sifreYaz(sifre); return { tamam: true };
  }
  const j = await kimlik('/signup', { email: duz(e), password: sifre });
  if (j?.access_token) { yaz(j); return { tamam: true }; }
  if (Array.isArray((j?.user ?? j)?.identities) && !(j?.user ?? j).identities.length) throw new BagHata('eposta_var'); // kayıtlı adres: sunucu bunu boş kimlikle söyler
  return { tamam: false, tur: 'signup' };
}
export async function gir(e: string, sifre: string): Promise<void> { yaz(await kimlik('/token?grant_type=password', { email: duz(e), password: sifre })); }
export async function kodYolla(e: string, tur: 'signup' | 'email_change' | 'recovery'): Promise<void> { if (tur === 'recovery') await kimlik('/recover', { email: duz(e) }); else await kimlik('/resend', { type: tur, email: duz(e) }, oku() ? await jeton() : undefined); }
/** E-postadaki kodu doğrular ve oturumu açar. */
export async function kodGir(e: string, kod: string, tur: 'signup' | 'email_change' | 'recovery'): Promise<void> {
  const j = await kimlik('/verify', { type: tur, email: duz(e), token: kod.replace(/\D/g, '') });
  if (!j?.access_token) throw new BagHata('kod_yanlis');
  yaz(j);
}
export async function sifreYaz(sifre: string): Promise<void> {
  try { await kimlik('/user', { password: sifre }, await jeton(), 'PUT'); } catch (x) { if (!(x instanceof BagHata) || x.kod !== 'sifre_ayni') throw x; }
  await tazele();
}
/** Yalnız bu telefondaki oturumu kapatır. */
export async function cik(): Promise<void> { const o = oku(); if (o) await kimlik('/logout?scope=local', {}, await jeton()).catch(() => null); oturumSil(); }
