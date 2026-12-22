# Plan 13: Geçitler ve abluka (tasarımın 2. bölümü)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Yedi geçidin seçici ya da tam kapatılması, deniz ablukası, zorla açma, bunların yapay zekâ payı, Ticaret penceresindeki "Geçitler" sekmesi ve "Ticaret" harita modu.

**Architecture:** Kapatma, abluka ve zorla açma `GameState.trade` içinde üç isteğe bağlı alandır. `barriers.ts` bunları tek bir engel dizinine çevirir; yol, kesinti ve pay hesapları yalnız bu dizine bakar ve engel yokken bugünkü yoldan yürür. Kararlar `straits.ts`'dedir; arayüz ve harita `view.ts` seçicilerini okur.

**Tech Stack:** TypeScript (strict), Vitest + jsdom, canvas harita, `h()` DOM yardımcısı. Yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-12-22-ticaret-ve-bogazlar-design.md` ("Geçitler" kuralları ve sondaki 6–11. düzeltmeler dahil)

**Kapsam:** Yayın sırasındaki 2. bölüm. Yerli üretim, tedarikçi önceliği, yapay zekânın çeşitlendirmesi ve danışman plan 14'ün konusudur.

## Global Constraints

- Arayüz metinleri Türkçe. Kodda ve commit metninde araç veya model kimliği yok; commit sonuna proje trailer'ı eklenir.
- Ticaret ve geçit kodu `state.rng`'yi okumaz ve ilerletmez. Önbellekler yalnız girdiden türetilir; anahtarları geçit, kapatan, tür ve hedefleri içerir.
- Yeni alanlar isteğe bağlıdır; olmayan alan "hiç kapatma yok" demektir. Eski kayıtlar açılır.
- Engel yokken yollar, paylar ve kesintiler bugünküyle birebir aynıdır.
- Her etkinin nedeni adıyla yazılır (ör. "Enerji kesintisi: Katar, Hürmüz kapalı"). Durum yalnız renkle verilmez.
- Tohum başına en çok 3 tam kapatma. Dünya GSYİH'sı ±%5, ortalama oyun yılı ticaretten önceki sürüme (`b4551be`) göre en çok %10 yavaş.
- `tests/sim/perf.test.ts` sınırları değişmez. Dosya **tek başına ve test test** koşar: aynı oyun yılı tek süreçte 2,3 sn, dört süreç birlikteyken 4,8 sn sürüyor.
- Katsayılar ayarlanabilir; kabul ölçütleri değişecekse kullanıcıya sorulur.

## Review Focus

1. **Geçit kapalıyken kayıt:** kapatma ve abluka sürerken kaydedilen oyun birebir geri gelir; bu alanlar olmayan ya da bozuk olan kayıtta ağ korunur, yalnız bu alanlar boşalır. (Task 1)
2. **İki kıyıdaş birden kapatır:** İran ve Umman Hürmüz'ü ayrı ayrı kapatınca fiyat bir kez artar; biri açınca geçit kapalı kalır. (Task 2)
3. **Kapatanın, hedefin ya da efendinin kaybolması:** ilhak veya uydunun bağımsızlaşması sahipsiz kapatma ve abluka bırakmaz; akış aynı gün döner. (Task 3)
4. **Ada ülkesinin ablukası:** kara komşusu olmayan ülkede bütün deniz tedariki kesilir; telafi 0 olur, değerler 0–1 içinde kalır, büyüme kaybı −%6'yı aşmaz. (Task 4)
5. **Ticareti olmayan seçim:** Ticaret haritasında tedarikçisi olmayan, ilhak edilmiş ya da veride olmayan ülke seçilince harita çizilir, hata çıkmaz. (Task 7)

---

## Dosyalar

| Dosya | Sorumluluk |
|---|---|
| `src/data/trade.ts` | Geçitlerin denetleyenleri, fiyat etkisi ve harita noktası |
| `src/sim/trade/barriers.ts` (yeni) | Kapatma ve ablukaları engel dizinine çevirir |
| `src/sim/trade/straits.ts` (yeni) | Kapatma, açma, zorla açma, abluka ve günlük adımları |
| `src/sim/trade/routes.ts`, `cuts.ts`, `flow.ts`, `network.ts`, `effects.ts` | Engeli yola, kesintiye, paylara ve büyümeye işler |
| `src/sim/trade/view.ts` | Geçit satırları, kapatma önizlemesi, harita yolları |
| `src/map/tradeLayer.ts` (yeni) | Harita modunun yolları ve geçit simgeleri |
| `scripts/trade-balance.ts` | Sonuç özeti ve geçit sayaçları |

---

### Task 1: Engeller ve yollar

**Files:**
- Create: `src/sim/trade/barriers.ts`
- Modify: `src/data/trade.ts`, `src/sim/types.ts`, `src/sim/trade/routes.ts`, `src/sim/trade/network.ts` (`restoreTrade`), `scripts/trade-balance.ts` (`ozet`)
- Test: `tests/sim/trade/barriers.test.ts`, `tests/sim/trade/routes.test.ts`, `tests/game/storage.test.ts`, `tests/sim/trade/world.ts` (yardımcılar)

**Interfaces:**
- `types.ts`:
  - `interface StraitClosure { strait: StraitId; by: string; targets: Record<string, 'war' | 'peace'> | null; since: number }` (`null` = tam kapatma)
  - `interface Blockade { by: string; target: string; since: number }`
  - `interface ForcedPassage { by: string; against: string; until: number }`
  - `TradeState`'e: `closures?: Record<string, StraitClosure>` (anahtar `` `${strait}:${by}` ``), `blockades?: Record<string, Blockade>` (anahtar `` `${by}>${target}` ``), `forced?: Partial<Record<StraitId, ForcedPassage>>`, `detours?: { key: string; needs: Record<string, number> }`
- `data/trade.ts`: `STRAITS: Record<StraitId, { controllers: readonly string[]; price: number; point: readonly [number, number] }>`
- `barriers.ts`:
  - `interface Barriers { key: string; full: readonly StraitId[]; named: ReadonlyMap<string, readonly StraitId[]>; sealed: ReadonlySet<string> }` (`named`: ülke → ona kapalı geçitler; `sealed`: ablukadakiler)
  - `barriersOf(state: GameState): Barriers | null` (`closures` ve `blockades` nesnelerine göre saklanır; ikisi de boşsa null)
  - `closedStraits(b: Barriers, buyer: string, seller: string): readonly StraitId[]`
  - `blocksRoute(b: Barriers, buyer: string, seller: string, route: { land: boolean; straits: readonly StraitId[]; transits: readonly string[] }): boolean`
- `routes.ts`: `routeBetween(state, buyer, seller, good?: GoodId): Found | null` (çipte engeller yok sayılır); `pairsThrough(state: GameState, strait: StraitId): readonly (readonly [string, string])[]` (barıştaki yolu geçitten geçen alıcı–satıcı çiftleri; ilk istekte kurulur, `annexed`'e bağlı saklanır)
- Test yardımcıları: `close(state, strait, by, targets?)`, `seal(state, by, target)`

Geçit verisi (nokta: boylam, enlem):

| | denetleyen | fiyat | nokta |
|---|---|---|---|
| bosphorus | TUR | 0,10 | 29,1 · 41,1 |
| hormuz | IRN, OMN | 0,50 | 56,5 · 26,6 |
| suez | EGY | 0,10 | 32,4 · 30,5 |
| mandeb | YEM, DJI | 0,10 | 43,3 · 12,6 |
| malacca | MYS, IDN, SGP | 0,10 | 101,0 · 2,9 |
| gibraltar | ESP, MAR, GBR | 0,05 | −5,6 · 35,95 |
| panama | PAN | 0,05 | −79,7 · 9,1 |

Yol kuralı: engel, barıştaki deniz yolunu kesiyorsa (alıcı, satıcı ya da liman ablukada; ya da yolun geçitlerinden biri bu çifte kapalı) kapalı geçitler olmadan en kısa deniz yolu aranır. Taraflardan biri ablukadaysa deniz yolu yoktur; ablukadaki ülke kıyısızlara liman olamaz. Kara yolu hiç etkilenmez. Savaş önbelleğinin anahtarına engel anahtarı eklenir. Etkilenmeyen çift önbelleğe bakmadan barış yolunu döndürür.

- [ ] **Step 1: Başarısız testleri yaz**
  - Süveyş tam kapalı: Almanya–Suudi Arabistan yolu vardır, `straits` içinde `suez` yoktur, `cost` artar. Hürmüz kapalı: Japonya–Katar `null`; Japonya–Katar çipte `routeBetween(…, 'chips')` null değildir.
  - Hürmüz yalnız Japonya'ya kapalıyken Japonya–Katar `null`, Kore–Katar açıktır; satıcı adıyla kapatma da (`{ QAT: 'peace' }`) bütün alıcılarını keser.
  - Bulgaristan ablukada: denizden yolu kalmaz, Bulgaristan–Romanya (kara) açıktır.
  - Karadeniz ülkesine Boğazlar kapalıyken Romanya–Brezilya `null`; Türkiye–Brezilya açıktır.
  - Aynı durumda iki farklı geçit art arda sorulunca sonuçlar karışmaz (prototipteki hata: anahtar geçidi içermiyordu).
  - `pairsThrough(g, 'hormuz')` kaba taramayla (bütün çiftlerde `peaceRoute`) aynı kümedir.
  - `barriersOf` engelsiz durumda ve `trade` alanı yokken null; aynı nesnelerle ikinci çağrı aynı nesneyi döndürür.
  - **Review Focus 1:** iki kapatma, bir abluka ve bir zorla açma içeren oyun kaydedilip yüklenince `trade` birebir aynıdır ve 30 gün ilerletince kaydedilmeyen oyunla aynı durumu verir. Alanları olmayan plan 12 kaydında `supply` nesnesi korunur. `closures: 'bozuk'`, bilinmeyen geçit ya da olmayan ülke içeren kayıtta `supply` korunur, üç alan düşer.
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/sim/trade/barriers.test.ts tests/sim/trade/routes.test.ts tests/game/storage.test.ts` · Expected: FAIL (modül yok).
- [ ] **Step 3: Uygula.** Önce `trade-balance.ts` satırına `ozet` (son durumun JSON'unun sha256'sının ilk 16 hanesi) eklenir ve kod değişmeden tohum 42 için not edilir. `SEA` tablosu kapalı geçit kümesi başına bir kez kurulur; kapalı küme boşken bugünkü `Coast.paths` önbelleği kullanılır (prototipte burada metin anahtarı kullanmak yılı belirgin uzattı).
- [ ] **Step 4: Testler geçer.** Run: aynı komut + `npx vitest run tests/sim/trade` · Expected: PASS. `npx tsx scripts/trade-balance.ts 42` satırındaki `ozet`, Step 3'ün başında alınanla aynıdır.
- [ ] **Step 5: Commit:** "Geçitler: engel dizini, kapalı geçitten dolaşan yollar ve kayıtlar".

### Task 2: Kesinti, uzayan yol ve enerji fiyatı

**Files:**
- Modify: `src/sim/trade/cuts.ts`, `flow.ts`, `network.ts` (`targetShares`), `effects.ts`, `alerts.ts`, `view.ts` (`routeText`, `supplierRow`), `src/sim/energy.ts`
- Test: `tests/sim/trade/closures.test.ts`, `tests/sim/trade/scenarios.test.ts`, `tests/sim/energy.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `CutCause`'a `'strait' | 'blockade'`; `CUT_CAUSE_NAMES`: `geçit kapalı`, `abluka`
  - `cutNote(state: GameState, seller: string, buyer: string, good: GoodId): string | null` (nedenin adı; geçitte "Hürmüz kapalı", birden çoksa ilki). `cutLabel`, `supplierRow` ve uyarılar bunu kullanır.
  - `detourNeed(state: GameState, id: string): number` (yolu uzayan ihtiyaç toplamı; `trade.detours.needs[id] ?? 0`)

Kurallar:
- `cutCause` sırası: savaş, yaptırım, kısıtlama; sonra yol yoksa engel kesiyorsa `blockade` ya da `strait`, değilse `route`.
- `closedRoutes` iki küme döndürür: bütün malları kesen (savaş yüzünden) ve çipi kesmeyen (engel yüzünden). İkincisi yalnız şu çiftlere bakar: tam kapalı geçitlerin `pairsThrough` listesi, `named` ve `sealed` ülkelerin çiftleri, limanı ablukada olan kıyısızlar. Engel anahtarı değişmedikçe yeniden hesaplanmaz.
- `detours`: engel anahtarı değişince ve günü 30'a bölünen günlerde yenilenir. Bir çiftin barış yolu engelliyse ve başka yolu varsa, alıcının o üründeki ihtiyacı (çip hariç) toplanır. Engel yoksa alan silinir. Etki: yıllık `−REROUTE_COST × detourNeed`; oyuncuda etiketi "Uzayan yol: Süveyş kapalı". `tradeHit` bu ülkeleri de içerir; −%6 sınırına dahildir.
- `routeText`: dolaşan yolda sonuna " (uzayan yol)" eklenir.
- `energyTarget`'a tam kapalı her geçidin `price` değeri bir kez eklenir. `resourceGrowth`'ta fiyat 1'in üstündeyken ihracatçının kazancı `1 − losses[id].energy.lost` ile çarpılır.
- Uyarı metinleri: "Hürmüz kapandığı için …", "abluka yüzünden …".

- [ ] **Step 1: Başarısız testleri yaz**
  - Hürmüz kapalıyken `stepTrade` sonrası Japonya'nın Katar payı `blocked`'dadır, `cutCause` `'strait'`, `cutNote` "Hürmüz kapalı"; Japonya'nın çip kesintisi 0'dır. Ablukada `'blockade'` ve "abluka".
  - **Hızlı dizin = kaba tarama:** gerçek veride 3 savaş, 2 tam ve 2 seçici kapatma, 3 abluka ile bir gün sonra her alıcı × satıcı × mal için "pay kesik" ile `cutCause ≠ null` aynıdır.
  - Süveyş kapalıyken hiçbir ülkede `needCut` artmaz; Yemen'in `detourNeed`'i > 0,4 ve büyüme nedeni `−0.005 × detourNeed`, etiketi "Uzayan yol: Süveyş kapalı". Geçit açılınca ertesi gün neden kaybolur.
  - `refreshShares` kapalı geçidin satıcısını hedef paydan çıkarır; dolaşan satıcının ağırlığı yeni `cost` ile hesaplanır.
  - **Review Focus 2:** İran ve Umman Hürmüz'ü kapatınca `energyTarget` farkı 0,50'dir; biri silinince yine 0,50, ikisi silinince 0.
  - `losses.IRQ.energy.lost 0.6`, fiyat 1,5: Irak'ın fiyat nedeni `0.04 × 0.5 × 0.4`; fiyat 0,8 iken kayıp çarpanı uygulanmaz.
  - **Senaryolar** (`scenarios.test.ts`; gerçek veri, her gün `stepEnergy(stepTrade(…))`, 365 gün; yıllık puan = ticaret nedenleri + "Enerji fiyatı" nedeni):
    - Hürmüz tam kapalı: fiyat > 1,4; JPN, KOR, IND toplamı −2 ile −0,5 arasında; IRQ, QAT ve KWT'nin her biri bu üçünden daha çok kaybeder. (Prototip: −0,82, −0,81, −0,86; −1,50, −4,77, −2,22; fiyat 1,50.)
    - Süveyş tam kapalı: hiçbir ülkede hiçbir malda `needCut` artmaz; en az 100 ülkede `detourNeed` > 0,05.
    - Boğazlar tam kapalı, 30. gün: BGR ve MDA'nın enerjide `needCut`'ı > 0,2. (Prototip: 0,29 ve 0,34.)
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/sim/trade/closures.test.ts tests/sim/trade/scenarios.test.ts tests/sim/energy.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Testler geçer.** Run: aynı komut + `npx vitest run tests/sim/trade` · Expected: PASS. Senaryo tutmazsa yalnız `STRAITS.price` ve `REROUTE_COST` ayarlanır.
- [ ] **Step 5: Commit:** "Geçitler: kesinti, uzayan yol bedeli ve enerji fiyatı".

### Task 3: Kapatma, açma ve zorla açma

**Files:**
- Create: `src/sim/trade/straits.ts`
- Modify: `src/sim/trade/network.ts` (`mergeTrade`), `src/sim/diplomacy/geopolitics.ts` (sermaye), `src/sim/military/war.ts` (`brokenPledge`), `src/sim/game.ts` (`tick`)
- Test: `tests/sim/trade/straits.test.ts`

**Interfaces:**
- `DiplomaticActionKind`'a `'closeStrait'` (20) ve `'holdStrait'` (25); zorluk çarpanı bugünkü gibi uygulanır. Oyuncunun geçidi kapalı tutabildiği süre (68 ve 100 sermayeyle, prototip): Gerçekçi 120 ve 180 gün, Standart 300 ve 480, en zor düzey 60 ve 90.
- `straits.ts`:
  - `controllersOf(state: GameState, strait: StraitId): string[]` (ilhak edilen kıyıdaşın yerine ilhak eden; yinelenmez)
  - `canControl(state: GameState, strait: StraitId, id: string): boolean` (denetleyen ya da denetleyenin efendisi)
  - `straitNeed(state: GameState, id: string, strait: StraitId): { need: number; good: GoodId | null }` (barış yolu geçitten geçen payların toplamının en yüksek olduğu mal; çip hariç)
  - `closeBlock(state: GameState, strait: StraitId, by: string, target: string | null): string | null`; `closeStrait(…aynı): GameState`
  - `openStrait(state: GameState, strait: StraitId, by: string, target?: string): GameState` (hedef verilirse yalnız o hedef)
  - `forceBlock(state: GameState, strait: StraitId, by: string): string | null`; `forceOpen(…aynı): GameState`
  - `stepStraits(state: GameState): GameState`

Kurallar:
- Seçici kapatma: savaştaki hedefe bedelsiz (`'war'`); barışta ilişki −25, itibar −5 (`'peace'`).
- Tam kapatma: `straitNeed` > 0,05 olan her ülkeyle ilişki −`min(25, round(need × 100))`; `addThreat(state, by, 15, false)`; itibar −15, Türk Boğazları'nda `by` savaşta değilse −30; oyuncudan `closeStrait` sermayesi. Var olan seçici kapatmanın yerine geçer.
- `closeBlock` metinleri: "Bu geçidi sen denetlemiyorsun" · "Geçit zaten kapalı" · "Geçidi <ülke> açık tutuyor (N gün)" · "Diplomatik sermaye yetersiz (x/y)" · hedef yoksa ya da kendisiyse "Geçersiz hedef".
- Zorla açma: `seaPower(by) ≥ 1.5 × max(1, seaPower(kapatan))`; bütün tam kapatmaları kaldırır, her kapatanla ilişki −40, `forced[strait] = { by, against, until: day + 90 }` (`against`: en güçlü donanmalı kapatan). Donanma yetersizse metin oranı yazar.
- `against`, `until` gelene dek `by`'a savaş açınca `brokenPledge` null döner (itibar kaybı yok).
- `stepStraits` (her gün, `stepTrade`'den önce): süresi dolan `forced` silinir; `canControl` bitmişse kapatma silinir; savaşı biten `'war'` hedefleri ve haritadan silinen hedefler çıkar, hedef kalmazsa kapatma silinir; `(day − since) % 30 === 0` günlerinde oyuncudan `holdStrait` alınır, yetmezse geçit açılır ("Diplomatik sermaye bitti: Hürmüz yeniden açıldı"). Değişiklik yoksa aynı durum nesnesi döner.
- İlhak: kurbanın kapatmaları ve zorla açmaları silinir, hedef listelerinden çıkar, `detours` silinir.
- Tam kapatma, açılma ve zorla açma her zaman, seçici kapatma yalnız tarafı oyuncuysa günlük kaydına yazılır.

- [ ] **Step 1: Başarısız testleri yaz**
  - Barışta Türkiye Boğazlar'ı tam kapatır: BGR ile ilişki −25, itibar −30, tehdit +15, sermaye `capitalCostFor(s, 'closeStrait')` kadar düşer; ihtiyacı %5'in altındaki ülkeyle ilişki değişmez. Savaştayken itibar −15.
  - Seçici kapatma savaşta hiçbir değeri değiştirmez ve barışta ilişki −25, itibar −5; barış olunca savaş hedefi ertesi gün kalkar, barış hedefi kalır.
  - Beş engelin her biri kendi metnini döndürür ve durum değişmez.
  - Sermaye 100 olan oyuncu 30. günde öder; sermaye 5 iken 30. günde geçit açılır ve kayda yazılır.
  - Mısır'ı ilhak eden Süveyş'i, efendi uydusunun geçidini kapatabilir; başkası kapatamaz.
  - Zorla açma: oran 1,4'te engel metni, 1,6'da kapatma silinir, ilişki −40, 90 gün yeniden kapatılamaz, 91. gün kapatılabilir. Kapatan bu sürede saldırmazlık paktı varken savaş açınca itibarı değişmez; süre bitince Gerçekçi zorlukta −20 olur.
  - **Review Focus 3:** kapatan ilhak edilince, hedef ilhak edilince ve uydu bağımsızlaşınca `closures` ve `forced`'da sahipsiz kayıt kalmaz ve `needCut` aynı gün 0'a iner.
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/sim/trade/straits.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Testler geçer.** Run: `npx vitest run tests/sim/trade tests/sim/military tests/sim/diplomacy tests/sim/game.test.ts` · Expected: PASS.
- [ ] **Step 5: Commit:** "Geçitler: kapatma, açma ve zorla açma kuralları".

### Task 4: Abluka

**Files:**
- Modify: `src/sim/trade/straits.ts`, `src/sim/trade/network.ts` (`mergeTrade`)
- Test: `tests/sim/trade/blockade.test.ts`

**Interfaces:**
- `seaPower(state: GameState, id: string): number` (`navalPower`)
- `blockadeRatio(state: GameState, by: string, target: string): number` (`seaPower(by) / n / max(1, seaPower(target))`; `n` = `by`'ın bu hedefle birlikte sürdüreceği abluka sayısı)
- `blockadeBlock(state: GameState, by: string, target: string): string | null`; `setBlockade(state: GameState, by: string, target: string, on: boolean): GameState`

Kurallar: kurmak için aralarında savaş, iki tarafta kıyı, `by`'da en az `MIN_NAVY_FOR_OVERSEAS` (5) gemi ve oran ≥ 2. `stepStraits` ablukayı savaş bitince ya da oran 1,5'in altına inince kaldırır; birden çok ablukada önce en düşük oranlısı kalkar, oranlar her kaldırmadan sonra yeniden hesaplanır. Bedeli yoktur. Metinler: "Savaşta değilsiniz", "Hedefin kıyısı yok", "Donanman yetersiz (×1,4 · gereken ×2)".

- [ ] **Step 1: Başarısız testleri yaz**
  - Oran 2,1'de kurulur, hedefin deniz tedariki ve satışı ertesi gün kesilir, kara tedariki sürer; 1,6'ya inince sürer, 1,4'te kalkar.
  - Gücü 4 birim olan ülke 1 birimlik iki düşmanı birlikte ablukaya alır (oranlar 2 ve 2); üçüncüsünde metin ×1,3 yazar.
  - Savaş bitince, taraflardan biri ilhak edilince abluka kalkar.
  - **Review Focus 4:** Japonya ablukada, stoklar 0: her değer sonlu ve 0–1 içinde, telafi 0, `tradeGrowth` toplamı ≥ −0,06, çip akışı sürer.
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/sim/trade/blockade.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Testler geçer.** Run: `npx vitest run tests/sim/trade` · Expected: PASS.
- [ ] **Step 5: Commit:** "Abluka: kurma, bölünen donanma gücü ve kalkma".

### Task 5: Yapay zekâ payı

**Files:**
- Modify: `src/sim/ai.ts`, `src/sim/trade/straits.ts` (180 gün sınırı)
- Test: `tests/sim/trade/ai.test.ts`

**Interfaces:**
- `straitAction(state: GameState, id: string): GameState` (`runAi` içinde diplomasi ile askerî eylem arasında; ülke barıştaysa ve hiç tam kapatma yoksa hemen döner)

Kurallar (30 günlük turda sırayla, hepsi uygulanabilir):
1. Denetlediği geçidi savaştaki düşmanlarına seçici kapatır.
2. Asıl tarafı olduğu (`allyOf` yok) bir savaşta kendi açısından `control ≤ −50` ise ve `cooldowns['strait:<id>']` geçmişse denetlediği geçitlerden en çok ülkeyi etkileyeni tam kapatır; bekleme `day + 1095`. `stepStraits` yapay zekânın tam kapatmasını 180. günde ya da savaşları bitince kaldırır.
3. Asıl tarafı olduğu savaşlarda, en az 15 gemisi (`MIN_NAVY_FOR_OVERSEAS × 3`) varsa ve `blockadeBlock` null ise abluka kurar (düşmanlar kimlik sırasıyla).
4. 60 günden eski tam kapatmada `straitNeed > 0.1` ve `forceBlock` null ise zorla açar. Kapatan oyuncu da olabilir.

- [ ] **Step 1: Başarısız testleri yaz**
  - Savaştaki Türkiye'ye karşı İran (yapay zekâ) Hürmüz'ü yalnız düşmanına kapatır; barışta hiçbir şey yapmaz.
  - `control` −45'te tam kapatmaz, −55'te kapatır; müttefik olarak katıldığı savaşta kapatmaz; 180. günde açılır; 3 yıl dolmadan yinelemez.
  - 14 gemiyle abluka kurmaz, 15 gemi ve oran 2 ile kurar; müttefik savaşında kurmaz.
  - 59. günde zorla açmaz, 60. günde açar; bağımlılığı 0,08 olan açmaz. Oyuncunun kapattığı geçidi de açar.
  - Aynı tohum iki kez 2 yıl ilerletilince durumlar birebir aynıdır.
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/sim/trade/ai.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Testler geçer.** Run: `npx vitest run tests/sim/trade tests/sim/ai.test.ts tests/sim/personality.test.ts` · Expected: PASS.
- [ ] **Step 5: Commit:** "Yapay zekâ: geçit kapatma, abluka ve zorla açma".

### Task 6: "Geçitler" sekmesi ve bildirimler

**Files:**
- Modify: `src/sim/trade/view.ts`, `src/ui/tradeModal.ts`, `src/main.ts`, `src/game/notifications.ts`, `src/style.css`
- Test: `tests/sim/trade/view.test.ts`, `tests/ui/trade.test.ts`, `tests/game/notifications.test.ts`

**Interfaces:**
- `view.ts`:
  - `type StraitStatus = 'open' | 'limited' | 'closed' | 'forced'`; `straitStatus(state: GameState, strait: StraitId): StraitStatus`
  - `interface StraitRow { strait: StraitId; name: string; status: StraitStatus; note: string; controllers: { id: string; name: string }[]; need: number; good: GoodId | null; mine: boolean; closeBlock: string | null; forceBlock: string | null; targets: { id: string; name: string; war: boolean }[] }` (`targets`: oyuncunun şu an kapattıkları)
  - `straitRows(state: GameState, id: string): StraitRow[]` (yedi geçit, sabit sıra)
  - `straitTargets(state: GameState, strait: StraitId, by: string): { id: string; name: string; need: number; war: boolean }[]` (geçide ihtiyacı ≥ %0,5 olanlar ve düşmanlar; önce düşmanlar, sonra ihtiyaca göre)
  - `closureImpact(state: GameState, strait: StraitId, by: string): { countries: number; worst: { id: string; name: string; loss: number }[]; credibility: number; threat: number; price: number; start: number; hold: number }` (`worst` en çok 5)
  - `blockadeRows(state: GameState, id: string): { id: string; name: string; on: boolean; ratio: number; block: string | null; against: boolean }[]` (oyuncunun düşmanları ve oyuncuyu ablukaya alanlar)
- `TradeHandlers`'a: `onStrait(strait: StraitId, action: 'close' | 'open' | 'force', target: string | null): void`, `onBlockade(target: string, on: boolean): void`
- `StraitRow` ve `closureImpact` değerleri, uygulanan karardaki değişimlerle aynıdır.

Görünüm (sayılar örnek): üçüncü sekme "Geçitler". Satır: `Hürmüz · İran, Umman · ihtiyacının %12'si (enerji) · ● açık`. Simgeler: ● açık, ◐ sınırlı, ✕ kapalı, ⚓ zorla açık. Denetlenen geçitte ülke seçimi + "Bu ülkeye kapat", hedef etiketlerinde "aç", ve "Herkese kapat". Son düğme önce önizlemeyi açar: "35 ülkeyle ilişki düşer (en çok Bulgaristan −25) · itibar −30 · tehdit +15 · enerji fiyatı +%10 · sermaye 20, sonra 30 günde bir 25", altında "Kapat" ve "Vazgeç". Kapalı yabancı geçitte "Zorla aç" ya da engel metni. Altında "Abluka" bölümü; savaş yoksa "Savaşta değilsin." Satırlar bağımlılar sekmesindeki gibi yerinde güncellenir (süren tıklama ve odak bozulmaz).

Bildirim: tam kapatma, zorla açma ve oyuncuya konan abluka için bir kart (`strait-<geçit>@<gün>`, `blockade-<anahtar>@<gün>`). Yeni pencere türü yok; %5'i aşan kesinti bugünkü pencereyi zaten açar.

- [ ] **Step 1: Başarısız testleri yaz**
  - Önizleme = gerçek: `closureImpact(g, 'bosphorus', 'TUR')` ile `closeStrait` sonrasındaki ilişki, itibar, tehdit, sermaye ve `energyTarget` değişimleri aynıdır.
  - Yedi satır; Türkiye'de yalnız Boğazlar `mine`; durum ve not dört durumda doğru.
  - Sekme: "Herkese kapat" önce önizlemeyi gösterir ve `onStrait` çağırmaz, "Kapat" `('bosphorus', 'close', null)` çağırır; seçiciyle `('bosphorus', 'close', 'RUS')`; engelli düğme çağırmaz ve nedenini yazar. `update` açık önizlemeyi, seçimi ve odağı korur.
  - Abluka bölümü düşmanı listeler, `onBlockade('GRC', true)` çağırır.
  - Aynı gün iki geçit kapanınca iki kart; oyuncunun kendi kapatması kart üretmez.
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/sim/trade/view.test.ts tests/ui/trade.test.ts tests/game/notifications.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Testler geçer.** Run: aynı komut + `npx vitest run tests/ui` · Expected: PASS.
- [ ] **Step 5: Commit:** "Ticaret penceresi: geçitler, kapatma önizlemesi ve abluka".

### Task 7: "Ticaret" harita modu

**Files:**
- Create: `src/map/tradeLayer.ts`
- Modify: `src/map/renderer.ts`, `src/ui/mapControls.ts`, `src/ui/settingsModal.ts` ("1–9"), `src/sim/trade/view.ts`
- Test: `tests/map/tradeLayer.test.ts`, `tests/ui/mobile.test.ts`

**Interfaces:**
- `MapMode`'a `'trade'`; `MAP_MODES`'a `{ id: 'trade', label: 'Ticaret', key: '9' }`; `LEGENDS.trade`
- `view.ts`: `interface TradeLine { seller: string; good: GoodId; need: number; land: boolean; status: 'open' | 'risk' | 'cut'; straits: readonly StraitId[] }`; `tradeLines(state: GameState, id: string, max?: number): TradeLine[]` (satıcı başına en yüksek mal, `need ≥ 0.02`, varsayılan 12, azalan; `straits` satıcıdan alıcıya; akış kesikse barış yolunun geçitleri)
- `tradeLayer.ts`: `tradeFill(need: number): string` (0 → koyu, 0,3 ve üstü → altın); `straitMarks(state: GameState, mode: MapMode): { strait: StraitId; status: StraitStatus }[]` (Ticaret modunda yedisi, ötekilerde yalnız açık olmayanlar); `drawTradeLayer(ctx: CanvasRenderingContext2D, input: { lines: TradeLine[]; marks: { strait: StraitId; status: StraitStatus }[]; at(id: string): [number, number] | null; strait(id: StraitId): [number, number] | null; k: number; phase: number }): void`

Çizim: seçili ülke yoksa oyuncu odaktır. Ülke rengi, odağın o ülkeye bağımlılığıdır. Yol, satıcıdan geçit noktaları üzerinden odağa giden yaydır; kalınlık paya göre 0,8–3, kesik yol kırmızı ve kesikli, kara yolu düz. Geçit simgesi: açık boş halka, sınırlı yarım dolu, kapalı kırmızı halka ve çarpı, zorla açık mavi halka; `k ≥ 1.65`'te adı yazılır. Bu modda anlaşma yayları çizilmez.

- [ ] **Step 1: Başarısız testleri yaz**
  - `tradeLines(g, 'JPN')`: Katar satırının `straits`'i `['hormuz', 'malacca']`; Hürmüz kapalıyken `status: 'cut'` ve aynı geçitler; en çok 12 satır, azalan.
  - `straitMarks`: Ticaret modunda 7, Siyasi modda engelsizken 0, Hürmüz kapalıyken 1.
  - `drawTradeLayer`, kayıt tutan sahte `ctx` ile geçit noktasından geçer; noktası olmayan ülkeyi atlar.
  - **Review Focus 5:** `trade` alanı olmayan durum, tedarikçisi olmayan ülke, ilhak edilmiş ve bilinmeyen kimlik için `tradeLines` `[]` döner ve çizim hata vermez.
  - `9` tuşu modu açar; kısayol listesinde "1–9"; dokuz düğmeli çubuk 360 px'te kaydırılabilir kalır (`mobile.test.ts` kalıbı).
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/map/tradeLayer.test.ts tests/ui/mobile.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.** Geçit noktaları `resize` içinde bir kez izdüşürülür.
- [ ] **Step 4: Bütün hızlı testler geçer.** Run: `npx vitest run --exclude tests/sim/perf.test.ts` ve `npx tsc --noEmit` · Expected: PASS, 0 hata.
- [ ] **Step 5: Commit:** "Harita: Ticaret modu, yollar ve geçit simgeleri".

### Task 8: Denge, hız ve tarayıcı kontrolü

**Files:**
- Modify: `scripts/trade-balance.ts`; ölçüt tutmazsa `goods.ts`, `straits.ts`, `data/trade.ts` katsayıları; hız için aşağıdaki dosyalar

**Interfaces:**
- `trade-balance.ts` satırına eklenir: `tam`, `secici`, `abluka`, `zorla` (tohum başına, sayaçlar her tohumda sıfırlanır), `stokCezasiGun` (Türkiye'nin en az bir malda eksik gördüğü gün sayısı).

- [ ] **Step 1: 16 tohum** (1–8, 11, 13, 17, 23, 31, 42, 64, 99), 4 süreçte; her çağrıda süreç başına 2 tohum, iki çağrı. Expected:
  - Ortalama dünya GSYİH'sı 162,7–179,9 trilyon $ (prototip 169,5); ağırlıklı ticaret kaybı her tohumda ≤ 0,3 puan (prototip ort. 0,23, en çok 0,29).
  - Her tohumda `tam ≤ 3`; `stokCezasiGun ≤ 365` (onaylanırsa; onaylanmazsa eski ölçüt: en çok 1 takvim yılı, aşan tohum için yapay zekâ abluka oranı 2'den 2,5'e çıkarılır).
  - Kayıt ≤ 750 KB.
- [ ] **Step 2: Hız.** `b4551be` (scratchpad'de `git worktree`) ile yeni kod, tohum 1 ve 42, aynı anda birer süreç, üçer tur; tohum başına medyanların oranı ≤ 1,10. Tek tur güvenilmez: prototipte aynı ikili 1,08 ile 1,25 arasında çıktı, üç turun toplamı 1,10. Aşarsa sırayla, her adımdan sonra üç tohumun durum özeti aynı kalarak:
  1. `countries` ve `supply` için `copyTable` yerine `{ ...tablo }`, `tick`'te `{}` yerine `{ ...state.countries }` (prototipte sonuç birebir aynı; kazanç %0–11, ölçüme göre değişiyor). `copyTable` `relations` için kalır.
  2. `--cpu-prof` ile `stepTrade` payı (bugün yılın ~%9'u): `targetShares` ve `closedRoutes`'un yeniden hesaplandığı günler azaltılır.
  İkisinden sonra da aşıyorsa sonuç kullanıcıya bildirilir; ölçüt değiştirilmez.
- [ ] **Step 3: Ağır testler, tek tek ve başka iş koşmazken.** Run: `npx vitest run tests/sim/perf.test.ts -t "<ad>"`; adlar: "tutumlar kapalı", "açık, Standart", "Gerçekçi", "211 ülkeli" · Expected: PASS (her biri yaklaşık 60 sn).
- [ ] **Step 4: Tarayıcı (Playwright, 1440×900 ve telefon).** Yeni oyun → 9 ile Ticaret haritası → bir ülke seç → B → Geçitler → Boğazlar'ı Rusya'ya kapat → "Herkese kapat" önizlemesi ve onayı → haritada kapalı simge → aç → savaş aç, abluka kur → kaydet, yenile, yükle. Konsol hatası 0; 360 px'te yatay taşma yok; ekran görüntüleri incelenir.
- [ ] **Step 5: Kapanış.** Run: `npx vitest run --exclude tests/sim/perf.test.ts`, `npm run build`, `npm run desktop:smoke` · Expected: tümü geçer, `ok:true`.
- [ ] **Step 6: Commit ve dala push:** "Geçitler: denge ve hız ölçümü".

## Plan 14'e not

Plan 12'nin ertelenen küçük işleri (stok bitti metninin %6 sınırını yok sayması, kısıtlama düğmesinde sermaye bedelinin görünmemesi, "ihracat kaybı" etiketinde alıcının eksik olması, yinelenen `pct` yardımcısı) plan 14'ün arayüz görevine girer.

## Bitiş kontrolleri

- Hürmüz, Süveyş ve Boğazlar senaryoları Task 2'de; ilişki ve itibar düşüşü Task 3'te; önizleme = gerçek Task 6'da; GSYİH, tam kapatma sayısı, Türkiye cezası ve hız Task 8'de ölçülür.
- Ölçüt tutmazsa katsayı ayarlanır ve bütün ölçümler yinelenir. Ölçütün kendisi kullanıcıya sorulmadan değişmez.
