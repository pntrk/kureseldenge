# Gerçek Dünya Başlangıcı Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Yeni oyun Ocak 2025'in gerçek ilişkileri, antlaşmaları, yaptırımları, savaşı, istikrarı ve karakterleriyle başlasın.

**Architecture:** Elle derlenmiş, sıkıştırılmış tablolar `src/data/world2025.ts` içinde; `src/data/startWorld.ts` bunları `StartWorld` nesnesine çevirir. `createGame` bu nesneyi seçenek olarak alır; almazsa bugünkü karışık dünya kurulur.

**Tech Stack:** TypeScript strict, Vitest, düz DOM.

**Spec:** docs/superpowers/specs/2026-12-22-gercek-dunya-baslangici-design.md

## Global Constraints

- Simülasyon saf ve belirlenimci; tablolar `state.rng` tüketmez.
- Karışık dünya bugünkünün birebir aynısı (aynı tohum, aynı sonuç).
- Eski kayıtlar etkilenmez; denge testlerinin sınırları değişmez.
- Türkçe metin; telefonda dokunma alanı ≥ 44 px, sekiz genişlikte taşma yok.

## Review Focus

1. **Tablo hataları:** bilinmeyen ülke kodu, kendisiyle çift, iki kez ve çelişkili yazılmış çift, sınır dışı değer: test yakalar, oyun bozulmaz.
2. **Oyuncu ülkesi tablodayken:** ABD'yi seçen ittifakla, Ukrayna'yı ya da Rusya'yı seçen savaşla başlar; ordu grupları ve cephe konuşlanması ilk günden tutarlı, ilk gün çöküş yok.
3. **İlk günler gürültüsü:** "tedarik kesildi", "ittifak kuruldu", "savaş başladı" bildirimi, başarım ya da danışman paniği başlangıç durumundan doğmaz.
4. **Karışık dünya ve eski kayıt:** seçim kaydedilmez ama kayıt açılınca dünya değişmez.
5. **Büyük ülke antlaşma kotaları:** başlangıç antlaşmaları kotayı aşmaz; yapay zekâ ilk ayda bunları toplu bozmaz.

---

### Task 1: Tablolar

**Files:** Create: `src/data/world2025.ts`, `src/data/startWorld.ts`, `tests/data/startWorld.test.ts`

**Interfaces (Produces):** `StartWorld { relations: Record<string, number>; treaties: [TreatyType, string, string][]; sanctions: [string, string][]; guarantees: [string, string][]; wars: { attacker: string; defender: string; control: number }[]; stability: Record<string, number>; personalities: Record<string, PersonalityId>; blocs: InitialBlocSeed[] }`; `realWorld(ids: readonly string[], neighbors): StartWorld`; `parsePairs(text): …`.

- [ ] Test: bütün kodlar veride; çift çelişkisi yok; −100…100; örnek değerler (TUR–AZE ≥ 60, TUR–ARM < 0, USA–JPN ≥ 50, IND–PAK ≤ −50, FRA–DEU ≥ 50, SRB–XKX ≤ −50); her komşu çiftin değeri var. Commit "Gerçek dünya: tablolar".

### Task 2: Kurulum

**Files:** Modify: `src/sim/game.ts`, `src/sim/diplomacy/actions.ts` (blok tohumları), `src/data/load.ts`, `src/game/achievements.ts` · Test: `tests/sim/startWorld.test.ts`

**Interfaces (Produces):** `createGame(..., options: { personalities?: boolean; world?: StartWorld })`; `loadGameData()` sonucu `world: StartWorld`.

- [ ] Test: antlaşma kotaları; ilişkiler dengede başlar (ilk 30 günde ortalama kayma < 1); ilk gün tedarik kesintisi yok; Ukrayna, Rusya, ABD, Türkiye oyuncusu; İlk Anlaşma başarımı açılmaz; seçeneksiz kurulum değişmez. 12 tohum ölçüm; savaş kararı tasarıma yazılır. Commit "Gerçek dünya: kurulum".

### Task 3: Ekran

**Files:** Create: `src/game/startBrief.ts` · Modify: `src/ui/startScreen.ts`, `src/main.ts`, `src/ui/sourcesScreen.ts`, CSS · Test: `tests/game/startBrief.test.ts`, `tests/ui/startScreen*.test.ts`

**Interfaces (Produces):** `startBrief(world: StartWorld, id: string): { friends: string[]; rivals: string[]; shield: string | null; war: string | null }` (en çok beşer).

- [ ] Test: Türkiye, ABD, Ukrayna, Tuvalu; iki dünya düğmesi; karışıkta satırlar yok. Commit "Gerçek dünya: ülke seçimi".

### Task 4: Ölçüm ve inceleme

- [ ] 12 tohum iki dünya, ağır test (gerçek dünya için bir durum eklenir), sekiz genişlik, duman testi, bağımsız inceleme, düzeltmeler, gönderme.
