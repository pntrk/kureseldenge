# Plan 12: Ticaret ağı ve kesinti (tasarımın 1. bölümü)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ülkeleri dört malda birbirine bağlayan tedarik ağını, savaş/yaptırım/kısıtlama kesintilerini, stokları ve oyuncunun bunları yönettiği Ticaret penceresini eklemek.

**Architecture:** Ağ `src/sim/trade/` altında saf modüllerdir; tek yeni durum alanı `GameState.trade`. `tick` güne `stepTrade` ile başlar, etkiler mevcut büyüme/istikrar/destek/Ar-Ge/üretim yollarına küçük fonksiyonlarla bağlanır. Arayüz yalnızca `trade/view.ts` seçicilerini okur.

**Tech Stack:** TypeScript (strict), Vitest + jsdom, `h()` DOM yardımcısı. Yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-12-22-ticaret-ve-bogazlar-design.md` (sondaki "Plan aşamasındaki düzeltmeler" bölümü dahil)

**Kapsam:** Tasarımın yayın sırasındaki 1. bölüm. Geçit kapatma, abluka ve harita modu plan 13'ün; yerli üretim, tedarikçi önceliği, yapay zekânın çeşitlendirmesi ve danışman plan 14'ün konusudur. O planlar bu bölümün ölçülmüş sayılarıyla yazılacak.

## Global Constraints

- Arayüz metinleri Türkçe. Kodda ve commit metninde araç veya model kimliği yok; commit sonuna proje trailer'ı eklenir.
- Ticaret kodu `state.rng`'yi okumaz ve ilerletmez. Aynı durum ve kararlar aynı sonucu verir; önbellekler yalnızca girdiden türetilir.
- `GameState.trade` isteğe bağlıdır (`trade?: TradeState`). Alan yokken ticaret etkileri sıfırdır.
- Üretim tablosunda olmayan ülke satıcı değildir. Böylece yapay kimlikli eski test dünyalarında ağ kurulmaz.
- Hiç dokunmayan oyuncu barışta cezalandırılmaz. Her etkinin nedeni adıyla yazılır (ör. "Enerji kesintisi: Rusya, savaş").
- Payların göründüğü pencerede "Paylar oyun içi tahmindir" notu bulunur.
- Yaptırım kaybı, kesinti ve satıcı kaybının toplam büyüme etkisi yılda en çok −%6.
- Ortalama oyun yılı en çok %10 yavaşlar. `tests/sim/perf.test.ts` sınırları gevşetilmez; dosya ayrı koşar, dört testi ikişer ikişer çalıştırılır.
- Eski kayıtlar açılır. Web, mobil ve masaüstü çalışır.
- Katsayılar ayarlanabilir; kabul ölçütleri değişecekse kullanıcıya sorulur.

## Review Focus

1. **Kesinti sürerken eski kayıt:** `trade` alanı olmayan ve `energyLeverage` taşıyan kayıt açılır; ağ kurulur, şantaj süresi bitene dek enerji kısıtlaması olur. Bozuk `trade` verisi oyunu çökertmez, ağ yeniden kurulur. (Task 5)
2. **Tedarikçinin ilhakı:** oyuncu ya da üçüncü bir ülke, kesinti sürerken tedarikçiyi ilhak eder. Pay ilhak edene geçer, kimse kendi kendinin tedarikçisi olmaz, hiçbir kayıt silinmiş ülkeyi göstermez. (Task 2)
3. **Hiç açık tedarikçi yok ya da hiç tedarikçi yok:** telafi 0 olur, değerler 0–1 içinde kalır, NaN çıkmaz; tedarikçisiz malda ceza işlemez. (Task 3)
4. **Hazine boşken stok doldurma:** doldurma durur; hazine eksiye düşmez, borç yazılmaz. (Task 3)
5. **Aynı gün çok sayıda kesinti:** bir blokla savaşa girince dört mal ve birçok satıcı birden kesilir; tek pencere açılır, 90 gün içinde aynı neden yalnızca kart olur. (Task 8)

---

## Dosyalar

| Dosya | Sorumluluk |
|---|---|
| `src/data/trade.ts` | Üretim, öz yeterlilik, bilinen hatlar, deniz havzaları ve yolları (yalnız veri) |
| `src/sim/trade/goods.ts` | Mal tanımları ve bütün katsayılar |
| `src/sim/trade/routes.ts` | İki ülke arasındaki yol |
| `src/sim/trade/network.ts` | Ağın kurulması, aylık yenileme, ilhak, kayıttan geri yükleme |
| `src/sim/trade/flow.ts` | Günlük adım: kesinti, telafi, stok, satıcı kaybı, uyarılar |
| `src/sim/trade/effects.ts` | Kesintinin ekonomi, destek, Ar-Ge, üretim ve yakıta etkisi |
| `src/sim/trade/restrictions.ts` | İhracat kısıtlaması |
| `src/sim/trade/view.ts` | Arayüz seçicileri ve yaptırım önizlemesi |
| `src/ui/tradeModal.ts` | Ticaret penceresi |
| `scripts/trade-balance.ts` | 16 tohumluk denge ve hız ölçümü |

---

### Task 1: Mallar, tablolar ve yollar

**Files:**
- Create: `src/data/trade.ts`, `src/sim/trade/goods.ts`, `src/sim/trade/routes.ts`
- Modify: `src/sim/types.ts`
- Test: `tests/sim/trade/routes.test.ts`

**Interfaces:**
- Produces:
  - `types.ts`: `type GoodId = 'energy' | 'food' | 'industry' | 'chips'`; `type StraitId = 'bosphorus' | 'hormuz' | 'suez' | 'mandeb' | 'malacca' | 'gibraltar' | 'panama'`
  - `goods.ts`: `GOOD_IDS: readonly GoodId[]`; `GOODS: Record<GoodId, { label: string; startStock: number; importShare: number; distanceScale: number; mainExports: readonly ResourceId[] }>`; `STRAIT_NAMES: Record<StraitId, string>`; aşağıdaki katsayılar
  - `routes.ts`: `interface Route { land: boolean; via: string | null; cost: number; straits: readonly StraitId[] }`; `routeBetween(state: GameState, buyer: string, seller: string): Route | null`; `basinsOf(state: GameState, id: string): readonly BasinId[]`

Mal değerleri (`importShare`: bağımlılık 1 iken yıllık ithalatın GSYİH'ye oranı):

| | label | startStock | importShare | distanceScale | mainExports |
|---|---|---|---|---|---|
| energy | Enerji | 45 | 0,06 | 3 | oil, gas |
| food | Gıda | 45 | 0,03 | 3 | agriculture |
| industry | Sanayi ürünü | 30 | 0,08 | 7 | industry |
| chips | Çip | 30 | 0,015 | 20 | tech |

Katsayılar (`goods.ts`): `SUBSTITUTE_MIN 0.25`, `SUBSTITUTE_MAX 0.8`, `ADAPT_DAYS 180`, `REROUTE_COST 0.005`, `STOCK_REFILL 0.25`, `STOCK_MAX 180`, `STOCK_HOLDING 0.02`, `REFRESH_DAYS 30`, `REFRESH_SHIFT 1/3`, `MAX_SUPPLIERS 16`, `MIN_SHARE 0.005`, `SELLER_LOSS_MAIN 0.04`, `SELLER_LOSS_OTHER 0.01`, `SHOCK_CAP 0.06`, `ALERT_NEED 0.05`, `ALERT_DAYS 90`, `AI_RESTRICTION_DAYS 180`.

Veri başlangıcı:

- **Üretim ağırlıkları** (dünya ihracatındaki kaba ağırlık):
  - energy: RUS 15, SAU 13, USA 11, CAN 8, AUS 8, NOR 6, IRQ 6, ARE 6, QAT 6, KWT 4, IDN 4, IRN 3, KAZ 3, NGA 3, DZA 3, BRA 2, AZE 2, LBY 2, AGO 2, TKM 2, OMN 2, COL 2, MEX 1, VEN 1, MYS 1, GUY 1, TTO 0.5, ECU 0.5, MOZ 0.4, BRN 0.4, PNG 0.4, COG 0.4, EGY 0.3, UZB 0.3, GAB 0.3, BOL 0.3
  - food: USA 15, BRA 15, RUS 8, ARG 7, UKR 7, CAN 7, AUS 6, FRA 5, IND 5, THA 4, VNM 3, NLD 3, DEU 3, IDN 3, CHN 3, ESP 2, TUR 2, MYS 2, NZL 2, POL 2, KAZ 2, ROU 2, ITA 2, MEX 2, ZAF 1, PRY 1, URY 1, PAK 1, HUN 1, BGR 1, DNK 1, CHL 1, PER 1, MAR 0.5, SRB 0.5, CIV 0.5
  - industry: CHN 30, USA 11, DEU 10, JPN 7, KOR 6, ITA 5, FRA 4, MEX 4, NLD 3, GBR 3, VNM 3, IND 3, POL 3, ESP 2.5, CZE 2, TUR 2, BEL 2, CHE 2, THA 2, CAN 2, SWE 1.5, AUT 1.5, MYS 1.5, BRA 1.5, HUN 1, SVK 1, ROU 1, IDN 1, SGP 1, RUS 1, ZAF 0.6
  - chips: KOR 18, CHN 12, USA 11, JPN 9, MYS 4, SGP 4, NLD 4, DEU 3, IRL 1.5, ISR 1.5, PHL 1 (Tayvan veride yok)
- **Öz yeterlilik** (yazılmayanlar kuralla: enerji satıcısı ≥0.3 ağırlıkta 1, değilse 0.35; gıda satıcısı ≥1 ağırlıkta 1, tarım ihracatçısı 0.85, değilse 0.6; sanayi satıcısı 0.65, değilse 0.35; çip satıcısı 0.3, değilse 0.03):
  - energy: CHN .8, IND .62, GBR .6, TUR .28, DEU .32, JPN .13, KOR .17, FRA .52, ITA .23, ESP .3, UKR .65, POL .57, EGY .9, PAK .6, VNM .6, THA .45, ZAF .95, ARG .9, NLD .35, SWE .7, BGD .75, SRB .65, CZE .6, ROU .7
  - food: JPN .4, KOR .45, SAU .25, ARE .1, QAT .1, KWT .1, EGY .55, DZA .4, GBR .6, CHN .85, IND 1, TUR .92, NGA .8, IRQ .5, YEM .2, ISR .4
  - industry: CHN .95, USA .75, DEU .8, JPN .85, KOR .85, TUR .72, IND .8, RUS .6, ITA .8, BRA .75, IRN .7
  - chips: KOR .7, USA .4, CHN .35, JPN .5
- **Bilinen hatlar** `KNOWN_FLOWS: Record<string, number>` (enerji ağırlığına çarpan, anahtar `satıcı>alıcı`): AZE>TUR 3.5, RUS>TUR 2.5, KAZ>TUR 2, IRN>TUR 1.5, AZE>ITA 4, DZA>ITA 4, KAZ>ITA 2, RUS>ITA 0.4, DZA>ESP 4, NGA>ESP 2, RUS>ESP 0.4, NOR>DEU 3, KAZ>DEU 2, RUS>DEU 0.3, NOR>GBR 4, RUS>GBR 0.2, DZA>FRA 3, NOR>FRA 2, RUS>FRA 0.4, NOR>POL 3, RUS>POL 0.2, NOR>NLD 2, RUS>NLD 0.3, SAU>CHN 3, IRQ>CHN 3, ARE>CHN 2, RUS>CHN 1.2, CAN>CHN 0.5, NOR>CHN 0.2, SAU>JPN 5, ARE>JPN 5, QAT>JPN 3, KWT>JPN 3, CAN>JPN 0.4, RUS>JPN 0.25, SAU>KOR 4, ARE>KOR 3, QAT>KOR 3, KWT>KOR 3, CAN>KOR 0.4, RUS>KOR 0.3, IRQ>IND 2, ARE>IND 1.5. (Prototipte bu değerlerle aşağıdaki gerçekçilik testlerinin hepsi geçti.)
- **Havzalar ve deniz yolları** (satır: iki havza, geçit, uzaklık): BLK–MED bosphorus 1 · MED–ATL gibraltar 2 · MED–RED suez 1 · RED–IND mandeb 2 · GLF–IND hormuz 1 · IND–PAC malacca 3 · IND–PAC geçitsiz 6 · ATL–PAC panama 8.5 · ATL–IND geçitsiz 9 · ATL–PAC geçitsiz 14. Havza üyelikleri gerçek kıyılardır. İki kıyılılar iki havzadadır (ör. TUR: BLK, MED; EGY: MED, RED; SAU: RED, GLF; ARE ve IRN: GLF, IND; RUS: BLK, ATL, PAC; MDA: Tuna limanıyla BLK). Listede adı olmayan küçük ada ülkeleri: MHL, FSM, NRU, PLW → PAC; ATG, DMA, GRD, KNA, LCA, VCT → ATL; MCO, PSE → MED.

- [ ] **Step 1: Başarısız testleri yaz** (gerçek ülke verisi ve komşuluklarla, `perf.test.ts`'deki kurulumun aynısı)
  - Türkiye–Irak: `land: true`, `via: null`, `straits: []`.
  - Türkiye–Rusya: `land: true`, `via: 'AZE'` (AZE ve GEO içinden ilk). Türkiye AZE ile savaşırken `via: 'GEO'`; ikisiyle birden savaşırken `land: false`, `via: null`, `straits: []` (Karadeniz).
  - Japonya–Katar: `straits` tam olarak `hormuz` ve `malacca`.
  - Romanya–Brezilya: `straits` içinde `bosphorus` ve `gibraltar`.
  - Almanya–Suudi Arabistan: `straits` içinde `suez`, `panama` yok.
  - Denize kıyısız Çad'ın ABD'ye yolu vardır ve `via` bir komşusudur. Komşuları da kıyısız olan Lihtenştayn'ın ABD'ye yolu vardır.
  - Gerçek verideki her kıyı ülkesinin en az bir havzası vardır.
  - Gerçek verideki her ülke, enerji satıcılarının en az birine ulaşır (`routeBetween` ≠ null).
  - Türkiye'nin kendisine yolu `null`.
  - Üretim ve öz yeterlilik tablolarındaki her kimlik gerçek veride vardır; öz yeterlilikler 0–1 içindedir.
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/sim/trade/routes.test.ts` · Expected: FAIL (modül yok).
- [ ] **Step 3: Veri, mal tanımları ve `routeBetween`'i yaz.**
  - Sıra: doğrudan komşu (cost −1,5) → savaşta olmayan tek transitli kara yolu (cost 0, birden çoksa kimlik sırasıyla ilk) → havzalar arası en kısa deniz yolu (cost = uzaklık + 1). Transit, taraflardan biriyle savaştaysa kullanılamaz.
  - Kıyısız ülke, savaşta olmadığı komşularının havzalarını kullanır; en kısa yolu veren komşu `via` olur. Hiçbir komşunun havzası yoksa komşuların komşularına bakılır.
  - `basinsOf`, ülkenin ve `state.annexed`'de ona bağlı bölgelerin havzalarının birleşimidir.
  - Savaşsız sonuç, `state.neighbors` nesnesine bağlı `WeakMap` içinde ülke çifti başına ilk istekte hesaplanıp saklanır.
- [ ] **Step 4: Testler geçer.** Run: aynı komut · Expected: PASS.
- [ ] **Step 5: Commit:** "Ticaret: mallar, üretim tabloları ve yollar".

### Task 2: Tedarik ağı

**Files:**
- Create: `src/sim/trade/network.ts`
- Modify: `src/sim/types.ts`, `src/sim/game.ts` (`createGame` ağı kurar), `src/sim/military/combat.ts` (`annex`)
- Test: `tests/sim/trade/network.test.ts`

**Interfaces:**
- Consumes: `routeBetween`, `GOODS`, tablolar.
- Produces:
  - `types.ts`:
    - `interface GoodSupply { self: number; shares: Record<string, number>; stock: number; target: number; blocked: string[]; cut: number; adapt: number }`
    - `interface SellerLoss { lost: number; adapt: number }`
    - `interface ExportRestriction { by: string; target: string; good: GoodId; since: number; until: number | null }`
    - `interface TradeState { supply: Record<string, Record<GoodId, GoodSupply>>; exports: Record<GoodId, Record<string, number>>; losses: Record<string, Partial<Record<GoodId, SellerLoss>>>; restrictions: Record<string, ExportRestriction>; alerts: Record<string, { day: number; shown: number }> }`
    - `GameState.trade?: TradeState`
  - `network.ts`:
    - `buildTrade(state: GameState): TradeState`
    - `targetShares(state: GameState, buyer: string, good: GoodId, exclude?: readonly string[]): Record<string, number>`
    - `refreshShares(state: GameState, buyer: string, good: GoodId, g: GoodSupply): GoodSupply`
    - `exportTotals(state: GameState): TradeState['exports']`
    - `dependency(state: GameState, id: string, good: GoodId): number` (1 − öz yeterlilik; ağ yoksa 0)
    - `importValue(state: GameState, id: string, good: GoodId): number` (yıllık dolar: `importShare × dependency × gdp`)
    - `productionOf(state: GameState, id: string, good: GoodId): number` (kendi + ilhak ettiği bölgelerin ağırlığı)
    - `mergeTrade(before: GameState, trade: TradeState, conqueror: string, victim: string): TradeState`

Kurallar:
- Hedef pay ağırlığı = üretim × bilinen hat × `exp(−cost / distanceScale)` × `max(0.05, 1 + ilişki/100)` × anlaşma (trade veya customsUnion ×1,5; enerjide energyPact ×2, ikisi çarpılır). `exclude` ve yolu olmayanlar dışarıda kalır. En büyük 16 pay tutulur, %0,5'ten küçükler atılır, 4 haneye yuvarlanıp toplamı 1'e tamamlanır.
- `refreshShares`: `blocked` boşsa hedefe doğru farkın 1/3'ü kadar kayar. `blocked` doluyken `adapt < 1` ise kesik satıcının payı sabit kalır, açık satıcılar kalan bölümü kendi hedef oranlarına göre paylaşır. `adapt ≥ 1` ise kesik satıcının hedefi 0 olur ve payı aynı 1/3 hızla kayar. Açık satıcı yoksa paylar değişmez.
- `exports[mal][satıcı]` = alıcıların `importValue × pay` toplamı.
- İlhak: kurbanın alıcılardaki payı ilhak edene eklenir; ilhak edenin kendi listesinden kurban ve kendisi çıkar, kalan 1'e tamamlanır. Yeni öz yeterlilik = `min(1, (self_f·Y_f + self_k·Y_k + ihracat_k) / (Y_f + Y_k))`; `Y = importShare × gdp`, `ihracat_k = exports[mal][kurban]`. Stok: `stock_f + stock_k × ithalat_k / ithalat_f`, en çok 180. Kurbanı gösteren `losses`, `restrictions`, `alerts` ve `exports` kayıtları silinir.

- [ ] **Step 1: Başarısız testleri yaz**
  - Gerçek veride her ülke ve malda paylar 0–1 içinde, toplam 1 (±0,001) ya da boş; en çok 16 tedarikçi; kendisi yok; stoklar 45/45/30/30.
  - Türkiye'nin en büyük enerji tedarikçisi RUS'tur; IRQ ve AZE ilk beştedir; `dependency(TUR, energy)` 0,72.
  - 12 ekonominin her birinde ilk beş enerji tedarikçisinden en az ikisi listededir (kaba 2023–24 sıralamaları, resmî istatistik değildir): CHN: RUS SAU IRQ AUS MYS IDN QAT TKM · JPN: SAU ARE AUS QAT KWT USA IDN · DEU: NOR USA NLD KAZ GBR · IND: RUS IRQ SAU ARE IDN USA AUS QAT · GBR: NOR USA QAT NLD · FRA: USA NOR DZA KAZ NGA SAU QAT · ITA: DZA AZE LBY KAZ IRQ SAU USA QAT · KOR: SAU USA AUS ARE QAT IRQ KWT · ESP: DZA USA NGA BRA MEX · TUR: RUS IRQ AZE KAZ IRN SAU · NLD: USA NOR SAU KAZ NGA GBR IRQ · POL: NOR SAU USA KAZ.
  - Japonya'nın Körfez payı (SAU+ARE+QAT+KWT+IRQ+OMN) en az 0,45.
  - Azerbaycan'la enerji paktı, hedef paydaki AZE'yi büyütür; aynı ilişkide ticaret anlaşması da büyütür.
  - Yenilemede hiçbir pay, hedefle arasındaki farkın üçte birinden (±0,002) fazla değişmez.
  - `blocked: ['IRQ'], adapt: 0.5` iken yenileme IRQ payını değiştirmez; `adapt: 1` iken üçte bir azaltır.
  - **Review Focus 2:** Türkiye Irak'ı ilhak edince: TUR enerji bağımlılığı düşer; IRQ hiçbir `shares`, `exports`, `losses`, `restrictions` anahtarında yoktur; Almanya'daki IRQ payı TUR'a geçer; TUR kendi listesinde yoktur; aynısı kesinti sürerken (`blocked: ['IRQ']`) de doğrudur ve `blocked` boşalır. Üçüncü bir ülke ilhak ederse Türkiye'nin IRQ payı o ülkeye geçer.
  - Yapay kimlikli (`K000`…) dünyada bütün `shares` boştur.
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/sim/trade/network.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.** `createGame` sonunda `trade: buildTrade(state)`; `annex`, `next` kurulurken `mergeTrade(state, …)`. Gerçekçilik testleri tutmazsa yalnızca `KNOWN_FLOWS` ve ağırlıklar ayarlanır.
- [ ] **Step 4: Testler geçer.** Run: `npx vitest run tests/sim/trade tests/sim/military tests/sim/game.test.ts` · Expected: PASS.
- [ ] **Step 5: Commit:** "Ticaret: tedarik ağı, yenileme ve ilhak".

### Task 3: Kesinti, telafi, stok ve satıcı kaybı

**Files:**
- Create: `src/sim/trade/flow.ts`
- Modify: `src/sim/game.ts` (`tick`)
- Test: `tests/sim/trade/flow.test.ts`

**Interfaces:**
- Consumes: `refreshShares`, `exportTotals`, `importValue`, `dependency`, `routeBetween`.
- Produces:
  - `type CutCause = 'war' | 'sanction' | 'restriction' | 'route'`; `CUT_CAUSE_NAMES: Record<CutCause, string>` (savaş, yaptırım, ihracat kısıtlaması, yol kapalı)
  - `cutCause(state: GameState, seller: string, buyer: string, good: GoodId): CutCause | null` (öncelik yukarıdaki sırayla)
  - `substitution(g: Pick<GoodSupply, 'cut' | 'adapt'>): number`
  - `needCut(state: GameState, id: string, good: GoodId): number` (bağımlılık × cut)
  - `shortage(state: GameState, id: string, good: GoodId): number` (stok > 0 ise 0; değilse bağımlılık × cut × (1 − telafi))
  - `stepTrade(state: GameState): GameState`
  - `setStockTarget(state: GameState, id: string, good: GoodId, days: number): GameState` (0–180'e kırpar, tam sayıya yuvarlar)
- `tick`: günü ilerletip `const traded = stepTrade({ ...state, day })` ile başlar; büyüme döngüsü ve adım zinciri `traded` üzerinden yürür.

Günlük kurallar:
- `cut` = kesik satıcıların pay toplamı. `cut > 0` iken `adapt` günde 1/180 artar (en çok 1). Kesinti büyürse `adapt = adapt × eskiCut / yeniCut`. `cut = 0` olunca `adapt = 0`.
- Telafi = 0,25 + 0,55 × adapt; `cut ≥ 0.999` ise 0.
- Stok: kesintide `cut × (1 − telafi)` gün azalır. Kesinti yokken `startStock`'a kadar günde 0,25 gün bedelsiz dolar. `startStock` üstündeki hedefe günde 1 gün dolar; bedeli `importValue / 365`. Üstte kalan stok için günlük `0.02 × fazlaGün × importValue / 365 / 365` ödenir. Hazine yetmezse doldurma ve ödeme o gün yapılmaz. Hedef düşünce fazla stok satılmaz.
- Satıcı: `lost` = kesik alıcıların akışı / `exports` toplamı (en çok 1); `adapt` aynı kuralla yürür. `exports` günü 30'a bölünen günlerde yeniden hesaplanır.
- Aylık yenileme: `(day + ülkeSırası + 15) % 30 === 0` (yapay zekâ günlerinden kaydırılmış).
- Yalnız etkilenen ülkeler işlenir: savaşan, yaptırımlı veya kısıtlı çiftlerin tarafları, savaşanların komşuları, `cut > 0` veya stoku eksik ya da hedefi başlangıçtan yüksek olanlar. Değişmeyen ülkenin `supply` nesnesi aynı referansla kalır.

- [ ] **Step 1: Başarısız testleri yaz** (gerçek kimlikli küçük dünya; TUR'un enerji girdisi elle `{ shares: { IRQ: 0.5, RUS: 0.5 }, self: 0.28 }`)
  - Irak'a yaptırım: ilk `stepTrade` sonrası `cut` 0,5; `needCut` 0,36; stok 44,625; `blocked` `['IRQ']`; `cutCause` `'sanction'`. Yaptırımı kim koyarsa koysun iki yön de kesilir.
  - Savaş ve kısıtlama da keser; kısıtlama yalnız o malı ve o yönü keser.
  - 180 günde telafi 0,8'e ulaşır. `adapt` 0,6 ve `cut` 0,2 iken kesinti 0,4'e çıkınca `adapt` 0,3 olur.
  - Stok 0 iken `shortage` = 0,72 × 0,5 × (1 − telafi); stok varken 0. Yaptırım kalkınca aynı adımda 0 olur ve stok günde 0,25 dolar.
  - **Review Focus 3:** iki tedarikçi de kesikken telafi 0; 45 adım sonra stok 0 ve `shortage` 0,72; bütün değerler sonlu ve 0–1 içinde. Tedarikçisi olmayan malda `needCut` ve `shortage` 0.
  - Satıcı: Irak'ın enerji ihracatının %40'ı Türkiye'yeyse yaptırım sonrası `losses.IRQ.energy.lost` 0,4.
  - Stok hedefi 90: bir günde stok 46, hazine `importValue/365` azalır. Hedef 200 → 180, −5 → 0.
  - **Review Focus 4:** hazine 0 iken hedef 90: stok 45'te kalır, hazine 0, borç değişmez.
  - Barışta 60 gün: `trade.supply.TUR` stokları başlangıçta, `cut` 0.
  - Aynı durumdan iki kez 100 gün ilerletmek birebir aynı sonucu verir.
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/sim/trade/flow.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula ve `tick`'e bağla.**
- [ ] **Step 4: Testler geçer.** Run: `npx vitest run tests/sim/trade tests/sim/game.test.ts tests/sim/logic.test.ts` · Expected: PASS.
- [ ] **Step 5: Commit:** "Ticaret: kesinti, telafi, stok ve satıcı kaybı".

### Task 4: Etkiler ve yaptırımın yeni bedeli

**Files:**
- Create: `src/sim/trade/effects.ts`
- Modify: `src/sim/game.ts`, `src/sim/economy.ts`, `src/sim/politics.ts`, `src/sim/tech/engine.ts`, `src/sim/military/programs.ts`, `src/sim/military/strategy.ts` (`fuelSupplyFactor`), `src/sim/trade/flow.ts` (sipariş gecikmesi), `src/sim/diplomacy/effects.ts`
- Test: `tests/sim/trade/effects.test.ts`; değişen: `tests/sim/diplomacy/effects.test.ts`

**Interfaces:**
- Consumes: `shortage`, `needCut`, `cutCause`, `substitution`.
- Produces:
  - `tradeGrowth(state: GameState, id: string, sanctionLoss?: number): Reason[]`
  - `tradeStability(state: GameState, id: string): Reason[]` (günlük `0.02 × −60 × e_gıda`)
  - `foodSupportDrag(state: GameState, id: string): number` (`−40 × e_gıda`)
  - `importUnemployment(state: GameState, id: string): number` (`10 × e_sanayi`)
  - `chipSpeed(state: GameState, id: string): number` (`1 − 0.6 × e_çip`)
  - `diplomacy/effects.ts`: `SANCTION_LOSS_LABEL = 'Maruz kalınan yaptırımlar'`
  - `stepEconomy` son parametresi `fiscalMods`'a `importUnemployment?: number` eklenir; oyuncu dökümünde etiketi "Sanayi girdisi eksiği".

Büyüme nedenleri: her mal için `−REROUTE_COST × needCut`, enerjide ek `−0.10 × e`, sanayide ek `−0.04 × e`; etiketi `<Mal> kesintisi: <en büyük kesik satıcı>, <neden>`. Satıcı kaybı: `−(ana ihracatsa 0.04, değilse 0.01) × lost × (1 − telafi)`, etiketi `<Mal> ihracat kaybı`. `sanctionLoss` ile toplam −0,06'yı aşarsa ticaret nedenleri aynı oranda küçültülür. Oyuncu dışındaki ülkelerde etiket yalnız mal adıdır (hız için).

Çip eksikliğinde: Ar-Ge puanı ve 3–4. nesil programların günlük ilerlemesi ile günlük maliyeti `chipSpeed` ile çarpılır; 3–4. nesil yerli siparişlerin `arrives` günü `1 − chipSpeed` kadar ötelenir. Piyade ve 1–2. nesil etkilenmez.

- [ ] **Step 1: Başarısız testleri yaz**
  - TUR'da enerji `cut 0.5`, stok 40: tek neden −0,0018 (`0.005 × 0.36`), etiketi "Enerji kesintisi: Irak, yaptırım".
  - Stok 0, `adapt` 0: toplam −0,0288 (`0.10 × 0.27 + 0.0018`).
  - Gıda, sanayi ve çip için istikrar, destek, işsizlik ve hız değerleri yukarıdaki formüllerle birebir.
  - `fuelSupplyFactor` enerji eksikliği 0,27 iken 0,135 düşer (alt sınır 0,45 korunur).
  - Satıcı: `lost 0.4, adapt 0` ve ana ihracat petrol iken −0,012; ana ihracat değilken −0,003.
  - Sınır: `sanctionLoss −0.0225` ve ham ticaret kaybı −0,08 iken nedenlerin toplamı −0,0375.
  - Çip eksikliği 0,5 iken 3. nesil siparişin teslimi 10 günde 3 gün kayar; 1. nesil ve piyade kaymaz.
  - Oyuncunun `lastChanges` dökümünde GSYİH nedenleri arasında kesinti etiketi görünür; oyuncu ve yapay zekâ yolu aynı ülke için aynı GSYİH'yi verir.
  - Mevcut `effects.test.ts` beklentileri tasarımla değişir: yaptırım kaybı tavanı −0,03 → −0,015 (`SANCTION_IMPACT 0.1`, `MAX_SANCTION_LOSS 0.015`); "Uygulanan yaptırımlar" nedeni artık yoktur (`diplomaticGrowth(g, 'A', …)` `[]` döner). Enerji ihracatçısının 1,5 kat çarpanı kalır.
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/sim/trade/effects.test.ts tests/sim/diplomacy/effects.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Bütün hızlı testler geçer.** Run: `npx vitest run --exclude tests/sim/perf.test.ts` · Expected: PASS.
- [ ] **Step 5: Commit:** "Ticaret: kesintinin ekonomi, destek, Ar-Ge ve cephe etkileri; yaptırım bedeli akışa bağlandı".

### Task 5: İhracat kısıtlaması, enerji şantajının yerine geçmesi ve kayıtlar

**Files:**
- Create: `src/sim/trade/restrictions.ts`
- Modify: `src/sim/diplomacy/geopolitics.ts` (şantaj, `energyLeverageFor`, `energyDependencySummary` kalkar; `DiplomaticActionKind`'a `'exportRestriction'`, sermaye 10), `src/sim/types.ts` (`energyLeverage` kalkar), `src/sim/game.ts`, `src/sim/military/combat.ts`, `src/game/storage.ts`, `src/sim/trade/network.ts` (`restoreTrade`), `src/sim/trade/flow.ts` (süresi dolanlar), `src/ui/diplomacyPanel.ts` (eski özetin kullanımı kalkar)
- Test: `tests/sim/trade/restrictions.test.ts`, `tests/game/storage.test.ts`; değişen: `tests/sim/diplomacy/geopolitics.test.ts`

**Interfaces:**
- Produces:
  - `restrictionKey(by: string, target: string, good: GoodId): string` → `` `${by}>${target}:${good}` ``
  - `restrictionBlock(state: GameState, by: string, target: string, good: GoodId): string | null` (neden konamaz; null = konabilir)
  - `restrictExport(state: GameState, by: string, target: string, good: GoodId, until?: number | null): GameState`
  - `liftRestriction(state: GameState, by: string, target: string, good: GoodId): GameState`
  - `restoreTrade(raw: unknown, legacyLeverage: unknown, state: GameState): TradeState`

Kurallar: ilişki −15; oyuncu 10 diplomatik sermaye öder (zorluk çarpanı uygulanır); enerjide aradaki `energyPact` silinir. Kaldırmak ilişkiyi +5 düzeltir, sermaye istemez. Engeller: hedef bu malı senden almıyor · zaten kısıtlı · yaptırım veya savaş zaten kesiyor · sermaye yetersiz. Her iki yönde oyuncuyu ilgilendiren günlük kaydı yazılır.

- [ ] **Step 1: Başarısız testleri yaz**
  - Kısıtlama yalnız hedefin o maldaki payını keser; ilişki −15, sermaye düşer, enerji paktı kalkar, ticaret anlaşması kalır.
  - Dört engelin her biri kendi metnini döndürür ve durum değişmez.
  - `until` günü gelince kısıtlama kalkar ve akış döner.
  - **Review Focus 1:** `trade`'siz, `energyLeverage: { 'RUS>TUR': { supplier: 'RUS', target: 'TUR', untilDay: 400, severity: 0.014 } }` taşıyan kayıt yüklenir: ağ kurulur, `restrictions['RUS>TUR:energy'].until` 400, durumda `energyLeverage` alanı kalmaz. `trade: 'bozuk'`, eksik ülke ya da `NaN` stok içeren kayıtta ağ yeniden kurulur. Kaydet–yükle turu `trade`'i birebir korur.
  - `geopolitics.test.ts`'deki şantaj beklentisi kaldırılır: enerji paktı varken ilişki 5'in altına düşünce ek şok üretilmez (yerine Task 6'daki kural geçer).
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/sim/trade/restrictions.test.ts tests/game/storage.test.ts tests/sim/diplomacy/geopolitics.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.** `grep -rn "energyLeverage\|energyDependencySummary" src` yalnızca `storage.ts`'deki eski alan okumasını bulmalı.
- [ ] **Step 4: Testler geçer.** Run: aynı komut ve `npx tsc --noEmit` · Expected: PASS, 0 hata.
- [ ] **Step 5: Commit:** "Ticaret: ihracat kısıtlaması enerji şantajının yerini aldı; eski kayıtlar dönüştürülür".

### Task 6: Yapay zekâ payı

**Files:**
- Modify: `src/sim/ai.ts`, `src/sim/trade/restrictions.ts`
- Test: `tests/sim/trade/ai.test.ts`

**Interfaces:**
- Produces:
  - `relianceOn(state: GameState, buyer: string, seller: string): number` (dört malda bağımlılık × payın en büyüğü)
  - `restrictionBalance(state: GameState, by: string, target: string, good: GoodId): { own: number; theirs: number }` (yıllık büyüme eşdeğeri: `own` = ihracattaki pay × satıcı kaybı katsayısı; `theirs` = bağımlılık × pay × enerji 0,10 / gıda 0,06 / sanayi 0,04 / çip 0,03)

Kurallar: `relianceOn > 0.3` ise yaptırım ve savaş için düşmanlık eşiği 15 puan sertleşir (−50 → −65; `warHate − 15`; denizaşırı −75 → −90). Yaptırım kararından sonra, tur başına en çok bir kısıtlama: ilişki < −40, hedefin o maldaki bağımlılığı × payı > 0,15, `own < theirs / 2`, aralarında yaptırım ve savaş yok. Süre 180 gün; `restrict:${by}>${target}` bekleme anahtarıyla başlangıçtan 365 gün sonra yinelenebilir. Oyuncuya `PLAYER_GRACE_DAYS` (365 gün, savaştaki korumayla aynı) dolmadan uygulanmaz.

- [ ] **Step 1: Başarısız testleri yaz**
  - İlişki −55: bağımsız ülke yaptırım koyar; enerjisinin %35'ini hedeften alan ülke koymaz, −70'te koyar.
  - Aynı düzenle kara savaşı: `warHate −70` ülke, %35 bağımlı olduğu komşuya −75'te saldırmaz, −90'da saldırır.
  - İlişki −45 ve koşullar sağlanınca Rusya, enerjide bağımlı küçük komşusuna 180 günlük enerji kısıtlaması koyar; `own ≥ theirs/2` ise koymaz; 365 gün dolmadan yinelemez.
  - Oyuncuya 365. günden önce kısıtlama konmaz.
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/sim/trade/ai.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Testler geçer.** Run: `npx vitest run tests/sim/trade tests/sim/ai.test.ts tests/sim/personality.test.ts` · Expected: PASS.
- [ ] **Step 5: Commit:** "Yapay zekâ: tedarikçisine karşı temkinli, bağımlı rakibine ihracatı kısıtlar".

### Task 7: Seçiciler, yaptırım önizlemesi ve Ticaret penceresi

**Files:**
- Create: `src/sim/trade/view.ts`, `src/ui/tradeModal.ts`
- Modify: `src/ui/hud.ts` ("Ticaret" düğmesi, `onTrade`), `src/main.ts` (`openTrade`, kısayol B), `src/ui/settingsModal.ts` (kısayol listesi), `src/ui/diplomacyPanel.ts` (önizleme), `src/style.css`
- Test: `tests/sim/trade/view.test.ts`, `tests/ui/trade.test.ts`

**Interfaces:**
- Consumes: `setStockTarget` (`onStockTarget`), `restrictExport` / `liftRestriction` / `restrictionBlock` (`onRestrict`), `cutCause`, `needCut`, `shortage`, `routeBetween`.
- Produces:
  - `interface GoodNeed { good: GoodId; label: string; need: number }`
  - `interface SupplierRow { id: string; name: string; need: number; route: string; status: 'open' | 'risk' | 'cut'; note: string }`
  - `interface SupplyRow extends GoodNeed { stock: number; target: number; daysLeft: number | null; cutNeed: number; shortage: number; suppliers: SupplierRow[]; other: number; fillCost: number }` (`need` = bağımlılık; tedarikçi `need` değerleri ihtiyacın payıdır, toplamları `need`'e eşittir; en çok 6 satır, kalanı `other`)
  - `supplyRows(state: GameState, id: string): SupplyRow[]` (dört mal, sabit sırada)
  - `interface DependentRow { id: string; name: string; good: GoodId; label: string; need: number; exportShare: number; restricted: boolean; cause: CutCause | null; block: string | null }`
  - `dependentRows(state: GameState, id: string, max?: number): DependentRow[]` (ihtiyacı ≥ %1; `need`'e göre azalan; varsayılan 20)
  - `sanctionImpact(state: GameState, by: string, target: string): { theirs: GoodNeed[]; ours: GoodNeed[] }` (henüz kesik olmayan paylar; yuvarlanmamış)
  - `mutualDependency(state: GameState, a: string, b: string): { aOnB: GoodNeed | null; bOnA: GoodNeed | null }`
  - `createTradeModal(state: GameState, h: { onStockTarget(good: GoodId, days: number): void; onRestrict(target: string, good: GoodId, on: boolean): void; onSelectCountry(id: string): void; onClose(): void }): { el: HTMLElement; update(state: GameState): void }`

Görünüm: `goalsModal` kalıbı. İki sekme: "Tedarik" ve "Bana bağımlı olanlar". Tedarikte mal başına kart: `ENERJİ · dışa bağımlılık %72 · stok 45 gün`, tedarikçi satırları (`Irak · %18 · kara · ● açık`), altında stok hedefi kaydırıcısı (0–180, adım 5) ve bedeli. Yol metni: `kara`, `kara (Gürcistan)`, `deniz` ya da geçit adları. Durum: kesikse nedeni; ilişki −25'in altındaysa "▲ ilişki gergin"; değilse "● açık". Bağımlılar sekmesinde satır başına "İhracatı kısıtla" / "Kısıtlamayı kaldır"; engel varsa düğme kapalı ve nedeni yanında. Altta "Paylar oyun içi tahmindir". Durum yalnız renkle değil simge ve metinle de verilir. Mobilde tam ekran.

Yaptırım düğmesinin altında: `Onlara: enerji %22 açık · Sana: gıda %8 açık`; %0,5'in altı yazılmaz; ikisi de boşsa "Aranızda kayda değer ticaret yok."

- [ ] **Step 1: Başarısız testleri yaz**
  - **Önizleme = gerçek:** gerçek veride TUR→RUS ve TUR→IRQ için `sanctionImpact` değerleri, `imposeSanction` + `stepTrade` sonrasındaki `needCut` artışına dört malda ve iki yönde eşittir (±1e-9).
  - `supplyRows`: tedarikçi `need` toplamı + `other` = bağımlılık (±0,001); kesik satıcının `status` ve `note`'u doğru; `daysLeft` kesinti yokken null, `cut 0.5, adapt 0, stock 45` iken 120.
  - `dependentRows` azalan sıralı ve ≤ `max`; `mutualDependency` en yüksek malı verir.
  - Pencere: dört mal kartı, not metni, sekme geçişi; kaydırıcı `onStockTarget('energy', 90)`, düğme `onRestrict('DEU', 'industry', true)` çağırır; engelli düğme çağırmaz. `update` ile odaktaki kaydırıcı ve açık sekme korunur.
  - `trade` alanı olmayan durumda pencere "Ticaret verisi yok." yazar, çökmez.
  - Diplomasi panelinde önizleme satırı ve "kayda değer ticaret yok" durumu.
  - Kısayol listesinde "B · Ticaret"; üst çubukta "Ticaret" düğmesi `onTrade` çağırır.
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/sim/trade/view.test.ts tests/ui/trade.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Testler geçer.** Run: aynı komut + `npx vitest run tests/ui` · Expected: PASS.
- [ ] **Step 5: Commit:** "Ticaret penceresi, stok hedefi, ihracat kısıtlaması ve yaptırım önizlemesi".

### Task 8: Panel özetleri ve kesinti penceresi

**Files:**
- Modify: `src/sim/trade/flow.ts` (uyarılar), `src/game/notifications.ts`, `src/ui/eventNotice.ts`, `src/ui/visualAssets.ts`, `src/ui/economyPanel.ts`, `src/ui/countryPanel.ts`, `src/main.ts`, `src/style.css`
- Test: `tests/game/notifications.test.ts`, `tests/ui/eventPause.test.ts`, `tests/ui/components.test.ts`, `tests/sim/trade/flow.test.ts`

**Interfaces:**
- `EventNotice.kind: EventKind | 'tradeCut' | 'stockOut'`; `sceneForEvent` ikisi için `'economy'` döndürür.
- `trade.alerts` anahtarları: `cut:<mal>:<en büyük yeni kesik satıcı>` ve `stock:<mal>`. `day` son oluş, `shown` son pencere günüdür. Son pencere 90 günden eskiyse ikisi de, değilse yalnız `day` güncellenir.
- `playerEventNotices`: `shown` değeri değişen bütün uyarılar için o güne **tek** `EventNotice` (etki alanında satır satır mallar). `noticesBetween`: `day` değişip `shown` değişmeyenler için bir kart (`trade-…` kimliği).
- `createEconomyPanel` tutamacı `onTrade?(): void`; `update(country, changes, energyPrice?, supply?: SupplyRow[])`.

Uyarı koşulu: yalnız oyuncu; bir malda o gün yeni kesilen ihtiyaç > %5, ya da stok bu gün 0'a indi. Metin örneği: "Rusya ile savaş enerji ihtiyacının %12'sini kesti. Stok yaklaşık 240 gün yeter." Stok bitince: "Enerji stoğu tükendi. Karşılanamayan ihtiyaç %9; yıllık büyüme etkisi −%0,9."

Ekonomi sekmesinde dört malın tek satırlık özeti (tıklanınca pencere). Ülke panelinde "Sen ona enerjide %18, o sana sanayi ürününde %3 bağımlı"; iki taraf da %1'in altındaysa satır yok.

- [ ] **Step 1: Başarısız testleri yaz**
  - %5'in üstünde yeni kesinti günlük kaydı ve uyarı yazar; %4'te yazmaz; başka ülkenin kesintisi yazmaz.
  - **Review Focus 5:** aynı gün üç satıcı ve dört mal kesilince `playerEventNotices` tek pencere döndürür. 60 gün sonra aynı neden: pencere yok, bir kart. 91 gün sonra: yine pencere.
  - Kesinti penceresi açıkken oyun bekler, kapanınca eski hızdan sürer (`eventPause.test.ts` kalıbı).
  - Ekonomi özeti dört malı yazar ve `onTrade` çağırır; ülke paneli satırı görünür, eşik altında görünmez.
- [ ] **Step 2: Başarısız olduğunu gör.** Run: `npx vitest run tests/game/notifications.test.ts tests/ui/eventPause.test.ts tests/ui/components.test.ts tests/sim/trade/flow.test.ts` · Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Bütün hızlı testler geçer.** Run: `npx vitest run --exclude tests/sim/perf.test.ts` · Expected: PASS.
- [ ] **Step 5: Commit:** "Ticaret: kesinti penceresi, ekonomi ve ülke paneli özetleri".

### Task 9: Denge, hız ve tarayıcı kontrolü

**Files:**
- Create: `scripts/trade-balance.ts`
- Modify: ölçüt tutmazsa `src/sim/trade/goods.ts` ve `src/data/trade.ts` katsayıları (başka dosya değişmez)

**Interfaces:**
- `npx tsx scripts/trade-balance.ts <tohum…>`: gerçek veri, oyuncu TUR (pasif), `realistic`, tutumlar açık, 10 yıl. Tohum başına tek JSON satırı: dünya ve Türkiye GSYİH'si, kaydın KB'ı, savaş ve yaptırım sayısı, kısıtlama sayısı, Türkiye'nin stok cezası gördüğü yıl sayısı, dünyada GSYİH ağırlıklı yıllık ticaret kaybı (puan), yıl başına ms.

Taban (`b4551be`, 10 yıl sonu dünya GSYİH'si, trilyon $): 1: 175,7 · 2: 184,8 · 3: 139,1 · 4: 157,0 · 5: 156,2 · 6: 154,1 · 7: 172,5 · 8: 153,0 · 11: 189,2 · 13: 182,6 · 17: 174,7 · 23: 177,5 · 31: 166,1 · 42: 192,4 · 64: 191,7 · 99: 174,9. Ortalama 171,3; kayıt boyu yaklaşık 455 KB.

- [ ] **Step 1: Betiği yaz, 16 tohumu 4 süreçte aynı anda koştur** (süreç başına 4 tohum, toplam yaklaşık 70 sn). Expected:
  - Ortalama dünya GSYİH'si 162,7–179,9 (±%5); ağırlıklı ticaret kaybı yılda en çok 0,3 puan (ikinci, gürültüsüz gösterge).
  - Türkiye stok cezası her tohumda en çok 1 yıl.
  - Kayıt boyu en çok 750 KB (dört yuva tarayıcı sınırının altında kalır).
- [ ] **Step 2: Hız.** Aynı makinede sırayla `b4551be` (scratchpad'de `git worktree`) ve yeni kod, 3 tohum: ortalama yıl en çok %10 yavaş. Aşarsa `cut` hesabı savaş çiftleri, yaptırım ve kısıtlama değişmedikçe saklanır.
- [ ] **Step 3: Ağır testler, ikişer ikişer.** Run: `npx vitest run tests/sim/perf.test.ts -t "tutumlar kapalı"` ile `-t "açık, Standart"` birlikte, sonra `-t "Gerçekçi"` ile `-t "211 ülkeli"` birlikte · Expected: PASS.
- [ ] **Step 4: Tarayıcı (Playwright, 1440×900 ve telefon).** Yeni oyun → B ile Ticaret → stok hedefi 90 → bağımlılar sekmesi → bir kısıtlama → baş tedarikçiye yaptırım → kesinti penceresi açılır, kapanınca oyun eski hızdan sürer → kaydet, sayfayı yenile, yükle. Konsol hatası 0; 360 px genişlikte yatay taşma yok.
- [ ] **Step 5: Kapanış.** Run: `npx vitest run --exclude tests/sim/perf.test.ts`, `npm run build`, `npm run desktop:smoke` · Expected: tümü geçer, `ok:true`.
- [ ] **Step 6: Commit ve dala push:** "Ticaret: denge ölçümü ve ayarlar".

## Plan 13'e not

Prototipte Hürmüz'den geçen enerji, Japonya'nın ihtiyacının %29'u, Güney Kore'nin %26'sı, Hindistan'ın %10'u. Bu düzeyde stok bitmez; kapanmanın yükünü enerji fiyatı ve yönlendirme bedeli taşır. Tasarımdaki "0,5–2 puan" ölçütü geçitler bölümünde bu gözle ölçülecek.

## Bitiş kontrolleri

- Tasarımın bu bölüme düşen ölçütleri Task 2 (tedarikçi gerçekçiliği), Task 7 (önizleme = gerçek) ve Task 9'da (GSYİH, Türkiye cezası, hız) ölçülür. Hürmüz, Süveyş ve Boğazlar senaryoları ile "en çok 3 tam kapatma" plan 13'tedir.
- Ölçüt tutmazsa katsayı ayarlanır ve bütün ölçümler yinelenir. Ölçütün kendisi değiştirilmez.
