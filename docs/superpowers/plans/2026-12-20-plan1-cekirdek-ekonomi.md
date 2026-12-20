# Küresel Denge — Plan 1: Çekirdek, Harita ve Ekonomi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tarayıcıda açılan, ülke seçip dünya haritasında zamanı akıtabildiğin ve ekonomini (vergi + harcamalar) nedenleri görünür şekilde yönetebildiğin oynanabilir ilk dilim.

**Architecture:** Simülasyon `src/sim/` altında DOM'dan bağımsız saf fonksiyonlar (durum → yeni durum). Veri, bir derleme betiğiyle açık kaynaklardan `public/data/countries.json`'a üretilip depoya eklenir. Arayüz `src/ui/` ve `src/map/` altında; her panel `update(...)` ile yeniden çizilen küçük bir bileşen. `src/main.ts` hepsini bağlar.

**Tech Stack:** Node 24, Vite, TypeScript (strict), Vitest + jsdom, d3-geo / d3-zoom / d3-selection, topojson-client, world-atlas (Natural Earth 1:50m), i18n-iso-countries ve tsx (yalnızca derleme betiği).

**Spec:** `docs/superpowers/specs/2026-12-20-kuresel-denge-design.md`

**Sonraki planlar (bu planın kapsamı dışında):** Plan 2 Diplomasi + Yapay zekâ, Plan 3 Askeri. Panel sekmeleri (Diplomasi/Askeri) o planlarda eklenecek.

## Global Constraints

- SuperPower 2'nin adı, görselleri, arayüz görünümü, metinleri veya veri dosyaları kullanılmaz; o oyunun klasöründen hiçbir şey okunmaz.
- Veri yalnızca açık/kamu malı kaynaklardan: Dünya Bankası açık verisi (CC BY 4.0, atıf gerekir), Natural Earth sınırları (kamu malı).
- Oyuncunun gördüğü tüm metinler Türkçe.
- `src/sim/**` hiçbir DOM, `window` veya `src/ui`/`src/map` içe aktarımı yapmaz.
- Her `Change` için `reasons` toplamı `delta`'ya eşittir (göreli tolerans 1e-9) — açıklanabilirlik kuralı.
- TypeScript `strict: true`; `NaN`/`Infinity` hiçbir sayısal ülke alanına giremez.

## Review Focus

1. **Dünya Bankası verisi eksik ülke** (ör. işsizlik/ordu verisi yok): varsayılanlarla oynanabilir kalmalı; nüfus veya GSYİH yoksa oynanamaz (gri). → Task 3 testleri.
2. **Haritada ISO kodu olmayan bölge** (ör. K. Kıbrıs, Somaliland): gri çizilir, tıklanınca hiçbir şey seçilmez, çökme yok. → Task 4 testleri.
3. **Uzun oyun** (10 yıl = 3650 gün): hiçbir alan NaN/Infinity olmaz; istikrar 0–100, işsizlik 0–50, GSYİH > 0, hazine ≥ 0 kalır. → Task 2 testleri.
4. **Uç/geçersiz kaydırıcı değerleri** (negatif, 5, NaN): sınırlara kırpılır, NaN durumu değiştirmez. → Task 2 testleri.
5. **Sekme arka planda kalıp dönünce dev zaman farkı:** kare başına en fazla 10 gün işlenir, duraklatmadan çıkınca patlama olmaz. → Task 5 testleri.

---

## Dosya yapısı

```
package.json, tsconfig.json, vite.config.ts, index.html
scripts/build-data.ts          # açık veriyi indirip public/data/countries.json üretir
public/data/countries.json     # üretilmiş, depoya eklenir
src/sim/types.ts               # Country, GameState, Change, Reason, LogEntry, LIMITS, START_DATE
src/sim/economy.ts             # stepEconomy
src/sim/actions.ts             # setTaxRate, setSpending
src/sim/game.ts                # createGame, tick
src/data/normalize.ts          # toCountry, CountryFile
src/data/load.ts               # loadGameData (tarayıcı)
src/map/geo.ts                 # joinFeatures, pickCountry
src/map/renderer.ts            # createMapView (Canvas + zoom)
src/game/loop.ts               # GameLoop, Speed
src/ui/format.ts               # formatDate, formatMoney, formatPct, normalizeSearch
src/ui/startScreen.ts, hud.ts, countryPanel.ts, economyPanel.ts, logPanel.ts, sourcesScreen.ts
src/main.ts, src/style.css
tests/... (her modülün yanında aynı adla tests/ altında)
```

---

### Task 1: Proje iskeleti + simülasyon tipleri + ekonomi adımı

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`
- Create: `src/sim/types.ts`, `src/sim/economy.ts`
- Test: `tests/sim/economy.test.ts`

**Interfaces:**
- Produces:
```ts
// src/sim/types.ts
export type SpendingKey = 'health' | 'education' | 'infrastructure' | 'military';
export interface Country {
  id: string;            // ISO3, ör. 'TUR'
  name: string;          // Türkçe ad
  population: number;
  gdp: number;           // USD, yıllık
  unemployment: number;  // yüzde, 0–50
  stability: number;     // 0–100
  taxRate: number;       // GSYİH oranı, 0–0.6
  spending: Record<SpendingKey, number>; // her biri GSYİH oranı, 0–0.3
  treasury: number;      // USD, ≥ 0
  debt: number;          // USD, ≥ 0
  troops: number;
}
export type StatKey = 'gdp' | 'unemployment' | 'stability' | 'treasury' | 'debt';
export interface Reason { label: string; amount: number }
export interface Change { stat: StatKey; delta: number; reasons: Reason[] }
export interface LogEntry { day: number; countryId: string; text: string }
export interface GameState {
  day: number;                       // 0 = START_DATE
  countries: Record<string, Country>;
  playerId: string | null;
  lastChanges: Change[];             // oyuncu ülkesinin son günkü değişimleri
  log: LogEntry[];                   // en yeni sonda, en fazla 200
}
export const START_DATE = '2025-01-01';
export const LIMITS = { taxRate: [0, 0.6], spending: [0, 0.3], stability: [0, 100], unemployment: [0, 50] } as const;
// src/sim/economy.ts
export function stepEconomy(c: Country): { next: Country; changes: Change[] };
```

- [ ] **Step 1: İskeleti kur**

`npm init -y`; bağımlılıklar: `d3-geo d3-zoom d3-selection topojson-client world-atlas`; dev: `vite typescript vitest jsdom tsx i18n-iso-countries @types/d3-geo @types/d3-zoom @types/d3-selection @types/topojson-client @types/geojson`. Script'ler: `"dev": "vite"`, `"build": "tsc --noEmit && vite build"`, `"test": "vitest run"`, `"data": "tsx scripts/build-data.ts"`. `tsconfig`: `strict`, `target ES2022`, `module ESNext`, `moduleResolution bundler`, `resolveJsonModule`, `lib ["ES2022","DOM"]`, `include ["src","tests","scripts"]`. `.gitignore`: `node_modules`, `dist`. `index.html` `lang="tr"`, `<div id="app">`, `src/main.ts`'i yükler (geçici olarak boş `main.ts`).

- [ ] **Step 2: Başarısız testleri yaz** (`tests/sim/economy.test.ts`)

Test yardımcı fonksiyonu `tests/helpers.ts` içinde `makeCountry(overrides?: Partial<Country>): Country` — tüm test dosyaları buradan alır. Varsayılanlar: id 'AAA', name 'Deneme', population 80e6, gdp 1e12, unemployment 8, stability 60, taxRate 0.25, spending {health 0.06, education 0.05, infrastructure 0.04, military 0.02}, treasury 2e10, debt 5e11, troops 400000.

```ts
it('her değişimin nedenleri toplamı deltaya eşit', () => {
  const { changes } = stepEconomy(makeCountry());
  for (const ch of changes) {
    const sum = ch.reasons.reduce((s, r) => s + r.amount, 0);
    expect(Math.abs(sum - ch.delta)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(ch.delta)));
    expect(ch.reasons.length).toBeGreaterThan(0);
  }
});
it('vergi artınca hazine daha çok büyür', () => {
  const d = (t: number) => stepEconomy(makeCountry({ taxRate: t })).next.treasury;
  expect(d(0.4)).toBeGreaterThan(d(0.2));
});
it('ağır vergi istikrarı düşürür', () => {
  const s = (t: number) => stepEconomy(makeCountry({ taxRate: t })).next.stability;
  expect(s(0.5)).toBeLessThan(s(0.25));
});
it('altyapı ve eğitim harcaması büyümeyi artırır', () => {
  const low = stepEconomy(makeCountry({ spending: { health: 0.06, education: 0.01, infrastructure: 0.01, military: 0.02 } })).next.gdp;
  const high = stepEconomy(makeCountry({ spending: { health: 0.06, education: 0.08, infrastructure: 0.08, military: 0.02 } })).next.gdp;
  expect(high).toBeGreaterThan(low);
});
it('hazine yetmezse açık borca eklenir, hazine eksiye düşmez', () => {
  const c = makeCountry({ treasury: 0, taxRate: 0.05, spending: { health: 0.3, education: 0.3, infrastructure: 0.3, military: 0.3 } });
  const { next } = stepEconomy(c);
  expect(next.treasury).toBe(0);
  expect(next.debt).toBeGreaterThan(c.debt);
});
it('girdi nesnesini değiştirmez', () => {
  const c = makeCountry(); const copy = structuredClone(c);
  stepEconomy(c); expect(c).toEqual(copy);
});
```

- [ ] **Step 3: Testlerin başarısız olduğunu doğrula**

Run: `npx vitest run tests/sim/economy.test.ts` — Expected: FAIL (`stepEconomy` yok).

- [ ] **Step 4: `src/sim/types.ts` ve `stepEconomy` uygula**

Bir gün = yıllık değerlerin 1/365'i. Yapı (katsayılar uygulayıcının; testler yönü sabitler):
- **GSYİH:** yıllık büyüme = temel + (eğitim+altyapı katkısı) − (vergi yükü cezası) − (istikrarsızlık cezası). Her bileşen ayrı `Reason` (ör. "Temel büyüme", "Altyapı yatırımı", "Eğitim", "Vergi yükü", "Siyasi istikrarsızlık").
- **Hazine:** + "Vergi geliri" (gdp·taxRate/365), − "Kamu harcamaları" (gdp·Σspending/365), − "Borç faizi" (debt·0.03/365). Sonuç < 0 ise hazine 0 olur ve fark `debt` değişimine "Bütçe açığı" nedeniyle eklenir; hazine değişimine de aynı miktar "Borçlanma" nedeniyle eklenir ki toplamlar tutsun.
- **İşsizlik:** doğal orana (vergi ve altyapıya bağlı) her gün aradaki farkın küçük bir oranıyla yaklaşır.
- **İstikrar:** hedefe (sağlık + işsizlik + vergi yüküne bağlı) her gün farkın %2'siyle yaklaşır; her hedef bileşeninin katkısı ayrı neden.
- Sonuçlar `LIMITS`'e kırpılır. Kırpma varsa farkı "Sınır" nedeniyle ekleyerek toplam kuralını koru.

- [ ] **Step 5: Testlerin geçtiğini doğrula** — Run: `npx vitest run tests/sim/economy.test.ts` — Expected: 6 passed.

- [ ] **Step 6: Commit** — `git add -A && git commit -m "Proje iskeleti ve ekonomi adımı"`

---

### Task 2: Oyuncu eylemleri + oyun durumu ve günlük tik

**Files:**
- Create: `src/sim/actions.ts`, `src/sim/game.ts`
- Test: `tests/sim/actions.test.ts`, `tests/sim/game.test.ts`

**Interfaces:**
- Consumes: `Country`, `GameState`, `LIMITS`, `stepEconomy` (Task 1)
- Produces:
```ts
// actions.ts — yeni durum döndürür, girdiyi değiştirmez; bilinmeyen id veya NaN → aynı durum nesnesi
export function setTaxRate(state: GameState, countryId: string, rate: number): GameState;
export function setSpending(state: GameState, countryId: string, key: SpendingKey, value: number): GameState;
// game.ts
export function createGame(countries: Country[], playerId: string | null): GameState; // day 0, log [], lastChanges []
export function tick(state: GameState): GameState;
```

- [ ] **Step 1: Başarısız testleri yaz**

`actions.test.ts`:
```ts
it('vergi 0–0.6 aralığına kırpılır', () => {
  const g = createGame([makeCountry({ id: 'TUR' })], 'TUR');
  expect(setTaxRate(g, 'TUR', 5).countries.TUR.taxRate).toBe(0.6);
  expect(setTaxRate(g, 'TUR', -1).countries.TUR.taxRate).toBe(0);
});
it('NaN ve bilinmeyen ülke durumu değiştirmez', () => {
  const g = createGame([makeCountry({ id: 'TUR' })], 'TUR');
  expect(setTaxRate(g, 'TUR', NaN)).toBe(g);
  expect(setSpending(g, 'XXX', 'health', 0.1)).toBe(g);
});
it('harcama 0–0.3 aralığına kırpılır', () => {
  const g = createGame([makeCountry({ id: 'TUR' })], 'TUR');
  expect(setSpending(g, 'TUR', 'military', 0.9).countries.TUR.spending.military).toBe(0.3);
});
```
`game.test.ts`:
```ts
it('tik günü bir artırır ve tüm ülkeleri ilerletir', () => {
  const g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B', gdp: 2e12 })], 'A');
  const n = tick(g);
  expect(n.day).toBe(1);
  expect(n.countries.B.gdp).not.toBe(g.countries.B.gdp);
});
it('lastChanges oyuncunun değişimleri; oyuncu yoksa boş', () => {
  expect(tick(createGame([makeCountry({ id: 'A' })], 'A')).lastChanges.length).toBeGreaterThan(0);
  expect(tick(createGame([makeCountry({ id: 'A' })], null)).lastChanges).toEqual([]);
});
it('oyuncu borçlanmaya başlayınca günlüğe yazılır', () => {
  const c = makeCountry({ id: 'A', debt: 0, treasury: 0, taxRate: 0, spending: { health: 0.3, education: 0.3, infrastructure: 0.3, military: 0.3 } });
  expect(tick(createGame([c], 'A')).log.at(-1)?.text).toContain('borç');
});
it('10 yıl sonra tüm değerler geçerli ve sınırlar içinde', () => {
  let g = createGame([
    makeCountry({ id: 'A' }),
    makeCountry({ id: 'B', taxRate: 0.6, spending: { health: 0, education: 0, infrastructure: 0, military: 0.3 } }),
    makeCountry({ id: 'C', taxRate: 0, treasury: 0, debt: 0 }),
  ], 'A');
  for (let i = 0; i < 3650; i++) g = tick(g);
  for (const c of Object.values(g.countries)) {
    for (const v of [c.gdp, c.unemployment, c.stability, c.treasury, c.debt]) expect(Number.isFinite(v)).toBe(true);
    expect(c.gdp).toBeGreaterThan(0);
    expect(c.treasury).toBeGreaterThanOrEqual(0);
    expect(c.stability).toBeGreaterThanOrEqual(0); expect(c.stability).toBeLessThanOrEqual(100);
    expect(c.unemployment).toBeGreaterThanOrEqual(0); expect(c.unemployment).toBeLessThanOrEqual(50);
  }
  expect(g.log.length).toBeLessThanOrEqual(200);
});
```
(`makeCountry` Task 1'de tanımlanan `tests/helpers.ts`'ten gelir.)

- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/sim` — Expected: FAIL (`createGame` yok).

- [ ] **Step 3: Uygula.** Günlük kaydı yalnızca oyuncu ülkesi için. Olaylar: borç 0'dan > 0'a geçince "Bütçe açığı borçla kapatılıyor", istikrar 30'un altına inince "Halk huzursuz: istikrar 30'un altına düştü", 30'un üstüne çıkınca "İstikrar yeniden sağlandı". Günlük 200 kaydı aşarsa en eskiler atılır.

- [ ] **Step 4: Geçtiğini doğrula** — Run: `npx vitest run` — Expected: tümü PASS.

- [ ] **Step 5: Commit** — `git add -A && git commit -m "Oyuncu eylemleri ve günlük tik"`

---

### Task 3: Açık veriden ülke verisi üretme

**Files:**
- Create: `src/data/normalize.ts`, `scripts/build-data.ts`, `public/data/countries.json` (üretilir)
- Test: `tests/data/normalize.test.ts`

**Interfaces:**
- Consumes: `Country`, `LIMITS` (Task 1)
- Produces:
```ts
export interface WbValues { population?: number; gdp?: number; unemployment?: number; militaryPctGdp?: number; armedForces?: number; debtPctGdp?: number }
export interface CountryFile { countries: Country[]; numericToId: Record<string, string> } // '792' → 'TUR'
export function toCountry(id: string, name: string, wb: WbValues): Country | null;
```

- [ ] **Step 1: Başarısız testleri yaz**
```ts
it('nüfus veya GSYİH yoksa null', () => {
  expect(toCountry('XXX', 'X', { gdp: 1e9 })).toBeNull();
  expect(toCountry('XXX', 'X', { population: 1e6 })).toBeNull();
});
it('eksik alanlar varsayılanla dolar, NaN olmaz', () => {
  const c = toCountry('TUV', 'Tuvalu', { population: 11000, gdp: 6e7 })!;
  expect(c.unemployment).toBe(6); expect(c.stability).toBe(60); expect(c.taxRate).toBe(0.25);
  expect(c.spending).toEqual({ health: 0.06, education: 0.05, infrastructure: 0.04, military: 0.02 });
  expect(c.debt).toBe(3e7);          // gdp·0.5
  expect(c.treasury).toBe(1.2e6);    // gdp·0.02
  expect(c.troops).toBe(33);         // round(population·0.003)
});
it('veri varsa kullanılır ve sınırlara kırpılır', () => {
  const c = toCountry('TUR', 'Türkiye', { population: 85e6, gdp: 1.1e12, unemployment: 9.4, militaryPctGdp: 45, armedForces: 512000, debtPctGdp: 30 })!;
  expect(c.unemployment).toBe(9.4);
  expect(c.spending.military).toBe(0.3); // %45 → 0.45 → 0.3'e kırpıldı
  expect(c.troops).toBe(512000);
  expect(c.debt).toBeCloseTo(3.3e11);
});
it('NaN girdi eksik sayılır', () => {
  expect(toCountry('A', 'A', { population: 1e6, gdp: 1e9, unemployment: NaN })!.unemployment).toBe(6);
});
```

- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/data` — Expected: FAIL.

- [ ] **Step 3: `toCountry`'yi uygula** (testlerdeki varsayılanlar ve kırpma).

- [ ] **Step 4: Geçtiğini doğrula** — Run: `npx vitest run tests/data` — Expected: 4 passed.

- [ ] **Step 5: `scripts/build-data.ts` yaz**

`world-atlas/countries-50m.json` içindeki `objects.countries` özelliklerinin sayısal `id`'si → `i18n-iso-countries` `numericToAlpha3` → ISO3. Türkçe ad: `registerLocale(tr)` + `getName(a3, 'tr')`, yoksa özelliğin `properties.name`'i. Dünya Bankası göstergeleri (`https://api.worldbank.org/v2/country/all/indicator/<KOD>?format=json&per_page=20000&mrnev=1`): `SP.POP.TOTL`→population, `NY.GDP.MKTP.CD`→gdp, `SL.UEM.TOTL.ZS`→unemployment, `MS.MIL.XPND.GD.ZS`→militaryPctGdp, `MS.MIL.TOTL.P1`→armedForces, `GC.DOD.TOTL.GD.ZS`→debtPctGdp. Satırlar `countryiso3code` ile eşleşir. `toCountry` null dönmeyenler `name`'e göre `localeCompare(…, 'tr')` ile sıralanır. `{ countries, numericToId }` `public/data/countries.json`'a yazılır. Ağ hatası olursa betik anlaşılır bir mesajla çıkış kodu 1 verir.

- [ ] **Step 6: Betiği çalıştır** — Run: `npm run data` — Expected: "N ülke yazıldı" çıktısı ve N ≥ 170; dosyada `TUR` adı "Türkiye".

- [ ] **Step 7: Commit** — `git add -A && git commit -m "Açık veriden ülke verisi"`

---

### Task 4: Harita — eşleme, tıklama ve Canvas çizimi

**Files:**
- Create: `src/map/geo.ts`, `src/map/renderer.ts`
- Test: `tests/map/geo.test.ts`

**Interfaces:**
- Consumes: `CountryFile['numericToId']` (Task 3), `GameState` (Task 1)
- Produces:
```ts
// geo.ts
import type { Feature, Geometry } from 'geojson';
import type { Topology } from 'topojson-specification';
export interface MapCountry { feature: Feature<Geometry>; countryId: string | null }
export function joinFeatures(topology: Topology, numericToId: Record<string, string>): MapCountry[];
export function pickCountry(map: MapCountry[], lonLat: [number, number] | null): string | null;
// renderer.ts
export function createMapView(canvas: HTMLCanvasElement, map: MapCountry[], opts: { onSelect(id: string): void }):
  { render(state: GameState, selectedId: string | null): void };
```

- [ ] **Step 1: Başarısız testleri yaz**

Testte elle küçük bir topology kur (`topojson-client`'ın beklediği yapı) ya da `joinFeatures`'ı world-atlas'ın gerçek 50m dosyasıyla çağır:
```ts
it('bilinen sayısal kod ISO3 ile eşleşir, bilinmeyen null olur', () => {
  const m = joinFeatures(world50m as any, { '792': 'TUR' });
  expect(m.find(x => x.feature.id === '792')?.countryId).toBe('TUR');
  expect(m.filter(x => x.countryId === null).length).toBeGreaterThan(0);
});
it('noktayı içeren ülkeyi bulur, boşlukta ve id yoksa null', () => {
  // saat yönünde kare: d3-geo dış halkayı saat yönünde bekler
  const sq = (id: string | null, x: number): MapCountry => ({ countryId: id, feature: { type: 'Feature', properties: {},
    geometry: { type: 'Polygon', coordinates: [[[x, 0], [x, 10], [x + 10, 10], [x + 10, 0], [x, 0]]] } } });
  const map = [sq('AAA', 0), sq(null, 20)];
  expect(pickCountry(map, [5, 5])).toBe('AAA');
  expect(pickCountry(map, [25, 5])).toBeNull();   // K. Kıbrıs gibi kodsuz bölge
  expect(pickCountry(map, [50, 50])).toBeNull();
  expect(pickCountry(map, null)).toBeNull();
});
```

- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/map` — Expected: FAIL.

- [ ] **Step 3: `geo.ts`'i uygula** (`topojson-client` `feature`, `d3-geo` `geoContains`).

- [ ] **Step 4: Geçtiğini doğrula** — Run: `npx vitest run tests/map` — Expected: 2 passed.

- [ ] **Step 5: `renderer.ts`'i uygula** (görsel; birim testi yok, Task 7'de elle doğrulanır)

`geoNaturalEarth1().fitSize` ile tuvale sığdır, `geoPath(projection, ctx)`. `d3-zoom` (ölçek 1–12) dönüşümünü tuvale uygular. Tıklamada fare konumu dönüşümle geri çevrilip `projection.invert` → `pickCountry`; null değilse `onSelect`. Renkler: oyuncu ülkesi vurgu rengi, seçili ülke kalın kenar, `countryId === null` gri ve tıklanamaz, diğerleri nötr ton. Çizim yalnızca `render` çağrılınca ve zoom olayında yapılır. Görsel stil özgün olmalı.

- [ ] **Step 6: Commit** — `git add -A && git commit -m "Harita eşleme, seçim ve çizim"`

---

### Task 5: Oyun döngüsü ve hız

**Files:**
- Create: `src/game/loop.ts`
- Test: `tests/game/loop.test.ts`

**Interfaces:**
- Produces:
```ts
export type Speed = 0 | 1 | 2 | 4;
export class GameLoop {
  constructor(opts: { onDays(days: number): void; msPerDay?: number /* 1000 */; maxDaysPerFrame?: number /* 10 */ });
  get speed(): Speed;
  setSpeed(s: Speed): void;
  frame(nowMs: number): void; // requestAnimationFrame zaman damgasıyla çağrılır
}
```

- [ ] **Step 1: Başarısız testleri yaz**
```ts
const setup = () => { const days: number[] = []; const l = new GameLoop({ onDays: d => days.push(d) }); return { l, days }; };
it('duraklatılmışken gün geçmez', () => { const { l, days } = setup(); l.frame(0); l.frame(5000); expect(days).toEqual([]); });
it('2x hızda 1 saniyede 2 gün', () => { const { l, days } = setup(); l.setSpeed(2); l.frame(0); l.frame(1000); expect(days).toEqual([2]); });
it('kesirli birikim kaybolmaz', () => { const { l, days } = setup(); l.setSpeed(1); l.frame(0); l.frame(600); l.frame(1200); expect(days).toEqual([1]); });
it('dev zaman farkında kare başına en fazla 10 gün, fazlası atılır', () => {
  const { l, days } = setup(); l.setSpeed(4); l.frame(0); l.frame(60000); l.frame(60016); expect(days).toEqual([10]);
});
it('duraklatmadan çıkınca biriken süre patlamaz', () => {
  const { l, days } = setup(); l.setSpeed(1); l.frame(0); l.setSpeed(0); l.frame(30000); l.setSpeed(1); l.frame(30500); l.frame(31000); expect(days).toEqual([]); l.frame(31500); expect(days).toEqual([1]);
});
```

- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/game` — Expected: FAIL.
- [ ] **Step 3: `GameLoop`'u uygula.** İlk kare ve `setSpeed` sonrası ilk kare yalnızca zamanı kaydeder.
- [ ] **Step 4: Geçtiğini doğrula** — Run: `npx vitest run tests/game` — Expected: 5 passed.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "Oyun döngüsü ve hız"`

---

### Task 6: Arayüz bileşenleri

**Files:**
- Create: `src/ui/format.ts`, `src/ui/startScreen.ts`, `src/ui/hud.ts`, `src/ui/countryPanel.ts`, `src/ui/economyPanel.ts`, `src/ui/logPanel.ts`, `src/ui/sourcesScreen.ts`
- Test: `tests/ui/format.test.ts`, `tests/ui/components.test.ts` (dosya başında `// @vitest-environment jsdom`)

**Interfaces:**
- Consumes: `Country`, `Change`, `LogEntry`, `GameState`, `SpendingKey`, `START_DATE` (Task 1), `Speed` (Task 5)
- Produces:
```ts
// format.ts
export function formatDate(day: number): string;      // 0 → '1 Ocak 2025'
export function formatMoney(usd: number): string;     // Bin / Mn / Mr / Tn, 2 ondalık, ' $' sonek
export function formatPct(ratio: number): string;     // 0.253 → '%25,3'
export function normalizeSearch(s: string): string;   // küçük harf, Türkçe harfler ASCII'ye
// bileşenler
export function createStartScreen(countries: Country[], onPick: (id: string) => void): HTMLElement;
export function createHud(h: { onSpeed(s: Speed): void; onSources(): void }): { el: HTMLElement; update(state: GameState, speed: Speed): void };
export function createCountryPanel(): { el: HTMLElement; update(country: Country | null): void };
export function createEconomyPanel(h: { onTax(rate: number): void; onSpending(key: SpendingKey, value: number): void }):
  { el: HTMLElement; update(country: Country, changes: Change[]): void };
export function createLogPanel(): { el: HTMLElement; update(log: LogEntry[]): void };
export function createSourcesScreen(onClose: () => void): HTMLElement;
```

- [ ] **Step 1: Başarısız testleri yaz**

`format.test.ts`:
```ts
expect(formatDate(0)).toBe('1 Ocak 2025');
expect(formatDate(365)).toBe('1 Ocak 2026');
expect(formatMoney(1_234_000_000_000)).toBe('1,23 Tn $');
expect(formatMoney(5_600_000_000)).toBe('5,60 Mr $');
expect(formatMoney(-3_000_000)).toBe('-3,00 Mn $');
expect(formatMoney(950)).toBe('950 $');
expect(formatPct(0.253)).toBe('%25,3');
expect(normalizeSearch('Türkiye')).toBe('turkiye');
expect(normalizeSearch('ŞİLİ')).toBe('sili');
expect(normalizeSearch('Iğdır')).toBe('igdir');
```
`components.test.ts`:
```ts
it('başlangıç ekranı arama ve seçim', () => {
  const picked: string[] = [];
  const el = createStartScreen([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'CHL', name: 'Şili' })], id => picked.push(id));
  const input = el.querySelector('input')!; input.value = 'turk'; input.dispatchEvent(new Event('input'));
  const items = [...el.querySelectorAll('li')].filter(li => !li.hidden);
  expect(items.map(li => li.textContent)).toEqual([expect.stringContaining('Türkiye')]);
  items[0].click(); expect(picked).toEqual(['TUR']);
});
it('HUD tarih gösterir ve hız düğmesi çalışır', () => {
  const speeds: number[] = [];
  const hud = createHud({ onSpeed: s => speeds.push(s), onSources: () => {} });
  hud.update({ ...createGame([makeCountry({ id: 'TUR' })], 'TUR'), day: 31 }, 1);
  expect(hud.el.textContent).toContain('1 Şubat 2025');
  [...hud.el.querySelectorAll('button')].find(b => b.textContent === '2x')!.click();
  expect(speeds).toEqual([2]);
});
it('ekonomi paneli kaydırıcı değeri oran olarak bildirir ve nedenleri yazar', () => {
  const taxes: number[] = [];
  const p = createEconomyPanel({ onTax: r => taxes.push(r), onSpending: () => {} });
  p.update(makeCountry(), [{ stat: 'stability', delta: -0.12, reasons: [{ label: 'Vergi yükü', amount: -0.12 }] }]);
  const slider = p.el.querySelector<HTMLInputElement>('input[name="tax"]')!;
  slider.value = '40'; slider.dispatchEvent(new Event('input'));
  expect(taxes).toEqual([0.4]);
  expect(p.el.textContent).toContain('Vergi yükü');
});
it('ülke paneli boşken yönlendirme gösterir', () => {
  const p = createCountryPanel(); p.update(null); expect(p.el.textContent).toContain('Bir ülke seç');
});
it('günlük en yeni kaydı üstte gösterir', () => {
  const p = createLogPanel(); p.update([{ day: 0, countryId: 'A', text: 'eski' }, { day: 5, countryId: 'A', text: 'yeni' }]);
  expect(p.el.querySelector('li')!.textContent).toContain('yeni');
});
it('kaynaklar ekranı atıfları içerir', () => {
  const t = createSourcesScreen(() => {}).textContent!;
  expect(t).toContain('Dünya Bankası'); expect(t).toContain('CC BY 4.0'); expect(t).toContain('Natural Earth');
});
```

- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/ui` — Expected: FAIL.
- [ ] **Step 3: Bileşenleri uygula.** Kaydırıcılar yüzde tamsayı (vergi 0–60, harcamalar 0–30) ve 100'e bölünerek bildirilir. Ekonomi paneli her `Change` için "İstikrar −0,12" başlığı ve altında nedenleri, büyükten küçüğe sıralı gösterir. `update` çağrısı, kullanıcının o anda sürüklediği kaydırıcının değerini ezmemeli (`document.activeElement` kontrolü).
- [ ] **Step 4: Geçtiğini doğrula** — Run: `npx vitest run` — Expected: tümü PASS.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "Arayüz bileşenleri"`

---

### Task 7: Bağlama ve tarayıcıda doğrulama

**Files:**
- Create: `src/data/load.ts`, `src/style.css`
- Modify: `src/main.ts`, `index.html`

**Interfaces:**
- Consumes: Task 1–6'daki her şey
- Produces: `export async function loadGameData(): Promise<CountryFile & { topology: Topology }>` (`fetch('/data/countries.json')` ve `import world from 'world-atlas/countries-50m.json'`)

- [ ] **Step 1: `main.ts`'i yaz.** Akış: veri yükle → başlangıç ekranı → seçimde `createGame(countries, id)` → oyun ekranı. Yerleşim: sol tarafta harita (tuval pencereyi doldurur, yeniden boyutlanır), üstte HUD, sağda panel (seçili ülke bilgisi + oyuncunun ekonomi paneli), altta günlük. `GameLoop`, `requestAnimationFrame` ile beslenir. `onDays(n)` içinde `tick` n kez uygulanır ve ardından tek bir yeniden çizim yapılır. Panel olayları `setTaxRate`/`setSpending`'i çağırır. Boşluk tuşu duraklatır/devam ettirir. Veri yüklenemezse ekranda Türkçe hata mesajı gösterilir.
- [ ] **Step 2: Tip denetimi ve testler** — Run: `npm run build && npm test` — Expected: hatasız derleme, tüm testler PASS.
- [ ] **Step 3: Tarayıcıda elle doğrula** — `npm run dev`, sayfayı aç: "turk" ara → Türkiye'yi seç → harita yüklenir ve Türkiye vurgulu; 4x'te 30 saniye oynat → tarih ilerler, konsolda hata yok; vergiyi %55'e çek → birkaç gün içinde istikrar nedenlerinde "Vergi yükü" görünür; kodsuz bir bölgeye (ör. K. Kıbrıs) tıkla → hiçbir şey olmaz; Kaynaklar ekranını aç/kapat.
- [ ] **Step 4: Commit** — `git add -A && git commit -m "Oyunu bağla: ilk oynanabilir sürüm"`
