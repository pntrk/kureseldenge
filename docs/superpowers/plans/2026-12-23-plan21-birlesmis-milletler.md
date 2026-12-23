# Birleşmiş Milletler Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Güvenlik Konseyi oyuna girsin: dünya tasarı getirir, üyeler ilişkilerine göre oylar, oyuncu kulis yapar, oy verir, veto eder.

**Architecture:** `src/sim/un/` altında saf modüller (`council.ts` üyelik ve seçim, `vote.ts` puan ve sayım, `agenda.ts` gündem ve sonuçlar, `player.ts` oyuncu hamleleri); `stepUn` `tick` sonunda. Ekran `src/game/un.ts` (görünüm kuralları) ve `src/ui/unModal.ts`.

**Tech Stack:** TypeScript, Vitest, düz DOM.

**Spec:** docs/superpowers/specs/2026-12-23-birlesmis-milletler-design.md

## Global Constraints

- Saf ve belirlenimci; `state.rng` tüketilmez.
- Oyuncu ülkesi kendiliğinden yaptırıma ya da savaşa girmez.
- Var olan ağır test ölçütleri değişmez.
- Türkçe, kısa metin; kilit nedenleri karoda ≤ 20 karakter.

## Review Focus

1. **Silinen, bağlanan ya da ilhak edilen taraf:** hedef, mağdur, getiren ya da üye oylamadan önce haritadan silinir; tasarı düşer, çökme olmaz.
2. **Oyuncu hedefteyken:** kendi hakkındaki tasarıyı görür, kulis yapabilir; daimî üyeyse veto eder; oy vermeyince ne olduğu bellidir.
3. **Savaş arada biter:** ateşkes ya da kınama oylanmadan barış yapılırsa ateşkes tasarısı düşer, etkisi sonraki savaşa sızmaz.
4. **Eski kayıt ve karışık dünya:** Konsey kurulur, ilk gün bildirim yağmaz.
5. **Sermaye sıfırken ve tekrar tıklamada:** düğmeler kilitli, çift tıklama iki kez harcamaz.

---

### Task 1: Üyelik ve oy

**Files:** Create: `src/data/un2025.ts`, `src/sim/un/council.ts`, `src/sim/un/vote.ts` · Modify: `src/sim/types.ts` · Test: `tests/sim/un/council.test.ts`, `tests/sim/un/vote.test.ts`

**Interfaces (Produces):** tipler `UnKind = 'condemn'|'embargo'|'ceasefire'`, `UnVote = 'yes'|'no'|'abstain'`, `UnDraft { kind; target; victim: string | null; by; day; voteDay; lobbied: Record<string, 1 | -1>; myVote?: UnVote }`, `UnResult { kind; target; by; day; yes; no; abstain; outcome: 'passed'|'vetoed'|'failed'; vetoes: string[]; assembly?: { yes; no; abstain; passed: boolean } }`, `UnitedNations { elected: Record<string, number>; draft: UnDraft | null; past: UnResult[]; nextDay: number; raised: Record<string, number>; calls: Record<string, number>; candidate?: true }`; `unOf(state): UnitedNations`, `councilOf(state): string[]`, `isPermanent(id)`, `holdElection(state): UnitedNations`; `voteReasons(state, draft, member): Reason[]`, `voteOf(state, draft, member): UnVote`, `tally(state, draft): { yes: string[]; no: string[]; abstain: string[]; vetoes: string[]; passes: boolean }`, `assemblyTally(state, draft)`.

- [ ] Test: gerçek liste; yılbaşı seçimi aynı gruptan ve ayrılanı seçmez; aynı tohum aynı sonuç. RUS→UKR kınaması: Rusya veto, ABD ve Fransa evet, Çin çekimser ya da hayır; müttefik hayır; kulis çevirir, daimîde yarım. Commit.

### Task 2: Gündem ve sonuç

**Files:** Create: `src/sim/un/agenda.ts` · Modify: `src/sim/game.ts`, `src/sim/military/war.ts` (`evaluatePeace` çağrı nedeni), `src/sim/ai.ts` (çağrı varken barış ara) · Test: `tests/sim/un/agenda.test.ts`

**Interfaces (Produces):** `causeOf(state, target, kind): string | null` (null = geçerli), `openDraft(state, by, kind, target, victim): GameState`, `resolveDraft(state): GameState`, `stepUn(state): GameState`, `ceasefireCall(state, a, b): number`.

- [ ] Test: yeni savaş → kınama; 60 gün → ateşkes; bilinen program → ambargo; tek tasarı; iki yıl arayla; sonuçların üçünün etkileri; veto → Genel Kurul; taraf silinince düşer; oyuncu yaptırıma girmez. 12 tohum ölçüm. Commit.

### Task 3: Oyuncu

**Files:** Create: `src/sim/un/player.ts` · Test: `tests/sim/un/player.test.ts`

**Interfaces (Produces):** `raiseBlock(state, target, kind): string | null`, `raiseDraft(state, target, kind): GameState`, `lobbyBlock(state, member): string | null`, `lobby(state, member, side: 1 | -1): GameState`, `castVote(state, vote: UnVote): GameState`, `candidacyBlock(state): string | null`, `standForCouncil(state): GameState`.

- [ ] Test: bedeller, kilitler, çift çağrı ikinci kez harcamaz, daimî oyuncu veto eder. Commit.

### Task 4: Ekran

**Files:** Create: `src/game/un.ts`, `src/ui/unModal.ts`, `src/un.css` · Modify: `src/ui/diplomacyPanel.ts`, `src/game/advisor.ts`, `src/game/actionCards.ts`, `src/game/notifications.ts`, `src/game/tiles.ts`, `src/game/tileCommands.ts`, `src/ui/icons.ts`, `src/main.ts` · Test: `tests/game/un.test.ts`, `tests/ui/unModal.test.ts`

- [ ] Test: koltuk sayısı, eğilim renkleri, 9 çizgisi, kulis, oy, tasarı getirme, boş masa, oyuncu hedefken kart; dokunma koruması. Tarayıcıda masaüstü ve telefon. Commit.

### Task 5: Ölçüm ve inceleme

- [ ] 12 tohum iki dünya, ağır test, sekiz genişlik, duman testi, bağımsız inceleme, düzeltmeler, gönderme.
