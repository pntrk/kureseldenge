-- Sürüm 4: yaptırımların süresi ve kaldırılması, giderin üretime uyması. Eski uygulama yeni dünyaya giremez.
create or replace function cv.en_az_surum() returns int language sql immutable set search_path = '' as $$ select 4 $$;
