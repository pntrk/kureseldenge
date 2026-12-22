# Gerçek dünya başlangıcı (Ocak 2025) — tasarım

## Neden

Oyun gerçek ülkeler, gerçek ekonomiler, gerçek ordular ve gerçek nükleer envanterle başlıyor. Ama ülkeler birbirini tanımıyor: komşu ilişkileri ülke kodunun karmasından geliyor, uzak ülkeler birbirine sıfırda, ittifak yok, yaptırım yok, Sudan ile İsviçre aynı istikrarda (60). Türkiye'nin Azerbaycan'a düşman, Ermenistan'a dost çıkması mümkün. Hedefler, nükleer şemsiye ve danışman bu yüzden sık sık anlamsız şeyler söylüyor.

## Ne olacak

1. **İlişkiler gerçek.** Yaklaşık 600 ülke çifti için Ocak 2025'e yakın bir taban değer: önce açık çiftler, sonra ülke–kamp değerleri, sonra kamp içi değer, geriye kalan komşularda küçük (−20…20) bir çeşitlilik.
2. **Antlaşmalar gerçek.** İttifaklar (ABD–Japonya, Türkiye–Azerbaycan, Rusya–Belarus…), Beş Göz istihbaratı, üsler, enerji hatları, gümrük birlikleri, barış antlaşmaları (Mısır–İsrail) ve garantiler (ABD→İsrail, Hindistan→Bhutan) ilk günden var.
3. **Yaptırımlar gerçek.** Rusya'ya Batı'nın, İran'a, Küba'ya, Venezuela'ya, Suriye'ye ABD'nin yaptırımı; Türkiye'nin İsrail'le ticareti durdurması; Hindistan–Pakistan, Cezayir–Fas kopukluğu.
4. **Bloklar tamamlanır.** Var olan dört bloka Körfez İşbirliği Konseyi, ASEAN, MERCOSUR ve ECOWAS eklenir.
5. **Rusya–Ukrayna savaşı sürüyor.** Cephe Rusya'nın %18 lehine başlar. Koşul: 12 tohumda savaş bir yılın altında ezici bir ilhakla bitmiyorsa kalır; bitiyorsa cephe kuralı değil başlangıç güçleri ayarlanmaz, savaş çıkarılır ve bu belgeye yazılır.
6. **İstikrar gerçek.** Kırılgan ülkeler (Sudan, Yemen, Suriye, Haiti, Myanmar, Somali…) 20–40'ta, sağlam ülkeler (İsviçre, Norveç, Japonya…) 70–78'de başlar; geri kalanlar 60.
7. **Karakterler gerçek.** Büyük ve belirgin ülkelerin tutumu tablodan gelir (Rusya yayılmacı, İsviçre barışsever, Singapur tüccar); geri kalanı tohumdan.
8. **Ülke seçerken görünür.** Başlangıç ekranındaki özette üç satır: dostların, rakiplerin, seni koruyan; savaştaysan o da. Yazı değil, bayrak.
9. **Karışık dünya da kalır.** Aynı ekranda iki düğme: "Gerçek dünya (2025)" ve "Karışık dünya". Karışık, bugünkü başlangıçtır.

## Ne değil

- Tayvan ve Kuzey Kore veri dosyasında yok; eklenmez.
- Devlet dışı taraflar, iç savaşlar ve Gazze'deki savaş canlandırılmaz; yalnız devletler arası süren savaş vardır.
- Senaryolu olaylar yok: 2025'ten sonrası oyunun kendi akışıdır.
- Siyasi yargı yok: değerler "resmî ilişkilerin yakınlığı"nı ölçer, haklılığı değil. Kaynaklar ekranı bunun yaklaşık ve elle derlenmiş bir tablo olduğunu yazar.

## Yaklaşımlar

- **A. Elle derlenmiş, sıkıştırılmış tablo (seçilen).** Satır başına bir ülke: `TUR 80 AZE | 50 QAT PAK | −60 CYP`. Kampa da yazılabilir (`@bati`). Denetlenebilir, küçük (birkaç KB), testle korunur.
- B. Birleşmiş Milletler oy benzerliğinden hesaplamak: nesnel ama Türkiye–Azerbaycan ya da Yunanistan–Türkiye gibi ikili gerçekleri kaçırır, veri indirmeyi gerektirir.
- C. Yalnız büyük güçleri elle yazmak: ucuz, ama oyuncu herhangi bir ülkeyi seçebilir.

## Kurallar

- Taban değer `state.history`'ye yazılır; ilişki oraya geri süzülür. Antlaşma, yaptırım ve savaş eklentileri bugünkü gibi üstüne biner. Oyun, bu eklentilerin dengesinde başlar (ilk gün −40'tan −80'e kayma görünmez).
- Başlangıç antlaşmaları bugünkü sınırlara uyar: ortak sayısı, önce ticaret, enerji ihracatçısı. Testle denetlenir.
- Tedarik ağı yaptırımlardan sonra kurulur: ilk gün "tedarik kesildi" uyarısı çıkmaz.
- İlk Anlaşma başarımı başlangıçtaki antlaşmayla açılmaz.
- Ülke seçiminde oyuncunun ülkesi de tabloya uyar: ABD'yi seçen ittifaklarıyla, Ukrayna'yı seçen savaşla başlar.
- Karışık dünya bugünkü başlangıcın birebir aynısıdır (aynı tohum, aynı sonuç).
- Eski kayıtlar etkilenmez.

## Başarı ölçütleri

- 12 tohum, Gerçekçi, on yıl: yeni savaş görülen yıl ortalaması ≥ 7, en az 4; savaş kaydı en çok 80; 1/7/42 toplamı ≥ 21. Aynı ölçüt karışık dünyada değişmez.
- Silahlı ülke ilhak edilmez; NATO üyeleri birbirine savaş açmaz.
- İlk yılda Türkiye'ye anlamsız düşmanlık yok: Azerbaycan, Katar, Pakistan en dost beşte; Ermenistan ya da Kıbrıs en soğuk beşte.
- Yeni oyun kurulumu ≤ 150 ms; günlük süre artışı ≤ %10.
- Ülke seçimi özeti telefonda taşmadan görünür.
