# Yıl Sonu Raporu Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Her yılbaşında oyuncuya geçen yılın harf notlu, görsel raporunu göstermek ve karnede biriktirmek.

**Architecture:** `src/sim/yearbook.ts` fotoğrafı, farkı ve notu üretir; `GameState.yearbook` saklar. `src/game/yearReport.ts` görünümü, `src/ui/yearReport.ts` pencere ve karne sırasını çizer.

**Tech Stack:** TypeScript strict, Vitest, düz DOM.

**Spec:** docs/superpowers/specs/2026-12-23-yil-sonu-raporu-design.md

## Global Constraints

- `state.rng` tüketilmez; oyuncusuz ya da tutumsuz dünyada kapalıdır.
- Artık yıllarda da rapor gerçek 1 Ocak'ta gelir.
- Oyun rapor okunurken durur, kapanınca önceki hızdan sürer.

## Review Focus

1. Oyuncunun ülkesi yıl içinde yıkılır ya da oyun biter: rapor açılmaz, çökme olmaz.
2. Aynı gün karar, olay, kriz ya da zafer penceresi: sıra bozulmaz, oyun kilitli kalmaz.
3. Eski kayıt: ilk yılbaşında kısmi yıl; önceden bildirim yağmaz.
4. Yıl ortasında kaydedip yükleme: aynı rapor çıkar, rapor iki kez açılmaz.
5. Uç değerler: borçsuz ülke, sıfır ekonomi, ilhak edilen komşu, 1 numaralı ülke: NaN, sonsuz ya da anlamsız ok yok.

---

### Task 1: Fotoğraf, fark, not

**Files:** Create: `src/sim/yearbook.ts` · Modify: `src/sim/types.ts`, `src/sim/game.ts`, `src/game/storage.ts` · Test: `tests/sim/yearbook.test.ts`

- [ ] Test, uygulama, bütün testler, commit.

### Task 2: Pencere ve karne

**Files:** Create: `src/game/yearReport.ts`, `src/ui/yearReport.ts`, `src/yearbook.css` · Modify: `src/ui/goalsModal.ts`, `src/main.ts`, `index.html` · Test: `tests/ui/yearReport.test.ts`

- [ ] Test, uygulama, tarayıcı, commit.

### Task 3: Ölçüm, inceleme, gönderme

- [ ] Yirmi ülke beş yıl not dağılımı; kayıt boyu; sekiz genişlik; ağır test; bağımsız inceleme; düzeltme; gönderme.
