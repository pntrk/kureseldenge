-- Sürüm 3: toparlanma planı, bağlı topraklar ve isyan. Eski uygulama yeni dünyaya giremez.
create or replace function cv.en_az_surum() returns int language sql immutable set search_path = '' as $$ select 3 $$;
