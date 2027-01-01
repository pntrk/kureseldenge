-- Sürüm 9: birlikte yenilen ülke katkıya göre paylaşılır (ortak yönetim, bölgeler, tek uydu). Eski uygulama yeni dünyaya giremez.
create or replace function cv.en_az_surum() returns int language sql immutable set search_path = '' as $$ select 9 $$;
