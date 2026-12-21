# Plan 11: Oynanış ve sunum turu

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Oyuna kazanma tanımı (üç zafer yolu), hedefler ve gidişat ekranı, tohumdan türeyen yapay zekâ kişilikleri, danışman ve bildirimler eklemek.

**Architecture:** Zafer ve kişilik kuralları `src/sim` içinde saf ve rastgelelik tüketmeyen modüller olur. Danışman ve bildirim kuralları `src/game` içinde saf fonksiyonlardır. Arayüz parçaları `src/ui` içinde bağımsız bileşenlerdir. `main.ts` yalnızca bağlar.

**Tech Stack:** TypeScript (strict), Vitest + jsdom, mevcut `h()` DOM yardımcısı, SVG çizgi grafik.

**Spec:** `docs/superpowers/specs/2026-12-22-oynanis-derinligi-design.md`

## Global Constraints

- Arayüz metinleri Türkçe.
- Kodda ve commitlerde araç veya model kimliği yok. Commit sonuna proje trailer'ı eklenir.
- Yeni simülasyon kodu `state.rng`'yi okumaz ve ilerletmez. Tohumlu mevcut testlerin akışı değişmez.
- Yeni `GameState` alanları (`victory`, `personalities`) isteğe bağlıdır. Eski kayıtlar ve testlerdeki durumlar onlarsız çalışır.
- Kişilikler yalnızca `createGame(..., { personalities: true })` ile açılır; `balanced` değerleri bugünkü sabitlerle aynıdır (−70, 3).
- Web ve masaüstü çalışır. `desktop:smoke` 0 konsol hatasıyla geçer. Testler önce yazılır.
- Performans dosyası (`tests/sim/perf.test.ts`) ayrı koşar ve geçmelidir.

## Review Focus

1. **Eski kayıt:** `victory` ve `personalities` alanları olmayan sürüm 5 kayıt açılır. Hedefler penceresi ve zafer adımı çökmez; temel çizgi o anki değerlerden kurulur.
2. **Kendiliğinden zafer yok:** ABD gibi büyük paylı bir ülke ilk gün kazanmaz (hedef +5 puan). Küçük ülkede hedef 1,5 kat. Oyun başındaki bağlı topraklar hegemonyaya sayılmaz.
3. **Zafer ekranı bir kez açılır:** "Oynamaya devam et" oyunu sürdürür. Kazanılmış bir oyun yeniden yüklenince ekran tekrar çıkmaz.
4. **Yağmur ve titreme yok:** 4x hızda bildirimler en fazla 4 kart. Danışman kartı öneri kümesi değişmedikçe yeniden kurulmaz.
5. **Kişilikler dünyayı bozmaz:** Gerçek veride 3 tohumda savaş ve anlaşma akışı sürer (mevcut durgunluk ölçütü). Oyuncuya yapılan anlaşma tekliflerindeki tutum etkisi ±15 ile sınırlı ve gerekçe listesinde görünür.

---

### Task 1: Zafer yolları (simülasyon)

**Files:**
- Create: `src/sim/victory.ts`
- Modify: `src/sim/types.ts` (`GameState.victory?: VictoryState`), `src/sim/game.ts` (`createGame` kurar, `tick` sonunda `stepVictory`)
- Test: `tests/sim/victory.test.ts`

**Interfaces:**
- Produces:
  - `type VictoryPath = 'economic' | 'hegemony' | 'peace'`
  - `interface VictoryState { baseShare: number; baseAnnexed: string[]; streaks: { economic: number; peace: number }; achieved: { path: VictoryPath; day: number } | null }`
  - Sabitler: `VICTORY_HOLD_DAYS = 365`, `HEGEMONY_TARGET = 3`, `PEACE_PARTNERS_TARGET = 10`
  - `VICTORY_NAMES: Record<VictoryPath, string>` (Ekonomik Yükseliş, Hegemonya, Barış Mimarı)
  - `economicTarget(baseShare: number): number`
  - `initVictory(state: GameState): VictoryState`
  - `victoryProgress(state: GameState): VictoryProgress[]`; `VictoryProgress = { path; name; rule; met: boolean; streak: number; progress: number /*0..1*/; detail: string }`
  - `stepVictory(state: GameState): GameState`

- [ ] Testleri yaz:
  - `economicTarget`: 0,01 → 0,015; 0,26 → 0,31.
  - `initVictory`: `baseShare` oyuncu payı; `baseAnnexed` başlangıçta oyuncuya bağlı topraklar.
  - Ekonomik: koşul sağlanınca sayaç artar, bozulunca 0. 365. günde `achieved = { path: 'economic', day }` ve oyuncu için "Zafer:" günlük kaydı.
  - Barış: 10 ortak ve savaş yokken sayaç artar; savaş sayacı sıfırlar.
  - Hegemonya: 2 ilhak + 1 uydu → anında zafer. Başlangıçtaki bağlı topraklar sayılmaz.
  - Kazanıldıktan sonra sayaçlar donar.
  - `tick` `victory` kurar. Oyuncusuz oyunda `victory` yoktur.
  - `victoryProgress` 3 kayıt döner, ilerleme [0, 1] aralığında. `victory` alanı yokken de çalışır.
- [ ] Testlerin başarısız olduğunu gör.
- [ ] Uygula. `stepVictory`, `state.victory` yoksa `initVictory` ile tembel kurar. Zafer kazanılmışsa durumu aynen döndürür.
- [ ] Hedef testler ve tüm takım geçer. Commit: "Zafer yolları: ekonomik yükseliş, hegemonya, barış mimarı".

### Task 2: Hedefler penceresi, zafer ekranı ve zafer başarımları

**Files:**
- Create: `src/ui/goalsModal.ts`
- Modify: `src/ui/gameOver.ts` (zaferde "Oynamaya devam et"), `src/ui/hud.ts` ("Hedefler" düğmesi), `src/main.ts` (H kısayolu, pencere yenileme, zafer geçişi), `src/game/achievements.ts` (3 yeni başarım), `docs/steam.md`, `src/style.css`
- Test: `tests/ui/goals.test.ts`, `tests/ui/gameOver.test.ts` (varsa genişlet), `tests/game/achievements.test.ts`

**Interfaces:**
- Consumes: `victoryProgress`, `VICTORY_NAMES` (Task 1)
- Produces:
  - `createGoalsModal(state: GameState, history: HistorySample[], opts: { onClose(): void }): { el: HTMLElement; update(state: GameState, history: HistorySample[]): void }`. Task 6 gidişat bölümünü buraya ekler.
  - `showGameOver(root, game, text, onRestart, summary?, onContinue?)`: `onContinue` verilirse "Oynamaya devam et" düğmesi kaplamayı kaldırır, `inert`'i açar ve `onContinue`'yu çağırır.
  - Başarımlar: `ECONOMIC_VICTORY` (Ekonomik Yükseliş), `HEGEMONY_VICTORY` (Hegemonya), `PEACE_VICTORY` (Barış Mimarı). Yalnızca `prev.victory?.achieved` boşken `next`'te o yol kazanılınca açılır.

- [ ] Testleri yaz:
  - Pencere 3 kart, `role=progressbar` ve `aria-valuenow` içerir. Kazanılmışsa "Zafer:" bandı görünür.
  - `update` ilerlemeyi değiştirir.
  - Zaferde devam düğmesi `onContinue` çağırır ve kaplamayı kaldırır.
  - Başarım listesi 9 kimlik içerir; zafer başarımı geçişte bir kez açılır.
- [ ] Başarısız olduğunu gör, uygula, geçir.
- [ ] Ana akış: zafer geçişinde oyun durur ve ses çalar; `saveGame('autosave')`; zafer ekranı açılır. Devam ederse hız geri gelir. Zafer, kayıt yeniden yüklenince ekran açmaz.
- [ ] Tarayıcıda kontrol: Hedefler (H) açılıyor, 1024 px genişlikte üst çubuk taşmıyor.
- [ ] Commit: "Hedefler penceresi, zafer ekranı ve zafer başarımları".

### Task 3: Yapay zekâ kişilikleri

**Files:**
- Create: `src/sim/personality.ts`
- Modify: `src/sim/types.ts` (`GameState.personalities?: Record<string, PersonalityId>`), `src/sim/game.ts` (`createGame` 8. parametre `options: { personalities?: boolean } = {}`), `src/sim/ai.ts` (kara savaşı eşikleri), `src/sim/diplomacy/treaties.ts` (`evaluateProposal` gerekçesi), `src/game/storage.ts` (eski kayda atama), `src/ui/countryPanel.ts` ("Tutum" satırı), `src/main.ts`
- Test: `tests/sim/personality.test.ts`, `tests/sim/perf.test.ts` (kişilikler açıkken durgunluk ölçütü)

**Interfaces:**
- Produces:
  - `type PersonalityId = 'balanced' | 'expansionist' | 'pacifist' | 'mercantile'`
  - `PERSONALITIES: Record<PersonalityId, { name: string; description: string; warHate: number; warRatio: number; treatyBias: number; tradeBias: number }>`. Değerler tasarımdaki tablodan; balanced = (−70, 3, 0, 0).
  - `assignPersonalities(ids: string[], seed: number): Record<string, PersonalityId>`: karma tabanlı, ~%40 balanced, %20 her biri.
  - `personalityOf(state: GameState, id: string): PersonalityId`: yoksa `'balanced'`.
  - `ECONOMIC_TREATIES: ReadonlySet<TreatyType>` (trade, customsUnion, energyPact, investment, creditLine).

- [ ] Testleri yaz:
  - Aynı tohum aynı atamayı verir, farklı tohum farklı. 200 kimlikte dört tutum da var, balanced %30–50.
  - Oyuncuya atama yok. Seçenek kapalıyken `personalities` alanı yok.
  - Yayılmacı ülke −60 ilişki ve 2,5 güç oranında komşusuna savaş açar; aynı dünyada dengeli ülke açmaz.
  - `evaluateProposal`'da barışsever alıcı "Tutum: Barışsever" +10 gerekçesi verir; tüccar ticarette +15.
- [ ] Başarısız olduğunu gör, uygula, geçir. Tüm takım ve performans dosyası geçer.
- [ ] Performans dosyasına ekle: kişilikler açıkken 3 tohumda mevcut durgunluk ölçütü.
- [ ] Commit: "Yapay zekâ kişilikleri: tutum savaş ve anlaşma kararlarını değiştirir".

### Task 4: Danışman

**Files:**
- Create: `src/game/advisor.ts`, `src/ui/advisorCard.ts`
- Modify: `src/main.ts`, `src/style.css`
- Test: `tests/game/advisor.test.ts`, `tests/ui/advisor.test.ts`

**Interfaces:**
- Produces:
  - `type AdviceAction = { kind: 'tab'; tab: 'economy' | 'diplomacy' | 'military' | 'tech' } | { kind: 'country'; id: string } | { kind: 'goals' }`
  - `interface Advice { id: string; severity: 'critical' | 'warning' | 'opportunity' | 'info'; title: string; text: string; action: AdviceAction }`
  - `adviseFor(state: GameState, max = 3): Advice[]`: önem sırasıyla.
  - `createAdvisorCard(opts: { onAction(a: AdviceAction): void }): { el: HTMLElement; update(advice: Advice[]): void }`: öneri kimlikleri değişmedikçe DOM aynı kalır; katlanabilir.

- [ ] Testleri yaz: her kural kendi durumunda tetiklenir, sıralama ve `max` doğru, oyuncusuz durumda boş. Kart tıklaması `onAction` çağırır. Aynı öneriyle `update` düğümleri yeniden kurmaz.
- [ ] Başarısız olduğunu gör, uygula, geçir. Main: sekme seç, ülkeye git, hedefleri aç.
- [ ] Commit: "Danışman: durumdan çıkarılan öneriler".

### Task 5: Bildirimler

**Files:**
- Create: `src/game/notifications.ts`, `src/ui/toasts.ts`
- Modify: `src/main.ts` (fark ve başarım bildirimleri), `src/style.css`
- Test: `tests/game/notifications.test.ts`, `tests/ui/toasts.test.ts`

**Interfaces:**
- Produces:
  - `interface GameNotice { id: string; tone: 'alert' | 'good' | 'info'; title: string; text: string; countryId?: string }`
  - `noticesBetween(prev: GameState, next: GameState): GameNotice[]`
  - `createToastHost(opts?: { max?: number; durationMs?: number }): { el: HTMLElement; push(n: { tone; title; text; onClick?(): void }): void; clear(): void }`

- [ ] Testleri yaz:
  - Oyuncuyu içeren savaş başlangıcı ve bitişi, anlaşma imzası ve bitişi, ekonomik ve barış koşulunun ilk sağlanışı. Oyuncuyu içermeyenler bildirim üretmez.
  - Kart sınırı 4; sahte zamanlayıcıyla 6 sn sonra kapanır; tıklama `onClick` çağırır; `aria-live=polite`.
- [ ] Başarısız olduğunu gör, uygula, geçir.
- [ ] Commit: "Bildirimler: savaş, barış, anlaşma, zafer ilerlemesi ve başarımlar".

### Task 6: Gidişat grafikleri ve kısayollar

**Files:**
- Create: `src/ui/lineChart.ts`
- Modify: `src/game/history.ts` (`worldShare?`, seyreltme, en fazla 200 örnek), `src/ui/countryPanel.ts` (kıvılcım grafiği son 52 örnek), `src/ui/goalsModal.ts` (Gidişat bölümü), `src/ui/settingsModal.ts` (Kısayollar), `src/style.css`
- Test: `tests/game/history.test.ts` (varsa genişlet), `tests/ui/lineChart.test.ts`, `tests/ui/settings.test.ts`, `tests/ui/goals.test.ts`

**Interfaces:**
- Produces:
  - `HistorySample.worldShare?: number`
  - `recordHistory`: son 52 örneğe dokunmaz. Toplam 200'ü aşınca eski yarıda her ikinciyi atar.
  - `createLineChart(points: { x: number; y: number }[], opts: { label: string; formatY(v: number): string; formatX(v: number): string; width?: number; height?: number }): SVGSVGElement`

- [ ] Testleri yaz:
  - Seyreltme 200 sınırını korur, son 52 haftalık örnek tam kalır, `worldShare` örneklenir.
  - Grafik N noktalı yol ve biçimli eksen etiketleri üretir; 0 ve 1 noktada çökmez.
  - Ayarlar "Kısayollar" listesini içerir. Hedefler penceresinde 6 grafik başlığı var.
- [ ] Başarısız olduğunu gör, uygula, geçir.
- [ ] Commit: "Gidişat grafikleri ve kısayollar".

## Bitiş kontrolleri

- `npx vitest run --exclude tests/sim/perf.test.ts` → tümü geçer; `npx vitest run tests/sim/perf.test.ts` → geçer.
- `npx tsc --noEmit` → 0; `npm run build` → başarılı; `npm run desktop:smoke` → `ok:true`.
- Tarayıcıda: yeni oyun, Hedefler, danışman ve bildirim kartları görünür, konsol hatası yok.
