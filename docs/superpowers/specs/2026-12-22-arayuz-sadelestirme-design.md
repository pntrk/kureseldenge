# Arayüzün sadeleşmesi ve oyunlaşması

Durum: onaylandı (22 Aralık 2026). Kullanıcı taslağı gördü, "yeni düzen" yolunu seçti ve bu belgeyi onayladı. Aşağıda **(öneri)** yazan kurallar taslakta görünmeyen ya da taslaktakinden farklı olan kararlardır.

## Amaç ve neden

Kullanıcının sözü: "Arayüzü derleyip toplamak ve karmaşayı arayüz içerisinde oyunsal bir şekilde pratik buton ve göstergelerle anlatmak gerekli. Çok fazla yazı vb. detayı oldu. Bu detaylarda oyuncular kaybolmamalı, görsellerle oyunlaştırılmalı."

Oyun derinleştikçe her yeni kural ekrana yazı olarak eklendi. Bugün ana ekranda aynı anda 608 kelime, 189 sayı ve 44 düğme var. Oyuncu neye bakacağını ve ne yapacağını yazıların içinden çıkarmak zorunda. Yeni arayüz üç soruyu bir bakışta yanıtlar:

1. Durumum nasıl?
2. Şimdi ne yapabilirim?
3. Yaparsam ne olur, bana neye mal olur?

Kasma ayrı bir işti; nedeni bulundu, düzeltildi ve yayında. Bu tasarım o kazancı korumak zorundadır.

## Hedefler

1. Ana ekran bir bakışta okunur: durum halkalarda ve çubuklarda, yapılacak iş kartlarda.
2. Sık yapılan işler tek tıkla biter. Her düğmenin üstünde bedeli ve etkisi simgeyle durur.
3. Bugünkü hiçbir bilgi ve eylem kaybolmaz; yer değiştirir ve "Ayrıntı"nın arkasına geçer.
4. Telefonda da aynı düzen ve aynı simgeler kullanılır.

## Hedef dışı

- Oyun kurallarının değişmesi. Simülasyon, denge ve kayıt biçimi aynı kalır.
- Yeni eylemler. Taslaktaki "Yeni satıcı" düğmesi oyunda olmayan bir eylemdir; tedarikçi önceliği sonraki ticaret aşamasıyla gelir.
- Eğitim turu, seviye, puan ve rozet sistemi.
- Eski arayüze dönüş anahtarı. İki arayüzü birden yaşatmak her yeni işi ikiye katlar.
- Başlangıç ekranı ve oyun sonu ekranı.

## İstenmeyenler

- Anlamı bilinmeyen simge yığını. Yazının yerini bilmece almamalı.
- Tek tıkla geri dönüşü olmayan zarar: savaş, ittifak ve yaptırım her zaman ikinci bir onay ister.
- Kart yağmuru. Aynı anda en çok üç kart görünür ve oyuncu bir kartı susturabilir.
- Göstergenin simülasyondan başka bir şey söylemesi. Süs için uydurma değer yoktur.
- Haritanın yeniden kasması.

## Yaklaşımlar

| Yol | Artısı | Eksisi |
|---|---|---|
| **1. Taslaktaki yeni düzen (seçilen)** | Kalabalık gerçekten azalır; harita öne çıkar; sayılar "Ayrıntı"da durur | Ana düzen yeniden kurulur |
| 2. Yalnız metinleri kısaltmak | En hızlısı | Panel ve düğme sayısı aynı kalır; kalabalık sürer |
| 3. Her şey harita üstündeki menülerde | En oyunsu görünüm | En uzunu; telefonda küçük ülkelere dokunmak zor |

Kullanıcı 1. yolu seçti. İş üç aşamada yapılır; her aşama tek başına oynanır ve ayrı yayımlanır.

## Taslak

![Ana ekran taslağı](2026-12-22-arayuz/taslak-ana.jpg)

![Ülke, ticaret ve telefon taslağı](2026-12-22-arayuz/taslak-parcalar.jpg)

Görünüm ve yerleşim için bağlayıcı olan taslaktır; değerler için bağlayıcı olan bu belgedeki kurallardır. Taslaktaki bazı bedeller örnekti: oyunda ticaret teklifi 8, Ar-Ge ortaklığı 14, elçi 10, ittifak 22 sermayedir (zorluk düzeyiyle değişir); yaptırım ve savaşın sermaye bedeli yoktur.

## Ortak dil

Bütün ekranlar aynı altı parçayı kullanır.

| Parça | Ne anlatır |
|---|---|
| **Halka** | 0–100 arası bir durum: simge, sayı, varsa yön oku |
| **On bölmeli çubuk** | Bir gücün büyüklüğü: simge, dolu bölmeler, tek kelime |
| **Etki rozeti** | Simge ve ▲/▼ ya da sayı: "bunu yaparsan şu artar" |
| **Bedel rozeti** | Şimşek ve sayı (sermaye), kasa ve tutar (para) ya da gün |
| **Eylem karosu** | Bir eylem: simge, ad, bedel, etkiler, gerekirse kilit ve nedeni |
| **Kart** | Sıradaki iş: ne oldu, etkisi, tek ana düğme, "bak" düğmesi |

Kurallar:

- **Her kavramın tek simgesi vardır** ve her yerde aynıdır: istikrar, destek, para, tedarik, sermaye, itibar, ordu, teknoloji, ilişki.
- **Simge yalnız kalmaz (öneri).** Masaüstünde menü ve halkalarda adı da yazar. Yazısı olmayan simge, üzerine gelince ya da odaklanınca adını gösterir. Telefonda halkaya dokununca açıklaması açılır. Ayarlar'da bütün simgeleri adıyla gösteren tek sayfalık "Göstergeler" bölümü bulunur.
- **Renk tek başına konuşmaz.** Yeşil iyi, sarı orta, kırmızı kötü; yanında her zaman sayı, kelime ya da işaret vardır.
- **Kilit nedenini söyler:** "ilişki yetersiz (−12)", "sermaye 6 eksik", "ateşkes 40 gün".
- **Bir düğme metni en çok üç kelimedir.** Cümle gereken açıklama "Ayrıntı"ya gider.

## 1. aşama: ana ekran

### Bugünkü parçaların yeni yeri

| Bugün | Yeni yeri |
|---|---|
| Tarih, hız düğmeleri | Sol üst |
| İstikrar, destek, hazine, sermaye, itibar | Üst halkalar |
| GSYİH, borç, askeri güç | Ülke kartının çubukları ve "Ayrıntı"sı |
| Dünya enerji fiyatı | Ekonomi panelinde (bugünkü yeri) |
| Tehdit puanı, savaş yorgunluğu | Bugünkü gibi yalnız 5 ve üstündeyken, ek halka olarak (kırmızı: tehdit 45, yorgunluk 30 ve üstü) |
| Ülke arama, Sıralama, Ayarlar | Sağ üst simgeler; arama simgesi kutuyu açar |
| Kayıt, Ses, Kaynaklar | Ayarlar penceresi |
| Ekonomi, Diplomasi, Askeri, Teknoloji sekmeleri | Sol menü; panel soldan açılır |
| Ticaret, Hedefler | Sol menü; bugünkü pencereler açılır |
| Ordu Karargâhı, teknoloji ağacı | Panelin içindeki düğme ve bugünkü kısayol |
| Danışman kartı | Alttaki eylem kartları |
| Olay günlüğü | Tek satır haber şeridi; açılınca bugünkü liste ve süzgeçler |
| 9 harita modu ve açıklaması | Sağdaki simge sütunu |
| Yakınlaştır, Dünya, Ülkem, Efekt | Harita sütununun altı; Efekt, Ayarlar'a geçer |
| Cephe şeridi, savaş afişi, bildirimler, fare ipucu kartı | Kalır; yeni düzende üst üste binmeyecek yere taşınır |

### Üst halkalar

| Halka | Doluluk | Kırmızı | Yeşil |
|---|---|---|---|
| İstikrar | 0–100 | 35 altı | 70 ve üstü |
| Destek | 0–100 | 35 altı | 60 ve üstü |
| Hazine | Hazinenin kaç aylık gidere yettiği; 12 ay ve üstü dolu | Hazine boş ya da bütçe açığı varken 3 aydan az | Bütçe fazlası var |
| Tedarik | Kesinti yoksa dolu; varsa en kısa kalan sürenin stok hedefine oranı | Stok bitti ya da 15 günden az kaldı | Kesinti yok |
| Sermaye | 0–100 | 18 altı | 70 ve üstü |
| İtibar | 0–100 | 50 altı | 65 ve üstü |

Arada kalan değerler sarıdır. Eşikler bugünkü üst çubukla aynıdır; hazine ve tedarik yenidir.

- **Hazine (öneri):** Bütün ülkeler oyuna yaklaşık 1,3 aylık parayla başlıyor, 5. yılda ortanca 15 ay oluyor. Bu yüzden renk paranın azlığına değil bütçenin yönüne bakar; yoksa oyun kırmızı bir halkayla başlardı. Bu kuralla ilk gün 193 ülkenin 189'u yeşildir.
- **Tedarik (öneri):** Taslakta "%72 dış" yazıyordu. Bu sayı yıllarca değişmediği için oyuncuya bir şey yaptırmıyor. Halka bunun yerine "Açık", "12 gün" ya da "Bitti" der; dışa bağımlılık ülke kartındaki çubukta durur.
- Yön oku yalnız günlük değişimi hesaplanan değerlerde çıkar: istikrar ve hazine.
- Halkaya tıklanınca küçük bir açıklama açılır: değer, en etkili üç neden (varsa) ve ilgili panele giden düğme.

### Ülke kartı

Seçim yokken oyuncunun ülkesi, bir ülke seçiliyken o ülke görünür. Kendi ülkene dönmek için kapat düğmesi, Esc ya da haritada kendi ülken kullanılır. Üstte bayrak, ad, rejim ve dünya güç sırası; altında altı çubuk:

| Çubuk | On bölme nasıl dolar | Kelimeler (0–3 / 4–5 / 6–7 / 8–10) |
|---|---|---|
| Ekonomi | GSYİH, 1 milyar $ ile dünyanın en büyüğü arasında logaritmik | Küçük / Orta / Büyük / Dev |
| Halk | İstikrar ile desteğin ortalaması | Huzursuz / Orta / Memnun / Memnun |
| Ordu | Askeri güç, 1.000 ile dünyanın en güçlüsü arasında logaritmik | Zayıf / Orta / Güçlü / Süper |
| Teknoloji | Teknoloji puanı | Zayıf / Orta / İleri / Öncü |
| Tedarik | Dört malda ortalama kendine yeterlik | Kırılgan / Orta / Sağlam / Sağlam |
| İtibar | Uluslararası itibar | Düşük / Orta / Yüksek / Yüksek |

Logaritmik ölçek gereklidir: düz ölçekte ekonomide 193 ülkenin 177'si hiç bölme alamaz. 1. yıl kaydında bu ölçek ülkeleri 0'dan 10'a yayıyor; Türkiye ekonomide 7, orduda 7, teknolojide 1, tedarikte 5 bölme alıyor. İtibarın kelimesi üst halkayla aynı eşikten gelir (50 altı "Düşük"). Bir mal kesikse Tedarik'in kelimesi "Kesik" olur.

Aynı kart başka ülkelerde ilişki göstergesiyle başlar. "Ayrıntı" düğmesi kartı aşağı doğru genişletir ve bugünkü bütün satırları, bayrak altı blokları ve son yıl çizgilerini gösterir.

### Sol menü ve panel

Altı düğme: Ekonomi, Diplomasi, Ordu, Ar-Ge, Ticaret, Hedefler. İlk dördü menünün yanına 380 piksellik paneli açar; bugünkü paneller bu genişlik için yapıldığından ilk aşamada içleri değişmeden taşınır. Aynı düğme ya da Esc paneli kapatır. Panel oyunu durdurmaz.

Esc sırayla açık olanı kapatır: açıklama kutusu, panel, ülke seçimi. Hiçbiri yoksa bugünkü gibi Ayarlar'ı açar.

Kısayollar: Ekonomi E ve Diplomasi D (yeni); O, T, B, H, /, Boşluk ve 1–9 bugünkü gibi.

Kırmızı rozetler bekleyen işi sayar:

| Menü | Rozet |
|---|---|
| Diplomasi | Yanıt bekleyen teklif |
| Ordu | Süren savaş |
| Ar-Ge | Boş araştırma yuvası (araştırılacak teknoloji varsa) |
| Ticaret | Tedariki kesik mal |
| Ekonomi | İstikrar, borç, boş hazine ve seçim uyarılarının sayısı |
| Hedefler | Rozet yok |

### Eylem kartları

Bugünkü danışmanın kuralları aynen kaynak olur; kartlar aynı önem sırasıyla en çok üç tanedir. Danışmana tedarik kesintisi eklenir.

| Durum | Kartta görünen | Ana düğme |
|---|---|---|
| Savaş kaybediliyor | Düşman bayrakları, güç oranı | Barış masası |
| İstikrar çöküyor | İstikrar halkası, en büyük neden | Ekonomiyi aç |
| Borç ağır / hazine boş | Oran ya da tutar | Bütçeyi aç |
| Tedarik kesik | Mal, kalan gün, neden | Nedene göre (aşağıda) |
| Tehlikeli komşu | Bayrak, güç oranı, ilişki | Elçi gönder |
| Seçim yaklaşıyor | Gün, destek / gereken destek | Ekonomiyi aç |
| Bekleyen teklifler | Bayraklar, etki rozetleri | Hepsini kabul et |
| Laboratuvar boş | Önerilen teknoloji, etkisi, süresi | Araştır |
| Ticaret fırsatı | Bayrak, etkiler, bedel | Teklif et |
| Zafer yakın | Yol, yüzde | Hedefleri aç |

- **Tek tıkla biten işler:** elçi gönder, kabul et, araştır, ticaret teklif et, yaptırımını kaldır. Öteki ana düğmeler ilgili yeri açar.
- **Teklif et** yalnız karşı taraf kabul edecekse etkindir. Sermaye ya da elçi yuvası yetmediğinde düğme kapalı durur ve eksiği yazar.
- **Hepsini kabul et (öneri)** yükümlülük getirmeyen teklifleri kabul eder: ticaret, saldırmazlık, enerji, yatırım, Ar-Ge ortaklığı ve garanti; ayrıca oyunun risk hesabı "düşük" demelidir. İttifak, üs, geçiş hakkı, istihbarat, gümrük birliği, kredi hattı ve blok daveti seni savaşa ya da bedele bağlayabildiği için tek tek onaylanır. Karışık listede düğme "3 tanesini kabul et" olur; hiçbiri uygun değilse "İncele" olur.
- **Araştır**, yapay zekânın da kullandığı seçim sırasının ilkini başlatır. Başka bir teknoloji için "bak" düğmesi paneli açar.
- **Tedarik kesik:** nedeni senin yaptırımınsa "Yaptırımı kaldır", savaşsa "Barış masası", kapalı geçit ya da ablukaysa geçitler sekmesi, değilse Ticaret açılır. Taslaktaki "Stok artır" burada yoktur: kesinti ithalatın %10'unu aşınca stok dolumu zaten durur, düğme boşa çıkardı.
- **Sonra (öneri):** kartın köşesindeki düğme o uyarıyı 30 oyun günü susturur. Kritik kartlar susturulmaz. Susturma kayda yazılmaz; oyun yeniden açılınca kart geri gelir.
- Kart yokken alan boş kalır; harita görünür.

### Haber şeridi

Son olaylardan sığdığı kadarı: tür simgesi, ülke bayrağı, kısa metin, tarih. Metin bugünkü günlükten gelir ve gerekirse kesilir. Şeride basınca bugünkü liste ve süzgeçler açılır. Abluka ve geçit kapatma kayıtları "Olay" yerine "Savaş" altında görünür.

### Harita

- Harita bütün pencereyi kaplar; öteki parçalar üstünde durur.
- Ülkeye odaklanma, menü, kart ve panelin kapatmadığı alanı ortalar. Pusula ve cephe şeridi görünür alanda kalır.
- Sağdaki sütunda dört mod durur: Siyasi, Bloklar, Askeri, Ticaret. "+" ötekileri açar. Açıklama, seçili modun yanında küçük bir kutudur; Ticaret modunda dört geçit işareti de anlatılır.

### Pencere genişliği

| Genişlik | Düzen |
|---|---|
| 1180 piksel üstü | Menü, panel, harita ve ülke kartı birlikte |
| 761–1180 | Panel açıkken ülke kartı gizlenir; iki eylem kartı |
| 760 ve altı | Telefon düzeni |

### Telefon

- Üstte altı halka (yalnız simge; dokununca değeri ve açıklaması), altında tarih, hız ve "⋯".
- Altta tek eylem kartı; yana kaydırınca sıradaki (1/3).
- En altta beş düğme: Ekonomi, Diplomasi, Ordu, Ar-Ge, Ticaret; rozetler aynı.
- "⋯" menüsünde: Ülkem, Hedefler, Haberler, Harita modu, Ülke ara, Sıralama, Ayarlar.
- Paneller bugünkü gibi alttan açılır. Ülkeye dokununca ülke kartı alttan gelir. Panel açıkken eylem kartı gizlenir.

## 2. aşama: ülke ve diplomasi

### Ülkeye dokununca

Kart şöyle değişir: ilişki göstergesi (−100 savaş ile +100 dostluk arası), güç karşılaştırması ("½ sen", "2 kat"), altı eylem karosu ve "Bütün eylemler".

| Durum | Karolar |
|---|---|
| Olağan | Ticaret, Ar-Ge ortaklığı, Elçi, İttifak, Yaptırım, Savaş |
| Savaştayken | Barış masası, Harekât odası, Yaptırım, Geçit ablukası (kurabiliyorsan) |
| Zaten yapılmış | Karo "var" işareti taşır; basınca iptal ya da geri çağırma sorulur |
| Uydun olan ülke | Savaş ve ittifak karosu yerine uydu durumu |

Karonun üç hâli vardır: **hazır**, **reddedilir** (eksik puan yazar) ve **kilitli** (neden yazar). Son ikisine basmak eylemi yapmaz, nedenleri açar. Böylece oyuncu boşa sermaye harcamaz.

**Onay:** ittifak, yaptırım ve savaş ikinci adımda bir özet gösterir: solda kazanç, sağda kayıp, altta tepki verecek ülkelerin bayrakları. Savaş özeti bugünkü risk bilgilerini (arazi, tehdit artışı, hami, koalisyon, bozulan pakt) simgeyle anlatır. Yaptırım özeti iki tarafın mal kaybını gösterir.

"Bütün eylemler" bugünkü kalan işleri aynı karolarla ve beş başlıkta toplar: Ekonomi, Savunma, Bilim, Baskı, Yardım.

### Diplomasi paneli

Dört kutu: **Gelen** (teklifler, her biri bayrak, etkiler, kabul / ret), **Elçiler** (yuvalar, dolu ve boş), **Bloklar** (amblem, sadakat çubuğu), **Anlaşmalar** (tür simgesi başına ülke bayrakları). Bugünkü listeler ilgili kutunun "Ayrıntı"sındadır.

## 3. aşama: ticaret, ordu, Ar-Ge ve ekonomi

- **Ticaret:** her mal bir pil. Doluluk stok günü, hedefi pilin üstündeki çizgi; çizgi sürüklenince hedef değişir ve bedeli yazar. Altında tedarikçi bayrakları ve payları; kesik olan gri ve ✕. Yedi geçit bir hat üstünde ışık: açık ✓, herkese kapalı ✕, bazılarına kapalı ◐, donanmayla açık tutulan çapa; senin denetimindekiler ayrıca kilit simgesi taşır. Işığa basınca o geçidin eylemleri karolarla açılır.
- **Ordu:** beş kuvvet, bugünkü görselleri ve on bölmeli çubuklarıyla. Süren her savaş bir cephe çubuğu. Üretim üç adımdır: kuvvet, model, adet; ardından bedel ve gün. Birlik grupları ve işgal bölgeleri "Ayrıntı"da.
- **Ar-Ge:** yuvalar dolum halkası olarak; boş yuvada önerilen üç teknoloji karosu. Ağaç bugünkü penceredir.
- **Ekonomi:** gelir ve gider karşılıklı iki çubuk, altında net sonuç; vergi ve dört harcama kaydırıcısı, her birinin yanında neyi artırıp azalttığını gösteren rozetler. Değişim dökümü ve makro sayılar "Ayrıntı"da.
- **Hedefler:** zafer yolları halkalar olarak; en yakını önde. Uzun dönem grafiği "Ayrıntı"da.

## Bekleyen küçük kusurların yeri

Geçitler incelemesinde ertelenen dokuz kusur bu işin içinde biter.

| Kusur | Aşama |
|---|---|
| Abluka ve kapatma kayıtları "Olay" altında | 1 |
| Ticaret haritasının açıklamasında geçit işaretleri yok | 1 |
| Yersiz kod açıklaması ve fazla boş satır | 1 |
| Savaş panelinde zorla açma sonrası geçersiz ceza uyarısı | 2 |
| İkinci abluka ilkini uyarısız bitiriyor | 3 |
| "Zorla aç" nedensiz kapalı | 3 |
| Başka denetleyici hâlâ kapatırken "açıldı" metni | 3 |
| Donanması olmayana karşı anlamsız güç oranı | 3 |
| Ret metninde yuvarlama çelişkisi | 3 |

## Kabul ölçütleri

Sayımlar 1. yıl Türkiye kaydıyla, masaüstünde 1440×900 ve telefonda 390×844 pencerede yapılır.

| Ölçüt | Bugün | Hedef |
|---|---|---|
| Ana ekranda kelime | 608 | en çok 80 |
| Ana ekranda sayı | 189 | en çok 40 |
| Ana ekranda düğme ve denetim | 44 | en çok 36 |
| Ekonomi paneli, ilk görünüm (3. aşama) | 94 kelime | en çok 45 |
| Ordu paneli, ilk görünüm (3. aşama) | 107 kelime | en çok 45 |
| Ticaret, ilk görünüm (3. aşama) | 174 kelime | en çok 60 |

- Bugün yapılabilen her eylem yapılabilir. Sık işler (teklif kabulü, araştırma, ticaret teklifi, elçi) en çok iki tıktır.
- 2. ve 3. aşamadaki panellerin ilk görünümü 1440×900'de kaydırma istemez.
- Hiçbir genişlikte ve metin ölçeğinde üst üste binen ya da taşan parça yoktur (360, 390, 768, 1024, 1180, 1440, 1920 piksel).
- **Akıcılık:** aynı ölçüm düzeneğinde 4x hızda en az 50 kare/sn (bugün 54–55); efektler kapalıyken boşta duran oyun işlemciyi meşgul etmez.
- Klavyeyle her düğmeye ulaşılır; ekran okuyucu her simgenin adını okur; telefonda dokunma alanı en az 44 piksel.
- Mevcut testler geçer; değişen metinleri denetleyenler yeni metne uyarlanır, davranış denetleyenler korunur.
- Eski kayıtlar açılır.

## Kısıtlar

- Türkçe arayüz; web, telefon ve masaüstü sürümleri çalışır.
- Çatı kütüphanesi eklenmez. Simgeler satır içi çizimdir; dışarıdan dosya ya da yazı tipi indirilmez.
- Harita üstündeki parçalarda bulanıklaştırma kullanılmaz: haritanın her karesinde yeniden hesaplanır ve kasmayı geri getirir. Zemin yarı saydam düz renktir.
- Halka, çubuk ve kart yalnız değeri değişince yenilenir; her gün baştan kurulmaz. Kurulan düğme, süren tıklamayı yutmaz.
- Gösterge hesapları arayüzden ayrı, durumu değiştirmeyen fonksiyonlardır ve tek başına test edilir.
- "Hareketi azalt" ayarı açıkken dolum ve geçiş hareketleri olmaz.

## Yayın sırası

1. **Ana ekran:** halkalar, ülke kartı, sol menü, eylem kartları, haber şeridi, harita sütunu, telefon düzeni. Panellerin içi bugünkü gibi.
2. **Ülke ve diplomasi:** eylem karoları, onay özeti, diplomasi kutuları.
3. **Ticaret, ordu, Ar-Ge, ekonomi, hedefler:** panel içleri.

Her aşamanın kendi planı olur, bitince ekran görüntüleriyle gösterilir ve ana dala ancak kullanıcı isterse birleşir.

## Kurucuya kalanlar

- Dosya ve bileşen adları, stil dosyasının bölünmesi, eski düzenin stillerinin temizlenmesi.
- Simgelerin tam çizimi (taslaktaki çizgi biçimi korunur), geçiş süreleri, boşluklar.
- Haber metinlerinin nereden kesileceği ve şeritte kaç haber görüneceği.
- Hangi etki rozetinin hangi anlaşmada görüneceği: anlaşmanın oyundaki gerçek etkisinden çıkarılır, en çok üç rozet.
