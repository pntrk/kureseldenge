# Oyun derinliği: ülke kimliği, enerji, iç siyaset, olaylar — tasarım

Tarih: 2026-12-21 · Durum: onaylandı (kullanıcı: "harika öneriler, uygula")

## Amaç

Askeri sistem derin, ama ekonomi ve iç siyaset tek birkaç sayıdan ibaret; ülkeler
birbirine benziyor ve 11 olay türü kısa sürede tekrara düşüyor. Bu çalışma her ülkeye
bir kimlik (ne ürettiği, nasıl yönetildiği) verir, bu kimliği ekonomiye, siyasete ve
olaylara bağlar. Oyuncu Suudi Arabistan'la Almanya'yı oynarken farklı dertlerle
uğraşmalı.

## Bugünkü durum

- `Country`: nüfus, GSYİH, işsizlik, istikrar, vergi, 4 harcama kalemi, hazine, borç,
  ordu, doktrin, teknolojiler (`src/sim/types.ts`). Eksik alanları
  `ensureCountryFields` (`src/sim/military/units.ts`) doldurur; kayıtlar
  `migrateState` (`src/game/storage.ts`, sürüm 3) ile bundan geçer.
- Ekonomi günlük: büyüme, bütçe, işsizlik ve istikrar "Reason" listeleriyle
  (`stepEconomy`, `src/sim/economy.ts`); dışarıdan ek büyüme/istikrar nedenleri alır
  (`tick`, `src/sim/game.ts`). Bu nedenler ekonomi panelinde zaten gösteriliyor.
- Olaylar: `EVENTS` kataloğu + `applyEvent` içinde türe göre `switch`
  (`src/sim/events/`); dünyada günde %10, oyuncuya yılda ~4 olay; seçenekli olaylar
  oyuncuya karar penceresi olarak gelir (30 günde en fazla bir).
- Ticaret anlaşması büyümesi ve yaptırım kaybı `diplomaticGrowth`
  (`src/sim/diplomacy/effects.ts`).

## Hedefler

### 1. Ülke kaynakları (ana ihracat)

- Altı kaynak: **Petrol, Doğalgaz, Tarım, Sanayi, Teknoloji, Turizm**
  (`oil | gas | agriculture | industry | tech | tourism`).
- Her ülkenin 1–3 ana ihracatı olur: `Country.exports: ResourceId[]`.
- Veri: elle hazırlanmış tablo (`src/data/resources.ts`), gerçek dünyaya kabaca uygun,
  en az ~90 önemli ülke. Tabloda olmayan ülkeye kural: nüfusu < 1,5 milyon kıyı
  ülkesi → Turizm; kişi başı GSYİH ≥ 30 bin $ → Sanayi + Teknoloji;
  ≥ 8 bin $ → Sanayi + Tarım; altı → Tarım.
- Etkiler (yıllık büyümeye eklenen nedenler):
  - Enerji ihracatçısı (petrol/doğalgaz): `+0,04 × (enerjiFiyatı − 1)` —
    yüksek fiyat kazandırır, düşük fiyat kaybettirir. Etiket "Enerji fiyatı".
  - Enerji ithalatçısı (ikisi de yok): `−0,015 × (enerjiFiyatı − 1)`.
  - Sanayi: ticaret anlaşması büyümesi ×1,5.
  - Teknoloji: Ar-Ge hızı ×1,15.
  - Turizm: istikrar ≥ 60 ve savaşta değilse +%0,5/yıl; savaştaysa −%1,5/yıl.
  - Tarım: sürekli bir büyüme etkisi yok; kuraklık ve bereketli hasat olayları
    yalnızca tarım ülkelerine gelir.
- Ülke kartında "Ana ihracat: Petrol · Doğalgaz" satırı.

### 2. Dünya enerji fiyatı

- `GameState.energyPrice` (1,0 = normal; 0,5–2,5 arası) ve
  `GameState.energyShock` (olaylardan gelen geçici sapma).
- Hedef fiyat = `1 + 0,08 × (enerji ihracatçısı bir ülkenin taraf olduğu savaş sayısı,
  en fazla 5) + 0,04 × (büyük ekonomilerin [dünya GSYİH payı ≥ %1] enerji
  ihracatçılarına uyguladığı yaptırım sayısı, en fazla 5) + energyShock`.
- Fiyat her gün hedefe %2 yaklaşır; `energyShock` her gün %1 sönümlenir.
- HUD'da "Enerji 1,24×" göstergesi (masaüstü; dar ekranda gizlenebilir). Ekonomi
  panelinde bir satır: fiyat ve ülkeye etkisi.
- Yaptırım daha çok acıtır: hedef ülke enerji ithalatçısıysa ve yaptırım uygulayanlar
  arasında enerji ihracatçısı varsa yaptırım kaybı ×1,5.

### 3. Rejim ve iç siyaset

- `Country.regime: 'democracy' | 'hybrid' | 'authoritarian'` — elle tablo
  (`src/data/regimes.ts`), kabaca gerçek dünyaya uygun; tabloda yoksa `hybrid`.
- `Country.support` (halk desteği, 0–100, başlangıç 55).
  - Her gün hedefe %1 yaklaşır. Hedef = `55 − 1,5 × (işsizlik − 6)
    − 60 × max(0, vergi − 0,30) + 0,3 × (istikrar − 50) + savaş etkisi`;
    savaş etkisi: savaşın ilk 90 günü +5 (bayrak etrafında toplanma), sonra
    savaş başına −8 (savaş yorgunluğu, en fazla −20).
  - İstikrara etkisi: günlük istikrar nedeni "Halk desteği"
    `0,02 × 0,25 × (destek − 50)`; otoriter rejimde düşük destekte (< 50) ×2.
- Seçimler (demokrasi: 4 yılda bir = 1460 gün; hibrit: 5 yılda bir = 1825 gün;
  otoriter: yok). İlk seçim günü ülke kimliğinden türetilen sabit bir kaydırmayla
  dağıtılır; `Country.nextElection: number | null`.
  - Destek ≥ 45 (hibrit: ≥ 35) → iktidar kazanır: istikrar +5, destek +5.
  - Altındaysa iktidar değişir: istikrar −8; vergi oranı ve harcamalar varsayılana
    (vergi %25, sağlık %6, eğitim %5, altyapı %4, ordu mevcut değerin %80'i)
    doğru yarı yarıya çekilir; destek 55'e sıfırlanır. Oyuncu için de aynısı
    (oyun bitmez; politikaların zorla değişmesi cezadır).
  - Oyuncu ülkesinin ve komşularının seçimleri günlüğe yazılır.
- Otoriter rejimde destek < 30 iken darbe olayı uygun olur (bugünkü istikrar < 35
  koşuluna ek).
- Yapay zekâ: destek < 40 ve seçime ≤ 365 gün kaldıysa vergiyi 2 puan indirir ya da
  sağlığı 1 puan artırır.

### 4. Olaylar: 11 → 36

Yeni olaylar ülke kimliğine bağlıdır (kaynak, rejim, enerji fiyatı, destek).
Yeni olaylar veriyle tanımlanır: her seçenek bir etki listesi taşır (anlık GSYİH
yüzdesi, istikrar, destek, süreli büyüme, hazine/borç payı, karşı ülkeyle ilişki,
enerji şoku, işsizlik, sonraki zincir olayı). Eski 11 olay olduğu gibi kalır.

Yeni olaylar (19) — uygunluk koşulu ve seçenekler (ilk seçenek yapay zekânın seçimi):

| Olay | Kime | Seçenekler / etki |
|---|---|---|
| OPEC kesinti kararı | petrol | Kesintiye katıl: enerji şoku +0,25, istikrar +2 · Reddet ve pompala: büyüme +%1/yıl 180 gün, petrol ihracatçılarıyla ilişki −10 → zincir: *OPEC misillemesi* (60 gün sonra) |
| Kaya gazı devrimi | doğalgaz veya petrol, kişi başı ≥ 20 bin $ | enerji şoku −0,2, büyüme +%1/yıl 365 gün (seçeneksiz) |
| Boru hattı anlaşması | doğalgaz; karşı: enerji ithalatçısı komşu | İmzala: karşıyla ilişki +20, büyüme +%0,8/yıl 730 gün · Reddet: hiçbir şey |
| Enerji krizi | ithalatçı, fiyat ≥ 1,4 | Sübvansiyon: hazine −GSYİH %1, destek +3 → zincir: *Sübvansiyon faturası* (180 gün) · Fiyatı yansıt: destek −8, büyüme −%1/yıl 180 gün |
| Kuraklık | tarım | Çiftçiye destek: hazine −GSYİH %0,5 · Piyasaya bırak: destek −6, büyüme −%1,5/yıl 270 gün |
| Bereketli hasat | tarım | büyüme +%1/yıl 365 gün, destek +3 |
| Turizm patlaması | turizm, istikrar ≥ 55 | büyüme +%1,5/yıl 365 gün |
| Turist kaçışı | turizm; savaşta ya da istikrar < 40 | büyüme −%2/yıl 365 gün, işsizlik +1 |
| Fabrika grevi | sanayi | Ücretleri artır: hazine −GSYİH %0,3, destek +4 · Bastır: destek −6, istikrar −3 → zincir: *Grev dalgası* (60 gün) |
| Teknoloji devi doğdu | teknoloji | büyüme +%1,2/yıl 730 gün |
| Siber saldırı | herkes | Karşı operasyon: hazine −GSYİH %0,2, rastgele bir rakiple ilişki −15 · Sessiz kal: GSYİH −%0,5, istikrar −3 |
| Yatırım dalgası | istikrar ≥ 65, savaşta değil | büyüme +%1/yıl 365 gün |
| Yolsuzluk skandalı | demokrasi/hibrit | Bakanı görevden al: istikrar −3, destek −3 · İnkâr et: destek −4 → zincir: *Skandal büyüyor* (%50, 120 gün) |
| Kitlesel protestolar | destek < 40 | Diyalog: vergi oranı −2 puan, destek +6 · Sert müdahale: istikrar +4, destek −10; demokrasiyse tüm demokrasilerle ilişki −5 → zincir: *Huzursuzluk geri döndü* (90 gün) |
| Seçim vaatleri | demokrasi, seçime 60–240 gün | Popülist paket: borç +GSYİH %2, destek +10 → zincir: *Faturalar geldi* (seçimden 30 gün sonra) · Sorumlu bütçe: destek −2 |
| Yolsuzluk ağı | hibrit/otoriter | Soruşturma: istikrar −4, büyüme +%0,5/yıl 730 gün · Göz yum: büyüme −%0,8/yıl 730 gün |
| Reform hareketi | otoriter | Aç: destek +8, istikrar −6 · Bastır: destek −8, istikrar +3 |
| Ulusal başarı (spor/bilim) | herkes | destek +6 (seçeneksiz) |
| Beyin göçü | işsizlik ≥ 10 veya destek < 35 | büyüme −%0,7/yıl 730 gün |

Zincir olayları (6) — yalnızca bir önceki seçimin sonucu olarak gelir, rastgele çekilmez:
*OPEC misillemesi* (enerji şoku −0,15, kaynak ülke büyüme −%1/yıl 180 gün),
*Sübvansiyon faturası* (borç +GSYİH %1, destek −3),
*Grev dalgası* (GSYİH −%0,5, işsizlik +1, destek −4),
*Skandal büyüyor* (destek −12, istikrar −4),
*Huzursuzluk geri döndü* (istikrar −6, destek −5),
*Faturalar geldi* (borç +GSYİH %1, büyüme −%0,5/yıl 365 gün).

- Zincirler `GameState.scheduledEvents: { kind, countryId, otherId, day }[]` ile
  tutulur; günü gelince oyuncuya da yapay zekâya da seçeneksiz uygulanır ve
  günlüğe yazılır. Ülke ilhak edildiyse düşer.
- Oyuncuya gelen olay sıklığı yılda ~4'ten ~6'ya çıkar (çeşit arttı); karar
  aralığı 30 gün kalır.
- Günlükte oyuncuyu ilgilendiren yeni olaylar ve seçimler görünür.

### 5. Arayüz

- Ülke kartı: rejim, halk desteği, sonraki seçim tarihi (demokrasi/hibrit), ana
  ihracat.
- HUD: "Destek" göstergesi (istikrarın yanında) ve "Enerji" fiyatı. Mevcut dar
  ekran kuralları gibi önce daha az önemli göstergeler gizlenir; telefonda HUD
  değişmez (hazine + istikrar).
- Ekonomi paneli: dünya enerji fiyatı satırı. Büyüme/istikrar nedenleri
  ("Enerji fiyatı", "Turizm", "Halk desteği") mevcut gerekçe listesinde zaten görünür.
- Karar penceresi yeni olayların seçeneklerini mevcut biçimde gösterir.

## Kısıtlar

- Simülasyon saf ve tohumlu kalır (aynı tohum → aynı oyun); rastgelelik `state.rng`.
- Eski kayıtlar açılır: kayıt sürümü 4; eksik alanlar (`exports`, `regime`,
  `support`, `nextElection`, `energyPrice`, `energyShock`, `scheduledEvents`)
  varsayılanla doldurulur.
- Mevcut testler geçer; 10 yıllık performans testi (dünya savaş sıklığı) bozulmaz.
- Denge: hiçbir yeni etki tek başına bir ülkeyi çökertmez; yeni büyüme etkileri
  ±%2/yıl bandında kalır.
- Tüm metinler Türkçe.

## Yaklaşımlar

1. **Veriyle tanımlanan olaylar + ülkeye eklenen sabit kimlik alanları (seçilen).**
   Yeni olaylar etki listeleri olarak katalogda; genel bir uygulayıcı işler. Kimlik
   (`exports`, `regime`) ülke nesnesinde durur, kayda girer, `ensureCountryFields`
   ile göç eder. Artısı: 25 yeni olay 25 yeni `switch` dalı değildir; test etmesi
   kolay. Eksisi: eski 11 olay bir süre eski yolda kalır (iki yol yan yana).
2. **Tüm olayları yeni biçime taşımak.** Tek yol, ama mevcut, testli olayları
   yeniden yazmak riskli ve bu aşamanın değerine eklemiyor.
3. **Kimliği ayrı statik tabloda tutmak (ülkeye yazmadan).** Kayıt boyutu küçük,
   ama ilhak/göç ve test kurulumunda her yerde tabloya bakmak gerekir; ülke
   nesnesi zaten kimliğin doğal yeri.

## Hedef dışı

- Sektör bazlı ayrıntılı ekonomi modeli, mal akışı tablosu, enflasyon/kur.
- Seçimde aday/parti seçimi; oyuncunun seçimi kaybedince oyunun bitmesi.
- Yeni harita modu (Rejim/Kaynak haritası) — sonraki aşama olabilir.
- Eski 11 olayın yeni biçime taşınması.

## Kurucuya kalanlar

- Kaynak ve rejim tablolarının tam içeriği (kabaca gerçek dünya; tartışmalı
  sınıflandırmalarda hibrit ve en belirgin 1–3 ihracat).
- Olay ağırlıkları (yeni olaylar 1, ulusal başarı ve yatırım dalgası 1, siber 1;
  dünya olay sıklığı aynı kalır).
- Arayüzde yerleşim ayrıntıları ve dar ekranda hangi göstergenin gizleneceği.
