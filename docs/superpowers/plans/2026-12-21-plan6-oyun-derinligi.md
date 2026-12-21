# Oyun Derinliği Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ülkelere kimlik (ana ihracat, rejim, halk desteği) vermek; bunu dünya enerji fiyatı, seçimler ve 25 yeni olayla ekonomiye ve siyasete bağlamak.

**Architecture:** Kimlik alanları `Country` üzerinde durur ve `ensureCountryFields` ile doldurulur (eski kayıtlar da). Enerji fiyatı ve zincir olaylar `GameState`'te. Yeni sistemler kendi dosyalarında (`src/sim/energy.ts`, `src/sim/politics.ts`) saf fonksiyonlardır; `tick` (`src/sim/game.ts`) onları çağırır, büyüme/istikrar etkileri mevcut `Reason` listeleriyle `stepEconomy`'ye verilir. Yeni olaylar katalogda etki listeleriyle tanımlanır ve tek bir genel uygulayıcıdan geçer; eski 11 olay eski `switch` yolunda kalır.

**Tech Stack:** TypeScript, Vitest (jsdom yalnız UI testlerinde), saf DOM (`h()`), Playwright (görsel doğrulama).

**Spec:** `docs/superpowers/specs/2026-12-21-oyun-derinligi-design.md`

## Global Constraints

- Simülasyon saf ve tohumlu kalır (aynı tohum → aynı oyun); tüm rastgelelik `state.rng` üzerinden.
- Kayıt sürümü 4; v1–v3 kayıtlar açılır, eksik alanlar varsayılanla dolar.
- Mevcut testler geçer; `tests/sim/perf.test.ts` (10 yıl, savaş sıklığı) bozulmaz.
- Yeni büyüme etkileri ±%2/yıl bandında; hiçbir yeni etki tek başına bir ülkeyi çökertmez.
- Kaynaklar: `oil | gas | agriculture | industry | tech | tourism` — Petrol, Doğalgaz, Tarım, Sanayi, Teknoloji, Turizm.
- Rejimler: `democracy | hybrid | authoritarian` — Demokrasi, Hibrit, Otoriter.
- Enerji fiyatı 0,5–2,5; destek 0–100.
- Tüm arayüz metinleri Türkçe.

## Review Focus

1. **Eski kayıt (v3) açılınca** yeni alanlar dolmalı, oyun ilk tikte çökmemeli; `nextElection` geçmişte kalmışsa ilk tikte bir seçim yapılır ve sonraki tarih ileri atılır (sonsuz seçim döngüsü yok). → Task 1 testi `v3 kaydı yeni alanlarla açılır` + Task 3 testi `geçmişte kalan seçim tarihi bir kez işlenir`.
2. **İlhak edilen ülke** için zincir olayı ya da seçim tetiklenmemeli; karşı ülke ilhak edildiyse ilişki etkisi atlanmalı. → Task 4 testi `ilhak edilen ülkenin zincir olayı düşer`.
3. **Oyuncu seçimi kaybedince** vergi/harcama değişikliği aralık sınırlarının içinde kalmalı ve günlüğe neden yazılmalı. → Task 3 testi `seçimi kaybeden oyuncunun politikaları varsayılana yaklaşır`.
4. **Enerji fiyatı uzun oyunda** sınırlarına yapışıp kalmamalı (şoklar sönümlenir). → Task 2 testi `şok sönümlenir ve fiyat 1'e döner`.
5. **Karar beklerken** zincir olayı oyuncuya seçeneksiz uygulanır, yeni karar penceresi açmaz; karar penceresi sırasında zaman akmadığı için zincir günü kayabilir ama kaybolmaz. → Task 4 testi `zincir olayı karar beklerken bekler, sonra uygulanır`.

---

### Task 1: Ülke kimliği verisi ve kayıt göçü

**Files:**
- Create: `src/data/resources.ts`, `src/data/regimes.ts`, `src/sim/identity.ts`
- Modify: `src/sim/types.ts`, `src/sim/military/units.ts` (`ensureCountryFields`), `src/sim/game.ts` (`createGame`), `src/game/storage.ts`
- Test: `tests/sim/identity.test.ts`, `tests/game/storage.test.ts` (ekle)

**Interfaces:**
- Produces (types.ts): `type ResourceId = 'oil'|'gas'|'agriculture'|'industry'|'tech'|'tourism'`; `RESOURCE_IDS`; `type RegimeId = 'democracy'|'hybrid'|'authoritarian'`; `Country.exports: ResourceId[]`, `Country.regime: RegimeId`, `Country.support: number`, `Country.nextElection: number | null`; `GameState.energyPrice: number`, `GameState.energyShock: number`, `GameState.scheduledEvents: ScheduledEvent[]` (`ScheduledEvent = { kind: EventKind; countryId: string; otherId: string | null; day: number; chance: number }`).
- Produces (identity.ts): `RESOURCE_LABELS: Record<ResourceId,string>`, `REGIME_LABELS: Record<RegimeId,string>`, `exportsFor(id, gdp, population, coastal): ResourceId[]`, `regimeFor(id): RegimeId`, `electionPeriod(regime): number | null` (1460 / 1825 / null), `firstElectionDay(id, regime): number | null` (1..period arası, kimlikten sabit kaydırma), `hasResource(c, r): boolean`, `isEnergyExporter(c): boolean`.

- [ ] **Step 1: Failing tests** (`tests/sim/identity.test.ts`):
  - `tablodaki ülkeler`: `exportsFor('SAU',…)` `oil` içerir; `exportsFor('DEU',…)` `industry` içerir; `regimeFor('NOR')==='democracy'`, `regimeFor('CHN')==='authoritarian'`, `regimeFor('XXX')==='hybrid'`.
  - `kural tabanlı varsayılan`: tabloda olmayan kimlik için nüfus 500 bin kıyı → `['tourism']`; kişi başı 40 bin $ → `['industry','tech']`; 10 bin $ → `['industry','agriculture']`; 2 bin $ → `['agriculture']`.
  - `seçim takvimi`: `electionPeriod('democracy')===1460`, `'hybrid'===1825`, `'authoritarian'===null`; `firstElectionDay('TUR','hybrid')` 1–1825 arasında ve iki çağrıda aynı; otoriterde `null`.
  - `ensureCountryFields kimliği doldurur`: `makeCountry({id:'SAU'})` → `exports` dolu, `support===55`, `regime` tablodan, `nextElection` rejime uygun; verilen alanlar korunur.
  - (`tests/game/storage.test.ts`) `v3 kaydı yeni alanlarla açılır`: kimlik alanları ve `energyPrice/energyShock/scheduledEvents` olmayan bir durum kaydedilip yüklenince `energyPrice===1`, `energyShock===0`, `scheduledEvents` boş dizi, ülkelerde `support===55`; kayıt `version===4`.
- [ ] **Step 2:** `npx vitest run tests/sim/identity.test.ts tests/game/storage.test.ts` → FAIL (modül yok / alanlar yok).
- [ ] **Step 3:** Tablolar: `resources.ts` en az ~90 ülke (ISO3 → 1–3 kaynak; ör. SAU/RUS/IRN/IRQ/ARE/KWT/QAT/NOR/NGA/VEN/DZA/KAZ/AZE petrol ve/veya doğalgaz; DEU/JPN/KOR/CHN/ITA sanayi; USA teknoloji+sanayi+petrol; BRA/ARG/UKR/AUS tarım; TUR sanayi+turizm+tarım; ESP/GRC/THA/EGY/HRV/MDV turizm…), `regimes.ts` (EIU sınıflarına kabaca uyan demokrasi ve otoriter listeleri; geri kalan hibrit). `ensureCountryFields` eksikse doldurur. `createGame` yeni durum alanlarını başlatır (`energyPrice: 1, energyShock: 0, scheduledEvents: []`). `migrateState` aynısını yapar; `SaveRecord.version` 4, `parseRecord` 1–4 kabul eder.
- [ ] **Step 4:** Aynı testler → PASS; `npx vitest run` → tümü PASS; `npx tsc --noEmit` temiz.
- [ ] **Step 5:** Commit `Ülke kimliği: ana ihracat, rejim, destek alanları ve kayıt v4`.

### Task 2: Dünya enerji fiyatı ve kaynak etkileri

**Files:**
- Create: `src/sim/energy.ts`
- Modify: `src/sim/game.ts` (`tick`), `src/sim/diplomacy/effects.ts` (`diplomaticGrowth`), `src/sim/tech/engine.ts` (`dailyResearchPoints`)
- Test: `tests/sim/energy.test.ts`, `tests/sim/diplomacy/effects.test.ts` (ekle)

**Interfaces:**
- Consumes: Task 1 `isEnergyExporter`, `hasResource`, `state.energyPrice/energyShock`.
- Produces: `ENERGY_LIMITS = [0.5, 2.5]`, `energyTarget(state): number`, `stepEnergy(state): GameState`, `resourceGrowth(state, id): Reason[]`.

- [ ] **Step 1: Failing tests** (`tests/sim/energy.test.ts`):
  - `hedef fiyat savaş ve yaptırımla yükselir`: savaş yokken `energyTarget===1`; petrol ihracatçısının taraf olduğu 1 savaş → `1.08`; 6 savaş → `1.4` (en fazla 5); dünya GSYİH payı ≥ %1 olan bir ülkenin petrolcüye yaptırımı → `+0.04`; `energyShock: 0.2` → hedefe eklenir.
  - `fiyat hedefe %2 yaklaşır`: fiyat 1, hedef 1,5 → bir adımda `1.01`; sınır 0,5–2,5.
  - `şok sönümlenir ve fiyat 1'e döner`: `energyShock: 1`, fiyat 2 → 3000 adım sonra `|fiyat − 1| < 0.02`, `|şok| < 0.01`.
  - `ihracatçı yüksek fiyattan kazanır, ithalatçı kaybeder`: fiyat 1,5 → petrolcü `resourceGrowth` içinde `{label:'Enerji fiyatı', amount: 0.02}`; ithalatçı `−0.0075`; fiyat tam 1 → enerji nedeni yok.
  - `turizm`: istikrar 70 barışta `+0.005` ("Turizm"); savaşta `−0.015`; istikrar 50 barışta neden yok.
  - (`effects.test.ts`) `sanayi ülkesi ticaretten 1,5 kat kazanır` ve `enerji ithalatçısına petrolcü yaptırımı 1,5 kat acıtır` (`MAX_` sınırları korunur).
  - (`tests/sim/tech/engine.test.ts`) `teknoloji ihracatçısı Ar-Ge'yi %15 hızlı yapar`: `dailyResearchPoints` oranı 1,15.
- [ ] **Step 2:** Testler → FAIL.
- [ ] **Step 3:** `energy.ts` uygula (spec 1–2 sayıları). Hedefteki "savaş sayısı": `state.wars` içinde taraflardan biri enerji ihracatçısı olan savaşlar. `tick`: her ülke için büyümeye `resourceGrowth` eklenir; ülkeler güncellendikten sonra `stepEnergy`. `diplomaticGrowth`: sanayi ülkesinde ticaret nedeni ×1,5 (üst sınır `MAX_TRADE_GROWTH × 1,5`); hedef enerji ithalatçısı ve yaptırımcılardan biri enerji ihracatçısıysa yaptırım kaybı ×1,5 (üst sınır `MAX_SANCTION_LOSS × 1,5`).
- [ ] **Step 4:** Testler → PASS; `npx vitest run` tümü PASS.
- [ ] **Step 5:** Commit `Dünya enerji fiyatı ve kaynak etkileri`.

### Task 3: Halk desteği ve seçimler

**Files:**
- Create: `src/sim/politics.ts`
- Modify: `src/sim/game.ts` (`tick`), `src/sim/ai.ts`, `src/sim/events/catalog.ts` (darbe uygunluğu)
- Test: `tests/sim/politics.test.ts`, `tests/sim/ai.test.ts` (ekle)

**Interfaces:**
- Consumes: Task 1 alanları ve `electionPeriod`.
- Produces: `supportTarget(state, id): number`, `supportStability(c): Reason[]` (etiket "Halk desteği"), `stepPolitics(state): GameState` (destek adımı + günü gelen seçimler), `ELECTION_WIN = { democracy: 45, hybrid: 35 }`, `DEFAULT_POLICY = { taxRate: 0.25, health: 0.06, education: 0.05, infrastructure: 0.04, militaryKeep: 0.8 }`.

- [ ] **Step 1: Failing tests** (`tests/sim/politics.test.ts`):
  - `destek hedefi`: işsizlik 6, vergi 0,25, istikrar 50, savaş yok → 55; işsizlik 10 → 49; vergi 0,40 → 49; istikrar 70 → 61; savaşın 30. günü → +5; 200. günü → −8; 3 eski savaş → −20 (sınır).
  - `destek hedefe %1 yaklaşır` ve 0–100 sınırı.
  - `istikrar nedeni`: destek 70 → `0.02*0.25*20 = 0.1`; otoriter destek 30 → `2 × 0.02*0.25*(−20) = −0.2`; demokraside destek 30 → `−0.1`.
  - `seçimi kazanan iktidar`: demokrasi, destek 50, `nextElection === day` → istikrar +5, destek +5, `nextElection === day + 1460`.
  - `seçimi kaybeden oyuncunun politikaları varsayılana yaklaşır`: vergi 0,45, ordu 0,08, destek 40 → vergi 0,35, ordu `0.08 + (0.064 − 0.08)/2 = 0.072`, istikrar −8, destek 55; günlüğe "Seçim" içeren kayıt.
  - `hibrit eşiği 35`, `otoriterde seçim yok`.
  - `geçmişte kalan seçim tarihi bir kez işlenir`: `nextElection = day − 500` → bir `stepPolitics` sonrası `nextElection > day`, ikinci adımda seçim yok.
  - `otoriter düşük destekte darbe uygun`: `EVENTS.coup.eligible` istikrar 60 / destek 25 otoriterde true, demokraside false.
  - (`ai.test.ts`) `seçim yaklaşırken düşük destekte vergi indirir`: demokrasi, destek 35, seçime 200 gün, vergi 0,30 → `runAi` sonrası vergi 0,28.
- [ ] **Step 2:** Testler → FAIL.
- [ ] **Step 3:** Uygula. `tick`: istikrar nedenlerine `supportStability`; `stepPolitics` ekonomiden sonra. Seçim sonucu oyuncu veya komşusu için günlüğe yazılır ("Seçim (Türkiye): iktidar kazandı, destek %52" / "…iktidar değişti: politikalar değişiyor"). AI kuralı `runAi`'nin istikrar kurallarından hemen sonra.
- [ ] **Step 4:** Testler → PASS; `npx vitest run` tümü PASS (perf testi dahil).
- [ ] **Step 5:** Commit `Halk desteği ve seçimler`.

### Task 4: Veriyle tanımlanan olaylar ve zincirler

**Files:**
- Create: `src/sim/events/effects.ts`
- Modify: `src/sim/types.ts` (`EventKind`), `src/sim/events/catalog.ts`, `src/sim/events/apply.ts`, `src/sim/events/engine.ts`
- Test: `tests/sim/events/effects.test.ts`, `tests/sim/events/engine.test.ts` (ekle)

**Interfaces:**
- Consumes: Task 1–3 (`hasResource`, `isEnergyExporter`, `regime`, `support`, `nextElection`, `energyPrice`, `energyShock`, `scheduledEvents`).
- Produces:
  - `EventKind` += `opecCut | shaleBoom | pipelineDeal | energyCrisis | drought | goodHarvest | tourismBoom | touristFlight | factoryStrike | techGiant | cyberAttack | investmentWave | scandal | protests | electionPromises | corruptionRing | reformMovement | nationalPride | brainDrain` ve zincirler `opecRetaliation | subsidyBill | strikeWave | scandalGrows | unrestReturns | billsArrive`.
  - `EventEffect` birleşik türü: `{type:'gdp',pct}` | `{type:'stability',amount}` | `{type:'support',amount}` | `{type:'growth',rate,days}` | `{type:'treasury',gdpShare}` (hazineden öde, yetmezse borç) | `{type:'debt',gdpShare}` | `{type:'unemployment',amount}` | `{type:'relation',target:'other'|'oilExporters'|'democracies',amount}` | `{type:'energyShock',amount}` | `{type:'taxCut',points}` | `{type:'chain',kind,delay:number|'afterElection',chance?:number}`.
  - `EventDef` += `effects?: EventEffect[]` (seçeneksiz olaylar), `EventOption.effects?: EventEffect[]`, `chainOnly?: boolean`.
  - `applyEffects(state, kind, countryId, otherId, effects): GameState`; `processScheduled(state): GameState`.

- [ ] **Step 1: Failing tests** (`tests/sim/events/effects.test.ts`):
  - Her etki türü için bir test (`gdp −0.005` → GSYİH ×0,995; `treasury 0.01` hazine yetmezse borç; `relation oilExporters −10` yalnızca diğer petrolcülerle; `energyShock 0.25` → `state.energyShock` +0,25; `taxCut 2` → vergi −0,02, alt sınır 0; `growth` → `activeEvents` kaydı).
  - `chain`: `delay 60` → `scheduledEvents` içinde `day = bugün+60`; `'afterElection'` → `nextElection + 30`; seçim yoksa zincir eklenmez.
  - `uygunluk`: `opecCut` yalnızca petrolcüde; `energyCrisis` ithalatçıda ve fiyat ≥ 1,4'te; `electionPromises` demokraside seçime 60–240 gün kala; `protests` destek < 40; `chainOnly` olaylar rastgele çekilmez (tüm uygunluk taramasında yer almaz).
  - (`engine.test.ts`) `zincir olayı günü gelince uygulanır ve günlüğe yazılır`, `ilhak edilen ülkenin zincir olayı düşer`, `şanslı zincir (%50) tohuma göre bazen gelir bazen gelmez`, `zincir olayı karar beklerken bekler, sonra uygulanır`, `oyuncu yeni bir olayda seçenekleri görür` (`pendingDecision.kind === 'factoryStrike'` gibi; `resolveDecision` etkileri uygular).
- [ ] **Step 2:** Testler → FAIL.
- [ ] **Step 3:** Katalogda 19 yeni + 6 zincir olayı spec tablosundaki değerlerle tanımla (ağırlık 1). `applyEvent`: türün `effects`/seçeneğin `effects`'i varsa `applyEffects`'e yönlendirir, yoksa eski `switch`. `eventOther`: `pipelineDeal` → enerji ithalatçısı komşu (yoksa olay uygun değil), `cyberAttack` → ilişkisi en düşük ülke (yoksa rastgele). `rollEvents`: önce `processScheduled`; `PLAYER_DAILY_CHANCE = 6/365`. Günlük metni: etiket + ülke + etkilerin Türkçe özeti (mevcut `notes` biçimi).
- [ ] **Step 4:** Testler → PASS; `npx vitest run` tümü PASS.
- [ ] **Step 5:** Commit `25 yeni olay: kaynak, rejim ve enerjiye bağlı olaylar ve zincirler`.

### Task 5: Arayüz ve denge kontrolü

**Files:**
- Modify: `src/ui/countryPanel.ts`, `src/ui/hud.ts`, `src/ui/economyPanel.ts`, `src/main.ts` (economy update çağrısına durum), `src/style.css`
- Test: `tests/ui/components.test.ts` (ekle)

**Interfaces:**
- Consumes: Task 1 etiketleri, `state.energyPrice`, `Country.support/regime/nextElection/exports`.

- [ ] **Step 1: Failing tests:**
  - `ülke kartı kimliği gösterir`: SAU kartında "Ana ihracat" ve "Petrol"; rejim etiketi; demokraside "Sonraki seçim" ve bir tarih; otoriterde "Sonraki seçim" yok; "Halk desteği".
  - `HUD destek ve enerji gösterir`: `energyPrice 1.24` → HUD metni "1,24×"; destek değeri görünür.
  - `ekonomi paneli enerji satırı`: "Dünya enerji fiyatı" ve "1,24×".
- [ ] **Step 2:** Testler → FAIL.
- [ ] **Step 3:** Uygula. HUD sırası: oyuncu, GSYİH, Hazine, Borç, İstikrar, Destek, Güç, Enerji; dar ekran kuralları ekran görüntüsüyle ayarlanır (1440'ta hepsi sığmazsa önce Enerji ve Borç gizlenir); telefonda yalnız Hazine + İstikrar (mevcut nth-child kuralları sınıf tabanlı seçicilere çevrilir).
- [ ] **Step 4:** Testler → PASS; tümü PASS; `npm run build` temiz.
- [ ] **Step 5: Denge ve görsel doğrulama:** 10 yıllık tohumlu koşu (1, 7, 42): enerji fiyatı aralığı, seçim sayısı, iktidar değişimi oranı (%20–60 makul), yeni olayların sayısı; hiçbir ülkenin GSYİH'sı yeni etkiler yüzünden yıllık %10'dan fazla erimiyor. 1440×900 ve iPhone 13 ekran görüntüleri.
- [ ] **Step 6:** Commit `Arayüz: ülke kimliği, destek ve enerji göstergeleri`.
