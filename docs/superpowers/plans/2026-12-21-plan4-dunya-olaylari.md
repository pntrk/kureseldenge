# Küresel Denge — Plan 4: Dünya Olayları

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tohumlu rastgelelikle oluşan, süreli ve açıklanabilir etkileri olan 10 olay türü; oyuncuyu etkileyen olayların bir kısmı karar penceresiyle oyunu duraklatır.

**Architecture:** Saf, tohumlu RNG durumu `GameState` içinde taşınır (`rng`), böylece aynı tohum + aynı kararlar → aynı olaylar. Olaylar veri tanımlı bir katalogdan (`src/sim/events/catalog.ts`) seçilir; motor (`engine.ts`) her gün olay atar, süreli etkileri `activeEvents` olarak tutar ve ekonomiye `stepEconomy`'nin ek nedenleriyle girer. Karar bekleyen olay `pendingDecision`'dadır; arayüz oyunu duraklatıp pencere gösterir.

**Tech Stack:** Önceki planlarla aynı; yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-12-21-dunya-olaylari-design.md`

## Global Constraints

- `src/sim/**` DOM'suz; Türkçe metin; nedenlerin toplamı = delta; ilişkiler ±100; NaN/Infinity yok.
- Aynı tohum + aynı oyuncu kararları → aynı olaylar (testlerde `Math.random` kullanılmaz).
- Yapay zekâ oyuncu adına karar vermez; oyuncuya karar sorusu en fazla 30 günde bir.
- Düğmeler yalnızca yapı değişince yeniden kurulur; 211 ülkede en kötü yıl < 3 sn.

## Review Focus

1. **Karar beklerken zaman akmaya devam ederse:** `tick` yeni olay atmamalı, aynı karar iki kez sorulmamalı. → Task 3 testi.
2. **Olayın ülkesi ilhak edilirse:** aktif olaylar ve bekleyen karar temizlenir, panel çökmez. → Task 3 testi.
3. **Uç etkiler:** üst üste olaylarda istikrar 0–100, işsizlik 0–50, GSYİH > 0, asker ≥ 0 kalır. → Task 2 testi.
4. **Koşulsuz olay seçimi:** darbe istikrar < 35 ister, sınır olayı ve mülteci komşu ister; uygun ülke yoksa olay atlanır. → Task 2 testi.
5. **Durgunluk kırılmazsa:** gerçek veride 10 yılın her yılında yeni savaş ve yeni anlaşma oluşmalı. → Task 4.

---

## Olay kataloğu (uygulayıcı katsayıları ayarlayabilir; yapı sabit)

| kind | Etiket | Koşul | Anlık etki | Süreli etki | Oyuncu kararı (ilk seçenek = yapay zekânın seçimi) |
|---|---|---|---|---|---|
| earthquake | Deprem | — | GSYİH −%2, istikrar −5 | büyüme −%3/yıl, 180 gün | Uluslararası yardım iste (borç +GSYİH %0,5, istikrar +3) · Kendi kaynaklarınla onar (hazine −GSYİH %1, süreli etki yarıya) · Bir şey yapma |
| crisis | Ekonomik kriz | — | — | büyüme −%4/yıl, 365 gün | Teşvik paketi (borç +GSYİH %3, süreli etki −%1/yıl) · Kemer sıkma (istikrar −8, süreli etki −%2/yıl) |
| boom | Ekonomik patlama | — | — | büyüme +%3/yıl, 365 gün | — |
| govCrisis | Hükümet krizi | — | istikrar −15 | — | Erken seçim (istikrar +5, büyüme −%1/yıl 90 gün) · Sıkıyönetim (istikrar +10, tüm komşularla ilişki −10) |
| coup | Darbe | istikrar < 35 | istikrar = 25, asker −%20 | — | — |
| border | Sınır olayı | komşusu var | rastgele komşuyla ilişki −40 | — | Sert karşılık ver (ilişki −20, istikrar +5) · Özür dile (ilişki +25, istikrar −3) |
| discovery | Kaynak keşfi | — | komşularla ilişki −10 | büyüme +%2/yıl, 730 gün | — |
| refugees | Mülteci dalgası | savaşta ya da istikrarı < 30 olan komşusu var | işsizlik +2, istikrar −5 | — | Sınırı kapat (kaynakla ilişki −15) · Kabul et (kaynakla ilişki +15, istikrar −5) |
| pandemic | Salgın | — | — | büyüme −%2/yıl ve istikrar −0,05/gün, 120 gün | Hayat devam etsin (istikrar −0,05/gün daha) · Karantina (büyüme −%3/yıl daha, istikrar etkisi kalkar) |
| tech | Teknoloji atılımı | — | — | büyüme +%1,5/yıl, 1095 gün | — |

Oranlar: her gün dünyada olay olasılığı 0,1 (≈ ayda 3; ülke eşit olasılıkla, tür ağırlıkla: sınır olayı 3, diğerleri 1); oyuncu için ayrıca günlük 4/365.

---

### Task 1: Tohumlu RNG ve olay durumu

**Files:** Create `src/sim/rng.ts`; Modify `src/sim/types.ts`, `src/sim/game.ts`; Test `tests/sim/rng.test.ts`

**Interfaces — Produces:**
```ts
// rng.ts (mulberry32)
export function nextRandom(rng: number): { value: number; rng: number }; // value ∈ [0,1)
export function pick<T>(rng: number, items: T[]): { item: T; rng: number };      // items boşsa hata atmaz: çağıran kontrol eder
// types.ts
export type EventKind = 'earthquake' | 'crisis' | 'boom' | 'govCrisis' | 'coup' | 'border' | 'discovery' | 'refugees' | 'pandemic' | 'tech';
export interface ActiveEvent { kind: EventKind; countryId: string; start: number; end: number; growth: number; stability: number } // growth yıllık, stability günlük
export interface PendingDecision { kind: EventKind; countryId: string; otherId: string | null; day: number }
// GameState'e: rng: number; activeEvents: ActiveEvent[]; pendingDecision: PendingDecision | null; lastDecisionDay: number
// createGame(..., owners = {}, seed = 1): rng = seed >>> 0 || 1; activeEvents []; pendingDecision null; lastDecisionDay −Infinity yerine -1000
```
- [ ] **Step 1: Testler** — `nextRandom` aynı girdiye aynı çıktı; 10.000 çekimin hepsi [0,1) ve ortalaması 0,45–0,55; `pick` deterministik; `createGame(..., {}, 42).rng === 42`; yeni oyunda `activeEvents` boş, `pendingDecision` null.
- [ ] **Step 2: FAIL doğrula** — `npx vitest run tests/sim/rng.test.ts`
- [ ] **Step 3: Uygula.** `annex` (combat.ts) kaybedenin aktif olaylarını ve ona ait bekleyen kararı temizler.
- [ ] **Step 4: Doğrula** — `npx vitest run && npx tsc --noEmit` — tümü PASS.
- [ ] **Step 5: Commit** — `Tohumlu RNG ve olay durumu`

---

### Task 2: Katalog, etki uygulama ve açıklanabilir süreli etkiler

**Files:** Create `src/sim/events/catalog.ts`, `src/sim/events/apply.ts`; Modify `src/sim/game.ts`; Test `tests/sim/events/apply.test.ts`

**Interfaces — Produces:**
```ts
// catalog.ts
export interface EventOption { label: string } // metin; etkiyi apply.ts uygular
export interface EventDef { kind: EventKind; label: string; weight: number; eligible(state: GameState, id: string): boolean; options: EventOption[] }
export const EVENTS: Record<EventKind, EventDef>;
// apply.ts
export function applyEvent(state: GameState, kind: EventKind, countryId: string, otherId: string | null, option: number): GameState; // option: seçenek sırası (karar yoksa 0)
export function eventOther(state: GameState, kind: EventKind, countryId: string, rng: number): { otherId: string | null; rng: number }; // sınır/mülteci için komşu seçer
export function expireEvents(state: GameState): GameState;     // end ≤ day olanları siler
export function eventGrowth(state: GameState, id: string): Reason[];    // "Olay: Deprem" gibi, yıllık
export function eventStability(state: GameState, id: string): Reason[]; // günlük
```
`applyEvent` katalog tablosundaki anlık etkileri uygular (sınırlar: istikrar 0–100, işsizlik 0–50, asker ≥ 0, GSYİH > 0; hazine yetmezse borç), süreli etkiyi `activeEvents`'e ekler ve günlüğe yazar (oyuncu veya oyuncunun komşusuysa): `"Deprem (Türkiye): GSYİH −%2, istikrar −5"` biçiminde. `tick`: `stepEconomy(c, [...diplomasi, ...askeri, ...eventGrowth], [...askeri, ...eventStability])`, sonra `expireEvents`.
- [ ] **Step 1: Testler** — deprem: GSYİH %2 düşer, istikrar −5, 180 günlük etki, `eventGrowth` etiketi "Olay: Deprem" ve tutarı −0,03; deprem seçenek 1 (kendi kaynakların) hazineyi düşürür ve süreli etkiyi −0,015 yapar; sınır olayı komşuyla ilişkiyi −40 düşürür; `expireEvents` gün dolunca etkiyi siler; darbe istikrar 60'ta uygun değil, 20'de uygun; komşusu olmayan ülkede sınır olayı uygun değil; 20 deprem + 20 darbe üst üste uygulanınca istikrar ≥ 0, asker ≥ 0, GSYİH > 0; `stepEconomy` ile birlikte nedenlerin toplamı = delta.
- [ ] **Step 2–4: FAIL → uygula → PASS** (`npx vitest run && npx tsc --noEmit`)
- [ ] **Step 5: Commit** — `Olay kataloğu ve etkiler`

---

### Task 3: Olay motoru ve oyuncu kararları

**Files:** Create `src/sim/events/engine.ts`; Modify `src/sim/game.ts`; Test `tests/sim/events/engine.test.ts`

**Interfaces — Produces:**
```ts
export const WORLD_DAILY_CHANCE = 0.1;
export const PLAYER_DAILY_CHANCE = 4 / 365;
export const DECISION_SPACING_DAYS = 30;
export function rollEvents(state: GameState): GameState; // pendingDecision varsa hiçbir şey yapmaz
export function resolveDecision(state: GameState, option: number): GameState; // geçersiz seçenek → aynı durum
```
`rollEvents` (tick sonunda, yapay zekâdan sonra): dünya çekimi → ülke `pick`, uygun türler arasından ağırlıklı seçim (uygun tür yoksa olay yok). Oyuncu çekimi → oyuncuya uygun tür. Olay oyuncuya düştüyse, türün seçeneği varsa ve `day − lastDecisionDay ≥ 30` ise `pendingDecision` kurulur (etki uygulanmaz); değilse ilk seçenekle uygulanır. Yapay zekâ ülkelerine her zaman seçenek 0. `resolveDecision` etkiyi seçilen seçenekle uygular, `pendingDecision = null`, `lastDecisionDay = day`.
- [ ] **Step 1: Testler** — aynı tohumla iki 3 yıllık simülasyonun `activeEvents` ve günlüğü aynı, farklı tohumda farklı; 3 yılda dünyada 60–160 olay; oyuncu varken karar bekler hâle gelir ve `rollEvents` o sırada durumu değiştirmez; `resolveDecision(s, 1)` kararı kapatır ve etkiyi uygular, `resolveDecision(s, 9)` aynı durumu döndürür; iki karar arasında en az 30 gün; kararı bekleyen ülke ilhak edilince `pendingDecision` null olur; yapay zekâ ülkesi karar beklemez.
- [ ] **Step 2–4: FAIL → uygula → PASS**
- [ ] **Step 5: Commit** — `Olay motoru ve kararlar`

---

### Task 4: Durgunluk ölçütü ve performans

**Files:** Modify `tests/sim/perf.test.ts`
- [ ] **Step 1: Test ekle** — gerçek veriyle (public/data/countries.json + world-atlas komşulukları + tarihsel ilişkiler + bağımlı topraklar, oyuncu TUR, tohum 7) 10 yıl: her yıl en az bir yeni savaş ve en az bir yeni anlaşma başlar; en kötü yıl < 3 sn.
- [ ] **Step 2: Çalıştır.** Başarısızsa katsayıları (sınır olayı ağırlığı/şiddeti) ayarla; değişikliği kayıt defterine yaz.
- [ ] **Step 3: Commit** — `Olaylar durgunluğu kırar`

---

### Task 5: Arayüz — karar penceresi, harita işaretleri

**Files:** Create `src/ui/decisionDialog.ts`; Modify `src/map/renderer.ts`, `src/main.ts`, `src/style.css`; Test `tests/ui/events.test.ts`

**Interfaces — Produces:**
```ts
export function createDecisionDialog(state: GameState, onChoose: (option: number) => void): HTMLElement; // başlık, açıklama, seçenek düğmeleri
// renderer: son 30 günde başlayan olay yaşayan ülkelere #e3c33b kenar (1,5 px)
```
main: render'da `pendingDecision` varsa döngü duraklatılır ve pencere bir kez gösterilir; seçim `resolveDecision` çağırır, pencere kapanır. Boşluk tuşu pencere açıkken çalışmaz.
- [ ] **Step 1: Testler** — pencere olay etiketini, ülke adını ve tüm seçenekleri gösterir; ikinci seçeneğe tıklama `onChoose(1)` çağırır.
- [ ] **Step 2–4: FAIL → uygula → PASS** (`npm run build && npm test`)
- [ ] **Step 5: Tarayıcıda doğrula** — Türkiye ile 4x'te oyna: günlükte olaylar görünür, haritada sarı kenarlar belirir, karar penceresi gelince oyun durur, seçim sonrası devam eder; ekonomi panelinde "Olay: …" nedeni görünür; konsolda hata yok.
- [ ] **Step 6: Commit** — `Olay arayüzü`
