# Seçimler — uygulama planı

**Spec:** `docs/superpowers/specs/2026-12-23-secimler-design.md`

**Goal:** Seçimi görülen, oynanan ve dünyayı değiştiren bir olay yapmak.

**Architecture:** Saf çekirdek `src/sim/elections/` (takvim, sonuç, vaat, taraf); `stepPolitics` seçim gününde ona danışır. Durum `GameState.elections` alanında; yoksa eski davranış. Görünüm `src/game/elections.ts`, ekran `src/ui/electionsModal.ts` ve `src/ui/electionNight.ts`.

## Global Constraints

- `state.rng` tüketilmez; `personalities` yoksa ya da oyuncu yoksa oyuncu payı kapalı, tutumsuz dünyada her şey bugünkü gibi.
- Eski kayıt açılır; bozuk alan ayıklanır.
- Kişiler için yansız dil; metinler Türkçe; ad en çok dört kelime.
- Ağır testlerin eşikleri değişmez.

## Review Focus

1. Seçim günü savaş, ilhak, devrim ya da oyunun bittiği günle çakışır: çökme yok, seçim iki kez yapılmaz, ertelenen seçim barıştan sonra yapılır.
2. Vaat verilip ülke kaybedilir, erken seçim çağrılır, borç/GSYİH anlamsızlaşır ya da vaadin günü oyun kapalıyken geçer: vaat bir kez sonuçlanır.
3. Taraf tutulan ülke seçimden önce haritadan silinir, rejimi değişir ya da oyuncuyla savaşa girer: kayıt temizlenir.
4. Eski kayıt ve karışık dünya: takvim atlanmış seçimleri yağdırmaz; sıradaki seçim geleceğe düşer.
5. Aynı gün seçim gecesi, karar, kriz, yıl sonu raporu: sıra bozulmaz, oyun kilitli kalmaz, pencere iki kez açılmaz.

---

### Task 1: Takvim, sonuç, iktidar değişimi

**Files:** Create `src/data/elections2025.ts`, `src/sim/elections/engine.ts`, `tests/sim/elections.test.ts`; Modify `src/sim/politics.ts`, `src/sim/startWorld.ts`, `src/data/startWorld.ts`, `src/sim/types.ts`, `src/sim/yearbook.ts`, `src/game/yearReport.ts`.

**Interfaces (Produces):**
- `ELECTIONS_2025: string` satırları `ÜLKE YYYY-AA-GG yıl`; `parseElections(): Record<string, { day: number; every: number }>`.
- `Country.electionEvery?: number` (gün); `StartWorld.elections`.
- `electionShare(state, id): number` (destek ± `SWING` 5), `neededShare(regime): number`.
- `postponed(state, id): boolean`; `POSTPONE_DAYS` 90.
- `newTemper(state, id): PersonalityId`; `turnover(state, id): GameState` (tutum, hedef, ilişki).
- `ElectionResult { id; day; share; needed; won; temper? }`, `ElectionsState { promise?; calledAt?; backed; past }`, `GameState.elections?`.

- [ ] Test: bilinen tarihler (USA 2028-11-07, DEU 2025-02-23, TUR 2028-05-07); tablodaki her ülke seçimli rejimde ve gün > 0; yinelenme süresi.
- [ ] Test: UKR savaşta ertelenir, barış olunca 90 gün içinde yapılır.
- [ ] Test: oy destek ± 5, aynı durumda aynı, ülkeler arasında dağılır; tutumsuz dünyada oy = destek.
- [ ] Test: yapay zekâ kaybedince tutum değişir, hedefi silinir, oyuncuyla ilişki %15 sıfıra yaklaşır; kazanınca hiçbiri.
- [ ] Test: yıl raporunda ilk on ekonominin iktidar değişimi.
- [ ] Uygula, hızlı takım, commit.

### Task 2: Vaat, erken seçim, taraf tutma, kayıt

**Files:** Create `src/sim/elections/player.ts`, `tests/sim/electionPlayer.test.ts`; Modify `src/sim/politics.ts`, `src/sim/diplomacy/geopolitics.ts` (sermaye bedelleri `callElection` 15, `endorse` 8), `src/game/storage.ts`.

**Interfaces (Produces):**
- `PROMISES: Record<PromiseKind, { name; find(state, me): { from; goal } | null; measure(state, me): number }>`; `promiseChoices(state): PromiseChoice[]` (en çok 3).
- `promiseBlock(state)`, `makePromise(state, kind)`, `callBlock(state)`, `callElection(state)`, `endorseBlock(state, id)`, `endorse(state, id, side: 1 | -1)`; engel yoksa `null`, engelliyken eylem aynı durumu döndürür.
- `restoreElections(raw, state)`.

- [ ] Test: vaat penceresi 180 gün, bir kez, destek +6; kazanınca `due` = seçim + 365; tutulunca +5/+2, tutulmayınca −10/−3, bir kez; kaybedince düşer.
- [ ] Test: erken seçim koşulları, bedel, 60 gün; sonraki seçim yeni günden sayılır.
- [ ] Test: taraf tutma koşulları, bedel, ±3, +6/−12, sonuçta +15/−10; silinen ülke temizlenir.
- [ ] Test: kayıt geri yüklenir, bozuk alan ayıklanır, eski kayıtta boş başlar.
- [ ] Uygula, hızlı takım, commit.

### Task 3: Ekran

**Files:** Create `src/game/elections.ts`, `src/ui/electionsModal.ts`, `src/ui/electionNight.ts`, `src/elections.css`, `tests/game/elections.test.ts`, `tests/ui/elections.test.ts`; Modify `src/main.ts`, `index.html`, `src/ui/diplomacyPanel.ts`, `src/game/{tiles,actionCards,advisor,notifications}.ts`, `src/ui/countryPanel.ts`.

**Interfaces (Produces):** `electionsView(state, aimed?)`, `createElectionsModal(state, handlers)`, `createElectionNight(state, result, onClose)`, `AdviceAction { kind: 'elections' }`, `WindowCommand 'elections'`.

- [ ] Test: görünüm (kendi seçimi, vaatler, dünya sırası, engeller), pencere düğmeleri, seçim gecesi, bildirimler, kart.
- [ ] Uygula; masaüstü ve telefon görüntüsü; sekiz genişlik; commit.

### Task 4: Ölçüm, inceleme, gönderme

- [ ] Değişim oranı, savaş dengesi (`olc.sh`), günlük süre, ağır testler, smoke, bağımsız inceleme, tek düzeltme turu, birleştirme, gönderme.
