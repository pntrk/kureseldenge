-- Sürüm 7: denize kıyısı olmayan ülkeye, izin veren kıyı ülkesine çıkıp karadan ulaşılır. Eski uygulama yeni dünyaya giremez.
create or replace function cv.en_az_surum() returns int language sql immutable set search_path = '' as $$ select 7 $$;
