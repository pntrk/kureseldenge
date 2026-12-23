# Ulusal Öncelikler Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Oyuncunun ülkesine gerçek durumundan çıkan, ölçülebilir ve ödüllü üç orta vadeli öncelik vermek.

**Architecture:** `src/sim/priorities/catalog.ts` her türün adaylık, ölçü ve ödülünü; `engine.ts` seçim, günlük kontrol, ödül ve değiştirmeyi tutar. Durum `GameState.priorities`. Görünüm `src/game/priorities.ts`, kartlar `src/ui/priorityCards.ts`, karşılama `src/ui/briefingDialog.ts`.

**Tech Stack:** TypeScript strict, Vitest, düz DOM.

**Spec:** docs/superpowers/specs/2026-12-23-ulusal-oncelikler-design.md

## Global Constraints

- `state.rng` tüketilmez; tutumsuz (`personalities` yok) ya da oyuncusuz dünyada kapalıdır.
- Oyuncunun `victory` durumu, eski kayıtlar ve mevcut testler değişmez.
- Metinler Türkçe, ad ≤ 4 kelime; dokunma hedefi 44 px.

## Review Focus

1. Hedef ülke silinir, uydu olur ya da onunla savaş çıkar: öncelik düşer, ödül verilmez, çökme olmaz.
2. Kendiliğinden tamamlanma: hiçbir şey yapmayan oyuncu ödül toplamaz; seçildiği gün tamam sayılan öncelik çıkmaz.
3. Sömürü: değiştir–tamamla döngüsü, savaşı açıp kapatarak ödül, borcu alıp vererek ödül.
4. Eski kayıt: ilk günde öncelik seçilir, karşılama penceresi çıkmaz, bildirim yağmaz.
5. Uç ülkeler: komşusuz ada, silahsız mikro devlet, bir numaralı ekonomi: yine en az iki anlamlı öncelik.

---

### Task 1: Katalog ve motor

**Files:** Create: `src/sim/priorities/catalog.ts`, `src/sim/priorities/engine.ts` · Modify: `src/sim/types.ts`, `src/sim/game.ts`, `src/game/storage.ts` · Test: `tests/sim/priorities.test.ts`

**Interfaces — Produces:** `PriorityKind`, `Priority { kind, target?, from, goal, since }`, `PrioritiesState { active, closed, swapped, done }`; `PRIORITIES: Record<PriorityKind, PrioritySpec>`; `stepPriorities(state)`, `swapPriority(state, index)`, `swapBlock(state, index)`, `priorityProgress(state, p)`, `restorePriorities(raw, state)`.

- [ ] Test: gerçek dünyada UKR/JPN/GRC/ARG/TON öncelikleri; alan sınırı; ödül bir kez; düşen hedef; değiştirme bekleme süresi; kayıt; belirlenimlilik.
- [ ] Uygula, bütün testler, commit.

### Task 2: Ekran

**Files:** Create: `src/game/priorities.ts`, `src/ui/priorityCards.ts`, `src/ui/briefingDialog.ts`, `src/priorities.css` · Modify: `src/ui/goalsModal.ts`, `src/game/notifications.ts`, `src/main.ts`, `index.html` · Test: `tests/game/priorities.test.ts`, `tests/ui/priorityCards.test.ts`

- [ ] Test: kart içeriği, "Nasıl?" doğru ekranı açar, "Değiştir" kilidi, karşılama bir kez, bildirim ve sayı. Tarayıcıda masaüstü ve telefon. Commit.

### Task 3: Ölçüm ve inceleme

- [ ] 20 ülke, iki yıl hareketsiz; ağır test; sekiz genişlik; duman testi; bağımsız inceleme; düzeltmeler; gönderme.
