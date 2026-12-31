-- Sürüm 5: bekleyen ortak saldırı planı kalktı, müttefikler savaşla aynı anda çağrılır. Eski uygulama yeni dünyaya giremez.
create or replace function cv.en_az_surum() returns int language sql immutable set search_path = '' as $$ select 5 $$;
