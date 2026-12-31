-- Doğrulama parçası süreye göre kesilebilir: kayıt herhangi bir saatte durabilir, gün sınırı atlanmaz.
create or replace function cv.sirada(p_surum int default null) returns bigint language sql volatile set search_path = '' as $$
  select id from (select d.id, coalesce(y.adim, 0) a, cv.kesin(d) k from cv.dunya d left join cv.kayit y on y.dunya = d.id where d.durum = 'suruyor' and (p_surum is null or d.surum = p_surum) and d.hata < 5) q
  where k - a >= 6 or k / 24 > a / 24 order by a - k, id limit 1 $$;
create or replace function public.cv_is_al(p_anahtar text, p_surum int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare i bigint; d cv.dunya; y cv.kayit; b int; h int;
begin
  if not cv.anahtar_dogru(p_anahtar) then raise exception 'anahtar'; end if;
  i := cv.sirada(p_surum); if i is null then return null; end if;
  update cv.dunya set hata = hata + 1 where id = i returning * into d;
  select * into y from cv.kayit where dunya = i; b := coalesce(y.adim, 0); h := least(b + 6, (b / 24 + 1) * 24, cv.kesin(d));
  return jsonb_build_object('dunya', i, 'tohum', d.tohum, 'ilk', d.ilk, 'adim', b, 'hedef', h, 'veri', y.veri,
    'defter', (select coalesce(jsonb_agg(jsonb_build_array(x.sira, x.adim, x.ulke, x.ad, x.args) order by x.sira), '[]') from cv.hamle x where x.dunya = i and x.adim >= b and x.adim < h));
end $$;
-- Üst üste yarım kalan dünya birkaç saat sonra yeniden denenir.
select cron.schedule('cv-yeniden', '30 */3 * * *', 'update cv.dunya set hata = 0 where hata >= 5');
