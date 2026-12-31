-- 1) Çevrimiçi sezona e-postalı hesapla girilir. Eski misafir hesabı süren sezonuna devam eder; yeni dünyaya e-posta ekleyince katılır.
create function cv.hesapli(u uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce((select not coalesce(is_anonymous, false) from auth.users where id = u), false) $$;

-- 2) Lig puanı oyuncuda, sezonun hesabı koltukta durur. Hesabı doğrulama motoru yapar; burada yalnız ligin bedeli düşülüp bir kez yazılır.
alter table cv.oyuncu add column lig int not null default 0 check (lig >= 0);
create index oyuncu_lig on cv.oyuncu (lig desc) where lig > 0;
alter table cv.koltuk add column lig jsonb, add column lig_fark int;
create function cv.lig_bedel(p int) returns int language sql immutable set search_path = '' as
$$ select case when p >= 1500 then 220 when p >= 800 then 140 when p >= 300 then 60 else 0 end $$;
-- Dünya bitince bir kez: sonuna kadar oynayan kazandığını alır, ayrılan yalnız liginin bedelini öder.
create function cv.lig_yaz() returns void language plpgsql set search_path = '' as $$
declare r record; f int; o int;
begin
  for r in select k.dunya, k.ulke, k.oyuncu, case when k.ayrildi is null then coalesce((k.lig->>'ham')::int, 0) else 0 end as ham from cv.koltuk k join cv.dunya d on d.id = k.dunya
    where d.durum = 'bitti' and k.lig_fark is null and k.oyuncu is not null order by k.dunya, k.ulke loop
    select lig into o from cv.oyuncu where id = r.oyuncu for update;
    f := greatest(-o, r.ham - cv.lig_bedel(o));
    update cv.oyuncu set lig = lig + f where id = r.oyuncu;
    update cv.koltuk set lig_fark = f where dunya = r.dunya and ulke = r.ulke;
  end loop;
end $$;

create or replace function public.cv_ben(p_ad text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); a text := regexp_replace(btrim(normalize(coalesce(p_ad, ''))), '\s+', ' ', 'g');
begin
  if p_ad is not null then
    if not cv.hesapli(u) and not exists (select 1 from cv.oyuncu where id = u) then raise exception 'hesap'; end if;
    if a !~ '^[[:alnum:]][[:alnum:] ._-]{1,16}[[:alnum:]]$' then raise exception 'ad'; end if;
    begin
      insert into cv.oyuncu (id, ad) values (u, a) on conflict (id) do update set ad = excluded.ad;
    exception when unique_violation then raise exception 'ad_dolu'; end;
  end if;
  update cv.oyuncu set gorulme = now() where id = u and gorulme < now() - interval '10 minutes';
  return (select jsonb_build_object('ad', o.ad, 'lig', o.lig,
    'dunya', (select jsonb_build_object('id', d.id, 'ulke', k.ulke, 'durum', d.durum, 'surum', d.surum) from cv.koltuk k join cv.dunya d on d.id = k.dunya where k.oyuncu = u and k.ayrildi is null and d.durum <> 'bitti' order by d.id desc limit 1),
    'kupa', (select jsonb_build_array(count(*) filter (where k.yer = 1), count(*) filter (where k.yer = 2), count(*) filter (where k.yer = 3)) from cv.koltuk k where k.oyuncu = u and k.ayrildi is null and k.lig_fark is not null and (k.lig->>'n')::int >= 8),
    'gecmis', (select coalesce(jsonb_agg(x), '[]') from (select d.id as dunya, k.ulke, k.puan, k.yer, k.lig_fark as fark, k.ayrildi is not null as ayrildi, (k.lig->>'n')::int as n from cv.koltuk k join cv.dunya d on d.id = k.dunya where k.oyuncu = u and k.lig_fark is not null order by d.id desc limit 10) x))
    from cv.oyuncu o where o.id = u);
end $$;

create or replace function public.cv_katil(p_ulke text, p_surum int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); d cv.dunya; n int;
begin
  if not cv.hesapli(u) then raise exception 'hesap'; end if;
  if not exists (select 1 from cv.oyuncu where id = u) then raise exception 'ad'; end if;
  if not exists (select 1 from cv.profil where ulke = p_ulke) or p_surum not between 1 and 9999 then raise exception 'ulke'; end if;
  perform pg_advisory_xact_lock(7301);
  if exists (select 1 from cv.koltuk k join cv.dunya x on x.id = k.dunya where k.oyuncu = u and k.ayrildi is null and x.durum <> 'bitti') then raise exception 'zaten'; end if;
  select * into d from cv.acik_dunya(p_surum, u);
  if d.id is null then
    if (select count(*) from cv.dunya where durum <> 'bitti') >= 12 then raise exception 'dolu'; end if; -- ücretsiz planın sınırı
    insert into cv.dunya (tohum, surum) values (1 + floor(random() * 2000000000)::int, p_surum) returning * into d;
  end if;
  if exists (select 1 from cv.koltuk where dunya = d.id and (ulke = p_ulke or oyuncu = u)) then raise exception 'ulke_dolu'; end if;
  insert into cv.koltuk (dunya, ulke, oyuncu) values (d.id, p_ulke, u);
  select count(*) into n from cv.koltuk where dunya = d.id;
  if d.durum = 'suruyor' then perform cv.yaz(d.id, cv.adim(d), cv.adim(d), p_ulke, 'katil', '[]');
  elsif n >= 8 and d.baslangic is null then update cv.dunya set baslangic = cv.sonraki_aksam(now()) where id = d.id;
  end if;
  return jsonb_build_object('dunya', d.id);
end $$;

-- Bütün oyuncuların lig sıralaması: ilk elli ve benim yerim. Yalnız ekran açılınca istenir.
create function public.cv_lig() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := cv.kim(); p int := coalesce((select lig from cv.oyuncu where id = u), 0);
begin
  return jsonb_build_object('puan', p, 'yer', case when p > 0 then (select count(*) + 1 from cv.oyuncu where lig > p) end, 'toplam', (select count(*) from cv.oyuncu where lig > 0),
    'ilk', (select coalesce(jsonb_agg(jsonb_build_object('ad', x.ad, 'puan', x.lig, 'ben', x.id = u) order by x.lig desc, x.acilis), '[]') from (select id, ad, lig, acilis from cv.oyuncu where lig > 0 order by lig desc, acilis limit 50) x));
end $$;
revoke execute on function public.cv_lig() from public, anon;
grant execute on function public.cv_lig() to authenticated;

drop function public.cv_is_yaz(text, bigint, int, text, jsonb, text, jsonb);
create function public.cv_is_yaz(p_anahtar text, p_dunya bigint, p_adim int, p_veri text, p_puan jsonb, p_ozet text, p_haber jsonb default '{}', p_lig jsonb default '{}') returns void language plpgsql security definer set search_path = '' as $$
begin
  if not cv.anahtar_dogru(p_anahtar) then raise exception 'anahtar'; end if;
  insert into cv.kayit values (p_dunya, p_adim, p_veri) on conflict (dunya) do update set adim = excluded.adim, veri = excluded.veri where cv.kayit.adim < excluded.adim;
  if not found then return; end if;
  update cv.dunya set hata = 0, dogru_adim = case when p_adim % 24 = 0 then p_adim else dogru_adim end, dogru_ozet = case when p_adim % 24 = 0 then p_ozet else dogru_ozet end where id = p_dunya;
  update cv.koltuk k set puan = (x->>'puan')::int, guc = (x->>'guc')::int, yer = (x->>'sira')::int, haber = p_haber->k.ulke, lig = p_lig->k.ulke from jsonb_array_elements(p_puan) x where k.dunya = p_dunya and k.ulke = x->>'ulke';
end $$;
revoke execute on function public.cv_is_yaz(text, bigint, int, text, jsonb, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.cv_is_yaz(text, bigint, int, text, jsonb, text, jsonb, jsonb) to service_role;

create or replace function cv.saatlik() returns void language plpgsql security definer set search_path = '' as $$
declare d cv.dunya; r record;
begin
  perform pg_advisory_xact_lock(7301);
  update cv.dunya x set baslangic = cv.sonraki_aksam(now()) where x.durum = 'bekliyor' and x.baslangic is null and (select min(katildi) from cv.koltuk where dunya = x.id) < now() - interval '24 hours';
  delete from cv.dunya x where x.durum = 'bekliyor' and not exists (select 1 from cv.koltuk where dunya = x.id) and x.acilis < now() - interval '1 hour';
  for d in select * from cv.dunya where durum = 'bekliyor' and baslangic <= now() for update loop
    update cv.dunya set durum = 'suruyor', ilk = (select array_agg(ulke order by ulke collate "C") from cv.koltuk where dunya = d.id) where id = d.id and exists (select 1 from cv.koltuk where dunya = d.id);
    update cv.koltuk set gorulme = now() where dunya = d.id;
  end loop;
  for r in select k.dunya, k.ulke from cv.koltuk k join cv.dunya x on x.id = k.dunya where x.durum = 'suruyor' and k.ayrildi is null and k.gorulme < now() - interval '48 hours' and cv.adim(x) < x.adim_son loop perform cv.birak(r.dunya, r.ulke); end loop;
  update cv.dunya set durum = 'bitti' where durum = 'suruyor' and dogru_adim >= adim_son;
  update cv.dunya x set durum = 'bitti' where x.durum = 'suruyor' and not exists (select 1 from cv.koltuk where dunya = x.id and ayrildi is null);
  perform cv.lig_yaz();
  delete from cv.hamle h using cv.dunya x where x.id = h.dunya and x.durum = 'bitti' and x.baslangic + make_interval(secs => x.adim_son * x.adim_sn) < now() - interval '3 days';
  delete from cv.kayit k using cv.dunya x where x.id = k.dunya and x.durum = 'bitti' and x.baslangic + make_interval(secs => x.adim_son * x.adim_sn) < now() - interval '14 days';
end $$;
revoke execute on all functions in schema cv from public, anon, authenticated;
