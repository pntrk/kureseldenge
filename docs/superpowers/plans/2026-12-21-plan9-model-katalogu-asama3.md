# Askeri model kataloğu — Aşama 3 Implementation Plan (Yedek parça, model ticareti, lisans)

**Goal:** İthal modellerin muharebe gücü satıcıyla ilişkiye bağlı hazırlığa düşer. Silah ticareti kol paketi yerine satıcının seçilen modelini teslim eder. Lisans alan ülke o modeli kendisi üretir ve yedek parçada bağımsız olur.

**Architecture:**
- `Country.readiness: Record<ModelId, number>` hazırlığı tutar (0,6–1,0). Kayıt yoksa 1,0 sayılır. Hazırlık, kol güç çarpanının (`branchProfile.powerMult`) yanına ayrı bir çarpan olarak girer; envanter karışım önbelleği bozulmaz.
- `Country.licenses: ModelId[]` lisanslı üretim haklarını tutar. Lisans, üretici şartının yerine geçer; teknolojinin (`requires`) yerini almaz.
- `src/sim/military/readiness.ts` bağımsızlık, hedef hazırlık, günlük yaklaşma ve oyuncu uyarılarını içerir. Statik katalog mutasyona uğramaz; ilhak edilen üreticinin yerine `annexed` zincirindeki hayattaki halef geçer.
- `src/sim/diplomacy/arms.ts` geçici “en yüksek nesil” teslimatını bırakır. Anlaşma `modelId` ile yapılır. Paket adetleri aynı kalır, fiyat seçilen modelin maliyeti × 1,18’dir. 4. nesil yalnızca müttefike satılır. Lisans ayrı bir eylemdir.
- Arayüz diplomasi panelinde model ve lisans seçer; envanterde hazırlık rengi gösterilir.

**Spec:** `docs/superpowers/specs/2026-12-21-askeri-model-katalogu-design.md` (Bölüm 6, Bölüm 7 Aşama 3). Masaüstü kopyası aynı metindir.

## Global Constraints

- Simülasyon saf kalır. Bu aşamada yeni rastgelelik yok.
- Arayüz Türkçe. 390 px genişlikte yatay taşma yok.
- Bağımsız modeller (hedef her zaman 1,0): genel modeller, `origins` içinde kendi ülkesi olanlar, `custom` ve kendi yerli modeli olanlar, `licenses` içindeki modeller.
- Bağımlı modellerde hedef, hayattaki üreticiler içinden en iyi durumdur:

  | Satıcıyla durum | Hedef |
  |---|---|
  | Savaşta | 0,60 |
  | Yaptırım (iki yönden biri) | 0,70 |
  | İlişki < −25 | 0,85 |
  | Diğer | 1,00 |

- Günlük değişim: hedefe doğru en fazla 0,0007 düşüş, en fazla 0,004 toparlanma. Değer 0,60–1,00 aralığına kırpılır.
- Üretici ilhak edilirse katalogdaki `origins` dizisi değişmez. Hayattaki üretici `annexed` üzerinden çözülür (kurban → ilhak eden; o da yoksa zincir).
- Oyuncu, bir model ilk kez 0,90’ın ve ilk kez 0,70’in altına indiğinde günlük uyarısı alır. Hazırlık eşiğin üstüne çıkınca aynı eşik yeniden kurulur.
- Lisans şartı: ilişki ≥ 30 veya ittifak; satıcı modelin üreticisi; model `exportable`. Bedel: 40 × satıcının model maliyeti × 1,18 × 3. Lisans sahibi yeniden satamaz. Üretim süresi +%20; maliyet alıcının kendi `modelUnitCost` değeridir.
- 4. nesil satış: ittifak yoksa anlaşma kapalıdır.
- Kabul ölçütleri bu planın başında ölçülen tabanla kıyaslanır (Aşama 2 sonrası dünya). Üç tohumda (1, 7, 42) savaş sayısı ve savaş-yılı ±%20. Hiçbir ordu kendiliğinden sıfırlanmaz.

## Plan düzeyinde kararlar

- **Kayıt sürümü 6.** Spec sürüm 5’te `readiness` ve `licenses` istiyor; sürüm 5 Aşama 1–2 ile yayımlandı ve bu alanlar yok. v1–v5 açılır, eksik alanlar boş başlar. Boş hazırlık 1,0 demektir. `forces` toplamları değişmez.
- **Hazırlık güç çarpanı ayrıdır.** `branchProfile` önbelleği envanter kimliğine bağlıdır ve her gün kopyalanmamalıdır. `branchReadiness(c, branch)` aynı ağırlıkla (adet × `modelPowerFactor`) ortalama hazırlık döner. `branchPower` ve `forcesPower` bu çarpanı `powerMult` ile birlikte uygular. Kayıt yoksa veya model bağımsızsa katkı 1’dir. Böylece hazırlığı 1 olan ülkede bugünkü güç aynen kalır.
- **Lisans teknoloji kapısını açmaz.** `canBuildModel` lisanslı modelde üretici kontrolünü atlar, `requires` kontrolünü bırakır. KAAN / T-14 gibi kilitler Ar-Ge’siz açılmaz.
- **Genel modele düşüş kalkar.** Satıcının o model için satışı yoksa anlaşma “Satılabilir modeli yok” diye kapanır. Genel 1. nesil modeller ticaret listesinde yer almaz.
- **Lisans soğuması ayrıdır.** Silah paketi soğuması (120 gün, `arms:alıcı>satıcı`) lisansı kilitlemez. Aynı model ikinci kez lisanslanamaz.
- **İlhak lisansı devretmez.** Kurşun ülkenin lisansları ve hazırlık haritası onunla birlikte silinir.
- **Performans.** Hazırlık adımı, bağımlı modeli olmayan ülkede aynı `Country` referansını döndürür; hazırlık zaten hedefteyse yeni nesne üretmez. `tick` içinde `resolveCombat`’tan önce çalışır, böylece o günün muharebesi güncel hazırlığı görür. İlhak aynı günün savaş çözümünde olur; halef üretici ertesi günden itibaren geçerlidir.
- **Mevcut hız testi.** `tests/sim/perf.test.ts` bu plandan önce de 3 saniye sınırını aşıyor (ölçülen en kötü yıl ≈ 5,4 s). Aşama 3’ün çıkış koşulu, işe başlamadan ölçülen en kötü yılın %10’undan fazla kötüleşmemesidir. 3 saniye kapısını bu aşamada yeşile çevirmek bu planın işi değildir.
- **Yapay zekâ.** Tehdit altında bugünkü gibi önce ithalat, sonra yerli üretim. İthalat, ihtiyaç duyulan kolda satıcının satabildiği en yüksek nesilli modeli seçer; 4. nesil yalnız müttefikten alınır. Hazine, fiyatın 2,5 katından azsa alınmaz. Barışta ve tehdit yokken, üretemediği ve teknolojisi yeten en yüksek nesil için en fazla bir lisans bakılır; hazine lisans bedelinin 2 katından fazlaysa ve ilişki şartı sağlanıyorsa alınır. Hazırlık yüzünden ilişki tamiri veya ek sipariş eklenmez.

## Review Focus

1. Hazırlığı olmayan veya tamamı bağımsız envanter: güç Aşama 2 ile aynı kalır, `stepReadiness` aynı ülke nesnesini döndürür.
2. İki üreticili model (Eurofighter): hedef, hayattaki üreticiler içindeki en yüksek hazırlıktır. Biri savaşta diğeri dostsa hedef 1,0’dır.
3. Üretici ilhakı: statik `MODELS` değişmez; alıcının hedefi ilhak eden ülkeyle ilişkiye bakar. Zincir (A’yı B, B’yi C aldı) C’de biter.
4. Lisanslı üretim: süre ×1,20, maliyet alıcının ekonomisine göredir, `requires` hâlâ aranır, lisanslı model başkasına satılamaz.
5. 4. nesil, ittifaksız ilişkisi yüksek alıcıya kapalıdır; 3. nesil aynı ilişkide açıktır.
6. v5 kayıt: `readiness` ve `licenses` boş, `forces` toplamı aynı, bekleyen siparişin `modelId`’si durur.
7. Oyuncu uyarısı bir eşik için bir kez yazılır; hazırlık eşiğin üstüne çıkıp tekrar inince yeniden yazılır. Yapay zekâ ülkesi için günlük satırı yazılmaz.

---

### Task 0: Taban ölçümü

**Files:** yok (deftere sayı yazılır).

- [ ] Tohum 1, 7, 42 ile 10 yıl: savaş sayısı ve savaş-yılı. Bu planın ±%20 bandı bu sayılardır.
- [ ] `tests/sim/perf.test.ts` içindeki 211 ülke koşusunda en kötü yıl (ms). %10 regresyon bandı buna göredir.

---

### Task 1: Hazırlık verisi ve güç çarpanı

**Files:**
- Modify: `src/sim/types.ts` — `Country.readiness`, `Country.licenses`, `Country.readinessBand` (`Record<ModelId, number>`, bildirilen son eşik 1 / 0,9 / 0,7).
- Modify: `src/sim/military/units.ts` — `ensureCountryFields` eksik dizileri `{}` / `[]` yapar.
- Modify: `src/sim/game.ts` — yeni oyunda alanlar boş.
- Create: `src/sim/military/readiness.ts`
- Modify: `src/sim/military/models.ts` — `livingOrigin(state, originId)`, `isPartsIndependent(state, countryId, def)`.
- Modify: `src/sim/military/forces.ts`, `src/sim/military/groups.ts` — `branchPower` / `forcesPower` × `branchReadiness`.
- Test: `tests/sim/military/readiness.test.ts`

**Interfaces:**
- `readinessOf(c, modelId): number` — yoksa 1.
- `targetReadiness(state, countryId, modelId): number` — bağımsızsa 1; değilse hayattaki üreticilerin en iyi hedefi. Üretici kalmadıysa 0,60.
- `branchReadiness(c, branch, custom?): number` — güç ağırlıklı ortalama. Piyade ve boş envanter 1. Önbellek, `readiness` nesne kimliği + envanter kimliği ile; hazırlık haritası değişmediyse yeniden hesaplanmaz.
- `stepReadiness(state): GameState` — her bağımlı model için hedefe 0,0007 / 0,004 adım. Değişen yoksa aynı state. Oyuncu eşiği ilk kez geçtiyse `logForPlayer` ile “{model} filonda yedek parça sıkıntısı: hazırlık %{n}”.

**Tests:**
- Kayıtsız modelin hazırlığı 1; gücü hazırlıksız ülkeyle aynı.
- Savaşta hedef 0,60, yaptırımda 0,70, ilişkide −25 altında 0,85, aksi halde 1. Günlük adım bu hızları aşmaz ve 0,60’ın altına inmez.
- Eurofighter: bir üreticiyle savaş, diğeriyle barış → hedef 1.
- Genel model, kendi üretimi, yerli model, lisanslı model bağımsızlık tablosunda 1’de kalır.
- `stepReadiness` değişiklik yokken aynı `countries[id]` referansını döndürür.
- Oyuncu 0,90 ve 0,70 için birer uyarı alır; toparlanıp düşünce uyarı yenilenir. YZ ülkesi log üretmez.

- [ ] Önce kırmızı test, sonra uygulama.

---

### Task 2: Günlük adım ve ilhak halefi

**Files:**
- Modify: `src/sim/game.ts` — `tick` içinde `resolveCombat`’tan hemen önce `stepReadiness`.
- Modify: `src/sim/military/readiness.ts` — `livingOrigin` `state.annexed` zincirini, ülke `countries` içinde yoksa takip eder; döngüye karşı en fazla ülke sayısı kadar adım.
- Test: `tests/sim/military/readiness.test.ts`, mevcut ilhak testi yanında kısa bir ek (`tests/sim/military/combat.test.ts` veya readiness dosyası).

**Davranış:**
- `annex` bugünkü birleştirmeyi korur. Lisans ve hazırlık kazananınkine eklenmez. Statik `origins` dizisine yazılmaz.
- Ertesi gün, kurbanı üretici gören alıcının hedefi ilhak edenle hesaplanır.

**Tests:**
- Üretici ilhak edilince `MODELS[id].origins` aynı kalır.
- Alıcı ilhak edenle savaştaysa hedef 0,60; ilhak zinciri iki halkaysa son hayatta olan geçerlidir.

- [ ] Önce kırmızı test, sonra uygulama.

---

### Task 3: Model bazlı silah ticareti

**Files:**
- Modify: `src/sim/diplomacy/arms.ts`
- Modify: `src/sim/ai.ts` — `maybeBuyArms` model seçer.
- Modify: `src/ui/diplomacyPanel.ts`, `src/main.ts` — imzalar `modelId` alır.
- Test: `tests/sim/diplomacy/arms.test.ts`, `tests/ui/diplomacy.test.ts`

**Interfaces:**
- `sellableModels(seller, custom): ModelDef[]` — `origins` satıcıda veya satıcının yerli modeli, `exportable`, `requires` satıcıda karşılanmış. Lisansla tutulanlar ve genel modeller yok. Nesil azalan.
- `evaluateArmsBuy(state, buyerId, sellerId, modelId)`, `evaluateArmsExport(...)`, `buyArms(...)`, `exportArms(...)`.
- `armsPackagePrice(seller, modelId, custom)` = `ARMS_PACKAGES[kol].count` × `modelUnitCost(seller, modelId)` × 1,18.
- `executeArmsDeal` siparişe seçilen `modelId`’yi yazar. Teslim 30 gün, ilişki +6, soğuma 120 gün. Mevcut savaş / yaptırım / hazine / kıyı / kapasite kontrolleri durur.
- 4. nesilde ittifak yoksa kapalı gerekçe: “4. nesil yalnızca müttefike satılır”.

**Tests:**
- Satıcı listesinde kendi ihraç modeli var, genel model ve yalnızca lisansladığı model yok.
- Anlaşma seçilen modeli teslim eder; en yüksek nesle kendiliğinden kaymaz.
- Fiyat = adet × satıcı maliyeti × 1,18. Paket adetleri 80 / 16 / 3 / 80.
- 4. nesil ittifaksız kapalı, ittifakla açık. 3. nesil ittifaksız, diğer şartlar uygunsa açık.
- Satılamayan modelde “Satılabilir modeli yok”.
- YZ, tehditte satıcının o koldaki en yüksek satılabilir neslini ister; müttefik değilse 4. nesli atlar.

- [ ] Eski `unitType` imzasını bırakan çağrı kalmaz (`diplomacyPanel`, `main`, `ai`).

---

### Task 4: Lisanslı üretim

**Files:**
- Modify: `src/sim/diplomacy/arms.ts` — `evaluateLicense`, `buyLicense`.
- Modify: `src/sim/military/models.ts` — `canBuildModel` lisans istisnası; `modelBuildDays` lisanslı ve üreticisi olmadığı modelde ×1,20.
- Modify: `src/sim/ai.ts` — barışta en fazla bir lisans.
- Test: `tests/sim/diplomacy/arms.test.ts`, `tests/sim/military/models.test.ts`

**Davranış:**
- Şartlar: farklı ülke, hayattalar, savaş ve yaptırım yok, ilişki ≥ 30 veya ittifak, satıcı üretici, model satılabilir, alıcıda lisans yok, alıcının hazinesi bedeli karşılıyor.
- Bedel alıcıdan satıcıya geçer. `licenses` dizisine model eklenir. İkinci alış kapalıdır.
- Sonrasında `canBuildModel` üretici gerekçesini kaldırır. `requires` eksikse gerekçe teknoloji adıdır. Süre, aynı modelin üreticideki süresinin 1,20 katıdır (alıcının teknoloji indirimi yine uygulanır, çarpan en sonda). Maliyet `modelUnitCost(alıcı)` ile aynı formül, 1,18 yok.
- Lisans sahibi `sellableModels` listesine bu modeli koymaz.

**Tests:**
- İlişki 29 ve ittifak yok → red. İlişki 30 → kabul. İttifak, ilişki düşük olsa da kabul.
- Bedel = 40 × `modelUnitCost(satıcı)` × 1,18 × 3. Hazine yetmezse red, para hareket etmez.
- Lisans sonrası alıcı üretilebilir görür; süre ×1,20; `requires` yoksa hâlâ kilitli.
- Lisanslı modeli üçüncü ülkeye satamaz. Satıcının kendi satışı sürer.
- YZ barışta ve hazinesi bedelin 2 katının üstündeyken bir lisans alır; tehdit kolundayken lisans yerine paket bakar.

- [ ] Önce kırmızı test, sonra uygulama.

---

### Task 5: Kayıt sürümü 6

**Files:**
- Modify: `src/game/storage.ts` — `SaveRecord.version: 6`. `parseRecord` 1–6 kabul eder, yazarken 6 yazar. `migrateState` eksik `readiness`, `licenses`, `readinessBand` alanlarını boşlar; ülke gövdesini `ensureCountryFields` ile geçirir.
- Test: `tests/game/storage.test.ts`

**Tests:**
- v5 gövde (envanter ve `customModels` var, hazırlık yok) açılır; `forces` toplamı aynıdır; `readiness` boştur; `licenses` boştur.
- v6 turu: hazırlık ve lisans kayda girer, yüklenince aynı kalır.
- Sürüm 0 veya eksik gövde `null` döner.

- [ ] Önce kırmızı test, sonra uygulama.

---

### Task 6: Arayüz

**Files:**
- Modify: `src/ui/diplomacyPanel.ts` — kol düğmelerinin yerine satıcının `sellableModels` listesi. Satır: ad, nesil, özellik rozeti, paket adedi, fiyat. Altında “Lisans al” (bedel ve şart gerekçesi). 4. nesil ittifaksız satır soluk ve gerekçeli.
- Modify: `src/ui/militaryPanel.ts`, `src/ui/armyHqModal.ts` — envanter satırında hazırlık %100 değilse yüzde. Renk: ≥0,90 normal, ≥0,70 uyarı, altı tehlike (mevcut uyarı rengine uy).
- Modify: `src/ui/countryPanel.ts` — öne çıkan modelin hazırlığı 1’in altındaysa yanına yüzde.
- Modify: `src/main.ts` — `onBuyArms` / `onExportArms` / `onBuyLicense` model kimliği taşır.
- Modify: `src/style.css` — tek sütun, 390 px’de taşma yok. Yeni sınıf adları mevcut `list-row` / `seg-btn` dilinde.
- Test: `tests/ui/diplomacy.test.ts`, gerekirse `tests/ui/military.test.ts`

**Tests:**
- Diplomasi: satıcının ihraç modeli listede, genel model yok; lisansı olmayan modelde lisans düğmesi bedeli gösterir; ittifaksız 4. nesil kapalıdır.
- Satır tıklanınca `onBuyArms(hedef, modelId)` çağrılır.
- Askeri panel: hazırlığı 0,78 olan ithal model “%78” ve uyarı sınıfını taşır; hazırlığı olmayan satır yüzde göstermez.

- [ ] `npm run build` temiz. 390 px yerleşimde yatay taşma yok.

---

### Task 7: Doğrulama

- [ ] `npx vitest run`
- [ ] Tohum 1, 7, 42 × 10 yıl: Task 0 bandının içinde; hiçbir ülkenin ordusu kendiliğinden sıfır değil.
- [ ] Performans: en kötü yıl, Task 0 ölçümünün %110’unu geçmez.
- [ ] `npm run build`

## Hedef dışı (bu planda yapılmaz)

- Modelin belirli ordu grubuna atanması, model-model muharebe, bakım bütçesi, emekliye ayırma, model görseli.
- Hazırlık düşük diye yapay zekânın ilişki tamiri veya ek üretim kuyruğu.
- Statik katalogdaki `origins` alanını ilhakla yeniden yazmak.
- Mevcut 3 saniyelik performans testini bu işin parçası olarak yeşile çevirmek.
