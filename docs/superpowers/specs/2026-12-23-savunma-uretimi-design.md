# Savunma üretimi: teknoloji, kritik parça ve malzeme — tasarım

Tarih: 2026-12-23 · Durum: onaylandı (2026-12-23)

## Amaç

Ar-Ge'nin orduya etkisi bugün çoğunlukla görünmez bir yüzdedir. Bu çalışmayla her birim, teknolojiyle açılan parçalardan ve ticaret ağından gelen malzemeyle üretilir. Oyuncu bir birimi neden üretemediğini, parçasının kimden geldiğini ve hangi teknolojinin onu dışarıdan kurtaracağını tek bakışta görür.

## Bugün

- 83 gerçek modelin yalnızca 6'sı bir teknoloji ister. Türkiye, Altay'ı ve Akıncı'yı iki başlangıç teknolojisiyle, hiçbir dış parça almadan üretir.
- 31 teknolojinin askeri etkisi kol yüzdesidir (ör. zırhlı +%24).
- Malzeme ağında enerji, gıda, sanayi ürünü ve çip vardır. Üretimi yalnız çip eksiği yavaşlatır (3–4. nesil). Sanayi ürünü ve enerji kesintisi fabrikaya dokunmaz.
- 21 Aralık tasarımının 3. aşaması (yedek parça, model seçerek silah alma, lisans) onaylanmıştı ama kodda yoktur. Bu tasarım onu içine alır.

## Yaklaşımlar

- **A) Kritik parçalar (önerilen).** Her model dört parça ister. Parçayı ya kendi teknolojin üretir ya da bir ülkeden alırsın. Malzeme, üretimin hızını belirler. Muharebe hesabı değişmez.
- **B) Yalnız teknoloji kilidi.** Her modele bir teknoloji şartı konur. En sade yol; ama tedarik, ilişki ve yaptırım üretime bağlanmaz, Türkiye oyuna Altaysız başlar.
- **C) Tam hammadde ekonomisi.** Çelik, titanyum, patlayıcı gibi mallar 211 ülkenin ağına eklenir. En ayrıntılı yol; ama dünya hesabı ağırlaşır, denge baştan kurulur ve ekran kalabalıklaşır.

## 1. Kritik parçalar

| Parça | Yerli 3. düzey | Yerli 4. düzey | Ana malzemesi |
|---|---|---|---|
| Gövde ve zırh | Reaktif Zırh (var) | **Kompozit ve Düşük Görünürlük** (yeni) | Sanayi ürünü |
| Motor | **Yerli Motor Ailesi** (yeni) | **Turbofan ve Gemi Türbini** (yeni) | Sanayi ürünü |
| Radar ve elektronik | Uydu Keşif ve Hedefleme (var) | **AESA Radar** (yeni) | Çip |
| Mühimmat ve güdüm | **Akıllı Mühimmat** (yeni) | **Uzun Menzilli Güdüm** (yeni) | Çip ve sanayi ürünü |

- 2. düzey: Modüler Savunma Sanayii ya da ana ihracatı sanayi/teknoloji olan ülke. 1. düzey herkeste vardır.
- N. nesil model her parçadan N. düzey ister. 1. nesil genel modeller hiçbir şey istemez; hiçbir ülke silahsız kalmaz.
- **Gerçekçi başlangıç:** yaklaşık 20 üretici ülkenin başlangıç düzeyleri elle yazılır. Ör. ABD dört parçada 4; Türkiye gövde 3, elektronik 3, mühimmat 3, motor 2. Ülkenin düzeyi, başlangıcı ile teknolojisinin yükseğidir. Sayılar oyun dengesi içindir, teknik veri değildir.
- KAAN gibi 6 modelin bugünkü teknoloji şartı kalır.

### Yeni teknolojiler

| Teknoloji | Ar-Ge puanı | Önkoşul | Ek etki |
|---|---|---|---|
| Akıllı Mühimmat | 250 | Modern Piyade | Piyade +%5, SİHA +%5 |
| Yerli Motor Ailesi | 460 | Modüler Savunma Sanayii | Zırhlı +%5 |
| AESA Radar | 460 | Uydu Keşif | Hava +%5 |
| Kompozit ve Düşük Görünürlük | 460 | Reaktif Zırh | Hava +%5 |
| Uzun Menzilli Güdüm | 720 | Akıllı Mühimmat + Uydu Keşif | SİHA +%5, Deniz +%5 |
| Turbofan ve Gemi Türbini | 720 | Yerli Motor Ailesi | Hava +%5, Deniz +%5 |

Asıl ödül yüzde değil, parçanın yerlileşmesidir. Ağaçtaki her teknoloji "Açtıkları: Altay motoru yerli olur" gibi birimleri adıyla gösterir.

## 2. Parçayı dışarıdan almak

- Yerli düzeyi yetmeyen her parça için bir tedarikçi ülke gerekir: o parçada yeterli düzeyde, savaşta ya da yaptırımda olmadığın ve ilişkisi en az 0 olan. 4. nesil parça için ilişki en az 40 ya da ittifak gerekir.
- Oyun en yakın ilişkili tedarikçiyi seçer; oyuncu değiştirebilir.
- Dış parça başına fiyat +%8, süre +%10. Bedelin parça payı satıcının hazinesine gider: parça satmak gelirdir.
- Tedarikçi yoksa model kilitlenir ve nedeni ile çaresi yazılır: "Motor yok · Yerli Motor Ailesi'ni araştır ya da Almanya ile ilişkiyi 0'a çıkar".
- Üretim sürerken tedarikçi kesilirse sipariş iptal olmaz, **bekler**. Yeni tedarikçi, düzelen ilişki ya da biten teknoloji onu yeniden başlatır. Başka tedarikçiye geçmek 30 gün ekler.

Ör. Türkiye, Altay: gövde, elektronik ve mühimmat yerli; motor Almanya ya da Güney Kore'den. Almanya yaptırım koyarsa hat bekler, Kore'ye geçilir ya da Yerli Motor Ailesi hattı kalıcı olarak kurtarır.

## 3. Malzeme ve üretim hızı

- Üretim hattının hızı en eksik malzemesine bağlıdır. Hız = 1 − 0,6 × eksik; en düşük 0,4.

| Kol | Malzeme |
|---|---|
| Piyade | Sanayi ürünü |
| Zırhlı | Sanayi ürünü, enerji |
| Hava, SİHA/Füze | Sanayi ürünü, çip (3. nesilden sonra çip bugünkü gibi) |
| Deniz | Sanayi ürünü, enerji |

- **Kritik mineraller** (nadir toprak, titanyum, tungsten): 3. ve 4. nesil üretimin beşinci malzemesi. Dünya ağına eklenmez; yalnız bu üretimi yapan ülke için, gerçek üretici ülkelerden (Çin başta; Avustralya, Kazakistan, Kanada, ABD, Rusya, Kongo DC, Güney Afrika, Brezilya) hesaplanır. Yaptırım, savaş ve ihracat kısıtlaması keser. Böylece Çin'in kısıtlaması gerçek bir koz olur.
- **Savunma stoku:** oyuncu 0, 90 ya da 180 günlük mineral ve çip stoku tutar. Yıllık bedeli vardır; kesintide önce stok tükenir.

## 4. Yedek parça, lisans ve silah alımı

21 Aralık'ta onaylanan kurallar:
- Dışarıdan alınan model, satıcıyla savaşta en çok %60, yaptırımda %70, soğuk ilişkide (−25'in altı) %85 hazır kalır. Dibe yaklaşık 18 ayda iner, 3 ayda toparlanır. Güç hazırlıkla çarpılır.
- Kendi ürettiğin modelin dış parçası kesikse hazırlığın tabanı %85'tir.
- Silah alırken model seçilir; 4. nesli yalnız müttefik satar.
- Lisans: ilişki 30 ya da ittifakla, 40 adetlik paket fiyatının 3 katına. Alan ülke modeli kendisi üretir (süre +%20) ve yedek parçada bağımsız olur; üretimdeki kritik parça kuralı yine geçerlidir.

## 5. Modernizasyon

- Eldeki 1–3. nesil bir model tipi bir kez modernize edilir: güç ×1,15, bedeli yeni birim fiyatının %35'i, süre 120 gün.
- Şart: elektronik ve mühimmatta modelin bir üst düzeyi, yerli ya da tedarikçiden. Ör. F-16, 3. düzey elektronik ve mühimmatla modernize olur.
- Yeni teknoloji böylece eski orduya da yarar.

## 6. Ekran

- **Model satırı:** dört parça simgesi. Yeşil yerli, mavi dışarıdan (bayrakla), kırmızı yok. Dokununca neden ve çare; "Araştır" ya da "Tedarikçi seç" düğmesi.
- **Adet adımı:** süre ve bedelin yanında malzeme hızı, ör. "Sanayi ürünü eksik: hız %70".
- **Bekleyen sipariş:** "Altay ×50 · motor bekliyor", öneri kartı ve sarmayı durduran neden olur.
- **Teknoloji ağacı:** her askeri teknolojide açtığı birimler.
- **Ülke kartı:** sana parça satan ülkede "Altay motorun buradan" satırı; yaptırım onayında "Altay hattın durur" bedeli.
- Telefonda aynı satırlar tek sütundur. Yeni pencere açılmaz.

## 7. Yapay zekâ

Aynı kurallarla üretir: parçası kesilince bir alt nesle iner ya da silah alır, dış parçaya çok bağlıysa ilgili teknolojiye ağırlık verir, soğuk ilişkide mineral stoklar. Parça satışını kestiği ülke seçiminde bugünkü yaptırım ve kısıtlama kararları geçerlidir.

## 8. Kayıt, hız ve denge

- Eski kayıtlar açılır: düzeyler teknolojiden ve başlangıç tablosundan hesaplanır, süren siparişler parçasız sayılmaz.
- Parça ve mineral yalnız sipariş, program ya da modernizasyon olan ülkede hesaplanır; günlük dünya adımına eklenen süre en çok %3.
- Üç tohumda 10 yılda savaş ve savaş-yılı sayısı bugünkünün ±%20'si içinde. Hiçbir ordu kendiliğinden erimez.
- Rastgelelik tüketilmez; aynı tohum aynı sonucu verir.
- Teknoloji sayısı 31'den 37'ye çıkar; teknolojiye bağlı sıralama ve öncelik eşikleri yeniden ölçülür.

## Aşamalar

1. **Kritik parçalar:** 6 teknoloji, düzey tablosu, tedarikçi, bekleyen sipariş, üretim ekranı, yapay zekâ.
2. **Malzeme:** üretim hızı, kritik mineraller, savunma stoku.
3. **Yedek parça:** hazırlık, model seçerek alım, lisans.
4. **Modernizasyon.**

Her aşama tek başına oynanır ve test edilir.

## Hedef dışı

Mermi sayan cephe stoku, piyade modelleri, fabrika binaları, 211 ülkenin ağında yeni mal, model-model muharebe.

## Uygulayıcıya bırakılanlar

Başlangıç düzey tablosunun bütünü, mineral üreticilerinin payları, stok bedeli ve yapay zekâ eşikleri; yukarıdaki denge sınırları içinde.

## Uygulama notları

Uygularken verilen kararlar:

- Yedek parçada, dört parça düzeyi modelin nesline yeten ülke açığın yarısını kendisi kapatır (yaptırımda %70 yerine %85).
- Gerçek dünya başlangıcında yıllardır süren kopuklukların hazırlığı ilk günden düşüktür (ör. İran'ın F-4E'si).
- Lisans bedeli, o kolun silah paketinin 3 katıdır (80 zırhlı, 16 uçak, 3 gemi, 80 SİHA/füze); her kolda 40 adet değil.
- Modernizasyon adet adet tutulur: sonradan gelen birimler eski düzeydedir, yalnız onlar için yeniden ödenir.
- Yapay zekâ ülkelerinin hazırlığı ayda bir, stoku on günde bir hesaplanır; oyuncununki günlük ya da on günde bir.
- Lisans yalnız GSYİH'si 500 milyar $ üstündeki yapay zekâ ülkelerince, bir kez alınır.
