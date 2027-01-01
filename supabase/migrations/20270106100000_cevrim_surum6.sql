-- Sürüm 6: kararlar ve ülke teklifleri günlük hazine payı taşır, ülkenin o günkü hâline göre seçilir. Eski uygulama yeni dünyaya giremez.
create or replace function cv.en_az_surum() returns int language sql immutable set search_path = '' as $$ select 6 $$;
