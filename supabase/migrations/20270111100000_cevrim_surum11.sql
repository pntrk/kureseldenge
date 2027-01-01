-- Sürüm 11: savaşta kazanan ortak savaşı açanı bekler, barış masası önerebilir; ortak yönetilen uydunun kararını pay çoğunluğu verir. Eski uygulama yeni dünyaya giremez.
create or replace function cv.en_az_surum() returns int language sql immutable set search_path = '' as $$ select 11 $$;
