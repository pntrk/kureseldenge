# Çevrimiçi dünya nasıl çalışır

Ücretsiz sunucu planına sığmak için sunucu dünyayı taşımaz; yalnız **hamle defterini** tutar.

1. Oyunda şans yoktur. Aynı başlangıç ve aynı defter her cihazda aynı dünyayı verir (`src/cevrim/dunya.ts`).
2. Hamle ekranda hemen işler, en geç 1,5 saniyede demet halinde deftere yazılır (`cv_esitle`). Sırayı ve saati sunucu verir. Bağlantı yoksa telefonda bekler; aynı hamle iki kez yazılmaz.
3. Saat başında her telefon defterdeki hamleleri işleyip dünyayı bir saat ilerletir (`src/cevrim/istemci.ts`).
4. Savaş emri gün dönene kadar yalnız sahibine gösterilir.
5. Sunucu dünyayı en çok altı saatlik parçalarla kendi hesaplar (`supabase/functions/dogrula`), resmi puanı, günlük parmak izini ve kaydı yazar. Parmak izi tutmayan telefon bu kaydı indirir; yeni telefon da buradan açılır.

| Dosya | İş |
|---|---|
| `src/cevrim/hamleler.ts` | Çevrimiçi yapılabilen hamleler ve değer denetimi |
| `src/cevrim/sunucuBagi.ts` | E-posta ve şifreyle giriş, oturum, çağrılar |
| `src/harita/cevrimUi.js` | Giriş, bekleme odası, saat, hesap ekranları |
| `supabase/migrations/20261231*.sql` | Tablolar (`cv` şeması, dışarı kapalı) ve işlevler |
| `sunucu/dogrula-<sürüm>.mjs` | Doğrulamanın kullandığı derlenmiş motor |

## Kota düzeni

En çok 12 açık dünya; oyuncu başına saatte 80 hamle, istek başına 40; boşta 90 saniyede bir, arka planda hiç istek yok; iş yoksa sunucu işlevi çağrılmaz; biten dünyanın defteri 3, kaydı 14 gün sonra silinir.

## Kural değişince

Oynanışı etkileyen her değişiklikte `dunya.ts` içindeki `SURUM` bir artar. Süren dünya eski sürümle biter; eski sürümün doğrulama dosyası o sezon bitene kadar yerinde kalır. Metin ve görünüm değişikliği sürüm artırmaz.

## Denemeler

- `araclar/cevrim/sql_dene.mjs`: veritabanı kuralları, yerel Postgres kopyasında.
- `araclar/cevrim/sezon_dene.mjs <tohum> 720 20`: 20 yapay oyuncuyla tam sezon; defterden ve ara kayıttan kurulan dünya aynı mı.
- `araclar/cevrim/yerel.mjs` + `istemci_dene.mjs`: gerçek istemci kodu hızlandırılmış dünyada, kopan bağlantı ve yeni telefon dahil.

## Telefon bildirimleri

Bildirim için ayrı bir hizmet (Firebase gibi) kullanılmaz; telefon iki yolla haber verir:

- **Saati belli olanlar** telefonun kendi alarmıyla çalar, sunucuya hiç sorulmaz: savaş gününün dönmesine üç saat kala emir hatırlatması, saldırıya üç saat kala uyarı, biten araştırma, sezon başlangıcı, 40 saatlik yokluk uyarısı.
- **Sen yokken olanlar** (savaş ilanı, sınıra yığınak, teklif, barış isteği, sezon sonu) için telefon üç saatte bir `cv_haber` işlevine tek bir küçük istek gönderir. 240 oyuncuda günde yaklaşık 1.900 istektir. Android pil tasarrufu bu aralığı uzatabilir.

Planı `src/harita/haberci.js` hazırlar ve metinleri oyuncunun dilinde yazar; `app/.../bildirim/` klasörü alarmları kurar ve sorar. Neyin yeni olduğuna `HaberKarar.kt` karar verir. `cv_haber`, koltuğa ait rastgele bir kodla çalışır: kodu bilen yalnız o koltuğun özetini okur, hamle yapamaz.

Haber yalnız sunucunun doğruladığı son saatten okunur, bu yüzden birkaç saat geriden gelebilir. Ham defterden okunmaz: defterdeki hamle kural izin vermediği için boşa düşmüş olabilir (ilk üç gün savaş ilanı gibi) ve yanlış alarm verirdi. Oyuncular birbirine savaşı 24 saat önceden duyurduğu için gecikme tolere edilir.

Sınama: `GIRIS=araclar/cevrim/haber_giris.ts CIKTI=araclar/cevrim/haber node_modules/.bin/vite build -c araclar/cevrim/motor.config.mjs`, ardından `node araclar/cevrim/haber_dene.mjs`; oyuncular arası savaş duyurusu için `node araclar/cevrim/ilan_dene.mjs`; Android tarafı için `gradlew testDebugUnitTest`.

## Hesap (e-posta ve şifre)

- Pencere `src/harita/giris.js`, sunucu konuşması `src/cevrim/sunucuBagi.ts`. Şifre yalnız bellekte durur; telefonda oturum anahtarı saklanır.
- Yeni oyuncu ve dünyaya katılma e-postalı hesap ister (`cv.hesapli`). Eski misafir, süren sezonuna devam eder; e-posta ekleyince aynı kimlikle kalır.
- Supabase panelinde Authentication, Sign In / Providers, Email:
  - "Confirm email" kapalıysa hesap hemen açılır. Açıksa oyun e-postaya gelen kodu ister.
  - Yerleşik posta yalnız proje ekibine ve saatte 2 ileti gönderir. Doğrulama ve "Şifremi unuttum" için kendi posta sunucusu (SMTP) gerekir; "Confirm signup", "Change email address" ve "Reset password" kalıplarında `{{ .Token }}` bulunmalıdır.
- Uygulama dışından silme: `public/hesap-sil.html`. Google Play veri güvenliği formuna bu adres yazılır.

## Lig, günlük görev, haftalık rakip

- Kurallar `src/cevrim/lig.ts`, ekranlar `src/harita/ligUi.js`. Hesap dünyanın içindedir (`DunyaAnlik.lig`), doğrulama motoru her parçada `koltuk.lig` alanına yazar, dünya bitince `cv.lig_yaz` bir kez işler.
- Lig puanı: geçilen oyuncu başına 10; en az 8 oyuncu bitirdiyse ilk üçe 100, 60, 40; görev başına 1; rakip dönemi 20. Lig bedeli sezon başına 0, 60, 140, 220. Eşikler 0, 300, 800, 1500. Bedel hem TypeScript'te hem SQL'de yazılıdır, `sql_dene` eşitliğini denetler.
- Günün üç görevi herkese aynıdır ve gün numarasından bellidir. Rakip dönemleri 4, 11, 18 ve 25. günlerde başlar; komşu sıradakiler eşleşir, dönem içinde çok puan toplayan kazanır.
- Ölçüm (20 yapay oyuncu, tam sezon): ortalama yaklaşık 190 lig puanı, birinci 400.

Sınama: `GIRIS=src/cevrim/lig.ts CIKTI=araclar/cevrim/lig` ve `GIRIS=src/cevrim/sunucu.ts CIKTI=araclar/cevrim/sunucu` ile derlenir (çıkan `dunya.mjs` dosyaları `lig.mjs` ve `sunucu.mjs` olarak adlandırılır), sonra `node araclar/cevrim/sql_dene.mjs` ve `node araclar/cevrim/bitis_dene.mjs`. `ONAY=1 node araclar/cevrim/yerel.mjs …` e-posta kodu isteyen hesap sunucusunu taklit eder.

## Jeton, günlük destek, mağaza

- Kasa `20270102100000_cevrim_jeton.sql` içindedir. Bakiyeyi yalnız sunucu değiştirir; istemci tutar göndermez. Her hareket `cv.jeton_hareket` tablosuna yazılır.
- **Günlük destek:** hazine +6, cephane ve yakıt +4 gün, diplomasi +12 ya da süren araştırma 24 saat ileri. Günde bir ücretsiz hak gelir (en çok iki birikir); hak bitince sezon gününde bir kez 100 jetonla alınır. `cv_destek` jetonu düşer ve `destek` hamlesini aynı işlemde deftere yazar; istemci bu hamleyi kendisi yazamaz.
- **Görünüm:** bayrak çerçevesi ve unvan. Bedeller `src/cevrim/magaza.ts` ile SQL'de aynıdır, `sql_dene` denetler.
- **Satın alma:** `Odeme.kt` Google ekranını açar, makbuz `supabase/functions/satinal` işlevine gider. İşlev Google'a doğrulatır, makbuzdaki hesap özetini oyuncuyla karşılaştırır, jetonu bir kez yazar, alımı tüketir. Yarım kalan alım mağaza açılınca yeniden yollanır. İadeler günde bir `voidedpurchases` listesinden geri alınır; harcanmış jeton iade edilirse bakiye eksiye düşer.
- **Denge ölçümü:** `araclar/denge/destek_olc.mjs`, aynı akılla günde bir ücretsiz ve buna ek bir jetonlu destek. Sınır: ödeyen en çok %20 önde.

### Satışı açmak için

1. Play Console'da ödeme profili; tek seferlik ürünler: `jeton_500`, `jeton_1200`, `jeton_2600`, `jeton_6500`.
2. Google Cloud'da hizmet hesabı, Android Publisher API açık; Play Console'da bu hesaba sipariş ve finans verisi görme ile siparişleri yönetme izni.
3. Hizmet hesabının JSON anahtarı Supabase'de Edge Functions, Secrets bölümüne `GOOGLE_PLAY_ANAHTAR` adıyla konur. Depoya ve sohbete yazılmaz.
4. Deneme hesabıyla alım, iade ve kesinti sınanır, sonra `update cv.ayar set deger = 'true' where ad = 'magaza'`.

Sınama: `node araclar/cevrim/satin_dene.mjs` (sahte Google), `sql_dene`, `destek_dene`.
