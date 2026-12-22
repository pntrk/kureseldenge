# Plan 16: Arayüz, panel içleri (tasarımın 3. aşaması)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ekonomi, Ar-Ge, Ordu, Ticaret ve Hedefler bir bakışta okunur: durum çubuk, pil, halka ve ışıkla; iş karoyla; bugünkü bütün sayılar ve listeler "Ayrıntı"da.

**Architecture:** Her pencerenin kuralları `src/game/` altında durumu değiştirmeyen fonksiyonlardır; arayüz yalnız çizer. Etki rozetleri ayrı bir tahmin yazmaz: simülasyonun kendi adımını iki ayarla çalıştırıp farkını okur. 2. aşamanın karosu, tıklama koruması ve kazanç–kayıp özeti araştırma, üretim ve geçit komutları için de kullanılır.

**Tech Stack:** TypeScript (strict), Vitest + jsdom, `h()` DOM yardımcısı, düz CSS. Yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-12-22-arayuz-sadelestirme-design.md` ("Ortak dil", "3. aşama", kusur tablosunda 3 yazan, "Kabul ölçütleri", "Kısıtlar"; taslak `2026-12-22-arayuz/taslak-parcalar.jpg`)

**Kapsam:** Beş pencerenin içi ve kalan beş geçit kusuru. Ordu Karargâhı, teknoloji ağacı, program, harekât odası ve barış masası pencereleri bugünkü gibi kalır.

## Bugünkü ölçüm (1. yıl Türkiye kaydı, 1440×900)

| Pencere | İlk görünümde kelime | Yükseklik / görünen | Hedef |
|---|---|---|---|
| Ekonomi | 80 | 934 / 687 | ≤ 45, kaydırmasız |
| Ordu | 59 (kesik) | 986 / 687 | ≤ 45, kaydırmasız |
| Ar-Ge | 64 | 725 / 687 | ≤ 45, kaydırmasız |
| Ticaret | 174 | pencere 738 | ≤ 60, kaydırmasız |
| Hedefler | 74 | pencere 630 | ≤ 45, kaydırmasız |

## Global Constraints

- Arayüz metinleri Türkçe; karo adı ve düğme metni en çok üç kelime (ülke ve model adı sayılmaz), karo notu en çok 24 karakter. Kodda ve commit metninde araç veya model kimliği yok; commit sonuna proje trailer'ı eklenir.
- Simülasyon sonucu, denge ve kayıt biçimi değişmez. `src/sim/` altında yalnız dışa açma (`export`) ve Task 7'de adı geçen iki günlük/ret **metni** değişir. `state.rng` okunmaz.
- Bugün yapılabilen her eylem yapılabilir kalır: vergi, dört harcama; araştırma başlat ve iptal, ağaç; beş kolda model seçerek üretim, program başlat, geliştir ve iptal, grup atama, yeni grup, işgal politikası, duruş, harekât odası, barış masası, karargâh; stok hedefi, ihracat kısıtla ve kaldır, geçidi bir ülkeye ya da herkese kapat, aç, zorla aç, abluka kur ve kaldır.
- Bugün görünen hiçbir bilgi kaybolmaz; ilk görünümde yoksa "Ayrıntı"dadır.
- Karoda en çok üç etki rozeti. Kilitli karo nedenini yazar; basmak durumu değiştirmez.
- Onay isteyenler: herkese kapatma, zorla açma, abluka, araştırma ve program iptali. Özet ekranında ilk düğme "Vazgeç"tir.
- Günlük yenileme düğümleri korur: süren tıklama, sürükleme, odak ve açık görünüm bozulmaz. Kapalı "Ayrıntı" çizilmez ve hesaplanmaz.
- Renk tek başına anlam taşımaz; yalnız simgeli öğenin adı vardır. Telefonda dokunma alanı en az 44 piksel. Panel 380 piksel genişliktedir.
- `backdrop-filter` yok. `prefers-reduced-motion` açıkken geçiş yok.
- `tests/sim/perf.test.ts` sınırları değişmez.

## Review Focus

1. **Sürüklerken gelen gün:** kaydırıcı ya da pil çizgisi tutulurken gün geçerse değer parmağın altından kaçmamalı; bırakınca gerçek değer görünmeli. (Task 2, 6)
2. **Açık görünümün eskimesi:** üretim adımı, araştırma iptali ya da geçit özeti açıkken hazine biter, araştırma tamamlanır, geçit başka biri tarafından açılır ya da savaş biterse eski duruma göre iş yapılmamalı. (Task 3, 5, 7)
3. **Uç ülkeler:** kıyısı, donanması, ticaret verisi, savaşı ya da araştırılacak teknolojisi olmayan; sıfır hazineli; üç ve daha çok savaştaki; dört malda kendine yeten ülke boş kutu, `NaN` ya da anlamsız oran görmemeli. (Task 2–8)
4. **Telefonda kaydırma:** sayfayı kaydırırken parmak pilin ya da kaydırıcının üstünden geçince ayar değişmemeli. (Task 2, 6, 9)
5. **Esc ve odak:** alt görünüm açıkken Esc pencereyi değil alt görünümü kapatmalı, odak açan düğmeye dönmeli. (Task 1, 5, 7)

---

## Dosyalar

| Dosya | Sorumluluk |
|---|---|
| `src/ui/views.ts` (yeni) | Bir panelin alt görünümleri: gösterme, geri, odak |
| `src/ui/outcomeView.ts` (yeni) | Kazanç–kayıp özetinin çizimi (`countryActions.ts`'ten ayrılır) |
| `src/ui/gauges.ts` | `createSteps`, `createBattery`, `createFrontBar` eklenir |
| `src/game/levers.ts` (yeni) | Vergi ve harcamanın bir puanlık etkisi; bütçe halkaları |
| `src/game/research.ts` (yeni) | Yuvalar, öneriler, dal ilerlemesi |
| `src/game/forces.ts` (yeni) | Beş kuvvetin çubukları, cephe satırları, uyarılar |
| `src/game/production.ts` (yeni) | Üç adımlı üretimin karoları |
| `src/game/supply.ts` (yeni) | Pillerin verisi |
| `src/game/straitTiles.ts` (yeni) | Geçit ışıkları, karoları, komutları ve özeti |
| `src/ui/economyPanel.ts`, `techPanel.ts`, `militaryPanel.ts`, `tradeModal.ts`, `straitPane.ts`, `goalsModal.ts` | Yeni ilk görünüm ve "Ayrıntı" |
| `src/ui/militaryDetails.ts`, `src/ui/productionView.ts` (yeni) | Ordu panelinden ayrılan iki görünüm |
| `src/panels.css` (yeni) | Bu aşamanın stilleri; `style.css`'teki karşılıkları silinir |

---

### Task 1: Ortak parçalar

**Files:**
- Create: `src/ui/views.ts`, `src/ui/outcomeView.ts`, `src/panels.css`
- Modify: `src/game/indicators.ts`, `src/ui/icons.ts`, `src/ui/gauges.ts`, `src/game/tiles.ts`, `src/ui/tiles.ts`, `src/ui/countryActions.ts`, `src/main.ts`
- Test: `tests/ui/views.test.ts`, `tests/ui/gauges.test.ts`, `tests/ui/tiles.test.ts`

**Interfaces:**
- Produces:
  - Yeni `ConceptIcon`: `'growth'` "Büyüme", `'jobs'` "İstihdam", `'food'` "Gıda", `'industry'` "Sanayi", `'chips'` "Çip", `'cyber'` "Siber ve uzay". `energy` simgesinin adı "Enerji" olur; mal ve anlaşma aynı simgeyi taşır.
  - `interface Tile<C = TileCommand>` ve `createTileGrid<C = TileCommand>(o: { onPress(tile: Tile<C>): void })`. `ready`, `locked`, `unless` genelleşir ve dışa açılır.
  - `createViews<V extends string>(views: Record<V, HTMLElement>, main: V): { el: HTMLElement; readonly current: V; show(v: V): void; back(): boolean }`. `show` açılırken odaktaki öğeyi hatırlar, yeni görünümün ilk düğmesine geçer; `back` bir önceki görünüme ve o öğeye döner (kalkmışsa ilk düğmeye), ana görünümde `false`. Odak panelin dışındaysa taşınmaz.
  - `createOutcomeView(): { el: HTMLElement; update(state: GameState, o: Outcome): void }`
  - `createSteps(label: string): { el; update(v: { done: number; total: number }): void }` (dal ilerlemesi)
  - `createBattery(o: { icon: IconId; label: string; max: number; step: number; onTarget(days: number): void }): { el; input: HTMLInputElement; update(v: { stock: number; target: number; text: string; tone: Tone; editable: boolean }): void }`: dolu bölüm `stock / max`, hedef çizgisi `target / max`; çizgi, pilin üstünde duran `<input type="range">`'dir.
  - `createFrontBar(): { el; update(v: { advantage: number; text: string }): void }` (−100…+100, ortası denge)

- [ ] **Step 1: Failing test**

```ts
// views.test.ts
it('alt görünüm açılınca odak ilk düğmesine, geri dönünce açan düğmeye gider; anada back false', …);
it('açan düğme kalktıysa odak görünümün ilk düğmesine düşer', …);
it('odak dışarıdaysa görünüm değişimi odağı taşımaz', …);
// gauges.test.ts
it('pil: 45/180 stok %25 dolu, hedef 60 çizgisi %33; aria-valuetext "60 gün"', () => {
  const b = createBattery({ icon: 'energy', label: 'Enerji', max: 180, step: 5, onTarget: (d) => got.push(d) });
  b.update({ stock: 45, target: 60, text: '45 gün', tone: 'good', editable: true });
  expect(b.el.style.getPropertyValue('--fill')).toBe('0.25');
  expect(b.input.value).toBe('60');
  b.input.value = '90'; b.input.dispatchEvent(new Event('input'));
  expect(got).toEqual([90]);
});
it('pil odaktayken update hedefi ezmez; odak kalkınca durumdaki değer yazılır', …);
it('pil düzenlenemezse kaydırıcı gizlidir', …);
it('cephe çubuğu: +12 lehine, −40 aleyhine; metin ve aria aynı', …);
it('yeni simgelerin adı ve çizimi vardır, Göstergeler listesinde görünür', …);
```

- [ ] **Step 2:** `npx vitest run tests/ui/views.test.ts tests/ui/gauges.test.ts tests/ui/tiles.test.ts` → FAIL.
- [ ] **Step 3: Uygula.** Alt görünümü olan paneller `back(): boolean` verir; `main.ts`'teki Esc sırasına kartın alt görünümünden sonra açık panelin alt görünümü girer. Panel kapanıp açılınca ilk görünümle başlar. `countryActions.ts` özeti `createOutcomeView`'dan çizer; davranışı değişmez. Pil: `touch-action: pan-y`, yalnız çizginin çevresindeki 44 piksellik tutamak dokunma alır (`pointer-events` tutamakta açık, pilin kalanında kapalı): sayfa kaydıran parmak hedefi oynatmaz.
- [ ] **Step 4:** Aynı komut + `tests/ui/countryActions.test.ts` + `npx tsc --noEmit -p .` → PASS.
- [ ] **Step 5: Commit:** "Panel içleri: ortak parçalar".

### Task 2: Ekonomi

**Files:**
- Create: `src/game/levers.ts`
- Modify: `src/ui/economyPanel.ts`, `src/main.ts`, `src/panels.css`
- Test: `tests/game/levers.test.ts`, `tests/ui/economy.test.ts` (yeni), `tests/ui/components.test.ts`, `tests/ui/trade.test.ts`

**Interfaces:**
- Produces:
  - `type Lever = 'tax' | SpendingKey`
  - `leverChips(c: Country, lever: Lever): Chip[]`: ayar bir puan artarsa ne olur. En çok üç rozet; sıra `money, stability, growth, jobs, tech, army`.
  - `economyGauges(state: GameState): { debt: RingView; energy: RingView; supply: RingView }`

Kural: `leverChips` ayarı bugünkü değerinde ve bir puan fazlasında `stepEconomy(c).changes` ile çalıştırır; `gdp` → `growth`, `stability` → `stability`, `unemployment` → `jobs` (artış kötüdür) nedenlerinin toplam farkı rozeti verir ("Sınır" nedeni sayılmaz). Eğitimde ayrıca `dailyResearchPoints`, orduda `quality` farkı okunur. Vergide `money ▲`. Bir puan fazlası bir kavramı değiştirmiyor ama ayarı sıfırlamak değiştiriyorsa o kavram tavandadır ve düz tonda `En çok` yazar (sağlıkta istikrar %11, altyapıda büyüme %9, eğitimde büyüme %10 üstünde): fazlası boşa gider. Harcamanın para bedeli rozet değil, satırdaki tutardır.

İlk görünüm, yukarıdan aşağı:
1. **Bütçe:** soldan gelir, sağdan gider (harcama renkleriyle bölünmüş; faiz dahil) ortada buluşan iki çubuk; altında tek sayı: günlük net.
2. **Üç halka:** Borç (doluluk borç/GSYİH ÷ 1,5; 0,75 ve 1,10 eşikleri bugünkü gibi), Enerji (dünya fiyatı; ton ülkeye etkisinden), Tedarik (üst halkayla aynı). İlk ikisi "Ayrıntı"yı, Tedarik Ticaret penceresini açar.
3. **Beş kaydırıcı:** simge, ad, rozetler, yüzde. Vergi ayrı durur. Sürüklerken rozetler ve net sonuç anında değişir.
4. "Ayrıntı": yıllık tutarlar ve gider payları, hazine ve borç tutarı, enerji cümlesi, dört malın bugünkü satırı, son günün değişim dökümü.

- [ ] **Step 1: Failing test**

```ts
// levers.test.ts
it('vergi %25: para ▲, istihdam ▼; %30 üstünde istikrar ▼ ve büyüme ▼ de gelir', () => {
  expect(texts(leverChips(at({ taxRate: 0.25 }), 'tax'))).toEqual(['money▲', 'jobs▼']);
  expect(texts(leverChips(at({ taxRate: 0.35 }), 'tax'))).toEqual(['money▲', 'stability▼', 'growth▼']);
});
it('sağlık istikrarı artırır; %12’de etkisi biter: En çok', …);
it('eğitim büyüme ▲ ve teknoloji ▲; %11’de büyüme En çok, teknoloji ▲', …);
it('altyapı büyüme ▲ ve istihdam ▲; %10’da büyüme En çok, istihdam ▲; ordu harcaması ordu ▲', …);
it('rozetin yönü bir gün oynanınca çıkan farkla aynıdır', …); // stepDay ile iki kopya, her kol için
it('GSYİH 0 ya da nüfus 0 iken NaN yok', …);
// economy.test.ts
it('ilk görünüm en çok 45 kelime; bütçe, üç halka, beş kaydırıcı', …);
it('kaydırıcı oranı bildirir; odaktayken günlük yenileme değeri ezmez', …);
it('kapalı Ayrıntı boştur; açılınca döküm, enerji ve tedarik satırları gelir, açık neden listesi açık kalır', …);
it('borç %110: kötü ton ve "Kritik"; ticaret verisi yokken Tedarik halkası gizli', …);
```

- [ ] **Step 2:** Dört dosya → FAIL.
- [ ] **Step 3: Uygula.** Kaydırıcıda da dikey kaydırma sayfanındır (`touch-action: pan-y`, dokunma yalnız tutamakta). `components.test.ts` ve `trade.test.ts`'teki ekonomi testleri "Ayrıntı"yı açarak aynı davranışı denetler.
- [ ] **Step 4:** Aynı komut + `tsc` → PASS. 1440×900'de panel kaydırmasız.
- [ ] **Step 5: Commit:** "Ekonomi: karşılıklı bütçe, etki rozetli kaydırıcılar".

### Task 3: Ar-Ge

**Files:**
- Create: `src/game/research.ts`
- Modify: `src/game/actionCards.ts` (`techChips` ve süre hesabı dışa açılır), `src/ui/techPanel.ts`, `src/main.ts`, `src/panels.css`
- Test: `tests/game/research.test.ts`, `tests/ui/tech.test.ts` (yeni)

**Interfaces:**
- Produces:
  - `type ResearchCommand = { kind: 'research'; tech: TechId }`
  - `BRANCH_ICONS: Record<TechBranch, IconId>` = askeri `army`, ekonomi `growth`, sanayi `industry`, siber `cyber`
  - `labOf(state: GameState): { slots: ({ tech: TechId; progress: number; daysLeft: number } | null)[]; suggestions: Tile<ResearchCommand>[]; branches: { id: TechBranch; done: number; total: number }[]; rate: number; score: number; allDone: boolean } | null`

Öneriler `rankResearch`'ün ilk üçüdür (eylem kartı ve yapay zekâyla aynı sıra); yalnız boş yuva varken gelir. Karo: dalın simgesi, `short` adı, not `~N gün`, `techChips`. Süre `researchCard` ile aynı fonksiyondan (`researchDays`).

İlk görünüm: yuva halkaları (dolu: dal simgesi, yüzde, kısa ad; boş: kesikli halka ve "Boş yuva"), öneri karoları, dört dalın dörtlü adımları, "Teknoloji ağacı" düğmesi, "Ayrıntı" (hız, tamamlanan, puan, yuva, dal sayıları, başlatılabilecek bütün teknolojilerin karoları). Dolu yuvaya basınca: ad, özet, puan, kalan gün; "Vazgeç" ve "İptal et" ("ilerleme silinir" notuyla). Başlık resmi kalkar.

- [ ] **Step 1: Failing test**

```ts
it('boş yuvada üç öneri rankResearch sırasıyla; süre eylem kartınınkiyle aynı', …);
it('yuva doluyken öneri yok; ikinci yuva açılınca boş yuva ve öneriler gelir', …);
it('bütün teknolojiler tamamsa allDone, öneri ve boş yuva çağrısı yok', …);
it('karo tek tıkla araştırmayı başlatır; çift tıklama ikinci araştırma başlatmaz', …);
it('iptal ikinci adım ister; görünüm açıkken araştırma biterse ana görünüme döner, iptal gönderilmez', …);
it('gün geçince halka dolar, düğmeler aynı düğüm kalır', …);
it('ilk görünüm en çok 45 kelime', …);
```

- [ ] **Step 2:** `npx vitest run tests/game/research.test.ts tests/ui/tech.test.ts` → FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4:** Aynı komut + `tests/game/actionCards.test.ts` + `tsc` → PASS.
- [ ] **Step 5: Commit:** "Ar-Ge: yuva halkaları ve öneri karoları".

### Task 4: Ordu, ilk görünüm ve ayrıntı

**Files:**
- Create: `src/game/forces.ts`, `src/ui/militaryDetails.ts`
- Modify: `src/ui/militaryPanel.ts`, `src/main.ts`, `src/panels.css`
- Test: `tests/game/forces.test.ts`, `tests/ui/military.test.ts`, `tests/ui/programs.test.ts`

**Interfaces:**
- Produces:
  - `forceRows(state: GameState): { unit: UnitType; count: number; segments: number; word: string; tone: Tone; locked: boolean }[]`: on bölme `branchPower`, 100 ile dünyanın o koldaki en güçlüsü arasında logaritmik; kelimeler Ordu çubuğuyla aynı (Zayıf / Orta / Güçlü / Süper). Donanması 0 olan 0 bölme alır; kıyısız ülkede `locked` ve "Kıyı yok".
  - `frontRows(state: GameState): { enemy: string; advantage: number; text: string; naval: boolean; stance: FrontStance; score: number; deployed: number }[]`: oyuncunun aleyhine en kötü cephe önde.
  - `armyAlerts(state: GameState): Chip[]`: ilk yıl koruması (`later`, "Koruma N gün"), silahsızlanma (kötü), garnizon karşılaması < %100 (kötü, "Garnizon %60"), cephede birliği olmayan savaş (kötü, "Cephe boş").
  - `createMilitaryDetails(handlers: MilitaryHandlers): { el: HTMLElement; update(state: GameState): void }`

Bölme ölçeği 1., 2. ve 5. yıl kayıtlarında denendi: ülkeler 0'dan 10'a yayılıyor, Türkiye beş kolda da 8.

İlk görünüm: Ordu çubuğu, doktrin adı ve uyarı rozetleri; **savaş varsa cepheler** (düşman bayrağı ve adı, cephe çubuğu, üç duruş düğmesi, "Harekât", "Barış %N"); beş kuvvet satırı (küçük görsel, ad, çubuk, adet; basınca o kuvvetin üretimi açılır); yan yana iki karo: **Üretim** (not: "N sipariş yolda" ya da "sipariş yok") ve **Yerli program** (not: "1/2 · %34"; yuva doluysa bilgi karosu, "Ayrıntı"yı açar); altta "Karargâh" ve "Ayrıntı". "Cephe boş" rozeti "Ayrıntı"daki grup atamasını açar.

"Ayrıntı": güç, kalite, yedek ve cephede; en çok tutulan modeller; gruplar ve atama, yeni grup; işgal ve garnizon; bekleyen siparişlerin tamamı; programlar (ilerleme, iptal ikinci adımla) ve geliştirmeler.

- [ ] **Step 1: Failing test**

```ts
// forces.test.ts
it('en güçlü kol 10 bölme; sıfır birlik 0 bölme; kıyısız ülkede donanma kilitli', …);
it('cepheler kötüden iyiye; savunanken üstünlüğün işareti döner', …);
it('uyarılar: koruma, silahsızlanma, eksik garnizon, boş cephe; yokken boş dizi', …);
// military.test.ts
it('barışta ve iki savaşta ilk görünüm en çok 45 kelime', …);
it('duruş, harekât ve barış düğmeleri doğru düşmanla çağrılır', …);
it('dört savaşta hepsi listelenir', …);
it('grup ataması, işgal politikası, program iptali ve geliştirme Ayrıntı’dan çalışır', …);
it('gün geçince düğmeler korunur, sayılar değişir; açık seçim listesi kapanmaz', …);
it('oyuncu ilhak edilmişse panel çökmez', …); // korunur
```

- [ ] **Step 2:** Üç dosya → FAIL.
- [ ] **Step 3: Uygula.** `militaryPanel.ts` yalnız ilk görünümü ve görünüm geçişini tutar. Kullanılmayan "Barış öner" yedeği (`onPeace`, `resultBox`) ve testi silinir: oyunda her zaman barış masası açılır.
- [ ] **Step 4:** Aynı komut + `tsc` → PASS.
- [ ] **Step 5: Commit:** "Ordu: kuvvet çubukları ve cepheler".

### Task 5: Üç adımda üretim

**Files:**
- Create: `src/game/production.ts`, `src/ui/productionView.ts`
- Modify: `src/ui/militaryPanel.ts`, `src/main.ts`, `src/panels.css`
- Test: `tests/game/production.test.ts`, `tests/ui/production.test.ts`

**Interfaces:**
- Produces:
  - `type OrderCommand = { kind: 'order'; unit: UnitType; count: number; model?: ModelId }`
  - `unitTiles(state: GameState): Tile<{ kind: 'pickUnit'; unit: UnitType }>[]`, `orderTiles(state: GameState, unit: UnitType, model?: ModelId): Tile<OrderCommand>[]`
  - `createProductionView(o: { onOrder(c: OrderCommand): void; onHq(): void; now?: () => number }): { el; open(unit?: UnitType): void; update(state: GameState): void; back(): boolean }`

Adımlar: **Kuvvet** (beş karo) → **Model** (bugünkü `modelEntries` satırları: ad, üretici, nesil, güç, özellik, fiyat, gün; kilitli satır nedenini yazar) → **Adet** (üç karo: adet, bedel, gün; altında kuvvetin görseli ve modelin adı). Üstte üç adımlık iz; tamamlanan adıma basınca oraya dönülür. Piyadede model adımı atlanır. Kuvvet satırından girilince ilk adım geçilmiş sayılır. Seçilen model kol başına hatırlanır; seçili model artık üretilemiyorsa `bestBuildableModel`'e döner.

Adet karosu: `recruitableCount` 0 ise kilitli ("kıyı gerekir", "yalnız piyade", "hazine yetersiz", "asker yetersiz"); istenenden azsa not "en çok N" ve bedel gerçek adede göredir. Sipariş sonrası aynı adımda kalınır ve sıradaki teslim "Yolda" satırında görünür. "Karargâh" ayrıntılı üretim sekmesini açar.

- [ ] **Step 1: Failing test**

```ts
it('sınıra takılan siparişin notu ve bedeli gerçek adede göredir', …);
it('kilit nedeni doğru sınırdan gelir: kıyı, silahsızlanma, hazine, nüfus', …);
it('kuvvet → model → adet; sipariş orderModel ile aynı durumu üretir', …);
it('piyade modele uğramaz; kuvvet satırından girince model adımı açılır', …);
it('çift tıklama iki sipariş vermez', …);
it('adet adımındayken hazine biterse karo kilitlenir, basmak sipariş vermez', …);
it('seçili model satıcısını kaybederse yerine üretilebilen en iyi model gelir ve adı değişir', …);
it('back bir adım geri gider, ilk adımda false', …);
```

- [ ] **Step 2:** İki dosya → FAIL.
- [ ] **Step 3: Uygula.** `military.test.ts`'teki model seçimi testleri bu görünüme taşınır, davranışları korunur.
- [ ] **Step 4:** Aynı komut + `tests/ui/military.test.ts` + `tsc` → PASS.
- [ ] **Step 5: Commit:** "Ordu: üç adımda üretim".

### Task 6: Ticaret pilleri

**Files:**
- Create: `src/game/supply.ts`
- Modify: `src/ui/tradeModal.ts`, `src/sim/trade/restrictions.ts` (`RELATION_ON_RESTRICT` dışa açılır), `src/panels.css`
- Test: `tests/game/supply.test.ts`, `tests/ui/trade.test.ts`

**Interfaces:**
- Produces: `batteryOf(row: SupplyRow): { text: string; tone: Tone; needTone: Tone; editable: boolean; cost: string; flags: { id: string; name: string; text: string; status: 'open' | 'risk' | 'cut'; hint: string }[] }`; `GOOD_ICONS: Record<GoodId, IconId>`

Kurallar:

| Durum | Pilin yazısı | Ton |
|---|---|---|
| Kendine yeten | "Yeterli", pil dolu, çizgi yok | iyi |
| Kesinti yok | "45 gün" (stok) | stok hedefin %90'ının altındaysa orta, değilse iyi |
| Kesik | "12 gün kaldı" (`daysLeft`) | 15 günden az kötü, değilse orta |
| Stok bitti | "Bitti", pil boş | kötü |

Dış pay tonu: %20 altı iyi, %50 üstü kötü. Bayraklar: kesikler önde, sonra paya göre; altısı da sığar. Kesik bayrak gri ve ✕, gergin ilişki ▲. Bedel satırı yalnız sürüklerken ya da hedef bedelsiz düzeyin üstündeyken görünür: "Doldurma … · yılda …".

Pencere: iki sekme, **Tedarik** ve **Bana bağımlı**. Tedarik: dört pil kartı, altında geçit hattı (Task 7). "Ayrıntı" kart başına bugünkü satırları açar (ad, pay, yol, durum, ötekilerin toplamı, stok cümlesi). Bana bağımlı: satır başına bayrak ve ad, mal simgesi, on bölmeli muhtaçlık çubuğu ve yüzde, "Kısıtla" / "Kaldır"; satış payı ve engel altında küçük yazı; başta tek satır bedel: ilişki −15 ve sermaye rozetleri. Kısıtlama açıklaması "Ayrıntı"dadır.

- [ ] **Step 1: Failing test**

```ts
it('tablodaki dört durum', …); // text, tone, editable
it('kesik tedarikçi altıncıysa bile öne geçer', …);
it('ilk görünüm en çok 60 kelime; Ayrıntı açılınca yol ve notlar görünür', …);
it('çizgi sürüklenince hedef ve bedel yazılır; sürerken gelen günlük yenileme değeri ezmez', …);
it('bayrağa basınca pencere kapanır, ülke seçilir', …);
it('kısıtla ve kaldır doğru ülke ve malla çağrılır; engelde nedeni yazar', …);
it('ticaret verisi yokken ve dört malda kendine yeten ülkede çökmez', …);
```

- [ ] **Step 2:** İki dosya → FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4:** Aynı komut + `tsc` → PASS.
- [ ] **Step 5: Commit:** "Ticaret: stok pilleri ve tedarikçi bayrakları".

### Task 7: Geçit ışıkları ve abluka

**Files:**
- Create: `src/game/straitTiles.ts`
- Modify: `src/ui/straitPane.ts`, `src/ui/tradeModal.ts`, `src/game/outcome.ts`, `src/sim/trade/straits.ts` (iki metin; `stepBlockades`, `ratioText` dışa açılır), `src/main.ts`, `src/panels.css`
- Test: `tests/game/straitTiles.test.ts`, `tests/game/outcome.test.ts`, `tests/sim/trade/straits.test.ts`, `tests/ui/trade.test.ts`

**Interfaces:**
- Produces:
  - `type StraitCommand = { kind: 'closeStrait'; strait: StraitId; target: string | null } | { kind: 'openStrait'; strait: StraitId; target: string | null } | { kind: 'forceStrait'; strait: StraitId; target: null }`
  - `straitTiles(state, strait): Tile<StraitCommand | { kind: 'pickTarget'; strait: StraitId }>[]`
  - `runStrait(state, c: StraitCommand): GameState`, `straitOutcome(state, c: StraitCommand): Outcome`
  - `blockadeTiles(state): Tile<StateTileCommand>[]` (savaştaki ve seni ablukaya alan ülkeler)
  - `changesBetween(before, after, me, target: string | null)` `outcome.ts`'ten ayrılır; `outcomeOf` ve `straitOutcome` aynı farkı okur.
  - `TradeHandlers`: `onStrait(c: StraitCommand)`, `onTile(c: StateTileCommand)`, `onRestrict`, `onStockTarget`, `onSelectCountry`, `onClose`; pencere `back(): boolean` verir. `openModal` isteğe bağlı `back` alır; Esc önce onu dener.

Işık hattı: yedi düğme; ✓ açık, ✕ herkese kapalı, ◐ bazılarına kapalı, ⚓ donanmayla açık; denetimindeki ayrıca kilit simgesi. Sana kapalı olan kötü tondadır. Dar ekranda 4 + 3 iki sıra. Işığa basınca hattın altında geçidin adı, denetleyen bayraklar, ihtiyacın, durum cümlesi ve karoları açılır; ilk açılışta sorunlu ilk geçit, yoksa denetimindeki, o da yoksa hiçbiri seçilidir. Eylem kartından `'straits'` ile gelince hat görünür alana kaydırılır.

Karolar: "Tek ülkeye kapat" (ülke listesi açar: bayrak, ad, ihtiyacı ya da "savaşta, bedelsiz"; başında barıştaki bedel: ilişki −25, itibar −5), "Herkese kapat" (sermaye bedeli, özet), "Herkese aç", adıyla kapalı her ülke için o ülkenin adını taşıyan açma karosu, "Zorla aç" (özet). Özetler simülasyonun farkından gelir; kapatmada nota "30 günde bir N sermaye" ve enerji fiyatı artışı, zorla açmada "90 gün açık kalır" eklenir. Yapılacak iş yoksa "Geçit açık" yazar.

Kalan beş kusur:

| Kusur | Beklenen davranış (test) |
|---|---|
| İkinci abluka ilkini uyarısız bitiriyor | `outcomeOf(blockade)` sonucu `stepBlockades` ile bir adım ilerletir; düşecek abluka "Bozulur: Abluka (Suriye)" yazar |
| "Zorla aç" nedensiz kapalı | her karo kendi kilit nedenini taşır; geçidi hem sen hem başkası denetlerken de |
| Başka denetleyici hâlâ kapatırken "açıldı" metni | "… geçidindeki kapatmanı kaldırdın; Umman hâlâ kapalı tutuyor" (yapay zekâ ve süre sonu için de) |
| Donanması olmayana karşı anlamsız güç oranı | hedefin deniz gücü 0 ise "donanması yok" |
| Ret metninde yuvarlama çelişkisi | oran aşağı yuvarlanır: 1,96 → "×1,9 · gereken ×2" |

- [ ] **Step 1: Failing test:** tablodaki beş satır ve:

```ts
it('hazır her karonun komutu durumu değiştirir; kilitlisi aynı nesneyi bırakır', …); // yedi geçit, dört durum
it('herkese kapatma özeti gerçekleşenle aynı: itibar, tehdit, sermaye, ilişkisi düşenler', …);
it('zorla açma özeti: kapatanlarla ilişki −40', …);
it('ışığa basınca karolar açılır; günlük yenileme seçimi, özeti ve odağı bozmaz', …);
it('özet açıkken geçidi başkası zorla açarsa onay düğmesi kalkar, neden yazar', …);
it('özet açıkken Esc yalnız özeti kapatır', …);
it('abluka karosu özetle onaylanır; savaş bitince kalkar', …);
it('"straits" sekmesi istenince geçit hattı görünür ve sorunlu geçit seçilidir', …);
```

- [ ] **Step 2:** Dört dosya → FAIL.
- [ ] **Step 3: Uygula.** `notifications.ts` ve `logPanel.ts` metne değil duruma ve "geçidi" sözcüğüne bakıyor; yeni metinler bu sözcüğü taşır.
- [ ] **Step 4:** Aynı komut + hızlı takım + `tsc` → PASS.
- [ ] **Step 5: Commit:** "Geçitler: ışık hattı, karolar ve kalan kusurlar".

### Task 8: Hedefler

**Files:**
- Modify: `src/ui/goalsModal.ts`, `src/panels.css`
- Test: `tests/ui/goals.test.ts`

Üç halka, ilerlemesi en yüksek olan önde (eşitlikte bugünkü sıra): simge, yüzde, ad; altında `detail` parçaları (" · " ile bölünür, "Koruma" yalnız koşul sağlanınca) ve durum. Halkaya basınca kuralı altında açılır. Kazanılan yol dolu ve ✓. "Ayrıntı" altı grafiği açar; kapalıyken grafik çizilmez. Başlıktaki açıklama tek kısa cümleye iner.

- [ ] **Step 1: Failing test:** `en yakın yol önde; eşitlikte sıra sabit` · `yüzde ve ayrıntı victoryProgress ile aynı` · `halkaya basınca kural açılır, tekrar basınca kapanır; günlük yenilemede açık kalır` · `grafikler Ayrıntı açılınca çizilir, geçmiş boşken çökmez` · `ilk görünüm en çok 45 kelime` · bugünkü kapanma ve zafer bandı testleri korunur.
- [ ] **Step 2:** `npx vitest run tests/ui/goals.test.ts` → FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4:** Aynı komut + `tsc` → PASS.
- [ ] **Step 5: Commit:** "Hedefler: zafer halkaları".

### Task 9: Temizlik, ölçüm ve yayın hazırlığı

**Files:**
- Modify: `src/style.css`, `src/panels.css`, `tests/ui/budget.test.ts`

- [ ] **Step 1: Söz bütçesi testi** beş pencere için `budget.test.ts`'te toplanır (Ticaret 60, ötekiler 45; Ordu iki savaşla). Sınır bir kez 10'a indirilip testin düştüğü görülür.
- [ ] **Step 2: Kullanılmayan stiller** (`src/` içinde geçmeyen sınıflar) silinir.
- [ ] **Step 3: Genişlik taraması:** 360, 390, 768, 1024, 1180, 1280×720, 1440, 1920; barış, iki savaş ve kesinti kaydı; durumlar: beş pencere, "Ayrıntı"ları, üretimin üç adımı, geçit özeti, ülke seçme listesi. Üst üste binme, taşma, konsol hatası 0; telefonda 44 pikselden küçük düğme 0. 1440×900'de beş ilk görünüm kaydırma istemez.
- [ ] **Step 4: Telefonda parmakla** sayfa pilin ve kaydırıcının üstünden kaydırılır: hiçbir ayar değişmez.
- [ ] **Step 5: Ölçüm:** 5. yıl kaydında her pencere açıkken 4x ≥ 50 kare/sn; panelin günlük yenilemesi ≤ 4 ms.
- [ ] **Step 6: Uçtan uca akış** (masaüstü ve telefon): vergi ve harcama değiştir, araştırma başlat ve iptal et, üç adımda üretim, grup ata, stok hedefi çek, ihracat kısıtla ve kaldır, geçidi bir ülkeye kapat ve aç, herkese kapat, abluka, hedefler, kaydet, yükle. Hata 0.
- [ ] **Step 7: Bütün denetimler:** hızlı takım, ağır testler tek tek (canlı sürümle karşılaştırılarak), `npx tsc --noEmit -p .`, `npm run build`, masaüstü duman testi `KD_SMOKE {"ok":true…`, 2. ve 5. yıl kayıtları açılır. `git diff` `src/sim/` altında yalnız adı geçen dışa açmaları ve metinleri gösterir.
- [ ] **Step 8: Commit:** "Panel içleri: temizlik ve ölçüm".

---

## Tasarımdan sapmalar

- **Rozetler "bir puan artırırsan ne olur"u gösterir:** ülkeler etkisi sıfır olan ayarlarla başlıyor (sağlık %6, eğitim %5, altyapı %4). Bugünkü etkiyi göstermek oyunun başında boş satır demekti. Etkisi biten harcama "En çok" der.
- **Geçitler ayrı sekme değildir:** taslaktaki gibi pillerin altındadır; sekme sayısı üçten ikiye iner.
- **Zorla açma, araştırma ve program iptali de onay ister:** ilki ilişkiyi 40 puan düşürür, ötekiler ilerlemeyi siler. Bugün tek tıkla oluyor.
- **Ordu'da savaşlar öne geçer:** en acil bilgi bugün panelin en altında. Üç ve daha çok savaşta panel kayar.
- **Pilin tamamı 180 gündür** (oyundaki en büyük stok). Başlangıçtaki 45 gün çeyrek dolu görünür; iyi olduğunu renk ve yazı söyler.
- **Mal kartlarının altındaki uyarı kartı yoktur:** aynı uyarı alttaki eylem kartlarında zaten çıkıyor.
