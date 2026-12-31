-- Çevrimiçi dünya, hafif düzen. Sunucu dünyayı çalıştırmaz: hamle defterini tutar, her telefon aynı kurallarla aynı dünyayı hesaplar.
-- Şema dışarıya açılmaz; istemci yalnız aşağıdaki işlevleri çağırır.
create schema if not exists cv;
revoke all on schema cv from public, anon, authenticated;

create table cv.profil (ulke text primary key);
insert into cv.profil values ('AFG'),('ARG'),('AUS'),('AZE'),('BGD'),('BRA'),('CAN'),('CHN'),('COL'),('DEU'),('DZA'),('EGY'),('ESP'),('ETH'),('FRA'),('GBR'),('GRC'),('IDN'),('IND'),('IRN'),('IRQ'),('ITA'),('JPN'),('KAZ'),('KEN'),('KOR'),('MAR'),('MEX'),('PAK'),('PHL'),('POL'),('RUS'),('SAU'),('SWE'),('THA'),('TUR'),('UKR'),('USA'),('VNM'),('ZAF');

create table cv.oyuncu (
  id uuid primary key references auth.users (id) on delete cascade,
  ad text not null check (char_length(ad) between 3 and 18),
  ad_anahtar text generated always as (lower(ad)) stored unique,
  acilis timestamptz not null default now(),
  gorulme timestamptz not null default now()
);
create table cv.dunya (
  id bigint generated always as identity primary key,
  durum text not null default 'bekliyor' check (durum in ('bekliyor', 'suruyor', 'bitti')),
  tohum int not null,
  surum int not null,               -- oyun kurallarının sürümü: süren sezonun kuralı değişmez
  adim_sn int not null default 3600 check (adim_sn between 1 and 3600),
  adim_son int not null default 720,
  acilis timestamptz not null default now(),
  baslangic timestamptz,
  ilk text[],                       -- başlangıçtaki oyuncu ülkeleri
  sira int not null default 0,      -- defterin son satırı
  dogru_adim int not null default 0,
  dogru_ozet text,
  hata int not null default 0
);
create index dunya_durum on cv.dunya (durum) where durum <> 'bitti';
create table cv.koltuk (
  dunya bigint not null references cv.dunya on delete cascade,
  ulke text not null references cv.profil,
  oyuncu uuid references cv.oyuncu on delete set null,
  katildi timestamptz not null default now(),
  gorulme timestamptz not null default now(),
  ayrildi timestamptz,
  puan int not null default 0, guc int not null default 100, yer int,
  primary key (dunya, ulke)
);
create index koltuk_oyuncu on cv.koltuk (oyuncu);
create table cv.hamle (
  dunya bigint not null references cv.dunya on delete cascade,
  sira int not null,
  adim smallint not null,
  acik smallint not null,           -- bu saatten önce yalnız sahibi görür
  ulke text not null,
  ad text not null,
  args jsonb not null,
  kimlik uuid,
  primary key (dunya, sira)
);
create index hamle_adim on cv.hamle (dunya, adim);
create unique index hamle_kimlik on cv.hamle (dunya, kimlik) where kimlik is not null;
create table cv.kayit (dunya bigint primary key references cv.dunya on delete cascade, adim int not null, veri text not null);
alter table cv.profil enable row level security; alter table cv.oyuncu enable row level security; alter table cv.dunya enable row level security;
alter table cv.koltuk enable row level security; alter table cv.hamle enable row level security; alter table cv.kayit enable row level security;

create function cv.adim(d cv.dunya) returns int language sql stable set search_path = '' as
$$ select case when d.baslangic is null or d.baslangic > now() then 0 else least(d.adim_son, floor(extract(epoch from now() - d.baslangic) / d.adim_sn)::int) end $$;

create function cv.kim() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin if u is null then raise exception 'giris'; end if; return u; end $$;

create function cv.yaz(d bigint, p_adim int, p_acik int, p_ulke text, p_ad text, p_args jsonb, p_kimlik uuid default null) returns void language plpgsql set search_path = '' as $$
declare n int;
begin
  update cv.dunya set sira = sira + 1 where id = d returning sira into n;
  insert into cv.hamle values (d, n, p_adim, p_acik, p_ulke, p_ad, p_args, p_kimlik);
end $$;

-- Oyuncunun özeti; ad verilirse kaydolur ya da adını değiştirir.
create function public.cv_ben(p_ad text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); a text := regexp_replace(btrim(normalize(coalesce(p_ad, ''))), '\s+', ' ', 'g');
begin
  if p_ad is not null then
    if a !~ '^[[:alnum:]][[:alnum:] ._-]{1,16}[[:alnum:]]$' then raise exception 'ad'; end if;
    begin
      insert into cv.oyuncu (id, ad) values (u, a) on conflict (id) do update set ad = excluded.ad;
    exception when unique_violation then raise exception 'ad_dolu'; end;
  end if;
  update cv.oyuncu set gorulme = now() where id = u and gorulme < now() - interval '10 minutes';
  return (select jsonb_build_object('ad', o.ad,
    'dunya', (select jsonb_build_object('id', d.id, 'ulke', k.ulke, 'durum', d.durum, 'surum', d.surum) from cv.koltuk k join cv.dunya d on d.id = k.dunya where k.oyuncu = u and k.ayrildi is null and d.durum <> 'bitti' order by d.id desc limit 1),
    'gecmis', (select coalesce(jsonb_agg(x), '[]') from (select d.id as dunya, k.ulke, k.puan, k.yer from cv.koltuk k join cv.dunya d on d.id = k.dunya where k.oyuncu = u and d.durum = 'bitti' and k.yer is not null order by d.id desc limit 10) x))
    from cv.oyuncu o where o.id = u);
end $$;

-- Katılınabilecek dünya: bekleyen, yoksa ilk üç günündeki. Yoksa boş döner ve ilk katılan yenisini açar.
create function cv.acik_dunya(p_surum int, u uuid) returns cv.dunya language sql stable set search_path = '' as $$
  select d from cv.dunya d where d.surum = p_surum and (d.durum = 'bekliyor' or (d.durum = 'suruyor' and cv.adim(d) < 72))
    and (select count(*) from cv.koltuk k where k.dunya = d.id) < 20 and not exists (select 1 from cv.koltuk k where k.dunya = d.id and k.oyuncu = u) order by (d.durum = 'bekliyor') desc, d.id limit 1 $$;
create function public.cv_lobi(p_surum int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); d cv.dunya;
begin
  select * into d from cv.acik_dunya(p_surum, u);
  if d.id is null then return jsonb_build_object('dunya', null, 'dolu', '[]'::jsonb); end if;
  return jsonb_build_object('dunya', d.id, 'durum', d.durum, 'adim', cv.adim(d), 'baslar', extract(epoch from d.baslangic - now())::int,
    'dolu', (select coalesce(jsonb_agg(jsonb_build_object('ulke', k.ulke, 'ad', o.ad)), '[]') from cv.koltuk k left join cv.oyuncu o on o.id = k.oyuncu where k.dunya = d.id));
end $$;

create function public.cv_katil(p_ulke text, p_surum int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); d cv.dunya; n int; kalan int;
begin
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
-- Sezon günü Türkiye saatiyle 21.00'de döner: dünya da o saatte başlar.
create function cv.sonraki_aksam(t timestamptz) returns timestamptz language sql immutable set search_path = '' as
$$ select x + case when x <= t + interval '10 minutes' then interval '1 day' else interval '0' end from (select (date_trunc('day', t at time zone 'UTC') + interval '18 hours') at time zone 'UTC' as x) q $$;

-- Tek çağrıda: bekleyen hamleler deftere yazılır, istemcinin bilmediği satırlar döner. p_adim: istemcinin kesinleşmiş son saati.
create function public.cv_esitle(p_dunya bigint, p_adim int, p_hamleler jsonb default '[]') returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); d cv.dunya; me cv.koltuk; h jsonb; simdi int; a int; n int; red jsonb := '[]';
begin
  select * into me from cv.koltuk where dunya = p_dunya and oyuncu = u;
  if me.ulke is null then raise exception 'yok'; end if;
  if jsonb_typeof(p_hamleler) <> 'array' or jsonb_array_length(p_hamleler) > 40 then raise exception 'hamle'; end if;
  if jsonb_array_length(p_hamleler) > 0 then select * into d from cv.dunya where id = p_dunya for update; else select * into d from cv.dunya where id = p_dunya; end if;
  simdi := cv.adim(d);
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
  return jsonb_build_object('adim', simdi, 'kalan', case when d.durum = 'suruyor' then greatest(0, d.adim_sn - (extract(epoch from now() - d.baslangic)::int % d.adim_sn)) end,
    'durum', d.durum, 'ayrildi', me.ayrildi is not null, 'red', red, 'dogru', jsonb_build_object('adim', d.dogru_adim, 'ozet', d.dogru_ozet),
    'defter', (select coalesce(jsonb_agg(jsonb_build_array(x.sira, x.adim, x.ulke, x.ad, x.args, x.kimlik) order by x.sira), '[]') from cv.hamle x where x.dunya = p_dunya and x.adim >= p_adim and (x.acik <= simdi or x.ulke = me.ulke)));
end $$;

-- Dünyanın kimliği ve oyuncuları. Yalnız ilk açılışta ve tabloda istenir.
create function public.cv_dunya(p_dunya bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); d cv.dunya;
begin
  if not exists (select 1 from cv.koltuk where dunya = p_dunya and oyuncu = u) then raise exception 'yok'; end if;
  select * into d from cv.dunya where id = p_dunya;
  return jsonb_build_object('id', d.id, 'durum', d.durum, 'tohum', d.tohum, 'surum', d.surum, 'ilk', d.ilk, 'adimSn', d.adim_sn, 'son', d.adim_son, 'adim', cv.adim(d), 'baslar', extract(epoch from d.baslangic - now())::int, 'kayit', (select adim from cv.kayit where dunya = d.id),
    'oyuncular', (select jsonb_agg(jsonb_build_object('ulke', k.ulke, 'ad', o.ad, 'ben', k.oyuncu = u, 'puan', k.puan, 'guc', k.guc, 'yer', k.yer, 'ayrildi', k.ayrildi is not null) order by k.puan desc, k.ulke) from cv.koltuk k left join cv.oyuncu o on o.id = k.oyuncu where k.dunya = d.id));
end $$;
-- Doğrulanmış kayıt: yeni telefonda ya da günlerce girilmemişse indirilir (yaklaşık 250 KB).
create function public.cv_kayit(p_dunya bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim();
begin
  if not exists (select 1 from cv.koltuk where dunya = p_dunya and oyuncu = u) then raise exception 'yok'; end if;
  return (select jsonb_build_object('adim', adim, 'veri', veri) from cv.kayit where dunya = p_dunya);
end $$;

create function cv.birak(p_dunya bigint, p_ulke text) returns void language plpgsql set search_path = '' as $$
declare d cv.dunya;
begin
  select * into d from cv.dunya where id = p_dunya for update;
  if d.durum = 'bekliyor' then delete from cv.koltuk where dunya = p_dunya and ulke = p_ulke;
  elsif d.durum = 'suruyor' then
    update cv.koltuk set ayrildi = now() where dunya = p_dunya and ulke = p_ulke and ayrildi is null;
    if found and cv.adim(d) < d.adim_son then perform cv.yaz(p_dunya, cv.adim(d), cv.adim(d), p_ulke, 'ayril', '[]'); end if;
  end if;
end $$;
create function public.cv_ayril(p_dunya bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); k text;
begin select ulke into k from cv.koltuk where dunya = p_dunya and oyuncu = u and ayrildi is null; if k is not null then perform cv.birak(p_dunya, k); end if; end $$;
-- Hesap silme: oturum, ad ve oyuncu kaydı kalkar; süren dünyadaki ülkeyi yapay zekâ devralır.
create function public.cv_hesap_sil() returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := cv.kim(); r record;
begin
  for r in select k.dunya, k.ulke from cv.koltuk k join cv.dunya d on d.id = k.dunya where k.oyuncu = u and k.ayrildi is null and d.durum <> 'bitti' loop perform cv.birak(r.dunya, r.ulke); end loop;
  delete from auth.users where id = u;
end $$;

-- Saatte bir: dünya başlatır, iki gündür gelmeyenin ülkesini yapay zekâya verir, biteni kapatır, eskiyi siler.
create function cv.saatlik() returns void language plpgsql security definer set search_path = '' as $$
declare d cv.dunya; r record;
begin
  perform pg_advisory_xact_lock(7301);
  update cv.dunya x set baslangic = cv.sonraki_aksam(now()) where x.durum = 'bekliyor' and x.baslangic is null and (select min(katildi) from cv.koltuk where dunya = x.id) < now() - interval '24 hours';
  delete from cv.dunya x where x.durum = 'bekliyor' and not exists (select 1 from cv.koltuk where dunya = x.id) and x.acilis < now() - interval '1 hour';
  for d in select * from cv.dunya where durum = 'bekliyor' and baslangic <= now() for update loop
    update cv.dunya set durum = 'suruyor', ilk = (select array_agg(ulke order by ulke collate "C") from cv.koltuk where dunya = d.id) where id = d.id and exists (select 1 from cv.koltuk where dunya = d.id);
    update cv.koltuk set gorulme = now() where dunya = d.id;
  end loop;
  for r in select k.dunya, k.ulke from cv.koltuk k join cv.dunya x on x.id = k.dunya where x.durum = 'suruyor' and k.ayrildi is null and k.gorulme < now() - interval '48 hours' loop perform cv.birak(r.dunya, r.ulke); end loop;
  update cv.dunya set durum = 'bitti' where durum = 'suruyor' and dogru_adim >= adim_son;
  update cv.dunya x set durum = 'bitti' where x.durum = 'suruyor' and not exists (select 1 from cv.koltuk where dunya = x.id and ayrildi is null);
  delete from cv.hamle h using cv.dunya x where x.id = h.dunya and x.durum = 'bitti' and x.baslangic + make_interval(secs => x.adim_son * x.adim_sn) < now() - interval '3 days';
  delete from cv.kayit k using cv.dunya x where x.id = k.dunya and x.durum = 'bitti' and x.baslangic + make_interval(secs => x.adim_son * x.adim_sn) < now() - interval '14 days';
end $$;

revoke execute on all functions in schema cv from public, anon, authenticated;
revoke execute on function public.cv_ben(text), public.cv_lobi(int), public.cv_katil(text, int), public.cv_esitle(bigint, int, jsonb), public.cv_dunya(bigint), public.cv_kayit(bigint), public.cv_ayril(bigint), public.cv_hesap_sil() from public, anon;
grant execute on function public.cv_ben(text), public.cv_lobi(int), public.cv_katil(text, int), public.cv_esitle(bigint, int, jsonb), public.cv_dunya(bigint), public.cv_kayit(bigint), public.cv_ayril(bigint), public.cv_hesap_sil() to authenticated;
