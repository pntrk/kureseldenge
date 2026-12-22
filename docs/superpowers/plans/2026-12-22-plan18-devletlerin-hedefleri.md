# Devletlerin Hedefleri Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Her yapay zekâ ülkesinin davranışını yöneten, oyuncunun görüp kullanabildiği ölçülebilir bir hedefi olması.

**Architecture:** Yeni `src/sim/ambition/` klasörü: `catalog.ts` (sabitler ve metin), `measure.ts` (her türün ölçüsü: ilerleme, bitti, anlamsız), `engine.ts` (seçim, adım, kayıttan dönüş), `player.ts` (öğren, ifşa, destek). `ai.ts` hedefi okuyup eşiklerini gevşetir. Arayüz: ülke kartında satır ve alt görünüm, harita modu, Hedefler penceresinde liste.

**Tech Stack:** TypeScript strict, Vite, Vitest, düz DOM, canvas.

**Spec:** docs/superpowers/specs/2026-12-22-devletlerin-hedefleri-design.md

## Global Constraints

- Simülasyon saf ve tohumludur; hedef kodu `state.rng` değiştirmez, `Math.random`/`Date` kullanmaz.
- `state.personalities` yoksa hedef sistemi çalışmaz; tutumsuz oyunlar birebir eskisi gibi yürür.
- Eski kayıtlar açılır: `ambitions` isteğe bağlıdır; bozuk kayıt atılır, oyun açılır.
- Türkçe metinde ülke adına ek getirilmez ("Hedef: Japonya", "Japonya geçildi").
- Bedeller sermaye tablosundan geçer: öğren 10, ifşa 14, destek 16 (zorluk katsayısıyla).
- Ağır testlerin sınırları değişmez. Test silinmez, atlanmaz.
- Yeni düğmeler dokunmatikte en az 44 piksel; tek basış kuralı (`createPressGuard`) geçerli.

## Review Focus

1. **Hedefteki ülke yok olur, uydu olur ya da oyuncu tarafından ilhak edilir:** hedef ertesi turda düşer; ekranda "undefined", haritada boşta ok kalmaz. (Task 1, 5)
2. **Oyuncunun kendisi hedefteyken:** ilk yıl dokunulmazlığı sürer; niyet gizliyse uyarı hedefi ele vermez. (Task 2, 4)
3. **Aynı niyeti iki kez öğrenmek, ifşa etmek ya da desteklemek:** ikinci basış sermaye almaz. (Task 3)
4. **Destek verilen ülke hedefini bırakırsa ya da değiştirirse:** destek yeni hedefe taşınmaz; ödül verilmez. (Task 3)
5. **Hedef oyuncunun müttefikiyse:** destek karosu müttefike karşı uyarır (kilitli), ifşa açıktır. (Task 3)

---

### Task 1: Hedefin kendisi

**Files:** Create: `src/sim/ambition/{catalog,measure,engine}.ts`, `tests/sim/ambition/engine.test.ts` · Modify: `src/sim/types.ts`, `src/sim/game.ts`, `src/sim/military/combat.ts` (ilhak), `src/game/storage.ts`

**Interfaces (Produces):**
- `types.ts`: `AmbitionKind = 'dominate' | 'contain' | 'shelter' | 'surpass' | 'selfRely' | 'circle'`; `Ambition { kind; target: string | null; since: number; base: number; good?: GoodId; known?: true; exposed?: number; backed?: true }`; `AmbitionState { active: Record<string, Ambition>; rest: Record<string, number> }`; `GameState.ambitions?: AmbitionState`.
- `catalog.ts`: `AMBITIONS: Record<AmbitionKind, { name; secret: boolean; summary }>`, `AMBITION_DAYS = 1825`, `REST_DAYS = 120`, `CONTAIN_TARGET = 3`, `CIRCLE_GAIN = 3`, `SELF_RELY_NEED = 0.2`.
- `measure.ts`: `measure(state, id, a): { progress: number; done: boolean; void: boolean; detail: string }`; `protection(state, id): number`; `containers(state, id, rival): string[]`; `regionPartners(state, id): number`.
- `engine.ts`: `chooseAmbition(state, id): Ambition | null`, `stepAmbition(state, id): GameState` (ülkenin 30 günlük turunda), `ambitionOf(state, id): Ambition | null`, `restoreAmbitions(raw, state): AmbitionState | undefined`, `dropAmbitions(a, victim)`.

- [ ] Test: her tür için seçilme koşulu; ölçü ile bitiş; hedef yok olunca düşme; 5 yıl sınırı; 120 gün dinlenme; ulaşınca +4 istikrar/destek ve rakibe −8 ilişki, günlük kaydı; `rng` değişmez; tutumsuz oyunda `ambitions` yok; kayıt gidip gelir, bozuk kayıt atılır. → FAIL → uygula → PASS → commit "Devletlerin hedefleri: seçim ve ölçü".

### Task 2: Hedef davranışı yönetir

**Files:** Modify: `src/sim/ai.ts`, `src/sim/diplomacy/actions.ts` · Test: `tests/sim/ambition/behavior.test.ts` · Script: `scripts/trade-balance.ts` (hedef sayaçları)

- `dominate`: tur başına hedefle ilişki −1,5; `warHate + 12`, `warRatio × 0,88` (destekli × 0,8; ifşa edildikten sonraki 365 gün tersine −10 ve × 1,25); hedefle saldırmazlık/ittifak aramaz.
- `contain`: rakibin ilişkisi ≥ 5 olan, rakibe uzak komşusuna garanti; anlaşmada bu komşular önce.
- `shelter`: `protectorFor(state, id)`; koruyucu yapay zekâysa ve ilişkisi ≥ 25 ise ya da tehditle ilişkisi ≤ −20 ise garanti verir; oyuncuysa teklif (`kind: 'protect'`, "Koruma isteği").
- `surpass`: savaşta değilken her tur 0,005 askerîden altyapıya (askerî ≥ 0,015, altyapı ≤ 0,08).
- `selfRely`: yerli üretim eşiği o malda 0,2 ve hazine 2 kat.
- `circle`: anlaşmada bölgesi önce.

- [ ] Test: her davranış hedefi olan ve olmayan ikiz dünyada fark eder. Ölçüm: 4 tohum, sonra 16 tohum; tasarımın ölçütleri. Commit "Yapay zekâ hedefinin peşinden gider".

### Task 3: Oyuncunun üç kolu

**Files:** Create: `src/sim/ambition/player.ts`, `tests/sim/ambition/player.test.ts` · Modify: `src/sim/diplomacy/{actions,geopolitics}.ts`, `src/sim/types.ts`

**Interfaces (Produces):** `ambitionKnown(state, id): boolean`; `learnBlock/exposeBlock/backBlock(state, id): string | null`; `learnAmbition/exposeAmbition/backAmbition(state, id): GameState`; `DiplomaticActionKind` += `'probe' | 'expose' | 'back'`; `IncomingProposalKind` += `'protect'`.

- [ ] Test: bedel bir kez; ittifak, istihbarat, blok, elçi bilinir kılar; ifşanın bütün etkileri; destek etkisi ve ödülü; Review Focus 3–5; koruma isteği kabulü garanti verir. Commit "Niyet öğrenme, ifşa ve destek".

### Task 4: Ülke kartı, danışman, günlük

**Files:** Create: `src/game/ambitions.ts` (`ambitionLine(state, id): AmbitionLine | null`), `src/ui/ambitionRow.ts` · Modify: `src/game/{tiles,outcome,advisor,actionCards}.ts`, `src/ui/{countryCard,countryActions,logPanel}.ts`, `src/main.ts`, CSS · Tests: `tests/game/ambitions.test.ts`, `tests/ui/countryCard.test.ts`

- [ ] Test: gizli niyet adını sızdırmaz (metin, `title`, `aria-label`); satıra basınca alt görünüm; Esc kapatır; karolar bedel ve etkisiyle; danışmanın iki kuralı. Commit "Ülke kartında niyet".

### Task 5: Niyetler haritası ve Hedefler penceresi

**Files:** Create: `src/map/ambitionLayer.ts` · Modify: `src/map/renderer.ts`, `src/ui/{mapControls,goalsModal}.ts`, `src/main.ts`, CSS · Tests: `tests/map/ambitionLayer.test.ts`, `tests/ui/{goals,mapControls}.test.ts`

- [ ] `ambitionArrows(state, selected): { from; to; kind; progress; strong }[]`: yalnız bilinenler, iki ucu da haritada; en çok 40. Commit "Niyetler haritası ve dünyanın hedefleri".

### Task 6: Ölçüm ve inceleme

- [ ] 16 tohum, hız, ağır test, sekiz genişlik, uçtan uca akış, duman testi, bağımsız inceleme, düzeltmeler, gönderme.
