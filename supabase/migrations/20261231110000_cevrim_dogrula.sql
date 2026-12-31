-- 1) Saat dönümü: yazan kilitten sonraki gerçek saati kullanır, okuyana saat birkaç saniye geç açılır. Böylece dönüm anında yazılan hamle kimsede eksik kalmaz.
create or replace function cv.adim(d cv.dunya) returns int language sql volatile set search_path = '' as
$$ select case when d.baslangic is null or d.baslangic > clock_timestamp() then 0 else least(d.adim_son, floor(extract(epoch from clock_timestamp() - d.baslangic) / d.adim_sn)::int) end $$;
create function cv.kesin(d cv.dunya) returns int language sql volatile set search_path = '' as
$$ select case when d.baslangic is null or d.baslangic > now() then 0 else greatest(0, least(d.adim_son, floor((extract(epoch from now() - d.baslangic) - least(5, d.adim_sn / 4.0)) / d.adim_sn)::int)) end $$;

create or replace function public.cv_esitle(p_dunya bigint, p_adim int, p_hamleler jsonb default '[]') returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); d cv.dunya; me cv.koltuk; h jsonb; simdi int; k int; a int; n int; red jsonb := '[]';
begin
  select * into me from cv.koltuk where dunya = p_dunya and oyuncu = u;
  if me.ulke is null then raise exception 'yok'; end if;
  if jsonb_typeof(p_hamleler) <> 'array' or jsonb_array_length(p_hamleler) > 40 then raise exception 'hamle'; end if;
  if jsonb_array_length(p_hamleler) > 0 then select * into d from cv.dunya where id = p_dunya for update; else select * into d from cv.dunya where id = p_dunya; end if;
  simdi := cv.adim(d); k := cv.kesin(d);
  if me.gorulme < now() - interval '10 minutes' then update cv.koltuk set gorulme = now() where dunya = p_dunya and ulke = me.ulke; end if;
  if jsonb_array_length(p_hamleler) > 0 and d.durum = 'suruyor' and me.ayrildi is null and simdi < d.adim_son then
    select count(*) into n from cv.hamle where dunya = p_dunya and ulke = me.ulke and adim >= simdi;
    for h in select * from jsonb_array_elements(p_hamleler) loop
      continue when exists (select 1 from cv.hamle where dunya = p_dunya and kimlik = (h->>'k')::uuid);
      if n >= 80 or coalesce(h->>'ad', '') !~ '^[a-zA-Z]{3,24}$' or h->>'ad' in ('katil', 'ayril') or jsonb_typeof(h->'args') is distinct from 'array' or length((h->'args')::text) > 400 then red := red || jsonb_build_array(h->>'k'); continue; end if;
      -- Savaş emri gün dönene kadar saklanır: günün son saatine yazılır, gün dönünce açılır
      a := case when h->>'ad' = 'emirVer' then (simdi / 24 + 1) * 24 - 1 else simdi end;
      perform cv.yaz(p_dunya, a, case when h->>'ad' = 'emirVer' then a + 1 else a end, me.ulke, h->>'ad', h->'args', (h->>'k')::uuid);
      n := n + 1;
    end loop;
  end if;
  return jsonb_build_object('adim', k, 'kalan', case when d.durum = 'suruyor' then greatest(1, ceil((k + 1) * d.adim_sn + least(5, d.adim_sn / 4.0) - extract(epoch from now() - d.baslangic)))::int end,
    'durum', d.durum, 'ayrildi', me.ayrildi is not null, 'red', red, 'dogru', jsonb_build_object('adim', d.dogru_adim, 'ozet', d.dogru_ozet),
    'defter', (select coalesce(jsonb_agg(jsonb_build_array(x.sira, x.adim, x.ulke, x.ad, x.args, case when x.ulke = me.ulke then x.kimlik end) order by x.sira), '[]') from cv.hamle x where x.dunya = p_dunya and x.adim >= p_adim and (x.acik <= k or x.ulke = me.ulke)));
end $$;

-- Lobi hesapsız da görünür: bakmak için hesap açılmaz.
create or replace function public.cv_lobi(p_surum int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d cv.dunya;
begin
  select * into d from cv.acik_dunya(p_surum, auth.uid());
  if d.id is null then return jsonb_build_object('dunya', null, 'dolu', '[]'::jsonb); end if;
  return jsonb_build_object('dunya', d.id, 'durum', d.durum, 'adim', cv.adim(d), 'baslar', extract(epoch from d.baslangic - now())::int,
    'dolu', (select coalesce(jsonb_agg(jsonb_build_object('ulke', k.ulke, 'ad', o.ad)), '[]') from cv.koltuk k left join cv.oyuncu o on o.id = k.oyuncu where k.dunya = d.id));
end $$;
grant execute on function public.cv_lobi(int) to anon;

-- 2) Doğrulama işi: sunucudaki motor dünyayı altışar saatlik parçalarla yürütür, günde bir özet yayımlar.
create extension if not exists pg_net;
create extension if not exists pg_cron;
do $$ begin if not exists (select 1 from vault.secrets where name = 'cv_dogrula') then perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cv_dogrula'); end if; end $$;

create function cv.anahtar_dogru(p text) returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce((select decrypted_secret = p from vault.decrypted_secrets where name = 'cv_dogrula'), false) $$;
create function cv.sirada(p_surum int default null) returns bigint language sql volatile set search_path = '' as $$
  select d.id from cv.dunya d left join cv.kayit y on y.dunya = d.id
  where d.durum = 'suruyor' and (p_surum is null or d.surum = p_surum) and d.hata < 5 and cv.kesin(d) - coalesce(y.adim, 0) >= 6 order by coalesce(y.adim, 0) - cv.kesin(d), d.id limit 1 $$;

create function public.cv_is_al(p_anahtar text, p_surum int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare i bigint; d cv.dunya; y cv.kayit; h int;
begin
  if not cv.anahtar_dogru(p_anahtar) then raise exception 'anahtar'; end if;
  i := cv.sirada(p_surum); if i is null then return null; end if;
  update cv.dunya set hata = hata + 1 where id = i returning * into d; -- iş bitince sıfırlanır; beş kez üst üste yarım kalan dünya bekletilir
  select * into y from cv.kayit where dunya = i; h := coalesce(y.adim, 0) + 6;
  return jsonb_build_object('dunya', i, 'tohum', d.tohum, 'ilk', d.ilk, 'adim', coalesce(y.adim, 0), 'hedef', h, 'veri', y.veri,
    'defter', (select coalesce(jsonb_agg(jsonb_build_array(x.sira, x.adim, x.ulke, x.ad, x.args) order by x.sira), '[]') from cv.hamle x where x.dunya = i and x.adim >= coalesce(y.adim, 0) and x.adim < h));
end $$;
create function public.cv_is_yaz(p_anahtar text, p_dunya bigint, p_adim int, p_veri text, p_puan jsonb, p_ozet text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not cv.anahtar_dogru(p_anahtar) then raise exception 'anahtar'; end if;
  insert into cv.kayit values (p_dunya, p_adim, p_veri) on conflict (dunya) do update set adim = excluded.adim, veri = excluded.veri where cv.kayit.adim < excluded.adim;
  if not found then return; end if;
  update cv.dunya set hata = 0, dogru_adim = case when p_adim % 24 = 0 then p_adim else dogru_adim end, dogru_ozet = case when p_adim % 24 = 0 then p_ozet else dogru_ozet end where id = p_dunya;
  update cv.koltuk k set puan = (x->>'puan')::int, guc = (x->>'guc')::int, yer = (x->>'sira')::int from jsonb_array_elements(p_puan) x where k.dunya = p_dunya and k.ulke = x->>'ulke';
end $$;
-- İş yoksa sunucu işlevi hiç çağrılmaz: ücretsiz plan boşuna harcanmaz.
create function cv.tetik() returns void language plpgsql security definer set search_path = '' as $$
begin
  if cv.sirada() is not null then
    perform net.http_post(url := 'https://coiqckygtlgypxqhxvfa.supabase.co/functions/v1/dogrula', headers := jsonb_build_object('Content-Type', 'application/json', 'x-anahtar', (select decrypted_secret from vault.decrypted_secrets where name = 'cv_dogrula')), body := '{}'::jsonb, timeout_milliseconds := 20000);
  end if;
end $$;
revoke execute on all functions in schema cv from public, anon, authenticated;
revoke execute on function public.cv_is_al(text, int), public.cv_is_yaz(text, bigint, int, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.cv_is_al(text, int), public.cv_is_yaz(text, bigint, int, text, jsonb, text) to service_role;
select cron.schedule('cv-saatlik', '1 * * * *', 'select cv.saatlik()');
select cron.schedule('cv-dogrula', '*/10 * * * *', 'select cv.tetik()');
