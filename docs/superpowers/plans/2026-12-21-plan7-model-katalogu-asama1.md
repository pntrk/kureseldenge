# Askeri model kataloğu — Aşama 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ordu, gerçek model envanterinden oluşur (Altay, F-16, TB2…). Modellerin nesli ve özellikleri savaşa, teknoloji ve üreticilik de üretime yansır. Eski kayıtlar açılmaya devam eder.

**Architecture:**
- `src/data/models.ts` model kataloğunu, `src/data/startingMix.ts` başlangıç dağılım tablolarını tutar.
- `src/sim/military/models.ts` motoru içerir: tanım arama, nesil ve özellik tabloları, üretilebilirlik, maliyet, kol profilleri, envanter eşitleme.
- `Country.inventory` model adetlerini tutar.
- `forces[kol]` sayım kaynağı olarak kalır. Değişmez kural: her kolda `Σ inventory[m] = forces[kol]`. `syncInventory` bunu korur.
- Kol profili envanter karışımından hesaplanır. Bugün `UNITS[u].powerPerUnit` ile çarpılan her güç hesabı ek olarak `profile.powerMult` ile çarpılır. Envanter boşsa çarpan 1'dir, yani bugünkü davranış aynen sürer.

**Tech Stack:** TypeScript, Vitest (UI testleri jsdom), Vite.

**Spec:** `docs/superpowers/specs/2026-12-21-askeri-model-katalogu-design.md` (bölüm 1–4, 7'nin üretim ve envanter kısmı, 8; bölüm 6'daki "Aşama 1'de geçici kural")

## Global Constraints

- Simülasyon saf ve tohumlu kalır (`state.rng`); bu aşamada yeni rastgelelik eklenmez.
- Arayüz Türkçe. 390 px genişlikte yatay taşma olmaz.
- Kodda ve commitlerde model kimliği gibi araç bilgisi bulunmaz. Commit sonuna proje trailer'ı eklenir.
- Nesil çarpanları:

  | Nesil | Güç | Maliyet | Süre |
  |---|---|---|---|
  | 1 | 0,70 | 0,60 | 0,85 |
  | 2 | 1,00 | 1,00 | 1,00 |
  | 3 | 1,35 | 1,60 | 1,15 |
  | 4 | 1,80 | 2,60 | 1,30 |

- Özellik etkileri:

  | Özellik | Etki |
  |---|---|
  | `armored` | Kayıp ağırlığı −%25 |
  | `mobile` | İlerleme hızı +%10 |
  | `defensive` | Savunmada güç +%12 |
  | `antiArmor` | Matris terimi: pay × düşman zırhlı payı × 0,30 |
  | `antiAir` | Matris terimi: pay × (düşman hava + SİHA payı) × 0,30; matris sınırı ±0,30 |
  | `antiShip` | Deniz gücü +%20 |
  | `stealth` | Hava üstünlüğü hesabında güç +%15 |
  | `carrier` | Denizaşırı saldırı çarpanına +0,10 |
  | `cheap` | Maliyet ×0,75, güç ×0,90 |

- İleri teknoloji gerektiren modeller (`requires`): zırhlı `mil_armor`, hava `mil_air`, deniz `mil_air`, SİHA `mil_hypersonic`.
- Kabul ölçütleri:
  - Tohum 1, 7 ve 42 ile 10 yıllık dünya koşusunda toplam savaş sayısı ve savaş-yılı, bu planın başındaki ölçümün ±%20'si içinde kalır.
  - Performans testi (211 ülke) aynı sınırda geçer.
  - v4 kaydında `forces` toplamları göçten sonra aynıdır.

## Plan düzeyinde kararlar (spec'ten sapmalar)

- **Sayım kaynağı:** Spec, envanteri "doğruluk kaynağı" olarak tanımlıyor. Bu planda `forces` sayım kaynağı olarak kalır, envanter karışımı taşır ve `syncInventory` ikisini eşitler. Gözlenen davranış aynıdır. Gerekçe: savaş, ordu grupları ve testlerin büyük kısmı `forces`'u doğrudan yazıyor. Yanlışsa bedeli: bir yerde senkron atlanırsa karışım bir süre eski kalır, adetler yine doğru olur.
- **Varsayılan tedarikçi:** Spec, tedarikçi tablosunda olmayan ülkeler için "tarihsel ilişkisi en yüksek" olanı istiyor. Ama `history` yalnızca komşu çiftleri kapsıyor. Bu yüzden varsayılan tedarikçi rejime göre seçilir: demokrasi → [USA, FRA], hibrit → [RUS, CHN, USA], otoriter → [RUS, CHN].

## Review Focus

1. Envanteri boş ya da karışımı bozuk bir ülke (örneğin testte doğrudan `forces` yazılmış): güç hesabı çökmemeli, çarpan 1 olmalı ve sonraki eşitleme envanteri düzeltmeli. Test görev 3'te.
2. Kıyısız ülke ya da kıyısız alıcı: deniz modeli üretilemez ve teslim edilemez. Testler görev 1 ve 5'te.
3. Kesirli adetler (savaş kayıpları kesir üretir): eşitleme sonrası `Σ inventory = forces` (1e-6 tolerans), negatif adet yok. Test görev 4'te.
4. Göç ve teslimat: modelsiz eski sipariş kaydı teslim edildiğinde envanterde o kolun genel modeline girer. Testler görev 2 ve 5'te.
5. İlhak: kaybedenin envanteri kaybolur (bugün `forces` da kayboluyor), kazananın envanteri bozulmaz. Test görev 4'te.

---

### Task 1: Model kataloğu ve motorun temeli

**Files:**
- Modify: `src/sim/types.ts`
- Create: `src/data/models.ts`
- Create: `src/sim/military/models.ts`
- Test: `tests/sim/military/models.test.ts`

**Interfaces:**
- Produces (`src/sim/types.ts`):
  - `export type ModelBranch = Exclude<UnitType, 'infantry'>;`
  - `export type TraitId = 'armored'|'mobile'|'defensive'|'antiArmor'|'antiAir'|'antiShip'|'stealth'|'carrier'|'cheap';`
  - `export type ModelId = string;`
  - `export interface ModelDef { id: ModelId; name: string; branch: ModelBranch; generation: 1|2|3|4; origins: string[]; traits: TraitId[]; requires: TechId|null; exportable: boolean; generic?: boolean }`
  - `Recruitment.modelId?: ModelId`
- Produces (`src/data/models.ts`):
  - `export const MODELS: Record<ModelId, ModelDef>`
  - `export const GENERIC_MODEL: Record<ModelBranch, ModelId>` = `{ armor: 'generic-armor', air: 'generic-air', navy: 'generic-navy', drones: 'generic-drones' }`
  - Genel adlar: "Eski Nesil Tank", "Eski Nesil Savaş Uçağı", "Karakol Gemisi", "Hafif İHA". Hepsi 1. nesil, `cheap`, `origins: []`, `generic: true`, `exportable: false`.
- Produces (`src/sim/military/models.ts`):
  - `GEN_POWER`, `GEN_COST`, `GEN_DAYS: Record<1|2|3|4, number>`
  - `TRAIT_LABELS: Record<TraitId, string>` (spec'teki görünen adlar)
  - `modelDef(id: ModelId): ModelDef | undefined`
  - `modelPowerFactor(def: ModelDef): number` = `GEN_POWER[g] × (cheap ? 0.9 : 1)`
  - `canBuildModel(c: Country, id: ModelId): { ok: boolean; reason?: string }`
  - `buildableModels(c: Country, branch: ModelBranch): ModelDef[]`, nesle göre azalan sırada
  - `bestBuildableModel(c: Country, branch: ModelBranch): ModelId`; en yüksek nesil, yoksa genel model
  - `modelUnitCost(c: Country, id: ModelId): number` = `unitCost(c, branch) × GEN_COST[g] × (cheap ? 0.75 : 1)`
  - `modelBuildDays(c: Country, id: ModelId): number` = `max(20, round(unitBuildDays(c, branch) × GEN_DAYS[g]))`
  - `branchOf(id: ModelId | UnitType): UnitType`

**Katalog içeriği:** Spec bölüm 1'deki listenin tamamı, adlar ve özellikler aynen. Kimlikler küçük harf ve tireli olur: `altay`, `m60t`, `leopard-2a7`, `f-16-b70`, `tb2` gibi. Ortak yapımlar birden fazla origin alır: Eurofighter → DEU, GBR, ITA, ESP; FREMM → FRA, ITA; SAMP/T → FRA, ITA; JF-17 → PAK, CHN. Satılmayanlar (`exportable: false`): F-22, J-20, Ford sınıfı, Fujian.

- [ ] **Step 1: Write the failing tests** (`tests/sim/military/models.test.ts`)

```ts
it('katalog tutarlı: her model 1–4. nesil, kol geçerli, genel model her kolda tek', () => {
  for (const m of Object.values(MODELS)) {
    expect([1, 2, 3, 4]).toContain(m.generation);
    expect(['armor', 'air', 'navy', 'drones']).toContain(m.branch);
    expect(m.generic ? m.origins.length === 0 : m.origins.length > 0).toBe(true);
  }
  for (const b of ['armor', 'air', 'navy', 'drones'] as const) {
    expect(Object.values(MODELS).filter((m) => m.generic && m.branch === b)).toHaveLength(1);
  }
  expect(Object.keys(MODELS).length).toBeGreaterThanOrEqual(70);
});

it('Altay: TUR, 3. nesil, ağır zırh + savunmacı; KAAN mil_air ister; F-22 satılmaz', () => {
  expect(modelDef('altay')).toMatchObject({ origins: ['TUR'], generation: 3, traits: ['armored', 'defensive'] });
  expect(modelDef('kaan')?.requires).toBe('mil_air');
  expect(modelDef('f-22')?.exportable).toBe(false);
});

it('üretilebilirlik: TUR Altay yapar, Leopard yapamaz; KAAN teknolojiyle açılır', () => {
  const tur = makeCountry({ id: 'TUR', coastal: true });
  expect(canBuildModel(tur, 'altay').ok).toBe(true);
  expect(canBuildModel(tur, 'leopard-2a7')).toMatchObject({ ok: false });
  expect(canBuildModel(tur, 'kaan').ok).toBe(false);
  expect(canBuildModel({ ...tur, techs: ['mil_infantry', 'mil_armor', 'mil_air'] }, 'kaan').ok).toBe(true);
});

it('üretici olmayan ülke yalnız genel modelleri yapar; kıyısız ülke deniz modeli yapamaz', () => {
  const mli = makeCountry({ id: 'MLI', coastal: false });
  expect(buildableModels(mli, 'armor').map((m) => m.id)).toEqual(['generic-armor']);
  expect(buildableModels(mli, 'navy')).toEqual([]);
  expect(bestBuildableModel(makeCountry({ id: 'TUR' }), 'armor')).toBe('altay');
});

it('maliyet: 3. nesil = kol maliyeti × 1,6; ekonomik ×0,75 ek indirim', () => {
  const tur = makeCountry({ id: 'TUR' });
  expect(modelUnitCost(tur, 'altay')).toBeCloseTo(unitCost(tur, 'armor') * 1.6);
  expect(modelUnitCost(tur, 'tb2')).toBeCloseTo(unitCost(tur, 'drones') * 1.0 * 0.75);
  expect(modelPowerFactor(modelDef('tb2')!)).toBeCloseTo(0.9);
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run tests/sim/military/models.test.ts`
Expected: FAIL (modüller yok)

- [ ] **Step 3:** Tipleri, kataloğu ve motoru yaz. `canBuildModel` ret gerekçeleri şunlar:
  - `"Kıyı gerekli"`
  - `"Yalnızca <üretici adları> üretir — satın alınabilir"` (adlar `ISO3` yerine ülke adı olarak verilemiyorsa ISO3 kodu yazılır)
  - `"<teknoloji adı> gerekir"` (`TECHS[req].name`)

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run tests/sim/military/models.test.ts`
Expected: PASS

- [ ] **Step 5: Commit** — `git commit -m "Model kataloğu: ~70 gerçek model, nesil/özellik tabloları ve üretilebilirlik"`

---

### Task 2: Başlangıç envanteri, eşitleme ve kayıt sürüm 5

**Files:**
- Create: `src/data/startingMix.ts`
- Modify: `src/sim/military/models.ts`, `src/sim/military/units.ts` (`ensureCountryFields`), `src/sim/types.ts` (`Country.inventory`), `src/data/normalize.ts` (`RawCountry` Omit listesine `inventory`), `src/game/storage.ts`
- Test: `tests/sim/military/models.test.ts`, `tests/game/storage.test.ts`

**Interfaces:**
- Consumes: Görev 1'deki `MODELS`, `GENERIC_MODEL`, `modelDef`
- Produces:
  - `Country.inventory: Record<ModelId, number>`
  - `STARTING_MIX: Record<string, Partial<Record<ModelBranch, [ModelId, number][]>>>`: ~17 üretici (USA, RUS, CHN, DEU, FRA, GBR, TUR, KOR, JPN, ISR, IND, ITA, IRN, PAK, UKR, SWE, ESP). Payların toplamı 1.
  - `SUPPLIERS: Record<string, string[]>`: ~50 alıcı
  - `initialInventory(c: Pick<Country, 'id'|'forces'|'gdp'|'spending'|'troops'|'regime'>): Record<ModelId, number>`
  - `syncInventory(c: Country): Country`: her kolda envanteri `forces[kol]` toplamına oranlı ölçekler. Kolun envanteri boşsa ve `forces>0` ise farkı genel modele yazar. Negatif değer sıfırlanır. Envanter zaten tutarlıysa aynı nesneyi döndürür.
  - `addToInventory(c: Country, id: ModelId, n: number): Country`: hem `inventory[id]` hem `forces[kol]` artar, `troops` yeniden hesaplanır.
  - Kayıt `version: 5`; `parseRecord` 1–5 kabul eder.

**Kurallar:**
- Üretici: `STARTING_MIX[id][kol]` paylarıyla dağıtılır. Kol tabloda yoksa üretici olmayan kuralı uygulanır.
- Üretici olmayan:
  - Asker başına bütçe = `gdp × spending.military / troops`.
  - Kademe: `< 40_000` düşük, `≥ 150_000` yüksek, arası orta.
  - Nesil payları (1. nesil genel / 2 / 3): düşük 0,7/0,3/0; orta 0,3/0,5/0,2; yüksek 0,1/0,4/0,5.
  - 2. ve 3. nesil paylar `SUPPLIERS[id]`, yoksa rejim varsayılanı tedarikçilerin o kol ve nesildeki `exportable` modellerine eşit bölünür. Model yoksa bir alt nesil denenir, en sonda genel model.
- Adetler kesirli olabilir. Her kolda `Σ = forces[kol]` (1e-6 tolerans).

- [ ] **Step 1: Write the failing tests**

```ts
it('başlangıç envanteri kol toplamlarını korur (her ülke)', () => {
  for (const id of ['TUR', 'USA', 'MLI', 'EGY', 'CHE']) {
    const c = makeCountry({ id, coastal: true, regime: id === 'EGY' ? 'authoritarian' : 'democracy' });
    for (const b of ['armor', 'air', 'navy', 'drones'] as const) {
      const sum = Object.entries(c.inventory).filter(([m]) => modelDef(m)!.branch === b).reduce((s, [, n]) => s + n, 0);
      expect(sum).toBeCloseTo(c.forces[b], 6);
    }
  }
});

it('TUR zırhlısında Altay %15, M60T %45; Mısır yalnız ABD/Rusya/Fransa ve genel modelleri alır', () => {
  const tur = makeCountry({ id: 'TUR' });
  expect(tur.inventory['altay'] / tur.forces.armor).toBeCloseTo(0.15, 2);
  const egy = makeCountry({ id: 'EGY', regime: 'authoritarian' });
  for (const m of Object.keys(egy.inventory)) {
    const d = modelDef(m)!;
    expect(d.generic || d.origins.some((o) => ['USA', 'RUS', 'FRA'].includes(o))).toBe(true);
  }
});

it('düşük bütçeli ülkenin zırhlısının %70ı genel model', () => {
  const poor = makeCountry({ id: 'XYZ', gdp: 2e10, troops: 100_000, spending: { health: 0.03, education: 0.03, infrastructure: 0.02, military: 0.01 } });
  expect(poor.inventory['generic-armor'] / poor.forces.armor).toBeCloseTo(0.7, 2);
});

it('syncInventory: forces değişince karışımı koruyarak ölçekler; boş envanteri genel modele yazar', () => {
  const tur = makeCountry({ id: 'TUR' });
  const halved = syncInventory({ ...tur, forces: { ...tur.forces, armor: tur.forces.armor / 2 } });
  expect(halved.inventory['altay']).toBeCloseTo(tur.inventory['altay'] / 2);
  const bare = syncInventory({ ...tur, inventory: {} });
  expect(bare.inventory['generic-armor']).toBeCloseTo(tur.forces.armor);
});
```

`tests/game/storage.test.ts`:

```ts
it('v4 kaydı v5e göç eder: envanter dolar, forces toplamları aynı, eski sipariş genel modele bağlanır', () => {
  // v4 kaydı: ülkelerde inventory yok, recruitment'ta { unitType: 'armor' } ve modelId yok
  // beklenen: c.forces aynı; Σ inventory[kol] = forces[kol];
  //           migrated.recruitment[0].modelId === 'generic-armor'; version 5 ile yeniden yazılır
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run tests/sim/military/models.test.ts tests/game/storage.test.ts`
Expected: FAIL

- [ ] **Step 3:** Tabloları, `initialInventory`, `syncInventory` ve `addToInventory`'yi yaz. `ensureCountryFields`'e şunu ekle: `inventory` yoksa `initialInventory`, varsa `syncInventory`. `migrateState`'de modelsiz siparişler: piyade dışındakilere `modelId: GENERIC_MODEL[kol]`. Sürümü 5 yap.

- [ ] **Step 4: Run to verify they pass, then the full suite**

Run: `npx vitest run`
Expected: tümü PASS. Ortak yardımcı `makeCountry` artık envanter de üretiyor.

- [ ] **Step 5: Commit** — `git commit -m "Başlangıç envanteri: üretici tabloları, tedarikçiler, nesil payları; kayıt sürüm 5"`

---

### Task 3: Kol profilleri ve güç hesabı

**Files:**
- Modify: `src/sim/military/models.ts`, `src/sim/military/forces.ts` (`branchPower`), `src/sim/military/groups.ts` (`forcesPower`), `src/sim/military/combat.ts` (`unitPowerFromForces`), `src/sim/ai.ts` (`chooseAiUnitOrder` güç payları)
- Test: `tests/sim/military/models.test.ts`, `tests/sim/military/forces.test.ts`

**Interfaces:**
- Produces:
  - `export interface BranchProfile { powerMult: number; traitShare: Record<TraitId, number> }`
  - `branchProfile(c: Country, branch: UnitType): BranchProfile`
    - piyade ve boş envanter: `{ powerMult: 1, traitShare: tümü 0 }`
    - diğer: `powerMult = Σ n·modelPowerFactor / Σ n`
    - `traitShare[t] = Σ(n·factor; modelde t var) / Σ(n·factor)`
  - Bellekleme: `WeakMap<Record<ModelId, number>, Record<UnitType, BranchProfile>>`; anahtar envanter nesnesi (immutable olduğu için güvenli).
  - `frontTraitShares(c: Country, forces: Forces): Record<TraitId, number>`: kol güç payları × kol `traitShare` toplamı (piyade dahil, piyadede 0).

**Ön adım:** Denge temel ölçümü. Bu görevden önce, scratchpad'deki dünya koşusu probu (`zz_war.test.ts`) tohum 1, 7 ve 42 ile koşulur; toplam savaş ve savaş-yılı defterine yazılır.

- [ ] **Step 1: Write the failing tests**

```ts
it('tamamı Altay olan zırhlı, tamamı M60T olandan 1,35 kat güçlü', () => {
  const base = makeCountry({ id: 'TUR' });
  const altay = { ...base, inventory: { ...stripBranch(base.inventory, 'armor'), altay: base.forces.armor } };
  const m60t = { ...base, inventory: { ...stripBranch(base.inventory, 'armor'), m60t: base.forces.armor } };
  expect(branchPower(altay, 'armor') / branchPower(m60t, 'armor')).toBeCloseTo(1.35, 6);
});

it('envanteri boş ülkede güç bugünküyle aynı (çarpan 1)', () => {
  const c = { ...makeCountry(), inventory: {} };
  expect(branchProfile(c, 'armor').powerMult).toBe(1);
  expect(branchPower(c, 'armor')).toBeCloseTo(c.forces.armor * UNITS.armor.powerPerUnit);
});

it('frontTraitShares: yalnız zırhlı + piyade cephesinde ağır zırh payı = zırhlının güç payı × Altay payı', () => {
  // TUR, zırhlının yarısı Altay (güç ağırlıklı pay hesaplanır), cephe = { infantry: X, armor: Y }
  // beklenen değer elle hesaplanıp karşılaştırılır
});
```

`stripBranch` test içinde yazılan küçük bir yardımcıdır.

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run tests/sim/military/models.test.ts tests/sim/military/forces.test.ts`
Expected: FAIL

- [ ] **Step 3:** Profili yaz. Dört güç hesabında `UNITS[u].powerPerUnit` çarpımına `× branchProfile(c, u).powerMult` ekle. `ai.ts` içindeki elle yazılmış toplamı `branchPower(me, u)` ile değiştir.

- [ ] **Step 4: Run full suite + balance probe**

Run: `npx vitest run`, ardından dünya koşusu probu.
Expected:
- Tüm testler PASS.
- Üç tohumun toplamları temel ölçümün ±%20'si içinde.
- Dışarıdaysa ayar nesil kademe eşikleri (40 bin / 150 bin) ile yapılır, nesil çarpanlarıyla değil. Ayar defterde ruling olarak kaydedilir.

- [ ] **Step 5: Commit** — `git commit -m "Kol profilleri: model nesli ve özellikleri güç hesabına girer"`

---

### Task 4: Özelliklerin muharebeye etkisi ve kayıpların modellere dağılımı

**Files:**
- Modify: `src/sim/military/combat.ts`, `src/sim/military/models.ts`
- Test: `tests/sim/military/combat.test.ts`

**Interfaces:**
- Consumes: `frontTraitShares`, `branchProfile`, `syncInventory`
- Produces:
  - `counterAdvantage(mine, enemy, mineTraits, enemyTraits)`: dışa açılmaz.
  - `distributeBranchLoss(c: Country, branch: ModelBranch, loss: number): Record<ModelId, number>`: ağırlık `n × (armored ? 0.75 : 1)`; hiçbir model adedinin altına düşmez.

**`fight` içindeki değişiklikler** (her biri global kısıttaki değerlerle):
- `counterAdvantage` iki yeni terim alır, sınırı ±0,30 olur.
- Hava üstünlüğü (`aAirEff`, `dAirEff`): hava ve SİHA gücü × `(1 + 0.15 × stealthShare)`.
- Deniz (`aNav`, `dNav`): × `(1 + 0.2 × antiShipShare)`.
- `seaAttackFactor`: denizaşırı harekâtta saldıranın envanterinde `carrier` özellikli model ≥ 1 adet varsa +0,10.
- `speedMult`: kazanan tarafın `× (1 + 0.1 × mobileShare)` çarpanı.
- Savunan taraf (o an geri çekilen değil, toprak savunan; `attAdvancing` mantığıyla): güç × `(1 + 0.12 × defensiveShare)`.
- `applyBranchCasualties`: kol ağırlığı × `(1 − 0.25 × armoredShare)`. Kol kaybı `distributeBranchLoss` ile modellere dağıtılır. Envanter ve `forces` birlikte güncellenir, sonra `syncInventory` çağrılır.

- [ ] **Step 1: Write the failing tests** (her biri iki ülke kurar; özellik dışında her şey eşittir)

```ts
it('hava savunması (S-400) olan savunan, düşman hava ağırlıklı saldırıda karşı-birlik farkını kendi lehine çevirir', ...);
it('ağır zırhlı (Altay) zırhlı kolu aynı muharebede M60T kolundan daha az kayıp verir', ...);
it('carrier (TCG Anadolu) varken denizaşırı günlük ilerleme daha büyük', ...);
it('savunmacı özellik yalnız toprak savunan tarafa güç ekler', ...);
it('kayıp sonrası Σ inventory[kol] = forces[kol] (1e-6) ve negatif adet yok', ...);
it('ilhakta kaybedenin envanteri kaybolur, kazananınki değişmez', ...);
```

Her testte `lastBreakdown` alanları (`counterBonus`, `attackerLoss`, `dailyDelta`) ya da ülkelerin `forces`/`inventory` değerleri karşılaştırılır.

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run tests/sim/military/combat.test.ts`
Expected: yeni testler FAIL, eski testler PASS

- [ ] **Step 3:** Değişiklikleri uygula.

- [ ] **Step 4: Run full suite + balance probe + perf**

Run: `npx vitest run`, ardından dünya koşusu probu.
Expected: tümü PASS (perf testi dahil). Üç tohum temel ölçümün ±%20'si içinde.

- [ ] **Step 5: Commit** — `git commit -m "Muharebe: model özellikleri ve kayıpların modellere dağılımı"`

---

### Task 5: Üretim, teslimat ve silah ticaretinin geçici kuralı

**Files:**
- Modify: `src/sim/military/recruit.ts`, `src/sim/diplomacy/arms.ts`, `src/sim/ai.ts`
- Test: `tests/sim/military/recruit.test.ts`, `tests/sim/diplomacy/arms.test.ts` (yoksa oluştur)

**Interfaces:**
- Consumes: `canBuildModel`, `bestBuildableModel`, `modelUnitCost`, `modelBuildDays`, `addToInventory`, `GENERIC_MODEL`
- Produces:
  - `orderModel(state: GameState, id: string, modelId: ModelId, count: number): GameState`: üretilemiyorsa state değişmez. Kayıt: `{ unitType: branch, modelId, source: 'domestic' }`.
  - `orderUnits(state, id, unitType, count)`: piyade bugünkü gibi; diğer kollar `orderModel(state, id, bestBuildableModel(c, unitType), count)`.
  - `recruitableCount(state, id, count, unitOrModel: UnitType | ModelId)`: model verilirse maliyet `modelUnitCost`, kıyı ve üretilebilirlik kontrolü yapılır.
  - `processRecruitment`: piyade olmayan teslimatlar `addToInventory(c, r.modelId ?? GENERIC_MODEL[kol], r.count)` ile girer. Oyuncu günlüğünde model adı geçer, ör. `"Birlik teslimatı tamamlandı: 50 araç (Altay)"`.
  - `armsDeliveryModel(seller: Country, unitType: TradableUnit): ModelId`: satıcının `origins` içinde olduğu, `exportable` ve `requires`'ı karşılanmış modeller arasından en yüksek nesil; yoksa `GENERIC_MODEL[kol]`.
  - `armsPackagePrice` = adet × `modelUnitCost(seller, model)` × 1,18. Teslimat kaydı `modelId` taşır.

- [ ] **Step 1: Write the failing tests**

```ts
it('TUR zırhlı siparişi varsayılan olarak Altay; teslimatta envantere Altay girer', ...);
it('MLI Leopard sipariş edemez (state aynı kalır); zırhlı siparişi genel modele gider', ...);
it('kıyısız ülke deniz modeli sipariş edemez', ...);
it('modelsiz eski sipariş kaydı teslimatta genel modele girer', ...);
it('ABD’den zırhlı paketi M1A2 Abrams olarak teslim edilir, fiyatı Abrams maliyetiyle hesaplanır', ...);
it('F-22 hiçbir pakette teslim edilmez (satılmaz)', ...);
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run tests/sim/military/recruit.test.ts tests/sim/diplomacy`
Expected: yeni testler FAIL

- [ ] **Step 3:** Uygula. Yapay zekâ `orderUnits` kullanmaya devam eder, böylece otomatik olarak en iyi üretilebilir modeli seçer.

- [ ] **Step 4: Run full suite + balance probe**

Run: `npx vitest run`, ardından dünya koşusu probu.
Expected: tümü PASS, denge ±%20 içinde.

- [ ] **Step 5: Commit** — `git commit -m "Üretim ve teslimat model bazlı; silah paketi satıcının en iyi modeli"`

---

### Task 6: Arayüz — model seçimi, envanter ve istihbarat

**Files:**
- Modify: `src/ui/militaryPanel.ts`, `src/ui/armyHqModal.ts`, `src/ui/countryPanel.ts`, `src/main.ts`, `src/style.css`
- Test: `tests/ui/components.test.ts`

**Interfaces:**
- Consumes: `buildableModels`, `canBuildModel`, `modelDef`, `modelUnitCost`, `modelBuildDays`, `TRAIT_LABELS`, `MODELS`
- Produces:
  - `handlers.onOrderUnits(unitType: UnitType, count: number, modelId?: ModelId)`; iki panelde ve `main.ts`'te. `modelId` varsa `orderModel`, yoksa `orderUnits`.
  - `topModels(c: Country, branch: ModelBranch, n = 2): { id: ModelId; name: string; count: number }[]` (`src/sim/military/models.ts`)

**Davranış:**
- **Hızlı üretim (askeri panel):** Piyade dışı bir kol seçilince `.model-list` görünür. Satırlar o kolun tüm katalog modelleridir; önce üretilebilir olanlar, sonra kilitliler, her grup nesle göre azalan sırada.
  - Satır içeriği: ad, nesil (`3. nesil`), özellik rozetleri (`.trait-badge`, `TRAIT_LABELS`), fiyat ve süre.
  - Kilitli satır `.is-locked` sınıfını alır ve gerekçeyi `title`/alt satırda gösterir.
  - Seçili model `.active` olur; varsayılan `bestBuildableModel`. Sipariş düğmeleri seçili modeli ister.
  - Yalnızca üreticiler arasında kalmamak için kilitli satır sayısı en fazla 6 olur (üretilebilenler hep gösterilir; kilitliler arasında yüksek nesil önce).
- **Karargâh üretim sekmesi:** kol kartlarında aynı model seçimi (açılır liste `select.model-select`).
- **Envanter ızgarası:** her kol hücresinin altında `topModels` satırı, ör. "Altay ×120 · M60T ×650".
- **Ülke paneli (her ülke):** "Öne çıkan silahlar" satırı. Kol başına en çok tutulan model, gücü sıfır olmayan kollar için, " · " ile ayrılır.
- **Sipariş listeleri:** `UNITS[o.unitType].short` yerine `modelId` varsa model adı yazılır.

- [ ] **Step 1: Write the failing tests** (jsdom)

```ts
it('askeri panel: zırhlı seçilince TUR için Altay listede seçili, Leopard 2A7 kilitli ve gerekçeli', ...);
it('askeri panel: model satırına tıklayıp sipariş verince onOrderUnits(armor, n, seçilen model) çağrılır', ...);
it('ülke paneli öne çıkan silahları gösterir (TUR: Altay veya M60T geçer)', ...);
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run tests/ui/components.test.ts`
Expected: yeni testler FAIL

- [ ] **Step 3:** Uygula. Stiller mevcut `.seg-btn` ve `.list-row` diline uyar. Mobilde model satırı tek sütun, rozetler sarılır.

- [ ] **Step 4: Run full suite, build, screenshots**

Run:
- `npx vitest run && npm run build`
- `npx vite preview --port 4173` + scratchpad'deki `shot2.cjs <dir> 1440` ve `mob4.cjs <dir>`

Expected:
- Testler ve derleme temiz.
- Ekran görüntülerinde model listesi okunur.
- 390 px'de `scrollWidth` 390.

- [ ] **Step 5: Commit** — `git commit -m "Arayüz: model seçimi, envanter kırılımı ve öne çıkan silahlar"`

---

## Kapanış kontrolleri

- `npx vitest run` → tümü PASS
- `npm run build` → hatasız
- Dünya koşusu probu (tohum 1, 7, 42) → temel ölçümün ±%20'si içinde; sonuç defterde
