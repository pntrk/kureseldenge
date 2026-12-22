# Plan 17: Ticaretin uzun vadesi (tasarımın 3. bölümü)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Yerli üretim, tedarikçi önceliği, bağımlılığı azaltan iki teknoloji, yapay zekânın çeşitlendirmesi, danışmanın üç ticaret uyarısı ve son denge turu.

**Architecture:** Kararlar yeni `src/sim/trade/selfReliance.ts`'dedir; kalıcı izleri mal kaydındaki üç isteğe bağlı alan (`preferred`, `built`, `tech`) ve `trade.programs`'tır. Paylar `targetShares`'ten geçtiği için önceliğin önizlemesi ve gerçekleşmesi aynı hesaptır. Arayüz `view.ts` seçicilerini okur; her mal kartının iki alt görünümü olur.

**Tech Stack:** TypeScript (strict), Vitest + jsdom, `h()` DOM yardımcısı. Yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-12-22-ticaret-ve-bogazlar-design.md` ("Oyuncunun kararları", "Yapay zekâ" ilk madde, "Danışman", yayın sırasının 3. bölümü)

## Global Constraints

- Arayüz metinleri Türkçe. Kodda ve commit metninde araç veya model kimliği yok; commit sonuna proje trailer'ı eklenir.
- Ticaret kodu `state.rng`'yi okumaz ve ilerletmez. Aynı tohum ve kararlar aynı sonucu verir.
- Yeni alanlar isteğe bağlıdır; eski kayıt açılır. Bozuk yeni alan atılır, ağ korunur.
- Hiç dokunmayan oyuncu bedel ödemez; yeni kurallar onun paylarını değiştirmez.
- Yerli üretim: GSYİH'nın %0,5'i, 365 gün, −5 puan; mal başına en çok 25, çipte 15 puan; aynı anda bir program.
- Öncelik ×2, mal başına en çok iki. Temiz Enerji enerji bağımlılığını 10, Otomasyon sanayi bağımlılığını 5 puan azaltır.
- Ticaret penceresinin ilk görünümü en çok 60 kelime; dokunma hedefi en az 44 px; durum yalnız renkle verilmez.
- `tests/sim/perf.test.ts` sınırları ve kabul ölçütleri değişmez. Dünya GSYİH'sı ±%5 (16 tohum), tohum başına en çok 3 tam kapatma, oyun yılı en çok %10 yavaş.

## Review Focus

1. **İhtiyacın sıfırlanması:** program ya da teknoloji bağımlılığı 0'a indirince tedarikçi, kesinti ve öncelik kaydı kalmaz; kesinti cezası aynı gün biter, ekranda NaN çıkmaz. (Task 1)
2. **Öncelikli tedarikçi kesilir ya da ilhak edilir:** kesikken payı artmaz, yıldızı kalır ve kaldırılabilir; ilhakta yıldız düşer. (Task 1, 4)
3. **Program sürerken kayıt ve ilhak:** kaydedilen program aynı gün biter; ilhak edilenin programı sahipsiz kalmaz. (Task 1)
4. **Çift tıklama:** "Başlat"a ya da yıldıza çift tıklamak ikinci bir iş yapmaz; hazine bir kez azalır. (Task 4)
5. **Sürekli öneri:** değiştirilemeyecek ya da oyuncunun bilerek seçtiği durum danışmanı sonsuza dek meşgul etmez: kendine yeten, payı küçük ya da dost tedarikçili malda uyarı çıkmaz. (Task 3)

## Tasarıma eklenen kararlar

Tasarımın sustuğu yerler. Son görevde tasarımın sonuna 12–16. düzeltme olarak yazılır.

- **12.** Program bedeli başlarken peşin ödenir, iptal edilmez. Bedel ve süre başlamadan görünür.
- **13.** "Tedarikçi payın %40'ını aşıyor" ithalat içindeki paydır ve ancak o satıcıdan gelen ihtiyaç %5'i aşıyorsa sayılır; küçük ihtiyaç için kimse anlaşma aramaz.
- **14.** Yapay zekâ risk geçince (pay %30'un altında ya da ilişki 20 ve üstü) stok hedefini başlangıca döndürür. Riskliyken hazinesi bedelin üç katıysa yerli üretime de başlar (hedef 4: aynı kurallar).
- **15.** Danışman, %40 bağımlılığı ilişki 10'un altındaysa uyarı yapar; dost tedarikçide susar.
- **16.** Riskli yol: ara ülke savaşta ya da seninle ilişkisi −25'in altında; ya da geçidi denetleyen ülkeyle ilişkin −25'in altında veya o ülke bir savaşı kaybediyor (hâkimiyet −25 ve altı).

---

### Task 1: Yerli üretim, öncelik ve teknoloji

**Files:**
- Create: `src/sim/trade/selfReliance.ts`
- Modify: `src/sim/types.ts`, `src/sim/trade/goods.ts`, `network.ts` (`targetShares`, `mergeTrade`, `restoreTrade`), `flow.ts` (`stepTrade`), `src/sim/tech/catalog.ts`, `src/game/actionCards.ts` (`techChips`)
- Test: `tests/sim/trade/selfReliance.test.ts`, `tests/sim/trade/network.test.ts`, `tests/game/storage.test.ts`

**Interfaces (Produces):**
- `types.ts`: `GoodSupply`'a `preferred?: readonly string[]; built?: number; tech?: number`; `interface DomesticProgram { good: GoodId; since: number; until: number }`; `TradeState`'e `programs?: Record<string, DomesticProgram>` (anahtar ülke)
- `goods.ts`: `PRIORITY_MULT = 2`, `MAX_PREFERRED = 2`, `DOMESTIC_STEP = 0.05`, `DOMESTIC_DAYS = 365`, `DOMESTIC_COST = 0.005`; `GoodSpec.domesticMax` (0,25; çip 0,15)
- `catalog.ts`: `TechEffects.selfSupply?: Partial<Record<GoodId, number>>` (`eco_green`: enerji 0,1; `ind_automation`: sanayi 0,05); özet metinlerine "enerji bağımlılığı −10 puan" / "sanayi bağımlılığı −5 puan"
- `selfReliance.ts`:
  - `raiseSelf(g: GoodSupply, by: number): GoodSupply` (6 hane; 1'e ulaşınca `shares {}`, `blocked []`, `cut 0`, `adapt 0`, `preferred` yok)
  - `setPreferred(state, id, good, seller, on: boolean): GameState`
  - `domesticCost(state, id): number`
  - `domesticBlock(state, id, good): string | null`: "Kendine yetiyor", "Başka bir program sürüyor", "Üretim sınırına ulaştın", "Hazine yetersiz (… gerekli)"
  - `startDomestic(state, id, good): GameState`
  - `finishDomestic(state): GameState` (`until <= day` olanlar; oyuncuya günlük kaydı "Yerli üretim tamamlandı: Enerji bağımlılığın 5 puan azaldı")
  - `techSelf(techs: readonly TechId[], good: GoodId): number`

Kurallar: `stepTrade` başta `finishDomestic`'i çağırır. Teknoloji payı oyuncuda her gün, ötekilerde yenileme gününde denetlenir: `techSelf > (g.tech ?? 0)` ise fark `raiseSelf` ile eklenir ve `tech` yazılır; böylece eski kayıtlardaki tamamlanmış teknoloji de bir kez işler. Son adım kalan bağımlılıktan ya da sınırdan büyükse kırpılır.

- [ ] **Step 1: Başarısız testleri yaz**
  - Öncelik: iki eşit satıcıda birine yıldız, `targetShares`'i 1/2'den 2/3'e taşır; üçüncü yıldız, malı satmayan ülke ve kendisi durumu değiştirmez (aynı nesne); yıldız kaldırılınca alan silinir; kesik öncelikli satıcı `targetShares`'te yoktur, `preferred`'da kalır.
  - Program: başlatınca hazine tam `0,005 × gdp` azalır; ikinci program reddedilir; 364. günde bağımlılık aynı, 365. günde 0,05 azalır, `built` 0,05 olur, `programs` anahtarı kalkar; beşinciden sonra "Üretim sınırına ulaştın", çipte üçüncüden sonra; bağımlılık 0,03 iken bitince tam 0 olur ve kesinti cezası aynı gün biter (Review Focus 1).
  - Teknoloji: `eco_green` tamamlanınca enerji bağımlılığı bir kez 0,10 azalır, 60 gün sonra yine aynıdır.
  - İlhak: kurbanın programı ve başka ülkelerin ona verdiği yıldız kalmaz; fatihin `built` ve `preferred` alanları korunur (Review Focus 2, 3).
  - Kayıt: program, yıldız, `built` ve `tech` birebir döner ve 400 gün sonra kaydedilmeyen oyunla aynı durumu verir; bilinmeyen ülkeli yıldız, `built: 9`, `programs: 'x'` olan kayıtta ağ korunur, yalnız bu alanlar düşer.
  - Dokunulmamış oyunda (`realWorld`, 60 gün) `preferred`, `built`, `programs` hiçbir yerde yoktur.
- [ ] **Step 2:** Run: `npx vitest run tests/sim/trade/selfReliance.test.ts tests/game/storage.test.ts` · Expected: FAIL (modül yok).
- [ ] **Step 3: Uygula.**
- [ ] **Step 4:** Run: aynı komut + `npx vitest run tests/sim tests/game --exclude tests/sim/perf.test.ts` · Expected: PASS.
- [ ] **Step 5: Commit:** "Ticaret: yerli üretim, tedarikçi önceliği ve bağımlılığı azaltan teknolojiler".

### Task 2: Yapay zekânın çeşitlendirmesi

**Files:**
- Modify: `src/sim/trade/selfReliance.ts`, `src/sim/ai.ts`, `src/sim/trade/flow.ts` (`unsettled`, stok bedeli)
- Test: `tests/sim/trade/ai.test.ts`, `tests/sim/trade/flow.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `exposures(state, id): { good: GoodId; seller: string; share: number; need: number }[]` (pay > 0,4, ihtiyaç > 0,05, ilişki < 10; ihtiyaca göre azalan); `ai.ts`: `supplyAction(state, id): GameState`

Kurallar:
- `supplyAction`: riskli malda hedef 90'dan azsa ve hazine dolum bedelini karşılıyorsa hedef 90; risk geçtiyse (karar 14) ve kesinti yoksa başlangıca döner. Sonra en büyük riskli malda, hazine > 3 × `domesticCost` ve `domesticBlock` null ise program.
- `diplomacyAction`: ticaret anlaşması ararken önce riskli malın öteki satıcıları (`targetShares`, satıcı dışarıda, paya göre ilk 5) `wantsTreaty(…, 'trade')` ile denenir; sonra bugünkü liste.
- Hedefinde bekleyen yapay zekâ ülkesi her gün işlenmez: `unsettled` = kesinti var ya da `stock !== max(startStock, target)`. Tutma bedeli bu ülkelerden yenileme gününde, geçen günler kadar toplu alınır. Oyuncu bugünkü gibi her gün öder.

- [ ] **Step 1: Başarısız testleri yaz:** tedarikçisi %50 paylı ve ilişkisi 5 olan ülke hedefi 90 yapar, ilişki 15'te yapmaz, ihtiyacı %4 ise yapmaz, hazinesi boşsa yapmaz; ilişki 25'e çıkınca hedef 45'e döner; ticaret anlaşmasını önce öteki enerji satıcısına önerir (ilişki sırasında geride olsa bile); parası üç katsa program başlatır; oyuncuya dokunmaz. Akış: hedefine ulaşmış ülke `unsettledCountries`'te yoktur, 180 günde ödediği tutma bedeli günlük ödeyenle aynıdır (±%1).
- [ ] **Step 2:** Run: `npx vitest run tests/sim/trade/ai.test.ts tests/sim/trade/flow.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4:** Run: aynı komut + `npx vitest run tests/sim --exclude tests/sim/perf.test.ts` · Expected: PASS.
- [ ] **Step 5: Commit:** "Yapay zekâ: tek satıcıya bağımlılığı azaltır".

### Task 3: Riskli yol ve danışman

**Files:**
- Modify: `src/sim/trade/view.ts`, `src/game/advisor.ts`, `src/game/actionCards.ts`
- Test: `tests/sim/trade/view.test.ts`, `tests/game/advisor.test.ts`, `tests/game/actionCards.test.ts`

**Interfaces (Produces):**
- `view.ts`: `routeRisk(state, buyer, seller, good): { note: string; strait: StraitId | null } | null` ("Gürcistan savaşta", "Gürcistan ile ilişki gergin", "Hürmüz: İran ile ilişki gergin", "Hürmüz: İran savaşta"); açık satıcının `status`'u ilişki ya da yol yüzünden `risk` olur. `supplyRisks(state, id): { reliance: { row: SupplyRow; seller: SupplierRow } | null; low: SupplyRow | null; route: { row: SupplyRow; need: number; note: string; strait: StraitId | null } | null }`
- `advisor.ts` kimlikleri: `reliance-<mal>`, `lowstock-<mal>`, `route-<mal>` (hepsi `warning`, eylem `trade`; `route` geçitten doğuyorsa `straits` sekmesi). Eşikler: tek satıcıdan ihtiyaç > %40 ve ilişki < 10; kesintisiz malda stok < 30 gün ve ihtiyaç ≥ %5; riskli yoldan gelen ihtiyaç ≥ %10. Kesik mal için üçü de susar (bugünkü `supply-` uyarısı konuşur).

- [ ] **Step 1: Başarısız testleri yaz:** her uyarı eşiğin iki yanında; Review Focus 5'teki üç sessiz durum; kart, malın simgesini, tek etki rozetini ve "Ticareti aç" düğmesini taşır; çipte geçit riski yoktur; kendi denetlediği geçit risk sayılmaz.
- [ ] **Step 2:** Run: `npx vitest run tests/sim/trade/view.test.ts tests/game/advisor.test.ts tests/game/actionCards.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4:** Run: aynı komut + `npx vitest run tests/game tests/ui tests/map` · Expected: PASS.
- [ ] **Step 5: Commit:** "Danışman: tek satıcı, düşük stok ve riskli yol".

### Task 4: Ticaret penceresinde iki karar

**Files:**
- Create: `src/ui/supplyChoices.ts`
- Modify: `src/ui/tradeModal.ts`, `src/sim/trade/view.ts`, `src/game/supply.ts`, `src/ui/icons.ts`, `src/game/indicators.ts` (`IconId`), `src/panels.css`, `src/main.ts`, `src/ui/economyPanel.ts` (gerekirse)
- Test: `tests/ui/trade.test.ts`, `tests/sim/trade/view.test.ts`

**Interfaces:**
- `view.ts`: `sellerChoices(state, id, good, max = 8): { id: string; name: string; preferred: boolean; now: number; then: number; status; note: string }[]` (`then` = yıldızla ulaşacağı ihtiyaç payı; kesikse `now`); `domesticView(state, id, good): { cost: number; built: number; steps: number; block: string | null; running: { good: GoodId; progress: number; daysLeft: number } | null }`
- `TradeHandlers`: `onPrefer(good: GoodId, seller: string, on: boolean): void`, `onDomestic(good: GoodId): void`
- `supplyChoices.ts`: `createSupplyChoices(good, { onPrefer, onDomestic, guard }): { sellers: { el, update(state) }, domestic: { el, update(state) } }`

Görünüm: karttaki bayrakların altında iki düğme: yıldız simgesi + "Satıcılar", fabrika simgesi + "Yerli" (program sürerken yüzdesi). Basınca kartın içi değişir, "Geri" döner, Esc önce bunu kapatır.

```
★ Satıcılar                1/2        ⚒ Yerli üretim
[bayrak] Irak      %36 → %48  ★       ▮▮▯▯▯   −5 puan
[bayrak] Rusya     %36 → %24  ☆       8 Mr $ · 1 yıl
[bayrak] S.Arabistan ▲ …              [ Başlat ]
```

Yıldızlı satıcının bayrağında ana görünümde ★ görünür. Yeni pay "birkaç ayda" yerleşir (tek ipucu satırı). İki yıldız doluyken ötekiler kilitlidir.

- [ ] **Step 1: Başarısız testleri yaz:** iki alt görünüm açılır, `back()` kapatır, sonra `false`; yıldız doğru mal ve satıcıyla çağrılır; iki yıldızda üçüncüsü kilitli; başlat bir kez çağrılır, çift tıklama ikinciyi yapmaz (Review Focus 4); engelde düğme kilitli ve nedeni yazılı; sürerken yüzde ve kalan gün; kendine yeten malda düğmeler yok; ilk görünüm 60 kelimeyi aşmaz; önizlemedeki pay, yıldızdan 24 ay sonraki payla aynıdır (±1 puan).
- [ ] **Step 2:** Run: `npx vitest run tests/ui/trade.test.ts tests/sim/trade/view.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4:** Run: aynı komut + `npx vitest run tests/ui` · Expected: PASS.
- [ ] **Step 5: Commit:** "Ticaret penceresi: satıcı yıldızı ve yerli üretim".

### Task 5: Denge, hız, tarayıcı

**Files:** Modify: `scripts/trade-balance.ts` (program ve 90 günlük hedef sayaçları), `docs/superpowers/specs/2026-12-22-ticaret-ve-bogazlar-design.md` (12–16. düzeltmeler ve ölçüm)

- [ ] **Step 1:** 16 tohum, 10 yıl, bu dal ve `ac56c40`; dört süreçte. Expected: dünya GSYİH farkı ±%5 içinde; tohum başına en çok 3 tam kapatma; Türkiye'de stok cezası 10 yılda en çok 365 gün; ölçüt tutmazsa yalnız bu planın katsayıları ayarlanır.
- [ ] **Step 2:** Hız: iki sürüm art arda, tek süreç, aynı tohumlar. Expected: oyun yılı en çok %10 yavaş. `tests/sim/perf.test.ts` tek başına koşar; sonuç taban sürümle yan yana yazılır.
- [ ] **Step 3:** Tarayıcı: masaüstü ve telefonda yıldız, program başlatma, kayıttan dönme, Esc; taşma ve konsol hatası yok.
- [ ] **Step 4:** Run: `npx vitest run --exclude tests/sim/perf.test.ts`, `npx tsc --noEmit -p .`, `npm run build`, masaüstü duman testi · Expected: hepsi geçer.
- [ ] **Step 5: Commit:** "Ticaret: uzun vadenin dengesi ve hızı".
