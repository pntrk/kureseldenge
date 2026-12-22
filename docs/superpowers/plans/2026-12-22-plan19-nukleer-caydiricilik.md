# Nükleer Caydırıcılık Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Silahlı ülkeler saldırıyı caydırsın, savaşlar onların kırmızı çizgisinde dursun, program ve şemsiye stratejik kararlar olsun.

**Architecture:** Saf bir `src/sim/nuclear/` modülü: tablo, kalkan, program, kriz. Yapay zekânın savaş kapıları tek bir `dares(state, attacker, target)` sorusuna bağlanır. Kriz, `pendingDecision` gibi oyunu durduran `pendingStandoff` durumudur.

**Tech Stack:** TypeScript strict, Vitest, düz DOM.

**Spec:** docs/superpowers/specs/2026-12-22-nukleer-caydiricilik-design.md

## Global Constraints

- Simülasyon saf ve belirlenimci; zar yalnız oyuncunun "Diren" kararında, `state.rng` ile.
- Türkçe metin, tek satırlık yorum; kod ve kayıtlarda model kimliği yok.
- Yeni değerler tasarımdaki gibi; sınır testleri değişmez.
- Telefon dokunma alanı ≥ 44 px; sekiz genişlikte taşma yok.
- `state.nuclear` yoksa (küçük test dünyaları) hiçbir kural çalışmaz.

## Review Focus

1. **Silahlı ülke ilhak yoluyla el değiştirir, bölünür ya da haritadan kalkar:** envanteri ve programı boşta kalmaz; ekranda yok olan ülke yazmaz.
2. **Kriz penceresi açıkken savaş başka yoldan biter** (müttefik savaşı, ülke yok olur): pencere kapanır, karar boşa düşer, oyun kilitlenmez.
3. **Oyuncu %100'de, silahlı ülkeye karşı Barış Masası'nı açar:** ilhak ve uydu kilitli, nedeni yazılı; silahsızlandırma açık.
4. **Gizli program sızması:** rozet, danışman, günlük ve harita bilinmeyen programı ele vermez.
5. **Eski kayıt:** `nuclear` alanı olmayan ya da bozuk kayıt açılır; sürmekte olan savaş %50'nin üstündeyse bir kez kriz üretir, döngüye girmez.

---

### Task 1: Tablo, kalkan ve saldırı kapıları

**Files:** Create: `src/sim/nuclear/{catalog,shield}.ts`, `tests/sim/nuclear/shield.test.ts` · Modify: `src/sim/types.ts`, `src/sim/game.ts` (kurulum), `src/sim/ai.ts`, `src/sim/events/apply.ts`, `src/sim/ambition/engine.ts`, `src/sim/military/combat.ts` (ilhakta temizlik), `src/game/storage.ts`

**Interfaces (Produces):** `NuclearState { arms: Record<string, { base: number; since: number }>; programs: Record<string, NuclearProgram>; strikes: Record<string, number>; fallout?: number }`; `NuclearProgram { since; progress; known? }` (progress 0–1); `createNuclear(state): NuclearState`; `isArmed(state, id): boolean`; `warheadsOf(state, id): number`; `shieldOf(state, id, against?): { by: string; own: boolean } | null`; `dares(state, attacker, target): number` (gereken üstünlüğün çarpanı; silahlıya karşı `Infinity`).

- [ ] Test: dokuz ülke; kendi kalkanı ve dört şemsiye yolu; tehdidin müttefiki sayılmaz; yapay zekâ silahlıya karadan, denizden, olaydan ve koalisyonla saldırmaz, silahsız ikizine saldırır; şemsiyede 1,5 kat; hedef seçiminde silahlı yok; ilhakta kayıt düşer; eski kayıt. Commit "Nükleer kalkan".

### Task 2: Kırmızı çizgi ve kriz

**Files:** Create: `src/sim/nuclear/standoff.ts`, `tests/sim/nuclear/standoff.test.ts` · Modify: `src/sim/types.ts` (`pendingStandoff`, `War.redLine?`), `src/sim/military/{combat,strategy}.ts`, `src/sim/game.ts`, `src/sim/events/effects.ts` (serpinti)

**Interfaces (Produces):** `RED_LINES = [50, 75, 100]`; `standoffRisk(state, enemy): number` (0–1); `respondToStandoff(state, press: boolean): GameState`; `PendingStandoff { enemy: string; line: number; day: number }`; `redLineOf(state, war): number | null`.

- [ ] Test: yapay zekâ %50'de durur; oyuncuda pencere, oyun ilerlemez; Dur tazminat; Diren iki kolda (rng ile iki tohum); risk formülü; çizgi taşınır; %100'den sonra ilhak ve uydu kilitli, silahsızlandırma silahı alır; felaketin bütün etkileri; savaş biterse pencere düşer. Commit "Kırmızı çizgi".

### Task 3: Program

**Files:** Create: `src/sim/nuclear/program.ts`, `tests/sim/nuclear/program.test.ts` · Modify: `src/sim/game.ts`, `src/sim/ai.ts`, `src/sim/diplomacy/{actions,geopolitics}.ts`, `src/sim/types.ts` (`UltimatumDemand` += `'endProgram'`)

**Interfaces (Produces):** `programBlock(state, id): string | null`; `startNuclear/abandonNuclear(state, id): GameState`; `strikeBlock(state, by, target): string | null`; `strikeSite(state, by, target): GameState`; `stepNuclear(state): GameState`; `programKnown(state, id): boolean`; `DiplomaticActionKind` += `'strikeSite'` (18).

- [ ] Test: süre ve bedel; hazine yetmezse durur; ortaya çıkış noktası sabit ve %25–75; tepki; bitiş; bırakma; baskın; yapay zekânın iki sebebi ve sınırı; ültimatom. 4 tohum ölçüm. Commit "Nükleer program".

### Task 4: Ekran

**Files:** Create: `src/game/deterrence.ts` (`shieldBadge`, `deterrenceTiles`), `src/ui/standoffDialog.ts` · Modify: `src/game/{tiles,tileCommands,outcome,advisor,actionCards,indicators}.ts`, `src/ui/{countryCard,militaryPanel,icons,gauges,peaceModal,logPanel,mapControls,sourcesScreen}.ts`, `src/map/renderer.ts`, `src/main.ts`, CSS

- [ ] Test: rozetin üç hâli, gizli program sızmaz; kriz penceresi iki düğme ve risk halkası; Barış Masası kilidi; karolar; danışman; savaş ilanı uyarısı. Commit "Caydırıcılık ekranda".

### Task 5: Ölçüm ve inceleme

- [ ] 16 tohum, ağır test, sekiz genişlik, uçtan uca akış, duman testi, bağımsız inceleme, düzeltmeler, gönderme.
