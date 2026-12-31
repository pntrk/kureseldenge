/** Sunucuyla konuşan ince katman: misafir girişi, oturum yenileme ve işlev çağrıları. Dış kitaplık kullanmaz. */
const URL_ = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_CEVRIM_URL ?? 'https://coiqckygtlgypxqhxvfa.supabase.co', ANAHTAR = 'sb_publishable_GxTbz-wm9UCzamyq00GPTQ_5C-PofK2'; // herkese açık anahtar: yetki vermez, yalnız projeyi tanıtır
export const SUNUCU = { url: URL_, anahtar: ANAHTAR };
const YER = 'kd_cevrim_oturum';
interface Oturum { access_token: string; refresh_token: string; bitis: number }
/** `kod`: 'ag' bağlantı yok; 'oturum' giriş düştü; ötekiler sunucunun yanıtı (ad, ad_dolu, ulke_dolu, zaten, dolu, yok…). */
export class BagHata extends Error { constructor(public kod: string) { super(kod); } }

let oturum: Oturum | null = null, suren: Promise<Oturum> | null = null;
const oku = (): Oturum | null => { if (oturum) return oturum; try { oturum = JSON.parse(localStorage.getItem(YER) ?? 'null') as Oturum | null; } catch { oturum = null; } return oturum; };
export const oturumVar = (): boolean => !!oku();
export const oturumSil = () => { oturum = null; try { localStorage.removeItem(YER); } catch { /* depo kapalı */ } };

async function iste(yol: string, govde: unknown, jeton?: string): Promise<{ kod: number; j: any }> {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
  try {
    const r = await fetch(URL_ + yol, { method: 'POST', signal: c.signal, headers: { apikey: ANAHTAR, 'Content-Type': 'application/json', ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) }, body: JSON.stringify(govde ?? {}) });
    const m = await r.text();
    return { kod: r.status, j: m ? JSON.parse(m) : null };
  } catch { throw new BagHata('ag'); } finally { clearTimeout(t); }
}
const yaz = (j: any): Oturum => { oturum = { access_token: j.access_token, refresh_token: j.refresh_token, bitis: Date.now() + (j.expires_in ?? 3600) * 1000 }; try { localStorage.setItem(YER, JSON.stringify(oturum)); } catch { /* bu açılış için yeter */ } return oturum; };
async function jeton(yeni: boolean): Promise<string> {
  const o = oku();
  if (o && o.bitis - Date.now() > 60_000) return o.access_token;
  suren ??= (async () => {
    if (o) {
      const r = await iste('/auth/v1/token?grant_type=refresh_token', { refresh_token: o.refresh_token });
      if (r.kod < 300) return yaz(r.j);
      if (r.kod >= 500 || r.kod === 429) throw new BagHata('ag');
      oturumSil();
    }
    if (!yeni) throw new BagHata('oturum');
    const r = await iste('/auth/v1/signup', { data: {} });
    if (r.kod >= 300) throw new BagHata(r.kod === 429 ? 'cok' : 'ag');
    return yaz(r.j);
  })().finally(() => { suren = null; });
  return (await suren).access_token;
}
/** Oturum gerektirmeyen okuma: lobi, hesabı olmayana da görünür. */
export async function cagirAcik<T>(ad: string, p: Record<string, unknown> = {}): Promise<T> {
  if (oku()) return cagir<T>(ad, p).catch((e: unknown) => { if (e instanceof BagHata && e.kod === 'oturum') return cagirAcik<T>(ad, p); throw e; });
  const r = await iste(`/rest/v1/rpc/${ad}`, p); if (r.kod < 300) return r.j as T; throw new BagHata('ag');
}
/** Sunucu işlevini çağırır. `yeni`: oturum yoksa misafir hesabı açılabilir (yalnız oyuncu adını yazıp onayladığında). */
export async function cagir<T>(ad: string, p: Record<string, unknown> = {}, yeni = false): Promise<T> {
  const r = await iste(`/rest/v1/rpc/${ad}`, p, await jeton(yeni));
  if (r.kod < 300) return r.j as T;
  if (r.kod === 401) { if (oturum) oturum.bitis = 0; throw new BagHata('oturum'); }
  throw new BagHata(r.kod >= 500 || r.kod === 429 ? 'ag' : String(r.j?.message ?? 'ag'));
}
