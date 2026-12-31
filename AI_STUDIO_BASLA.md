# Küresel Denge: Canlı Harita

Three.js ile çizilen gerçek dünya haritası üzerinde oynanan, yedi dilli bir strateji oyunu. Bu dosya projeyi devralan yapay zekâ ve geliştirici içindir.

## Çalıştırma

`npm install`, sonra `npm run dev` (3000 portu). `npm run build` derler, `npm run lint` türleri denetler. API anahtarı ya da sunucu gerekmez.

## Klasörler

| Yer | Ne var |
| --- | --- |
| `index.html` | Sayfa iskeleti: üst çubuk, menü, panel, ülke seçimi |
| `src/harita/sahne.js` | 3B sahne: arazi, deniz, kamera, ordular, dokunma, zaman akışı |
| `src/harita/panel.js` | Paneller: ordu, diplomasi, kaynak, bilim, sıralama, sezon, ülke sayfası |
| `src/harita/cephe.js` | Savaş cephesi ve el değiştiren toprağın çizimi |
| `src/harita/modeller.js` | Tank, uçak, gemi modelleri |
| `src/harita/stil.css` | Bütün görünüm |
| `src/motor/motor.ts` | Harita ile oyun kuralları arasındaki köprü; `dunyaKur(ülke, tohum)` oyunu başlatır |
| `src/sim/` | Oyun kuralları: savaş, diplomasi, ticaret, araştırma, yapay zekâ ülkeleri |
| `src/motor/kabine.ts` | Otonom kabine: beş bakan, siyasi ton, hazine tabanı |
| `src/sim/sru/` | Ulusal tesisler, cephane ve yakıt, füzeler, spot pazar |
| `src/i18n/` | Çeviri çekirdeği ve altı sözlük (Türkçe metin anahtardır) |
| `src/data/`, `src/motor/dunya.json` | Ülke verileri, komşuluklar, başlangıç ilişkileri |
| `public/` | Arazi görselleri (`p{x}_{y}.webp`, `dunya_*.webp`) ve ülke sınırları (`ulkeler.json`) |
| `docs/SEZON_TASARIMI.md` | Mobil sezon tasarım taslağı. Kesinleşmedi; oyunla çeliştiği yerde bu dosya geçerlidir |

## Bozulmaması gereken kararlar

- 40 seçilebilir ülke var ve hepsi eşit başlar (100 puan). Oyun tek bir ülkeyi merkeze almaz.
- Kuzey Kıbrıs Türk Cumhuriyeti haritada ülke olarak görünür.
- Oyuncuya milyon, milyar ya da dolar gösterilmez; değerler sade puandır.
- Sezon 30 gündür. Ülkeler oyuncunun saldırısına karşılık verir.
- Barış: cephe %10'dan fazla kaydıysa kaybeden beyaz barış alamaz. Ya işgal edilen toprağı bırakır ya da tazminat öder veya silahsızlanır.
- Araçlar uzaktan küçük, yakınlaşınca büyük görünür.
- Oyun yedi dildedir (aşağıya bak), önce telefon ekranı (375 piksel) düşünülür, emoji simge kullanılmaz.

## Dil kuralları

- Kodda Türkçe metin yazılır ve `tx(...)` içine alınır: `tx('Ticaret')` ya da tx`${ad} ile savaş başladı`. Türkçe metin anahtardır.
- Yeni metin `src/i18n/` içindeki en, de, es, fr, pt ve id dosyalarının hepsine eklenir. Değişkenler {0}, {1} olur; çoğul biçimi {0|day|days}. Eksik metin Türkçe görünür.
- Türkçe metni değiştirirsen sözlüklerdeki anahtarı da değiştir.
- Çevrilmiş metin karşılaştırılmaz; gerekiyorsa `original(...)` kullanılır. Büyük/küçük harf için `upper` ve `lower`.
- Yüzdeler `panel.js` içinde `yz(n)` ile yazılır.

## Teknik uyarılar

- Bir dosyanın `-1` ekli kopyasını oluşturma; var olan dosyayı değiştir.
- Oyuncuya gösterilen günlük net (`icYonetimOzet`), `stepEconomy` ile aynı hesabı kullanır. Yeni bir gider eklersen ikisine de ekle.
- Android için `npm run build` çıktısı `app/src/main/assets/www` içine kopyalanır.

- `public/` içindeki görselleri yeniden adlandırma, küçültme ya da yer tutucuyla değiştirme. Harita bu adlarla yükler.
- `three` sürümü 0.188.0 olarak sabittir.
- `sahne.js` ve `panel.js` sıkışık yazılmıştır. Baştan yazma; küçük ve hedefli değişiklik yap.
- React ya da başka bir çatı ekleme; oyun düz modüllerle çalışır.

## Henüz yok

İller, çevrimiçi oyun, satın alma. Gerçek telefonda denenmedi.

## Yapıştırmaya hazır ilk istek

> AI_STUDIO_BASLA.md dosyasını oku. Projeyi olduğu gibi çalıştır, baştan yazma ve public klasöründeki dosyalara dokunma. Çalıştığını doğruladıktan sonra oyunun nasıl işlediğini kısaca özetle ve benden ilk değişikliği iste.

## Veri kaynakları

Yükseklik: Terrain Tiles (AWS). Uydu görüntüleri: NASA GIBS.
