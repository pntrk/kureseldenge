# Askeri model kataloğu — Aşama 2 Implementation Plan (Yerli Savunma Sanayii Programı)

**Goal:** Ülkeler yeterli teknoloji ve ekonomik büyüklüğe (GSYİH) ulaştığında kendi 2., 3. ve 4. nesil yerli silah modellerini geliştirebilir, geliştirdikleri modelleri yükseltebilir, üretebilir ve ihraç edebilir.

**Architecture:**
- `GameState.customModels: Record<ModelId, ModelDef>` oyun sırasında geliştirilen yerli modelleri tutar.
- `Country.programs: DefenseProgram[]` ülkenin yürüyen yerli geliştirme / yükseltme programlarını tutar.
- `src/sim/military/models.ts` katalog erişimini `allModels(custom)` ve `modelDef(id, custom)` ile birleştirir; `ModelDef.powerScale` (varsayılan 1, yeni yerli modelde 0,9, geliştirme sonrası 1,0) `modelPowerFactor` hesabına girer. `branchProfile` bellek anahtarı `(inventory, customModels)` çiftine duyarlı olur.
- `src/sim/military/programs.ts` yerli program kurallarını içerir: uygun özellikler, varsayılan ad, süre/maliyet hesabı, şart kontrolü (`canStartProgram`, `canStartUpgradeProgram`), başlatma, iptal ve günlük ilerletme (`stepPrograms`).
- `src/sim/ai.ts` şartları ve hazine eşiğini (toplam maliyet × 1,5) sağlayan yapay zekâ ülkeleri için en zayıf kolda doktrinine uygun özellikle yerli program veya mevcut ×0,9 model için geliştirme programı başlatır.
- `src/ui/programModal.ts`, `src/ui/militaryPanel.ts` ve `src/ui/armyHqModal.ts` oyuncuya "Savunma Sanayii" bölümünü, ilerleme çubuklarını, iptal/geliştirme düğmelerini ve program başlatma penceresini sunar.

**Spec:** `docs/superpowers/specs/2026-12-21-askeri-model-katalogu-design.md` (Bölüm 5, Bölüm 7 Aşama 2, Bölüm 8).

---

### Task 1: Veri yapısı, özel model kataloğu birleşimi ve kayıt uyumu
- [x] `src/sim/types.ts`: `ModelDef.powerScale?: number; custom?: boolean`, `ProgramKind = 'new' | 'upgrade'`, `DefenseProgram`, `Country.programs: DefenseProgram[]`, `GameState.customModels: Record<ModelId, ModelDef>`.
- [x] `src/sim/military/models.ts`, `inventory.ts`, `recruit.ts`, `combat.ts`, `arms.ts`, `src/ui/modelList.ts`, `militaryPanel.ts`, `armyHqModal.ts`, `src/game/storage.ts`, `src/sim/game.ts`, `src/sim/military/units.ts`, `src/data/normalize.ts`: `customModels` desteğini tüm model aramalarına, profil hesabına, üretime, ihracata ve kayıt yüklemeye bağla.

### Task 2: Yerli savunma sanayii motoru (`src/sim/military/programs.ts`)
- [x] Nesil şartları (Teknoloji + GSYİH + Süre + Maliyet):
  - 2. nesil: `ind_modular`, GSYİH ≥ 100B $, 3 yıl (1095 gün), GSYİH'nin %1'i
  - 3. nesil: `ind_automation` + kol teknolojisi (`mil_armor` / `mil_air` / `ind_ports` / `cyb_satellites`), GSYİH ≥ 400B $, 4,5 yıl (1643 gün), GSYİH'nin %2'si
  - 4. nesil: Kolda kendi 3. nesil modeli + (`ind_logistics` veya `mil_hypersonic`), GSYİH ≥ 1T $, 6 yıl (2190 gün), GSYİH'nin %3,5'i
- [x] Sanayi (`industry`) veya Teknoloji (`tech`) ihracatçılarında süre −%20 (toplam maliyet aynı kalır, günlük maliyet toplam / süre).
- [x] Eşzamanlı sınırlar: en fazla 2 aktif program, her kolda en fazla 1 aktif program.
- [x] Kola uygun özellik listesi (`BRANCH_TRAITS`), varsayılan ad (`<Ülke> Yerli Tankı (3. nesil)` vb., en fazla 24 karakter özel ad).
- [x] Tamamlanınca `customModels` içine `powerScale: 0.9`, `exportable: true`, `custom: true` model eklenir ve oyuncu günlüğüne yazılır.
- [x] Geliştirme (`upgrade`) programı: `custom` ve `powerScale < 1` olan kendi modeli için yarı süre ve yarı maliyetle `powerScale: 1` yapar.
- [x] Günlük ilerleme (`stepPrograms`): hazine günlük maliyete yetiyorsa düşer ve `progress += 1`; yetmiyorsa o gün ilerlemez. İptalde iade yok.
- [x] Birim testleri: `tests/sim/military/programs.test.ts`.

### Task 3: Yapay zekâ savunma sanayii kararları
- [x] `src/sim/ai.ts`: Şartları sağlayan ve hazinesi toplam maliyetin 1,5 katından fazla olan YZ ülkesi, en zayıf kolunda doktrinine uygun özellikle yeni yerli program (veya mevcut ×0,9 yerli modeline geliştirme programı) başlatır; Ar-Ge puanlamasında program önkoşul teknolojilerini gözetir.
- [x] Testler: `tests/sim/military/programs.test.ts` / `tests/sim/military/ai.test.ts`.

### Task 4: Arayüz — Savunma Sanayii bölümü ve Program Başlatma penceresi
- [x] `src/ui/programModal.ts`: Kol, nesil (2/3/4), kola uygun özellik ve model adı (maks 24 karakter, varsayılan ad yer tutucu/değer) seçimi; şart sağlanmıyorsa net gerekçe, süre/maliyet özeti; ayrıca geliştirilebilir yerli modeller için "Geliştir (×0,9 → ×1,0)" seçeneği.
- [x] `src/ui/militaryPanel.ts` ve `src/ui/armyHqModal.ts`: "Savunma Sanayii" bölümü, aktif programların ilerleme çubuğu (kalan gün, duraklama uyarısı, İptal düğmesi), tamamlanmış yerli modellerde "Geliştir" kısayolu ve "+ Yeni Program" düğmesi.
- [x] `src/main.ts` ve `src/style.css`: Olay bağlamaları ve mobil uyumlu (390 px taşmasız) stiller.
- [x] Arayüz testleri: `tests/ui/programs.test.ts` ve mevcut UI testlerinin güncellenmesi.

### Task 5: Doğrulama, denge ve derleme
- [x] Tüm birim ve arayüz testleri (`npx vitest run`)
- [x] 10 yıllık 3 tohumlu (1, 7, 42) dünya denge ve performans testi
- [x] `npm run build` kontrolü
