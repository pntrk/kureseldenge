-- Bildirim yalnız doğrulanmış sonuçtan okunur: defterdeki hamle, kural izin vermediği için boşa düşmüş olabilir.
create or replace function public.cv_haber(p_kod uuid, p_adim int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me cv.koltuk; d cv.dunya; k int;
begin
  select * into me from cv.koltuk where kod = p_kod and ayrildi is null;
  if me.ulke is null then return null; end if;
  select * into d from cv.dunya where id = me.dunya; k := cv.kesin(d);
  return jsonb_build_object('durum', d.durum, 'adim', k, 'basla', extract(epoch from d.baslangic)::bigint, 'yer', me.yer, 'puan', me.puan, 'haber', me.haber);
end $$;
