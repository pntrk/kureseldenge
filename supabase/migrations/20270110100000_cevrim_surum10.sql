-- Sürüm 10: piyadenin ağırlığı gerçekçi düzeye indi, araç toplamı piyadenin onda birini geçemez (mürettebat). Eski uygulama yeni dünyaya giremez.
create or replace function cv.en_az_surum() returns int language sql immutable set search_path = '' as $$ select 10 $$;
