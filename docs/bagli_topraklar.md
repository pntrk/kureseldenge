# Toparlanma planı ve bağlı topraklar

Kurallar `src/sim/military/recovery.ts` ve `src/sim/military/province.ts` dosyalarının başındaki tablolardadır. Ekran: `src/harita/yonetimUi.js`. Şans yoktur; oyuncuya da yapay zekâya da aynı kural işler.

**Toparlanma planı.** Asker mevcudu (garnizonlar dahil) sezon başının yarısının altına inen ülkeye açılır. 5 gün: ordu gideri yarıya iner, borç faizi, tazminat ve kredi taksiti durur (vadeleri uzar), siparişler üçte bir kısalır, eksik askerin dörtte biri yedekten döner. Bu sürede savaş açılamaz. Sezonda iki hak, arada en az 4 gün.

**Bağlı yönetim.** Barışta alınan toprağın ekonomisi ve halkı alana karışmaz, `s.provinces['eski>yeni']` kaydında durur; toprak dönünce aynısı geri gider. Uydu devlet de aynı kayıtla yönetilir. Sahibi vergi, askerlik, garnizon ve özerklik seçer. Harita payı motorun `kayip` tablosundadır; `yonetimEsle()` ikisini eşit tutar.

**İsyan.** Direniş 100 olunca başlar, 24 saat sonra çözülür. Garnizon gereken kadar ise bastırılır; değilse eksik oranı kadar toprak (en az %30'u) eski sahibine döner. Kaybedenin yolları: direnişi silahlandırmak (hazine), halkı örgütlemek (diplomasi), garnizonu yıpratmak (piyade), dünyaya taşımak (diplomasi), geri satın almak. Saldırmazlık anlaşması silahlandırmayı ve baskını kapatır.

Sınama: `araclar/denge/yonetim_dene.mjs` (yönetim biçimleri), `araclar/cevrim/yonetim_dene.mjs` (çevrimiçi eşitlik).
