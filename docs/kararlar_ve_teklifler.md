# Kararlar ve teklifler

- **Yazan = olan.** Pencere, seçeneği kopya dünyada işletir ve önce → sonra sayılarını yazar (`src/motor/sonuc.ts`). Elle yazılmış sonuç metni yoktur.
- **Süren etki.** Yılda %1 büyüme etkisi, günde 1 hazine gelir ya da giderdir (`src/sim/events/active.ts`). Halk desteği değişimi 5 gün korunur. Ekonomi sayfasında kalan süresiyle görünür.
- **Zamanı.** Soru, ülkenin o günkü hâline uyuyorsa gelir; nedeni yazılır (`src/sim/events/fit.ts`). Ağır borçta "Alacaklılar masada", istikrar 35 altındayken "Ulusal birlik çağrısı" öne geçer.
- **Ülke teklifleri** (`istekGun`): savaşta hazır birlik satışı, boş kasada kredi, sonra ticaret ve ortaklık. Para karşı ülkenin kasasından çıkar, birlik onun ordusundan gelir.
- **Kayıt.** Son 12 karar Sezon sayfasındadır. Sonradan gelen sonuç, hangi karardan doğduğuyla duyurulur.
- **Kural:** ekrana bakmak dünyayı değiştirmez. Pencere kuyruğunu yalnız dünya saati ve hamle siler (`sezon.ts`).
- Sınama: `araclar/denge/vaat_dene.mjs`, `araclar/denge/teklif_say.mjs`.
