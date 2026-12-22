# Ticaret, bağımlılık ve boğazlar

Durum: onaylandı (22 Aralık 2026). Plan yazılırken yapılan düzeltmeler en sondadır ve plan onayıyla birlikte kesinleşir. Dört aşamalı derinlik yolunun ilki (sonrakiler: nükleer caydırıcılık ve kriz tırmanması, hedefi olan yapay zekâ, istihbarat ve belirsizlik).

## Amaç ve neden

Kullanıcı oyunun gerçekçiliğini ve stratejik derinliğini üst seviyeye taşımak istiyor. Bugün ticaret tek bir büyüme yüzdesi: kimin kime ne sattığı yok, yaptırım uygulamanın bedeli hedef kim olursa olsun aynı, boğazların bir anlamı yok. Bu aşama ülkeleri birbirine muhtaç kılar. Oyuncu "kime bağımlıyım, kim bana bağımlı, yol nereden geçiyor" sorularıyla karar verir.

## Hedefler

1. Her ülkenin dört malda dışa bağımlılığı, tedarikçileri, yolu ve stoku olur ve oyuncu bunu tek ekranda okur.
2. Yaptırım, savaş ve kapanan geçitler gerçek bir akışı keser. Bedel, bağımlılığın büyüklüğüne göre iki tarafa da işler.
3. Yedi geçit kapatılabilir, abluka altına alınabilir, zorla açılabilir.
4. Yapay zekâ aynı kurallarla oynar.

## Hedef dışı

- Mal miktarı, fiyat pazarlığı ve sözleşme yönetimi (tam piyasa yaklaşımı).
- Boru hattı veya liman inşası, tek tek gemi hareketi.
- Dört mal dışındaki mallar; enflasyon ve kur.
- Sonraki üç aşamanın konuları.

## İstenmeyenler

- Oyuncunun muhasebe yapmak zorunda kalması. Hiç dokunmayan oyuncu barışta cezalandırılmaz.
- Nedeni görünmeyen ceza. Her etki kaynağıyla yazılır (ör. "Enerji kesintisi: Rusya, savaş").
- Dünyanın sürekli kapalı geçitlerle felç olması.
- Pencere yağmuru.
- Tahminî payların resmî istatistik gibi sunulması.

## Yaklaşımlar

| Yol | Artısı | Eksisi |
|---|---|---|
| **Bağımlılık ağı (seçilen)** | Az sayıyla çok karar; okunaklı | Paylar tahminî |
| Tam piyasa | En ayrıntılı | Muhasebeye kayar, dengesi en zor |
| Yalnız geçit ve yaptırım | En hızlı | Kimin kime muhtaç olduğu görünmez |

Kullanıcı bağımlılık ağını seçti. Aşağıdaki kurallar ve sayılar önerimdir.

## Ölçüm (kuralların dayanağı)

Oyunun 193 ülkelik verisiyle, oyun koduna dokunmadan bir deneme hesabı yapıldı. Üretim ağırlıkları kabaca girildi.

- **Türkiye, enerji:** baş tedarikçiler Irak %18, Rusya %17, Suudi Arabistan %15 çıktı. Azerbaycan listeye giremedi. Yalnızca coğrafya yetmiyor; bilinen büyük boru hatları için kısa bir düzeltme tablosu gerekiyor.
- **Almanya:** Rusya %27, ABD %14, Kanada %10. **Japonya:** Rusya %22, ABD %16, Kanada ve Avustralya %12. Japonya'da Rusya ve Kanada fazla, Körfez az; ağırlıklar kurulumda ayarlanmalı.
- **Hürmüz ve Boğazlar gerçek düğüm:** alternatif deniz yolu yok, kapanınca arz kesiliyor. Hürmüz'de kesinti 63 ülkede enerji ihtiyacının %3'ünü aşıyor. Boğazlar'da 7 ülke etkileniyor (Moldova %39, Bulgaristan %34, Ermenistan %27).
- **Süveyş:** kapanınca enerji kesilmiyor, yol Ümit Burnu'na uzuyor. Süveyş, Babülmendep, Malakka, Cebelitarık ve Panama bu yüzden "pahalılaştıran" geçitlerdir.
- **Hız:** yollar önbellekteyken bütün dünyanın paylarını yenilemek 4,7 ms, yolları baştan kurmak 18 ms. Ayda bir yenileme yılda yaklaşık 60 ms demek. Her gün yenileme 1,7 saniye ederdi; bir oyun yılının süre sınırı 3 saniye.
- **Tayvan veride yok** (Dünya Bankası ayrı veri yayımlamıyor). Çip arzı Güney Kore, Çin, ABD ve Japonya ağırlıklı başlar.

## Kurallar

### Mallar

| Mal | Başlangıç stoku* | Stok bitince (e = karşılanamayan ihtiyaç payı, 0–1) |
|---|---|---|
| Enerji | 45 gün | Büyüme −%10 × e / yıl; cephe yakıtı −0,5 × e |
| Gıda | 45 gün | İstikrar hedefi −60 × e puan; halk desteği hedefi −40 × e puan |
| Sanayi ürünü | 30 gün | Büyüme −%4 × e / yıl; işsizlik hedefi +10 × e puan |
| Çip | 30 gün | Ar-Ge hızı −%60 × e; 3. ve 4. nesil silah üretimi ve programları −%60 × e hızla |

*Gün, normal ithalatın kaç günlük karşılığı olduğudur.

### Bağımlılık ve paylar

- **Öz yeterlilik:** ülkenin o malda kendi karşıladığı pay. Büyük ülkeler için elle hazırlanmış tablo, diğerleri için ana ihracatından tahmin. Bağımlılık = 1 − öz yeterlilik.
- **Tedarikçi payı:** üretim ağırlığı × yol yakınlığı × ilişki × anlaşma ile orantılıdır. Ticaret anlaşması ve gümrük birliği ×1,5; enerji için enerji paktı ×2; oyuncunun öncelik verdiği tedarikçi ×2 (mal başına en fazla iki). Savaş, yaptırım ve ihracat kısıtlaması payı keser.
- **Yenileme:** her ülke payını 30 günde bir, kendi gününde yeniler. Paylar tek yenilemede farkın en çok üçte biri kadar kayar. Kesintiler ise aynı gün işler.
- **Yollar:** komşular ve tek transit ülkeli kara yolu; yoksa deniz havzaları (Karadeniz, Akdeniz, Atlantik, Kızıldeniz, Basra Körfezi, Hint Okyanusu, Pasifik) arasında en kısa yol. Kıyısız ülke bir komşusunun limanını kullanır. Transit ülke taraflardan biriyle savaştaysa kara yolu kapanır.
- **Görünüm:** ilk altı tedarikçi ayrı, kalanı "Diğer" olarak gösterilir.

### Kesinti nasıl işler

1. Kapanan payın %25'i hemen başka satıcılardan karşılanır. Bu oran 180 günde %80'e çıkar. Açık tedarikçi kalmadıysa telafi yoktur.
2. Karşılanamayan bölüm stoktan yenir.
3. Stok bitince tablodaki etki başlar. Akış dönünce etki aynı gün biter, stok yavaşça dolar.
4. Uzayan yol arzı kesmez: o malda geçitten geçen her 10 puanlık pay için yıllık −%0,05 büyüme.

**Satıcı da kaybeder:** ihracatının kesilen payı oranında, o mal ana ihracatıysa yılda en çok −%4, değilse en çok −%1 büyüme. Alıcı bulma, 1. maddedeki telafiyle aynı hızda olur.

### Yaptırım ve ihracat kısıtlaması

- **Yaptırım** bugünkü tek düğme olarak kalır, ama dört malın akışını iki yönde de keser. Bugünkü sabit bedel (%0,1) kalkar. Düğmenin yanında önce hesap görünür: "Onlara: enerji %22 açık · Sana: gıda %8 açık".
- **İhracat kısıtlaması (yeni):** tek mal, tek hedef. Yaptırımdan hafiftir: ilişki −15, diplomatik sermaye harcar. Bugünkü "enerji şantajı"nın yerini alır; eski kayıtlardaki şantajlar süreleri bitene dek enerji kısıtlaması sayılır.
- Aynı olay iki kez cezalandırılmaz: bugünkü yaptırım büyüme kaybı yarıya iner. Yaptırım ile kesintilerin toplam büyüme etkisi yılda −%6 ile sınırlanır.
- Ticaret anlaşmalarının bugünkü büyüme katkısı aynen kalır.

### Geçitler

| Geçit | Kıyıdaş (denetleyen) | Tam kapanınca enerji fiyatı hedefi |
|---|---|---|
| Türk Boğazları | Türkiye | +0,10 |
| Hürmüz | İran, Umman | +0,50 |
| Süveyş | Mısır | +0,10 |
| Babülmendep | Yemen, Cibuti | +0,10 |
| Malakka | Malezya, Endonezya, Singapur | +0,10 |
| Cebelitarık | İspanya, Fas, Birleşik Krallık | +0,05 |
| Panama | Panama | +0,05 |

Denetim, kıyıdaş ülke ilhak edilirse ilhak edene geçer. Uydu ülkenin geçidini efendisi de kapatabilir.

- **Seçici kapatma:** belirli bir ülkeye giden ve o ülkeden gelen akış durur. Savaştaki düşmana bedelsizdir. Barışta hedefle ilişki −25, itibar −5.
- **Tam kapatma:** herkes etkilenir. Geçitten geçen ihtiyacı %5'i aşan her ülkeyle, o yüzde kadar ilişki kaybı (en çok −25); tehdit +15; itibar −15. Türk Boğazları'nda barışta itibar kaybı iki kattır, çünkü ticaret gemilerinin geçişi antlaşmayla güvence altındadır. Kapalı kaldıkça her 30 günde bir diplomatik sermaye gider; sermaye bitince geçit açılır.
- **Abluka:** savaştaki ülke, düşmanından en az 2 kat güçlü donanmaya sahipse düşmanın bütün deniz ticaretini keser. Oran 1,5'in altına inince abluka kalkar.
- **Zorla açma:** kapatanın donanmasından en az 1,5 kat güçlü donanması olan ülke geçidi 90 gün herkese açar: o geçitteki bütün kapatmalar kalkar. Kapatanlarla ilişki −40 olur ve kapatan ona itibar kaybetmeden savaş açabilir.

### Oyuncunun kararları

- **Stok hedefi:** mal başına 0–180 gün. Doldurmak hazineden, tutmak yılda stok değerinin %2'si kadar gider.
- **Yerli üretim:** GSYİH'nın %0,5'i ve 365 gün karşılığında o malda bağımlılık −5 puan. Mal başına en çok 25, çipte 15 puan. Aynı anda bir program.
- **Tedarikçiye öncelik, ihracat kısıtlaması, yaptırım, geçit ve abluka kararları.**
- **Teknoloji:** Temiz Enerji enerji bağımlılığını 10, Otomasyon sanayi bağımlılığını 5 puan azaltır.

### Yapay zekâ

- Tedarikçisi payın %40'ını aşıyor ve ilişki 10'un altındaysa başka bir üreticiyle anlaşma arar, stok hedefini 90 güne çıkarır.
- Bir malda %30'dan fazla bağımlı olduğu ülkeye saldırmak ve yaptırım koymak için bugünkünden daha güçlü bir neden ister (düşmanlık eşiği 15 puan sertleşir).
- İlişki −40'ın altındaysa, hedefin bağımlılığı %15'i aşıyorsa ve kendi kaybı hedefinkinin yarısından azsa ihracatı kısıtlar.
- Geçidi savaşta düşmanına kapatır. Tam kapatmayı yalnızca kaybettiği bir savaşta düşünür.
- Geçide bağımlılığı %10'u aşan güçlü donanmalı ülke, 60 gün kapalı kalan geçidi zorla açar.

## Ekranlar

- **Ticaret penceresi** (üst çubukta düğme ve kısayol; mobilde tam ekran): her mal için bağımlılık, stok, tedarikçi listesi, yol ve durum; altında kararlar. İkinci sekme "Bana bağımlı olanlar", üçüncü sekme "Geçitler". Pencerede "Paylar oyun içi tahmindir" notu bulunur.

```
ENERJİ   dışa bağımlılık %72 · stok 45 gün          (sayılar örnek)
  Irak         %18   kara          ▲ savaş riski
  Rusya        %17   Boğazlar      ● açık
  Azerbaycan   %14   kara          ● açık
  [Stok hedefi 45 gün ▸]  [Yerli üretim başlat]
```

- **Ekonomi sekmesi:** dört malın tek satırlık özeti; tıklanınca pencere açılır.
- **Ülke paneli:** "Sen ona %…, o sana %… bağımlı" (en yüksek mal).
- **Harita:** dokuzuncu mod "Ticaret". Seçili ülkenin yolları ve bağımlılık renkleri görünür. Geçit simgeleri bu modda, kapalı olanlar her modda görünür.
- **Olay penceresi (oyunu durdurur):** yalnızca oyuncunun bir malda ihtiyacının %5'ten fazlası kesilince ve bir stok tükenince. Aynı neden 90 gün içinde yeniden pencere açmaz, bildirim olur.
- **Danışman:** tek tedarikçiye %40'tan fazla bağımlılık, 30 günün altına inen stok, riskli yol.

## Kabul ölçütleri

8 tohumda 10'ar yıl, oyuncu pasifken:

- Dünya GSYİH'sı 10 yıl sonunda bugünkü sürümden en çok %5 sapar.
- Mevcut savaş, anlaşma ve hız testleri sınırları gevşetilmeden geçer; ortalama oyun yılı en çok %10 yavaşlar.
- Tohum başına en çok 3 tam geçit kapatma.
- Türkiye ile pasif oyunda stok bitmesinden doğan ceza 10 yılın en çok birinde görülür.
- Seçilen 12 büyük ekonominin her birinde, gerçekte önde gelen en az iki enerji tedarikçisi oyundaki ilk beşte yer alır.

Senaryo testleri:

- Hürmüz bir yıl tam kapanınca enerji fiyatı 1,4'ü aşar; Japonya, Güney Kore ve Hindistan'ın büyümesi 0,5–2 puan düşer; Irak, Katar ve Kuveyt daha ağır kaybeder.
- Süveyş kapanınca hiçbir ülkede arz kesilmez, taşıma bedeli görünür.
- Boğazlar kapanınca Bulgaristan ve Moldova enerji açığı verir; Türkiye'nin itibarı ve ilişkileri düşer.
- Oyuncu en büyük tedarikçisine yaptırım koyarsa, önizlemedeki açık ile gerçekleşen açık aynıdır.

Tablolardaki katsayılar başlangıç değeridir; bu ölçütler tutana dek ayarlanabilir. Ölçütlerin kendisi değişecekse kullanıcıya sorulur.

## Yayın sırası

Her bölüm tek başına oynanabilir ve yapay zekâ payını içerir.

1. **Ağ ve kesinti:** mallar, paylar, stok, yaptırımın yeni bedeli, ihracat kısıtlaması, Ticaret penceresi.
2. **Geçitler:** kapatma, abluka, zorla açma, harita modu.
3. **Uzun vade:** yerli üretim, tedarikçi önceliği, yapay zekânın çeşitlendirmesi, danışman, son denge turu.

## Kısıtlar

- Arayüz Türkçe. Web, mobil ve masaüstü sürümleri çalışır.
- Eski kayıtlar açılır; ağ ilk günde kurulur.
- Simülasyon belirlenimlidir: aynı tohum ve kararlar aynı sonucu verir.
- İlhakta kurbanın üretimi, stoku ve geçit denetimi ilhak edene geçer; geride sahipsiz kayıt kalmaz.

## Kurucuya kalanlar

Üretim ve öz yeterlilik tablolarının son değerleri, boru hattı düzeltme tablosu, sermaye maliyetleri, simgeler, renkler, kısayol harfi ve kısa metinler.

## Plan aşamasındaki düzeltmeler

Plan yazılırken kurallar sayıyla denendi. Aşağıdakiler yukarıdaki metnin önüne geçer.

1. **Kesik tedarikçinin payı 180 gün yerinde kalır.** İlk metinde telafi ile pay kayması aynı anda işliyordu. Hesapta, ithalatın %90'ı kesilse bile 45 günlük stok hiç bitmiyordu; ceza kâğıt üstünde kalıyordu. Artık telafi tamamlanana dek (180 gün) pay kaymaz, sonra aylık en çok üçte bir hızla yeni tedarikçilere geçer. Sonuç: kesinti ithalatın yarısındaysa stok yaklaşık 200 günde, %80'indeyse 95 günde, tamamındaysa 46 günde biter.
2. **Yeniden yönlendirmenin de bedeli var (ek kural).** Stok bitmeden de kesinti hissedilsin diye, geçitlerdeki taşıma bedeli kesilen satıcıya da uygulanır: ihtiyacın kesilen her 10 puanı için yıllık −%0,05 büyüme. Baş enerji tedarikçisine yaptırım koymanın bedeli böylece bugünkü sabit %0,1'e yakın, önemsiz bir ülkeye koymanınki sıfır olur.
3. **Dünya GSYİH ölçütü 16 tohumla ölçülür.** Sınır değişmedi (±%5). Bugünkü sürümde 8 tohumluk ortalamanın kendi hatası %3,2; 16 tohumda %2,3.
4. **Stok tutma bedeli yalnızca başlangıç stokunun üstüne uygulanır.** Hiç dokunmayan oyuncu bedel ödemez.
5. **Enerji kısıtlaması, aradaki enerji anlaşmasını sona erdirir.** Aynı ülkeye hem öncelikli enerji satıp hem akışı kesmek çelişirdi.

### Geçitler bölümü (plan 13) için düzeltmeler

Geçit kuralları da önce atılacak bir prototipte denendi (16 tohum, 10'ar yıl). Plan 13'le birlikte onaylandı.

6. **Ablukanın sınırı.** İlk kuralla (yalnız 2 kat donanma) dört tohumda on yılda 38–100 abluka çıktı; bir tohumda dünya GSYİH'sı %10 düştü. Artık donanma gücü aynı anda sürdürülen ablukalara bölünür. Yapay zekâ ablukayı en az 15 gemiyle ve yalnız savaşın asıl tarafıyken kurar (sonradan katılan müttefikler kurmaz) ve hedefin donanmasından en az 3 kat güçlüyse (oyuncu için sınır 2 kat). Sonuç: tohum başına ortalama 12, en çok 16 abluka; dünya GSYİH'sı 169,5 trilyon $ (geçitsiz 170,3).
7. **Satamayan ihracatçı fiyattan kazanmaz.** Hürmüz kapanınca Irak ve Kuveyt satamadığı hâlde yüksek fiyattan kazanıyordu. Enerji fiyatının ihracatçıya katkısı yalnız satabildiği bölüme uygulanır.
8. **Çip uçakla taşınır.** Geçit ve abluka çip akışını kesmez; savaş, yaptırım ve kısıtlama keser.
9. **Yapay zekânın tam kapatması.** Yapay zekâ diplomatik sermaye harcamadığı için süre sınırı gerekir: yalnız asıl tarafı olduğu ve yarıdan fazlasını kaybettiği savaşta kapatır (hâkimiyet −50 veya altı), en çok 180 gün, sonra 3 yıl yinelemez. Sonuç: 16 tohumda toplam 10 tam kapatma, tohum başına en çok 3.
10. **Savaş kapatması savaşla biter.** Savaşta bedelsiz konan seçici kapatma barışla kendiliğinden kalkar; yoksa bedeli ödenmeden barışa taşınırdı.
11. **Panama yalnız fiyatı etkiler.** Oyunun yollarında hiçbir ülkenin barıştaki en kısa yolu Panama'dan geçmiyor; iki okyanusa kıyısı olan ülkeler kanala ihtiyaç duymuyor. Pasifik'i ikiye bölmek de denendi, en muhtaç ülke bile ihtiyacının %2,7'sini oradan aldı. Kapanınca enerji fiyatı artar, kimsenin arzı kesilmez, yolu uzamaz.

**Ölçüt değişikliği (onaylandı).** "Türkiye ile pasif oyunda stok bitmesinden doğan ceza 10 yılın en çok birinde görülür" ölçütü takvim yılıyla sayılınca bir tohumda aşılıyor: Suudi Arabistan'ın Türkiye'yi yendiği savaşta tek bir abluka yılbaşını aşıyor, yaklaşık 5 aylık ceza iki yıl sayılıyor. Yeni ölçüt: 10 yılda toplam en çok 365 gün.

### Uzun vade bölümü (plan 17) için düzeltmeler

Tasarımın sustuğu yerlerde verilen kararlar. Kullanıcı bu bölümün uygulanmasını bana bıraktı; hepsi geri alınabilir.

12. **Yerli üretimin bedeli peşindir, program iptal edilmez.** Bedel, süre ve kazanç başlamadan görünür. Temiz Enerji ve Otomasyon'un payı bir kez işlenir; eski kayıtlarda tamamlanmış teknolojinin payı da eklenir.
13. **"Payın %40'ı" ithalat içindeki paydır** ve ancak o satıcıdan gelen ihtiyaç %5'i aşıyorsa sayılır. Kimse küçük bir ihtiyaç için anlaşma aramaz.
14. **Yapay zekâ risk geçince stok hedefini başlangıca döndürür** (bütün satıcılarının payı %30'un altında ya da ilişkisi 20 ve üstü). Soğuk ilişkili bir satıcıdan ihtiyacının %30'undan fazlasını alıyorsa ve hazinesi bedelin üç katıysa yerli üretime de başlar. İlk denemede her riskli mal yetiyordu; altı yılda 175 program çıktı ve bağımlılık ağı eridi.
15. **Danışmanın üç uyarısı:** soğuk ilişkili tek satıcıdan gelen ihtiyaç %40'ı aşınca; stok 30 günün ve oyuncunun hedefinin altına inince; ihtiyacın %10'u aynı riskli yoldan gelince. Kesik malda yalnız kesinti uyarısı konuşur. Aynı anda en çok biri çıkar, tehlikeli komşu ile seçimden sonra sıralanır. Oyuncu o malda önlem aldıysa (yıldız, 90 gün ve üstü stok hedefi, süren program) hepsi susar; stok uyarısı yalnız satıcılardan biri riskliyken çıkar.
16. **Riskli yol**, oyunun kurallarıyla gerçekten kapanabilecek yoldur: ara ülkeyle ya da geçidi denetleyenle ilişkin −25'in altında, ya da denetleyen bir savaşı kaybediyor (hâkimiyet −25 ve altı). Dolaşacak başka yol varsa risk sayılmaz: korkulan olsa da mal gelir. Geçidi kapatabilen üst güç de sayılır.

**Ölçüm** (`scripts/trade-balance.ts`, 16 tohum, 10 yıl, pasif Türkiye; önceki sürüm ac56c40 ile yan yana):

| | Önce | Sonra | Sınır |
|---|---|---|---|
| Dünya GSYİH (trilyon $) | 167,1 | 171,4 | ±%5 |
| Savaş / yaptırım / kısıtlama | 60 / 166 / 9 | 64 / 175 / 8 | |
| Herkese kapatma, tohum başına en çok | 3 | 3 | 3 |
| Türkiye'de stok cezası, en kötü tohum (gün) | 0 | 107 | 365 |
| Yerli üretim programı, tohum başına ortanca / en çok | – | 14 / 230 | |
| Bir oyun yılı, tek süreç, dört koşunun ortalaması (ms) | 2018 | 2043 | +%10 |

Programlar, bir ülke büyük satıcıları ilhak edip tek satıcı hâline geldiğinde çoğalır: 230 programlı tohumda ABD 168 ülkenin asıl çip satıcısı olmuştu. Ağ erimez; dünyanın enerjide dışa bağımlılığı on yılda %27,7'den %20–24'e iner.
