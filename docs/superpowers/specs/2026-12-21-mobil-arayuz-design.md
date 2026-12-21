# Mobil ve web arayüzü — tasarım

Tarih: 2026-12-21 · Durum: onaylandı (kısa tasarım)

## Amaç

Oyunun linki paylaşıldığında çoğu kişi telefondan açacak. Oyun telefonda da rahat
oynanabilmeli; masaüstü düzeni zaten sağlam, korunur. Oyun içeriğini derinleştirmek
bir sonraki aşamanın işi, bu çalışmanın kapsamı dışında.

## Bugünkü durum

- Oyun ekranı CSS grid: `hud` / `map` / `side` / `log` (`src/style.css`, `.game`).
  900 px altında bunlar alt alta diziliyor; sağ panel içeriği ekrandan taşıyor,
  hız ve göstergeler için yukarı kaydırmak gerekiyor.
- Sağ panel = ülke kartı (`countryPanel`) + dört sekme (`createTabs`: Ekonomi,
  Diplomasi, Askeri, Teknoloji) (`src/main.ts`).
- Büyük pencereler: Ordu Karargâhı, Harekât Odası, Ar-Ge, Sıralama, Kayıt.
- Harita `d3-zoom` kullanır; dokunmatik yakınlaştırma/kaydırma desteklenir.

## Hedefler

**Telefon (dikey, ~360–430 px genişlik):**
- Harita tüm ekranı kaplar; parmakla yakınlaştırma ve kaydırma.
- Üstte tek, ince şerit: tarih, duraklat/hız, hazine, istikrar.
- Altta sekme çubuğu: Ülke · Ekonomi · Diplomasi · Askeri · Ar-Ge · Günlük.
  Dokununca ilgili panel aşağıdan açılır: yarım yükseklikte durur (harita görünür),
  yukarı çekince tam ekran olur, aşağı çekince ya da aynı sekmeye dokununca kapanır.
- Haritada bir ülkeye dokunmak alt paneli o ülkenin kartıyla açar.
- Karargâh, Harekât Odası, Ar-Ge, Sıralama ve Kayıt pencereleri tam ekran açılır;
  iç sekmeleri yatay kaydırılır.
- Başlangıç ekranı: önce arama ve liste; bir ülkeye dokununca özet aşağıdan açılır,
  "Yönetimi Devral" düğmesi her zaman görünür.
- Hiçbir içerik yatay olarak ekrandan taşmaz; dokunma hedefleri en az ~40 px.

**Masaüstü:** Düzen aynen kalır. Yalnızca gözden kaçan hizalama/taşma kusurları
düzeltilir.

## Hedef dışı

- Oyun mekaniği, denge, yeni içerik (sonraki aşama).
- Telefonu yatay tutma için ayrı bir düzen (yatayda masaüstü/tablet düzenine yakın
  davranması yeterli).
- Uygulama mağazası / PWA kurulumu.

## Yaklaşımlar

1. **Aynı bileşenler, mobilde farklı kabuk (seçilen).** Paneller (ekonomi, diplomasi,
   askeri, teknoloji, ülke kartı, günlük) aynı kalır; telefonda bunları alt sayfa
   içinde gösteren bir kabuk ve alt sekme çubuğu eklenir. Ekran genişliğine göre
   (`matchMedia`) masaüstü veya mobil kabuk kullanılır. Tek kod tabanı, testli
   paneller korunur.
2. **Yalnızca CSS ile yeniden düzen.** Ucuz ama alt sayfanın sürüklenmesi, sekme
   durumu ve "ülkeye dokununca paneli aç" davranışı CSS ile yapılamaz.
3. **Ayrı mobil arayüz.** En esnek ama paneller iki kez yazılır ve bakım ikiye katlanır.

## Builder'a kalan

- Alt sayfanın sürükleme eşikleri ve animasyonu.
- Kırılım noktası (öneri: 760 px altı telefon düzeni).
- Hangi HUD öğelerinin telefonda bir "Daha fazla" menüsüne taşınacağı
  (Sıralama, Kayıt, Ses, Kaynaklar, efekt düğmesi).
- Doğrulama: Playwright ile iPhone 13 ve 1440×900 ekran görüntüleri; mevcut testler
  geçmeye devam eder, alt sayfa ve sekme çubuğu için yeni bileşen testleri.
