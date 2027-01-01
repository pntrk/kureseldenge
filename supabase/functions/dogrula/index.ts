// Dünyayı kısa parçalarla yürütüp doğrular. Yalnız veritabanının zamanlayıcısı çağırır: anahtar kasadadır, burada yazmaz.
// Motor, depodaki derlenmiş dosyanın belirli bir kaydından alınır; depo değişse de süren sezonun kuralı değişmez.
import { isle, SURUM } from 'https://cdn.jsdelivr.net/gh/pntrk/kureseldenge@2a9527d62ea81868d033ca137276e1aeb73cd25e/sunucu/dogrula-11.mjs';
const K = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, U = Deno.env.get('SUPABASE_URL')!;
const rpc = async (ad: string, p: unknown) => { const r = await fetch(`${U}/rest/v1/rpc/${ad}`, { method: 'POST', headers: { apikey: K, Authorization: `Bearer ${K}`, 'Content-Type': 'application/json' }, body: JSON.stringify(p) }); if (!r.ok) throw new Error(`${ad} ${r.status}`); return r.status === 204 ? null : await r.json(); };
Deno.serve(async (q) => {
  const p_anahtar = q.headers.get('x-anahtar') ?? '';
  if (!/^[0-9a-f]{64}$/.test(p_anahtar)) return new Response('yok', { status: 401 });
  try {
    const is = await rpc('cv_is_al', { p_anahtar, p_surum: SURUM });
    if (!is) return Response.json({ is: 0 });
    const s = await isle(is); await rpc('cv_is_yaz', { p_anahtar, ...s });
    return Response.json({ dunya: s.p_dunya, adim: s.p_adim });
  } catch (e) { console.error(String(e)); return new Response('hata', { status: 500 }); }
});
