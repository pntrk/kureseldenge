-- Jeton kasası. Satın alınan jeton oyuncuda durur ve silinmez; ücretsiz destek hakkı ayrıdır, her gün bir artar, en çok iki birikir.
-- Bakiyeyi yalnız bu dosyadaki işlevler değiştirir; istemci hiçbir tutar gönderemez.
create table cv.ayar (ad text primary key, deger jsonb not null);
insert into cv.ayar values ('magaza', 'false'); -- Google Play ürünleri ve anahtarı hazır olunca true yapılır
create table cv.urun (sku text primary key, jeton int not null check (jeton > 0));
insert into cv.urun values ('jeton_500', 500), ('jeton_1200', 1200), ('jeton_2600', 2600), ('jeton_6500', 6500);
create table cv.gorunum (id text primary key, tur text not null check (tur in ('cerceve', 'unvan')), bedel int not null check (bedel > 0));
insert into cv.gorunum values ('c_celik', 'cerceve', 200), ('c_defne', 'cerceve', 400), ('c_pusula', 'cerceve', 600), ('c_kale', 'cerceve', 900),
  ('u_diplomat', 'unvan', 200), ('u_stratejist', 'unvan', 300), ('u_sanayici', 'unvan', 300), ('u_muzaffer', 'unvan', 500), ('u_baskomutan', 'unvan', 700);

alter table cv.oyuncu add column jeton int not null default 0, -- iade edilen ama harcanmış alımda eksiye düşebilir
  add column hak int not null default 1 check (hak between 0 and 2), add column hak_gun date not null default ((now() at time zone 'UTC') + interval '6 hours')::date,
  add column cerceve text references cv.gorunum, add column unvan text references cv.gorunum;
create table cv.sahip (oyuncu uuid not null references cv.oyuncu on delete cascade, urun text not null references cv.gorunum, an timestamptz not null default now(), primary key (oyuncu, urun));
create table cv.jeton_hareket (id bigint generated always as identity primary key, oyuncu uuid not null references cv.oyuncu on delete cascade, miktar int not null, neden text not null, an timestamptz not null default now());
create index jeton_hareket_oyuncu on cv.jeton_hareket (oyuncu, id desc);
-- Makbuz hesap silinse de kalır: aynı satın alma ikinci kez jeton vermesin. İçinde kişisel bilgi yoktur.
create table cv.satin (belirtec text primary key, oyuncu uuid references cv.oyuncu on delete set null, sku text not null references cv.urun, jeton int not null, siparis text, iade boolean not null default false, an timestamptz not null default now());
create index satin_oyuncu on cv.satin (oyuncu);
create index satin_siparis on cv.satin (siparis);
alter table cv.koltuk add column destek_gun int not null default -1; -- jetonla destek alınan son sezon günü: günde bir
alter table cv.ayar enable row level security; alter table cv.urun enable row level security; alter table cv.gorunum enable row level security;
alter table cv.sahip enable row level security; alter table cv.jeton_hareket enable row level security; alter table cv.satin enable row level security;

create function cv.en_az_surum() returns int language sql immutable set search_path = '' as $$ select 2 $$; -- eski uygulama yeni dünya açamaz
-- Gün, sezon günüyle aynı anda (Türkiye 21.00) döner.
create function cv.bugun() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'UTC') + interval '6 hours')::date $$;
create function cv.hak_tazele(u uuid) returns void language sql set search_path = '' as
$$ update cv.oyuncu set hak = least(2, hak + (cv.bugun() - hak_gun)), hak_gun = cv.bugun() where id = u and hak_gun < cv.bugun() $$;
create function cv.jeton_isle(u uuid, n int, p_neden text) returns void language plpgsql set search_path = '' as $$
begin update cv.oyuncu set jeton = jeton + n where id = u; insert into cv.jeton_hareket (oyuncu, miktar, neden) values (u, n, p_neden); end $$;
create function cv.kasa(u uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('jeton', o.jeton, 'hak', o.hak, 'cerceve', o.cerceve, 'unvan', o.unvan, 'magaza', (select deger from cv.ayar where ad = 'magaza'), 'sahip', (select coalesce(jsonb_agg(urun order by an), '[]') from cv.sahip where oyuncu = u)) from cv.oyuncu o where o.id = u $$;
create function public.cv_kasa() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); begin perform cv.hak_tazele(u); return cv.kasa(u); end $$;

-- Kaynak desteği: önce ücretsiz hak, yoksa 100 jeton (sezon gününde bir kez). Jeton düşülür ve hamle aynı işlemde deftere yazılır.
create function public.cv_destek(p_dunya bigint, p_tur text, p_kimlik uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); d cv.dunya; k cv.koltuk; o cv.oyuncu; a int;
begin
  if p_tur is null or p_tur not in ('hazine', 'ikmal', 'diplomasi', 'arastirma') or p_kimlik is null then raise exception 'hamle'; end if;
  select * into d from cv.dunya where id = p_dunya for update;
  select * into k from cv.koltuk where dunya = p_dunya and oyuncu = u;
  if k.ulke is null or k.ayrildi is not null then raise exception 'yok'; end if;
  if exists (select 1 from cv.hamle where dunya = p_dunya and kimlik = p_kimlik) then return cv.kasa(u); end if; -- yanıtı kaybolan istek ikinci kez ödetmez
  a := cv.adim(d); if d.durum <> 'suruyor' or a >= d.adim_son then raise exception 'hamle'; end if;
  perform cv.hak_tazele(u); select * into o from cv.oyuncu where id = u for update;
  if o.hak > 0 then update cv.oyuncu set hak = hak - 1 where id = u;
  elsif k.destek_gun >= a / 24 then raise exception 'destek_dolu';
  elsif o.jeton < 100 then raise exception 'jeton_az';
  else perform cv.jeton_isle(u, -100, 'destek:' || p_tur); update cv.koltuk set destek_gun = a / 24 where dunya = p_dunya and ulke = k.ulke; end if;
  perform cv.yaz(p_dunya, a, a, k.ulke, 'destek', jsonb_build_array(p_tur), p_kimlik);
  return cv.kasa(u);
end $$;

create function public.cv_gorunum_al(p_id text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); g cv.gorunum; j int;
begin
  select * into g from cv.gorunum where id = p_id; if g.id is null then raise exception 'urun'; end if;
  select jeton into j from cv.oyuncu where id = u for update; if j is null then raise exception 'ad'; end if;
  if not exists (select 1 from cv.sahip where oyuncu = u and urun = p_id) then
    if j < g.bedel then raise exception 'jeton_az'; end if;
    perform cv.jeton_isle(u, -g.bedel, 'gorunum:' || p_id); insert into cv.sahip values (u, p_id);
  end if;
  return public.cv_gorunum_tak(g.tur, p_id);
end $$;
create function public.cv_gorunum_tak(p_tur text, p_id text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim();
begin
  if p_id is not null and not exists (select 1 from cv.sahip s join cv.gorunum g on g.id = s.urun where s.oyuncu = u and s.urun = p_id and g.tur = p_tur) then raise exception 'urun'; end if;
  if p_tur = 'cerceve' then update cv.oyuncu set cerceve = p_id where id = u; elsif p_tur = 'unvan' then update cv.oyuncu set unvan = p_id where id = u; else raise exception 'urun'; end if;
  return cv.kasa(u);
end $$;

-- Yalnız sunucudaki satın alma işlevi çağırır: makbuzu Google'a doğrulattıktan sonra. Aynı makbuz bir kez jeton verir.
create function public.cv_satin_yaz(p_oyuncu uuid, p_sku text, p_belirtec text, p_siparis text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare j int; s cv.satin;
begin
  select jeton into j from cv.urun where sku = p_sku; if j is null then raise exception 'urun'; end if;
  if not exists (select 1 from cv.oyuncu where id = p_oyuncu) then raise exception 'ad'; end if;
  insert into cv.satin (belirtec, oyuncu, sku, jeton, siparis) values (p_belirtec, p_oyuncu, p_sku, j, p_siparis) on conflict (belirtec) do nothing;
  if found then perform cv.jeton_isle(p_oyuncu, j, 'satin:' || p_sku);
  else select * into s from cv.satin where belirtec = p_belirtec; if s.oyuncu is distinct from p_oyuncu then raise exception 'baskasi'; end if; end if;
  return cv.kasa(p_oyuncu);
end $$;
create function public.cv_iade_yaz(p_belirtecler jsonb) returns int language plpgsql security definer set search_path = '' as $$
declare r cv.satin; n int := 0;
begin
  for r in update cv.satin set iade = true where not iade and belirtec in (select jsonb_array_elements_text(p_belirtecler)) returning * loop
    n := n + 1; if r.oyuncu is not null then perform cv.jeton_isle(r.oyuncu, -r.jeton, 'iade:' || r.sku); end if;
  end loop; return n;
end $$;
-- Günde bir, son 35 günde satış varsa iadeler Google'dan sorulur.
create function cv.iade_tetik() returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from cv.satin where not iade and an > now() - interval '35 days') then
    perform net.http_post(url := 'https://coiqckygtlgypxqhxvfa.supabase.co/functions/v1/satinal', headers := jsonb_build_object('Content-Type', 'application/json', 'x-anahtar', (select decrypted_secret from vault.decrypted_secrets where name = 'cv_dogrula')), body := '{}'::jsonb, timeout_milliseconds := 20000);
  end if;
end $$;
create function public.cv_anahtar(p_anahtar text) returns boolean language sql stable security definer set search_path = '' as $$ select cv.anahtar_dogru(p_anahtar) $$;
select cron.schedule('cv-iade', '20 3 * * *', 'select cv.iade_tetik()');

-- Eski işlevlerin yeni halleri: 'destek' hamlesi istemciden yazılamaz, eski sürüm katılamaz, görünüm listelerde döner.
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
      if n >= 80 or coalesce(h->>'ad', '') !~ '^[a-zA-Z]{3,24}$' or h->>'ad' in ('katil', 'ayril', 'destek') or jsonb_typeof(h->'args') is distinct from 'array' or length((h->'args')::text) > 400 then red := red || jsonb_build_array(h->>'k'); continue; end if;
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

create or replace function public.cv_katil(p_ulke text, p_surum int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); d cv.dunya; n int;
begin
  if not cv.hesapli(u) then raise exception 'hesap'; end if;
  if p_surum < cv.en_az_surum() then raise exception 'surum'; end if;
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
  perform cv.hak_tazele(u);
  return (select cv.kasa(u) || jsonb_build_object('ad', o.ad, 'lig', o.lig,
    'dunya', (select jsonb_build_object('id', d.id, 'ulke', k.ulke, 'durum', d.durum, 'surum', d.surum) from cv.koltuk k join cv.dunya d on d.id = k.dunya where k.oyuncu = u and k.ayrildi is null and d.durum <> 'bitti' order by d.id desc limit 1),
    'kupa', (select jsonb_build_array(count(*) filter (where k.yer = 1), count(*) filter (where k.yer = 2), count(*) filter (where k.yer = 3)) from cv.koltuk k where k.oyuncu = u and k.ayrildi is null and k.lig_fark is not null and (k.lig->>'n')::int >= 8),
    'gecmis', (select coalesce(jsonb_agg(x), '[]') from (select d.id as dunya, k.ulke, k.puan, k.yer, k.lig_fark as fark, k.ayrildi is not null as ayrildi, (k.lig->>'n')::int as n from cv.koltuk k join cv.dunya d on d.id = k.dunya where k.oyuncu = u and k.lig_fark is not null order by d.id desc limit 10) x))
    from cv.oyuncu o where o.id = u);
end $$;

create or replace function public.cv_dunya(p_dunya bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); d cv.dunya;
begin
  if not exists (select 1 from cv.koltuk where dunya = p_dunya and oyuncu = u) then raise exception 'yok'; end if;
  select * into d from cv.dunya where id = p_dunya;
  return jsonb_build_object('id', d.id, 'destekGun', (select destek_gun from cv.koltuk where dunya = d.id and oyuncu = u), 'durum', d.durum, 'tohum', d.tohum, 'surum', d.surum, 'ilk', d.ilk, 'adimSn', d.adim_sn, 'son', d.adim_son, 'adim', cv.adim(d), 'baslar', extract(epoch from d.baslangic - now())::int, 'kayit', (select adim from cv.kayit where dunya = d.id),
    'oyuncular', (select jsonb_agg(jsonb_build_object('ulke', k.ulke, 'ad', o.ad, 'cerceve', o.cerceve, 'unvan', o.unvan, 'ben', k.oyuncu = u, 'puan', k.puan, 'guc', k.guc, 'yer', k.yer, 'ayrildi', k.ayrildi is not null) order by k.puan desc, k.ulke) from cv.koltuk k left join cv.oyuncu o on o.id = k.oyuncu where k.dunya = d.id));
end $$;

create or replace function public.cv_lig() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := cv.kim(); p int := coalesce((select lig from cv.oyuncu where id = u), 0);
begin
  return jsonb_build_object('puan', p, 'yer', case when p > 0 then (select count(*) + 1 from cv.oyuncu where lig > p) end, 'toplam', (select count(*) from cv.oyuncu where lig > 0),
    'ilk', (select coalesce(jsonb_agg(jsonb_build_object('ad', x.ad, 'cerceve', x.cerceve, 'unvan', x.unvan, 'puan', x.lig, 'ben', x.id = u) order by x.lig desc, x.acilis), '[]') from (select id, ad, lig, acilis, cerceve, unvan from cv.oyuncu where lig > 0 order by lig desc, acilis limit 50) x));
end $$;

revoke execute on all functions in schema cv from public, anon, authenticated;
revoke execute on function public.cv_kasa(), public.cv_destek(bigint, text, uuid), public.cv_gorunum_al(text), public.cv_gorunum_tak(text, text) from public, anon;
grant execute on function public.cv_kasa(), public.cv_destek(bigint, text, uuid), public.cv_gorunum_al(text), public.cv_gorunum_tak(text, text) to authenticated;
revoke execute on function public.cv_satin_yaz(uuid, text, text, text), public.cv_iade_yaz(jsonb), public.cv_anahtar(text) from public, anon, authenticated;
grant execute on function public.cv_satin_yaz(uuid, text, text, text), public.cv_iade_yaz(jsonb), public.cv_anahtar(text) to service_role;
