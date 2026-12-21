# Askeri model kataloğu, yerli savunma sanayii ve yedek parça — tasarım

Tarih: 2026-12-21 · Durum: taslak (onay bekliyor)

## Amaç ve neden

Bugün bir ordu beş sayıdan ibaret: Türkiye'nin 500 tankı ile Mali'nin 500 tankı aynı
güçte. Teknoloji yalnızca yüzde bonus veriyor, ekonomi yalnızca fiyatı belirliyor.

Bu çalışmayla ordular gerçek model envanterinden oluşur (Altay, Leopard 2, F-16, TB2…).
Her modelin kendine özgü güçlü yanları olur. Kimin hangi modeli üretebileceğini
teknoloji ve sanayi belirler. Sonuç olarak ülkeler savaş meydanında birbirinden
ayrışır ve bir yol ayrımı oluşur: Ar-Ge'ye ve sanayiye yatırım yapan ülke kendi
silahını üretir, yapmayan satın alır ve satıcısına bağımlı kalır.

Kullanıcının kararları:
- **Tam model kataloğu.** Her modelin kendi değerleri vardır; ordu bu modellerin
  karışımından oluşur.
- **Gerçek katalog ve yerli program.** Gerçek üreticiler gerçek modelleriyle başlar.
  Diğer ülkeler satın alır ya da yeterli sanayi ve teknolojiyle kendi yerli modelini
  geliştirir.
- **Yedek parça bağımlılığı.** İthal modellerin hazırlığı satıcıyla ilişkiye bağlıdır.
- **Yaklaşım A.** Modeller mevcut beş kolun üzerinde bir katmandır; savaş kol
  düzeyinde hesaplanmaya devam eder.

## Bugünkü durum (ilgili kod)

- `Country.forces: Forces` beş kolun adedini tutar. `troops` bu adetlerin personel
  karşılığıdır (`manpowerTotal`).
- Başlangıç orduları `initialForces` ile Dünya Bankası asker ve bütçe verisinden
  türetilir (`src/sim/military/units.ts`).
- Savaş gücü şöyle hesaplanır: adet × `UNITS[kol].powerPerUnit` × teknoloji bonusu ×
  doktrin bonusu × kalite (`forcesPower`, `branchPower`, `unitPowerFromForces`).
- Muharebe (`fight`, `src/sim/military/combat.ts`) şu parçalardan oluşur: kol
  paylarından karşı-birlik matrisi (`counterAdvantage`), müşterek harekât sinerjisi,
  hava ve deniz üstünlüğü, ikmal. Kayıplar kollara ağırlıklı dağıtılır
  (`applyBranchCasualties`).
- Ordu grupları (`ArmyGroup.forces`) kol adetleri taşır; cephe kuvveti gruplardan
  ya da ulusal ordunun cephe payından gelir (`frontBranchForces`).
- Üretim `orderUnits(state, id, unitType, count)` ile yapılır. Fiyat
  `max(minUnitCost, kişi başı GSYİH × katsayı)` × teknoloji indirimiyle hesaplanır.
  Her ülke her kolu üretebilir (donanma yalnızca kıyı ülkeleri).
- Silah ticareti (`src/sim/diplomacy/arms.ts`) kol paketleri satar: 80 zırhlı,
  16 uçak, 3 gemi, 80 SİHA. Teslim 30 gün, ilişki +6. Yapay zekâ tehdit altındayken
  önce ithalata, sonra yerli üretime bakar (`maybeBuyArms`, `chooseAiUnitOrder`).
- Kayıt sürümü 4 (`src/game/storage.ts`, `migrateState`).

## Hedefler

### 1. Model kataloğu

**Kapsam.** Zırhlı, Hava, Deniz ve SİHA/Füze kollarında modeller olur. Piyade genel
kalır; gücü bugünkü gibi piyade teknolojisinden gelir.

**Model tanımı** (`ModelDef`):
- `id`, `name` (görünen ad, ör. "Altay"), `branch`.
- `generation`: 1–4.
- `origins: string[]`: üretici ülke(ler); ortak yapımlar için birden fazla, ör.
  Eurofighter → DEU, GBR, ITA, ESP. Genel modellerde boş.
- `traits`: 0–2 özellik.
- `requires: TechId | null`: üreticinin bu modeli üretebilmesi için gereken teknoloji.
  Hizmetteki modellerde `null`, gelecek modellerde (KAAN, Kızılelma, T-14…) dolu.
- `exportable`: `false` ise hiç satılmaz (F-22, Ford sınıfı, Fujian…).

**Nesil çarpanları.** Değerler gerçek teknik veriler değil, oyun dengesi için
ayarlanmıştır. Güç, kolun bugünkü `powerPerUnit` değerine göre ölçeklenir:

| Nesil | Güç | Maliyet | Üretim süresi |
|---|---|---|---|
| 1 | ×0,70 | ×0,60 | ×0,85 |
| 2 | ×1,00 | ×1,00 | ×1,00 |
| 3 | ×1,35 | ×1,60 | ×1,15 |
| 4 | ×1,80 | ×2,60 | ×1,30 |

Maliyet bugünkü kol maliyeti (`unitCost`) × nesil çarpanıdır. Böylece pahalılık hâlâ
ülkenin kişi başı gelirine bağlıdır. Personel karşılığı kola bağlıdır ve değişmez.

**Özellikler** (her biri sabit büyüklükte; kol içindeki güç payı oranında etki eder):

| Özellik | Görünen ad | Etki |
|---|---|---|
| `armored` | Ağır zırh | Bu modelin kayıp ağırlığı −%25 |
| `mobile` | Hareketli | Cephe ilerleme hızı +%10 |
| `defensive` | Savunmacı | Savunmadayken güç +%12 |
| `antiArmor` | Tanksavar | Karşı-birlik matrisinde düşman zırhlısına karşı ek üstünlük |
| `antiAir` | Hava savunma | Düşman hava ve SİHA'sına karşı ek üstünlük |
| `antiShip` | Gemisavar | Deniz üstünlüğü hesabında güç +%20 |
| `stealth` | Hayalet | Hava üstünlüğü hesabında güç +%15; düşman hava savunmasının bu modele etkisi yarıya iner |
| `carrier` | Uçak/SİHA gemisi | Denizaşırı harekâtta saldırı çarpanına +0,10 (en az bir adet varsa) |
| `cheap` | Ekonomik | Maliyet −%25, güç −%10 |

**Genel modeller.** Her kolda herkesin üretebileceği bir 1. nesil genel model olur:
"Eski Nesil Tank", "Eski Nesil Savaş Uçağı", "Karakol Gemisi", "Hafif İHA"; hepsi
`cheap`. Böylece üretici olmayan 190 ülke silahsız kalmaz.

**Başlangıç kataloğu.** Yaklaşık 70 gerçek model. Aşağıdaki liste bağlayıcıdır;
uygulayıcı bu çerçevede birkaç model ekleyebilir.

- **Zırhlı:**
  - ABD: M60 (1), M1A2 Abrams (3, armored), M1E3 (4, mobile, ileri teknoloji)
  - Almanya: Leopard 1 (1), Leopard 2A4 (2), Leopard 2A7 (3, armored+mobile),
    KF51 Panther (4, antiArmor, ileri teknoloji)
  - Rusya: T-72B3 (2, cheap), T-90M (3, cheap), T-14 Armata (4, armored, ileri teknoloji)
  - Türkiye: M60T (2, defensive), Altay (3, armored+defensive)
  - Çin: Type 96 (2, cheap), Type 99A (3)
  - Diğerleri: K2 Kara Panter (KOR 3, mobile), Leclerc (FRA 3, mobile),
    Challenger 3 (GBR 3, armored), Merkava Mk4 (ISR 3, armored+defensive),
    Type 10 (JPN 3, mobile), Arjun Mk1A (IND 3, defensive), Al-Khalid (PAK 2),
    Karrar (IRN 2), T-84 Oplot (UKR 3, cheap)
- **Hava:**
  - ABD: F-5 (1), F-4E (1), F-16 Block 70 (2, mobile), F-15EX (3),
    F-35 (4, stealth), F-22 (4, stealth, satılmaz)
  - Rusya: MiG-21 (1, cheap), MiG-29 (2), Su-35 (3, mobile), Su-57 (4, stealth)
  - Çin: J-10C (3, cheap), J-20 (4, stealth, satılmaz)
  - Türkiye: KAAN (4, stealth, ileri teknoloji)
  - Diğerleri: Mirage 2000 (FRA 2), Rafale (FRA 3, antiShip),
    Eurofighter (DEU/GBR/ITA/ESP 3), Gripen E (SWE 3, cheap+mobile), KF-21 (KOR 3),
    JF-17 (PAK/CHN 2, cheap), Tejas (IND 2, cheap)
- **Deniz:**
  - ABD: Arleigh Burke (3, antiAir), Virginia sınıfı denizaltı (4, antiShip+stealth),
    Ford sınıfı uçak gemisi (4, carrier, satılmaz)
  - Çin: Type 052D (3, antiAir), Type 055 (4, antiAir+antiShip), Fujian (4, carrier, satılmaz)
  - Rusya: Kilo sınıfı denizaltı (2, antiShip+cheap), Admiral Gorshkov (3, antiShip)
  - Türkiye: Ada sınıfı korvet (2, cheap), İstif sınıfı fırkateyn (3, antiShip),
    TCG Anadolu (3, carrier)
  - Diğerleri: MEKO A-200 (DEU 2), Type 214 denizaltı (DEU 3, antiShip+stealth),
    FREMM (FRA/ITA 3, antiShip), Type 45 (GBR 3, antiAir),
    Queen Elizabeth sınıfı (GBR 4, carrier), Charles de Gaulle (FRA 4, carrier),
    Sejong the Great (KOR 3, antiAir), Maya sınıfı (JPN 3, antiAir),
    Kolkata sınıfı (IND 3), Sa'ar 6 (ISR 3, antiAir)
- **SİHA/Füze:**
  - Türkiye: Bayraktar TB2 (2, antiArmor+cheap), Akıncı (3, antiArmor),
    Kızılelma (4, stealth, ileri teknoloji), Hisar (2, antiAir), Siper (3, antiAir)
  - ABD: MQ-9 Reaper (3, antiArmor), Patriot (3, antiAir)
  - Rusya: Orion (2), Pantsir (2, antiAir+cheap), S-400 (3, antiAir),
    S-500 (4, antiAir, ileri teknoloji)
  - Diğerleri: Shahed-136 (IRN 1, antiArmor+cheap), Wing Loong II (CHN 2, antiArmor+cheap),
    HQ-9 (CHN 3, antiAir+cheap), Hermes 900 (ISR 3), Iron Dome (ISR 3, antiAir+defensive),
    IRIS-T SLM (DEU 3, antiAir), SAMP/T (FRA/ITA 3, antiAir), Akash (IND 2, antiAir)

**İleri teknoloji gerektiren modeller** (`requires`):

| Kol | Gereken teknoloji |
|---|---|
| Zırhlı | Reaktif Zırh (`mil_armor`) |
| Hava | 5. Nesil Hava Üstünlüğü (`mil_air`) |
| Deniz | 5. Nesil Hava Üstünlüğü (`mil_air`) |
| SİHA/Füze | Otonom SİHA Sürüleri ve Hipersonik (`mil_hypersonic`) |

### 2. Envanter ve savaş (yaklaşım A)

- `Country.inventory: Record<ModelId, number>`: Zırhlı, Hava, Deniz ve SİHA'nın
  doğruluk kaynağı. `forces[kol]` envanterin kol toplamıdır ve her değişimde eşitlenir
  (tek bir yardımcı fonksiyon). Piyade `forces.infantry`'de kalır. Böylece `troops`,
  `forces`'u okuyan kod ve ordu grupları çalışmaya devam eder.
- **Kol profili.** Her ülke için her kolun envanterden türeyen bir profili olur:
  - birim başına ortalama güç: nesil × özellik × hazırlık;
  - her özelliğin güç payı.
  Bugün `UNITS[kol].powerPerUnit` kullanan her yer (`forcesPower`, `branchPower`,
  `unitPowerFromForces`, yapay zekânın güç hesabı) bu profili kullanır. Bir gruptaki
  ya da cephedeki kol adetleri ulusal envanterin karışımını taşır (oranlı).
- **Özelliklerin muharebeye girdiği yerler:**
  - `counterAdvantage`'a iki terim eklenir:
    - tanksavar payı × düşman zırhlı payı × 0,30;
    - hava savunma payı × (düşman hava + SİHA payı) × 0,30.
    Sınır ±0,25'ten ±0,30'a çıkar.
  - Hava üstünlüğü: hayalet payı gücü +%15 artırır, düşmanın hava savunma etkisi
    hayalet modellere yarım uygulanır.
  - Deniz gücü (`navalPower`, cephe filosu): gemisavar payı +%20.
  - Denizaşırı saldırı (`seaAttackFactor`): carrier varsa +0,10.
  - İlerleme hızı: kara kollarındaki hareketli payı × 0,10.
  - Savunmacı: savunan tarafta güç payı × 0,12.
  - Ağır zırh: o kolun kayıp ağırlığı × (1 − 0,25 × ağır zırh payı).
- **Kayıplar.** Bir kolun kaybı, o koldaki modellere adetleriyle oranlı dağıtılır.
  Ağır zırhlı modellerde ağırlık ×0,75 olur.
- **Arayüz kırılımı.** `CombatBreakdown` kol düzeyinde kalır. Savaş odası her kolda
  öne çıkan modelleri adlarıyla gösterebilir.

### 3. Üretim

- `orderUnits(state, id, modelId, count)`. Piyade için kol kimliği kabul edilmeye
  devam eder.
- **Üretilebilir modeller:**
  - genel 1. nesil modeller (donanma için kıyı şartı);
  - kendi ürettiği gerçek modeller (`origins` içinde, `requires` karşılanmış);
  - lisanslı modeller (aşama 3);
  - kendi yerli modelleri (aşama 2).
- Kilitli modeller arayüzde gerekçesiyle görünür, ör. "KAAN: 5. Nesil Hava Üstünlüğü
  gerekir", "Leopard 2A7: yalnızca Almanya üretir — satın alınabilir".
- Sipariş sınırları (nüfus %1 / %5, hazine) aynı kalır. Teknoloji indirimleri
  modellere de uygulanır.

### 4. Başlangıç orduları

- Kol adetleri bugünkü `initialForces` ile hesaplanır, değişmez. Yalnızca kolların
  modellere dağılımı yenidir.
- **Üretici ülkeler** (yaklaşık 20): elle yazılmış `STARTING_MIX` tablosu; kol başına
  [model, pay] listesi. Örnek: Türkiye zırhlı → M60T %45, Leopard 2A4 %40,
  Altay %15. Yabancı modeller de olabilir.
- **Diğer ülkeler:**
  - Bir tedarikçi listesi olur: yaklaşık 50 önemli alıcı için elle yazılmış
    `SUPPLIERS` tablosu (ör. Mısır → ABD, Rusya, Fransa; Polonya → ABD, Kore,
    Almanya). Tabloda olmayanların tedarikçisi, ABD/Rusya/Çin/Fransa arasından
    tarihsel ilişkisi en yüksek olandır.
  - Asker başına bütçe nesil paylarını belirler:

    | Asker başına bütçe | 1. nesil (genel) | 2. nesil | 3. nesil |
    |---|---|---|---|
    | Düşük | %70 | %30 | – |
    | Orta | %30 | %50 | %20 |
    | Yüksek | %10 | %40 | %50 |

  - 2. ve 3. nesil paylar tedarikçilerin o kol ve nesildeki satılabilir modellerine
    bölünür. Model yoksa bir alt nesil kullanılır.
- **Denge çapası.** Orta düzey bir ülkenin ortalama nesil çarpanı ≈ 1,0 tutulur.
  Dünya genelindeki güç dengesi bugüne yakın kalmalıdır; kabul ölçütleri aşağıda.

### 5. Yerli savunma sanayii programı (aşama 2)

- `Country.programs: DefenseProgram[]`. Bir program şunları taşır: kol, nesil,
  özellik, ad, ilerleme (gün), toplam süre, günlük maliyet, tür (yeni/geliştirme).
- **Şartlar ve bedel:**

  | Nesil | Teknoloji | GSYİH | Süre | Toplam maliyet |
  |---|---|---|---|---|
  | 2 | Modüler Savunma Sanayii (`ind_modular`) | ≥ 100 milyar $ | 3 yıl | GSYİH'nin %1'i |
  | 3 | Endüstriyel Otomasyon (`ind_automation`) + kol teknolojisi¹ | ≥ 400 milyar $ | 4,5 yıl | GSYİH'nin %2'si |
  | 4 | Kolda kendi 3. nesil modeli + Stratejik Lojistik (`ind_logistics`) ya da Hipersonik (`mil_hypersonic`) | ≥ 1 trilyon $ | 6 yıl | GSYİH'nin %3,5'i |

  ¹ Zırhlı: Reaktif Zırh (`mil_armor`) · Hava: 5. Nesil Hava Üstünlüğü (`mil_air`) ·
  Deniz: Akıllı Liman (`ind_ports`) · SİHA: Uydu Keşif ve Hedefleme Ağı
  (`cyb_satellites`)

- **Ekonomi bağı:** ana ihracatı Sanayi ya da Teknoloji olan ülkede süre −%20.
- Maliyet her gün hazineden düşer. Hazine yetmezse program o gün ilerlemez.
  İptalde para iade edilmez.
- Aynı anda en fazla 2 program, her kolda en fazla 1 program yürür.
- **Sonuç:** Yeni bir model oluşur (`GameState.customModels` içinde). Varsayılan ad
  "<Ülke> Yerli Tankı (3. nesil)" biçimindedir; oyuncu adı değiştirebilir (en fazla
  24 karakter). Özelliği başlangıçta oyuncu seçer: kola uygun 1 özellik. Güç, nesil
  değerinin ×0,9'u ile başlar.
- **Geliştirme programı:** yarı süre ve yarı maliyetle gücü ×1,0'a çıkarır.
- Yerli modeller satılabilir; savunma sanayii bir gelir kaynağıdır.
- **Yapay zekâ:** Şartları sağlıyorsa ve hazinesi toplam maliyetin 1,5 katından
  fazlaysa, en zayıf kolunda program başlatabilir. Özelliği doktrinine göre seçer.
- **Gerçek üreticilerin gelecek modelleri** (KAAN, Kızılelma…) programla değil,
  `requires` teknolojisiyle açılır.

### 6. Yedek parça ve silah ticareti (aşama 3)

- `Country.readiness: Record<ModelId, number>`; değer 0,6–1,0, kayıt yoksa 1,0.
  Hazırlık, modelin muharebe gücünü çarpar.
- **Bağımsız sayılan modeller:**
  - genel modeller;
  - kendi yerli modelleri;
  - `origins` içinde olduğu modeller;
  - lisansını aldığı modeller (`Country.licenses: ModelId[]`).
- **Diğer modellerde hedef hazırlık.** `origins` içindeki hayattaki ülkelerden en iyi
  durumdaki belirler:

  | Satıcıyla durum | Hedef hazırlık |
  |---|---|
  | Savaşta | 0,6 |
  | Yaptırım var (iki yönden biri) | 0,7 |
  | İlişki < −25 | 0,85 |
  | Diğer durumlar | 1,0 |

  Hazırlık günde 0,0007 düşer (yaklaşık 18 ayda en dibe iner) ve günde 0,004 toparlanır
  (yaklaşık 3 ayda).
- Üretici ülke ilhak edilirse, `origins` listesinde onun yerini ilhak eden ülke alır.
- Oyuncu, hazırlığı 0,9'un ve 0,7'nin altına ilk kez düştüğünde günlükte uyarı görür,
  ör. "F-16 filonda yedek parça sıkıntısı: hazırlık %78".
- **Silah ticareti:**
  - Paketler model seçer: satıcının satabildiği modeller arasından. Bunlar `origins`
    içinde olduğu ya da kendi yerli modeli olan, `exportable` modellerdir; lisans
    sahibi yeniden satamaz.
  - Paket adetleri kola göre aynı kalır. Fiyat model maliyeti × 1,18.
  - 4. nesil modeller yalnızca müttefike satılır.
- **Lisanslı üretim hakkı:**
  - Yeni bir ticaret seçeneğidir.
  - Şartlar: ilişki ≥ 30 ya da ittifak; satıcı modelin üreticisi olmalı; model
    satılabilir olmalı.
  - Bedel: tek seferlik, 40 adetlik paket fiyatının 3 katı.
  - Alıcı modeli kendisi üretir (kendi maliyetiyle, süre +%20) ve yedek parçada
    bağımsız olur.
- **Aşama 1'de geçici kural:** Ticaret kol paketleri satmaya devam eder. Teslimat,
  satıcının o koldaki en yüksek nesilli satılabilir modelidir.

### 7. Arayüz

- **Üretim (askeri panel ve karargâh):** kol sekmeleri kalır, her sekmede model
  listesi olur. Her satır: ad, üretici bayrağı veya adı, nesil, güç, özellik rozetleri,
  fiyat, süre. Kilitli modeller gerekçesiyle soluk görünür. Mobilde tek sütun.
- **Envanter:** her kolda modeller ve adetleri; aşama 3'te hazırlık rengi. Ülke
  panelinde herhangi bir ülke için kol başına öne çıkan modeller (istihbarat havası),
  ör. "Zırhlı: Altay ×120 · M60T ×650".
- **Aşama 2:** askeri panelde "Savunma Sanayii" bölümü. Program başlatma penceresinde
  kol, nesil, özellik ve ad seçilir; şart sağlanmıyorsa gerekçe gösterilir. İlerleme
  çubuğu ve tamamlanınca günlük kaydı olur.
- **Aşama 3:** silah ticareti penceresinde model ve lisans seçimi; hazırlık uyarıları.

### 8. Kayıt

- Sürüm 5. `migrateState` eski kayıtta `inventory` yoksa, mevcut `forces` adetlerini
  başlangıç ordusundaki dağılım kuralıyla modellere böler. `programs`, `readiness`,
  `licenses` ve `customModels` boş başlar. Bekleyen siparişlerde `unitType` olan
  kayıtlar o kolun genel ya da başlangıç modeline çevrilir.

## Aşamalar

Her aşama kendi başına oynanabilir ve ayrı bir uygulama planıdır.

1. **Katalog, envanter, savaş, üretim, başlangıç orduları, kayıt v5, arayüz**
   (bölüm 1–4, 7'nin üretim ve envanter kısmı, 8). Ticaret geçici kuralla çalışır.
2. **Yerli savunma sanayii programı** (bölüm 5 ve arayüzü).
3. **Yedek parça, model bazlı silah ticareti ve lisans** (bölüm 6 ve arayüzü).

## Hedef dışı

- Belirli modelleri belirli ordu gruplarına atamak. Gruplar kol adedi taşır, model
  karışımı ulusal envanterle oranlıdır.
- Model-model muharebe (yaklaşım B).
- Gerçek teknik veriler ve 211 ülkenin gerçek envanterinin birebir doğruluğu.
- Piyade modelleri.
- Eski birlikleri yeni modele dönüştürme veya modernizasyon; envanterden emekliye
  ayırma.
- Savunma bütçesinden ayrı bir bakım/işletme maliyeti.
- Model görselleri veya üretici logoları; gerçek adlar yalnızca etiket olarak
  kullanılır.

## İstenmeyen sonuçlar (çalışsa bile başarısızlık sayılır)

- Dünya simülasyonunun belirgin yavaşlaması (211 ülke, günlük tick).
- Savaş dengesinin çökmesi: savaşların çok hızlı ilhakla bitmesi ya da hiç
  ilerlememesi.
- Küçük ülkelerin hiç ordu kuramaması ya da yapay zekânın ordusunu eritmesi.
- Oyuncu için karmaşıklığın okunamaz hale gelmesi: her kolda düzinelerce aynı görünen
  satır.

## Kabul ölçütleri

- **Denge:** üç tohum (1, 7, 42) ile 10 yıllık dünya koşusunda toplam savaş sayısı ve
  savaş-yılı sayısı bugünkü değerlerin ±%20'si içinde. Hiçbir ülkenin ordusu
  kendiliğinden sıfıra inmez.
- **Hız:** mevcut performans testi (211 ülke) aynı süre sınırında geçer.
- **Kayıt:** sürüm 4 kayıtları açılır; `forces` toplamları göç sonrası aynıdır.
- **Determinizm:** aynı tohumla aynı sonuç; simülasyon saf kalır.
- **Testler:** her yeni kural için önce başarısız olan test yazılır.

## Kısıtlar

- Simülasyon saf ve tohumlu kalır (`state.rng`). Yeni rastgelelik yalnızca bu yolla
  eklenir.
- Arayüz Türkçe. Mobil düzen bozulmaz (390 px'de yatay taşma yok).
- Kodda ve commitlerde model kimliği gibi araç bilgisi bulunmaz (proje kuralı).

## Yaklaşımlar

- **A) Modeller kol katmanının üzerinde (seçilen).** Envanter model düzeyinde;
  muharebe kol düzeyinde, kol profilleri envanterden türer. Doktrin, sinerji, duruş
  ve önceki denge ayarları geçerli kalır; hız korunur. Bedeli: model-model birebir
  eşleşme yok.
- **B) Model düzeyinde muharebe.** En zengin yol, ama denge sıfırdan kurulur,
  simülasyon yavaşlar ve yapay zekâ karmaşıklaşır. Reddedildi.
- (Daha önce düşünülen) **Nesil sistemi ve ulusal ad etiketi** ile **nesil ve tek
  özellik** seçenekleri yerine kullanıcı tam kataloğu seçti.

## Uygulayıcıya bırakılanlar

- Listedeki modellerin dışında eklenecek birkaç model ve `STARTING_MIX` /
  `SUPPLIERS` tablolarının ayrıntıları; yukarıdaki kurallar içinde.
- Arayüz yerleşimi ve rozet tasarımı (mevcut stil dili içinde).
- Yapay zekâ eşiklerinin ince ayarı; kabul ölçütleri içinde kalmak şartıyla.
- Yapay zekânın üretimde model seçimi: varsayılan olarak üretebildiği en yüksek
  nesil, hazine izin verdiği ölçüde.

## Tasarımcı kararları (kullanıcı onayına sunulan)

- Piyade genel kalır.
- Herkesin üretebileceği 1. nesil genel modeller vardır.
- Gruplar kol adedi taşır.
- Bakım maliyeti eklenmez.
- Gerçek üreticilerin gelecek modelleri teknolojiyle açılır.
- Hazırlık en fazla %40 düşer; yaklaşık 18 ayda dibe iner.
- Lisans bedeli: 40'lık paket fiyatının 3 katı.
- Yerli model ×0,9 güçle başlar; geliştirme programı onu ×1,0'a çıkarır.
- Nesil, özellik ve program sayıları yukarıdaki tablolardaki gibidir.
