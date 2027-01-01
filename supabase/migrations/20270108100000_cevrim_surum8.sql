-- Sürüm 8: cephedeki ordu yorulur, savaş bütçesi orduyu büyütmez, füze ve bombardıman asker götürür. Eski uygulama yeni dünyaya giremez.
create or replace function cv.en_az_surum() returns int language sql immutable set search_path = '' as $$ select 8 $$;
