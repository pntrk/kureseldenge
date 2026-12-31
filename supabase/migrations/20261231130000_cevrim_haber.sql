-- Telefon bildirimi için küçük haber: koltuğun rastgele kodunu bilen yalnız o koltuğun özetini okur, hiçbir şeyi değiştiremez.
alter table cv.koltuk add column kod uuid not null default gen_random_uuid() unique, add column haber jsonb;
create function public.cv_haber(p_kod uuid, p_adim int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me cv.koltuk; d cv.dunya; k int;
begin
  select * into me from cv.koltuk where kod = p_kod and ayrildi is null;
  if me.ulke is null then return null; end if;
  select * into d from cv.dunya where id = me.dunya; k := cv.kesin(d);
  return jsonb_build_object('durum', d.durum, 'adim', k, 'basla', extract(epoch from d.baslangic)::bigint, 'yer', me.yer, 'puan', me.puan, 'haber', me.haber,
    'hamle', (select coalesce(jsonb_agg(jsonb_build_array(x.sira, x.ulke, x.ad)), '[]') from (select sira, ulke, ad from cv.hamle where dunya = d.id and adim >= p_adim and acik <= k and ulke <> me.ulke and args->>0 = me.ulke and ad in ('savasAc', 'anlas', 'davet', 'barisIste', 'baris') order by sira desc limit 12) x));
end $$;
revoke execute on function public.cv_haber(uuid, int) from public;
grant execute on function public.cv_haber(uuid, int) to anon, authenticated;
-- Kodu yalnız sahibi alır
create function public.cv_haber_kodu(p_dunya bigint) returns uuid language sql security definer set search_path = '' as
$$ select kod from cv.koltuk where dunya = p_dunya and oyuncu = auth.uid() and ayrildi is null $$;
revoke execute on function public.cv_haber_kodu(bigint) from public, anon;
grant execute on function public.cv_haber_kodu(bigint) to authenticated;
drop function public.cv_is_yaz(text, bigint, int, text, jsonb, text);
create function public.cv_is_yaz(p_anahtar text, p_dunya bigint, p_adim int, p_veri text, p_puan jsonb, p_ozet text, p_haber jsonb default '{}') returns void language plpgsql security definer set search_path = '' as $$
begin
  if not cv.anahtar_dogru(p_anahtar) then raise exception 'anahtar'; end if;
  insert into cv.kayit values (p_dunya, p_adim, p_veri) on conflict (dunya) do update set adim = excluded.adim, veri = excluded.veri where cv.kayit.adim < excluded.adim;
  if not found then return; end if;
  update cv.dunya set hata = 0, dogru_adim = case when p_adim % 24 = 0 then p_adim else dogru_adim end, dogru_ozet = case when p_adim % 24 = 0 then p_ozet else dogru_ozet end where id = p_dunya;
  update cv.koltuk k set puan = (x->>'puan')::int, guc = (x->>'guc')::int, yer = (x->>'sira')::int, haber = p_haber->k.ulke from jsonb_array_elements(p_puan) x where k.dunya = p_dunya and k.ulke = x->>'ulke';
end $$;
revoke execute on function public.cv_is_yaz(text, bigint, int, text, jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.cv_is_yaz(text, bigint, int, text, jsonb, text, jsonb) to service_role;
