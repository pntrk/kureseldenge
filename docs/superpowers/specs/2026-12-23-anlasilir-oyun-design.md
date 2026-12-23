# Anlaşılır, bulunabilir, canlı oyun

**İstek:** Oyuncu pratik oynasın, hamlesinin nedenini ve sonucunu anlasın, aradığını kolayca bulsun; görsel canlandırmalar daha ilgi çekici olsun.

## Bugünkü tıkanmalar
- Arama yalnız ülke buluyor. Maliye, Konsey, Seçimler, teknoloji ağacı gibi pencerelere iki üç adımda gidiliyor.
- Altı halkadan dördü neden değiştiğini söylemiyor; hiçbiri ne yapılabileceğini söylemiyor.
- Hamlenin önizlemesi var, sonrası "Tamam" kartından ibaret.
- Yeni oyuncuya ilk adımı gösteren bir şey yok.
- Haritada savaş dışında olan biten görünmüyor; arayüz geçişsiz.

## Yaklaşım
Seçilen: var olan ekranların üstüne ince katmanlar (arama, neden kutusu, hamle defteri, rehber, efekt katmanı). Elenenler: ayrı öğretici senaryo (bakımı pahalı, asıl oyunu öğretmez) ve ekranları baştan kurmak (son arayüz çalışması yeni oturdu).

## Parçalar
1. **Bul** (`game/finder`, `ui/finder`): ülke, pencere, eylem, harita modu ve kavram tek kutuda. Eş anlamlılar ("borç", "enflasyon", "veto"). "Rusya yaptırım" ülke kartını o eylemin özetiyle açar. Boşken bütün pencerelerin kısa yolu.
2. **Neden ve çare** (`game/causes`): her halkanın kutusunda en etkili nedenler, son 90 günün çizgisi ve duruma uyan en çok üç çare düğmesi.
3. **Hamle defteri** (`game/journal`): oyuncunun hamlesi anında etkisini rozetlerle bildirir, o günkü değerler kayda geçer; 90 gün sonra ne değiştiği bildirilir. Haberler panelinde "Hamlelerin" sekmesi. Değişim "o günden beri" diye yazılır: tek nedeni hamleymiş gibi sunulmaz.
4. **İlk adımlar** (`ui/guide`): yeni oyunda altı adım, ekrandaki gerçek düğmeyi halkayla gösterir; yapınca ilerler, geçilebilir, bir kez gösterilir, "Bul"dan yeniden açılır.
5. **Dünya efektleri** (`game/mapEffects`, `map/worldFx`): anlaşma yayı, yaptırım ve savaş darbesi, olay/seçim/teknoloji halkası, tepki veren ülkelerin yeşil/kırmızı yanması, seçilen ülkenin parlaması. Oyuncununki öne alınır; aynı anda en çok on efekt, dört yazı.
6. **Arayüz hareketi** (`motion.css`): pencere, çekmece, kart, bildirim geçişleri; halkanın dolması ve değişen değerin yükselen farkı.

## Kurallar
- Simülasyon değişmez, `state.rng` tüketilmez; `state.moves` yalnız arayüz kaydıdır, eski kayıtta yoktur.
- Sürekli dönen arayüz canlandırması yok; harita döngüsü yalnız oynayan bir şey varken çalışır.
- "Hareketi azalt" ve Ayarlar'daki anahtar hepsini kapatır.
