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
| `src/cevrim/sunucuBagi.ts` | Misafir girişi, oturum, çağrılar |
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
