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

## Uygulama sırasında verilen kararlar

1. **Blok listesi.** Körfez İşbirliği Konseyi ve ASEAN zaten oyundaydı; yalnız MERCOSUR ve ECOWAS eklendi.
2. **Rusya–Ukrayna savaşı kalıyor.** Düz kurulumda 20. günde barış, yorgunluk düzeltilince 140. günde uydulaşma çıktı. Üç gerçek eklendi: Ukrayna'nın seferberliği (880 bin), Batı kredisi ve istihbaratı, siper savaşı (`War.trenches` 0,2: cephe beş kat yavaş). Ölçülen 12 tohumun hepsinde savaş 380. günde, cephe %40 dolayındayken anlaşmayla bitiyor. *Yanılırsak:* oyuncu bu savaşı fazla durağan bulabilir; `trenches` tek sayı.
3. **Oyundan önce başlayan savaşın yorgunluğu ilk günden sayılır** (`warDays`); ekranda gerçek başlangıç tarihi görünür.
4. **Eski husumetler donuk başlar.** İlişkisi −30'un altındaki her çiftin savaş (180 gün–3,5 yıl), yaptırım ve ihracat kısıtı (60 gün–4 yıl) için tohuma bağlı bir soğukluğu var. Bu olmadan İsrail–Lübnan, Sırbistan–Kosova, Rusya–Güney Kore savaşları ilk gün, her tohumda aynı sırayla başlıyordu. Oyuncunun çiftleri savaş için bunun dışında (ilk yıl koruma süresi geçerli). İlk yeni antlaşmalar da 20–560 gün arasına yayıldı.
5. **Denizaşırı saldırıda hedefin uzak müttefikleri yarım güçle hesaba katılır** (iki dünyada da). Yapay zekâ önceden yalnız hedefin kendi gücüne bakıyordu; Çin, ABD ittifakını saymadan Japonya'ya saldırıyordu. Karışık dünyada savaş yılı 12 tohumda ortalama 8,25 (önce 7,67).
6. **Barış Mimarı zaferi hazır antlaşmaları saymaz** (`basePartners`); yoksa ABD bir yılda oturduğu yerden kazanıyordu.
7. **Nükleer programın "koruyucu bulamadım" gerekçesi yalnız düşmanlıkta geçer** (ilişki ≤ −50). Bangladeş her tohumda Myanmar yüzünden silahlanıyordu.
8. **Gerçek dünya daha sakin.** On yılda yeni savaş görülen yıl ortalama 4,3 (karışık dünyada 8,25). Ağır teste gerçek dünya için ayrı ölçüt eklendi; var olan ölçütlere dokunulmadı.
9. **Gerçek bayraklar.** Ülke seçiminde bayraklar öne çıkınca 94 ülkenin bayrağının uydurma olduğu görüldü (Somali, Mali bayrağı taşıyordu). 193 ülkenin gerçek bayrağı tek görüntüde (126 KB, flag-icons, MIT).
10. **Ülke özetinden kuvvet dökümü ve komşu adları satırları çıktı**, yerlerine bayraklı bağlar geldi.
11. **İnceleme düzeltmeleri.** Uzak müttefik artık kendi garantisini ya da blok yardımını silmiyor (hata iki dünyayı ve eski kayıtları da etkiliyordu). Yaptırım, hedefi başka bir ülkeye saldırırken kalkmaz; köklü düşmanlıkta (kök ilişki ≤ −30) ömrü ülkeden ülkeye 2–6 yıldır; ilişki düzelse de 180 günden önce kalkmaz. Seferberlik yalnız piyade getirir ve oyuncunun ordu grupları ondan sonra kurulur.
12. **İstikrarın kalıcı düzeyi var.** Tablodaki değer ülkenin kendi bütçesi ve işsizliği düşülerek bir "alışılmış düzey"e çevrilir; bu düzey on yıllık bir ölçekle 60'a yaklaşır. Kargaşadaki ülke kendiliğinden toparlanmaz, yönetimi önlem alırsa toparlanır. Yanlışsa bedeli: istikrarsız ülkeyle oynamak zorlaşır.
13. **Sınır olayı yardımcıları da sayar.** Güçlü taraf hem hedeften 1,8 kat güçlü hem de yardıma gelecekler karşısında en az denk olmalı; Rusya'nın bir sınır olayından NATO'yla savaşa girmesi böyle önlendi.
14. **Savaş ölçümü (12 tohum, düzeltmelerden sonra).** Gerçek dünya: yeni savaş görülen yıl on yılda ortalama 2,4 (0–5), savaş kaydı ortalama 9, en çok 19. Karışık dünya: 7,2 (5–9), kayıt ortalama 47, en çok 71. 5. ve 8. maddelerdeki eski sayılar hatalı güç hesabıyla ölçülmüştü. Gerçek dünya sınaması üç tohumda en az 4 yıla indirildi. Neden sakin: tehdit altındaki küçük ülkeler bir yıl içinde büyük güçlerden garanti ve ittifak buluyor.

