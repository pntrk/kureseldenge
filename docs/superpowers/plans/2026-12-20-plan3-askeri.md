# Küresel Denge — Plan 3: Askeri Sistem

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Asker toplama (maliyet + süre), ordu kalitesi ve gücü, komşu sınırlarına konuşlandırma, savaş ilanı (müttefikler savunmaya katılır), günlük güç karşılaştırmalı çatışma, barış ve tam işgalde ülkenin ilhakı; yapay zekânın askeri kararları; "Askeri" sekmesi.

**Architecture:** Askeri durum `GameState`'e eklenir (`recruitment`, `deployments`, `wars`, `annexed`). Kurallar `src/sim/military/` altında saf fonksiyonlardır. Savaşın ekonomiye ve istikrara etkisi `stepEconomy`'ye ek nedenler olarak girer (açıklanabilirlik). Çatışma `tick` içinde her gün çözülür. Yapay zekâ `runAi` içine askeri bir adım ekler.

**Tech Stack:** Plan 1–2 ile aynı. Yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-12-20-kuresel-denge-design.md` (Askeri maddesi: "birlik üretimi (maliyet + süre), sınır bölgesine konuşlandırma, savaş ilanı, basit güç karşılaştırmalı çatışma çözümü, toprak ele geçirme")

**Önceki iş:** Plan 1 (ekonomi, harita) ve Plan 2 (diplomasi, yapay zekâ) `master`'da.

## Tasarım kararları (spec'in uygulayıcıya bıraktıkları — kullanıcı plan incelemesinde onaylar)

- **Tek asker havuzu.** Birlik türü yok (modüler birlik tasarımı spec'te ilk sürüm dışı). `Country.troops` mevcut alan.
- **Kalite ve güç.** Ordu bütçesi = `spending.military × gdp`. Kalite = `clamp(√(bütçe / asker / 100.000 $), 0,25, 4)`. Güç = asker × kalite. Daha çok asker aynı bütçeyi böler, kaliteyi düşürür; ordu harcaması kaydırıcısı böylece anlam kazanır.
- **Asker toplama.** Maliyet asker başına kişi başı GSYİH'nin yarısı, peşin hazineden ödenir; 90 gün sonra gelir. Tek siparişte en fazla nüfusun %1'i; toplam asker (bekleyenler dahil) nüfusun %5'ini aşamaz. Hazine yetmezse karşılanabilen kadar sipariş verilir.
- **Konuşlandırma** yalnızca komşu ülkelerin sınırına yapılır (deniz kuvveti yok). Konuşlandırılmayan askerler yedektir; savunmada yedeğin %25'i, ülkenin içinde bulunduğu savaş sayısına bölünerek her cepheye katılır.
- **Savaş ilanı** yalnızca komşuya. Aradaki tüm anlaşmalar düşer, ilişki −50. Saldırmazlık paktı bozulursa saldıranın istikrarı −10 ve tüm ülkelerle ilişkisi −10. Savunanın müttefikleri (saldıranla müttefik olmayanlar) saldırana karşı savaşa girer. Komşu olmayan taraflar arasındaki savaş "diplomatiktir": çatışma olmaz, ekonomik etkileri olur.
- **Çatışma** her gün, her komşu savaş için: saldıran gücü = cephedeki askerleri × kalite; savunan gücü = (cephedeki askerleri + yedek payı) × kalite × 1,2. `r = saldıran / toplam`. Cephe durumu (−100…100, artı = saldıran ilerliyor) her gün `2 × (r − 0,5)` değişir. Kayıplar: saldıran cephesi `0,002 × asker × (1 − r)`, savunan katılanı `0,002 × asker × r`.
- **İlhak:** cephe +100'e ulaşırsa saldıran savunanı, −100'e inerse savunan saldıranı ilhak eder (tam ülke; vilayet verisi yok). Kazanan, kaybedenin nüfusunu, GSYİH'sinin %80'ini, hazinesini ve borcunu alır; komşuluklarını devralır. Haritada ilhak edilen ülke kazananın rengine boyanır. Oyuncu ilhak edilirse oyun biter.
- **Barış** beyaz barıştır (ilhak dışında toprak/tazminat yok). Kabul puanı nedenleriyle: cephe durumu, savaş süresi, ilişki. Eşik 0.
- **Savaşın etkileri:** savaş başına büyüme −%2/yıl ("Savaş"); işgal altındaki taraf −%5 × işgal oranı/yıl ("İşgal"); istikrar savaş başına günlük −0,03 ("Savaş yorgunluğu"), işgal oranıyla günlük −0,2 × oran ("İşgal"). Savaşan çiftin ilişki hedefine −50 eklenir.
- **Yapay zekâ:** oyuncuya barış teklif etmez ve oyuncunun barış teklifine kendi adına karar vermez (oyuncunun teklifini kabul/ret `evaluatePeace` ile yapılır, bu karşı tarafın yani yapay zekânın kararıdır). Oyuncuya savaş ilan edebilir (tek taraflı eylem).

## Global Constraints

- SuperPower 2'nin adı, görselleri, arayüz görünümü, metinleri veya veri dosyaları kullanılmaz.
- Oyuncunun gördüğü tüm metinler Türkçe.
- `src/sim/**` hiçbir DOM, `window` veya `src/ui`/`src/map` içe aktarımı yapmaz.
- Her `Change` için `reasons` toplamı `delta`'ya eşittir (göreli tolerans 1e-9); teklif kararları nedenleriyle döner.
- Yapay zekâ oyuncuyla aynı kurallarla, aynı eylem fonksiyonlarıyla oynar; oyuncu adına karar vermez (oyuncunun vergisini, harcamasını, ordusunu, konuşlandırmasını, anlaşmasını değiştirmez).
- İlişkiler −100…+100; hiçbir sayısal alan `NaN`/`Infinity` olmaz; asker ve konuşlandırma asla negatif olmaz.
- Arayüzde oyun akarken düğmeler yalnızca yapı değişince yeniden kurulur (Plan 2 dersi: tıklamalar kaybolmamalı).

## Review Focus

1. **İlhak sonrası askıda kalan referans:** kaybedene ait anlaşma, yaptırım, savaş, konuşlandırma, asker siparişi, ilişki, komşuluk, tarihsel ilişki ve önceki ilhaklar temizlenir/aktarılır; yapay zekâ ve arayüz eksik ülkeyle çökmez. → Task 4 testleri.
2. **Oyuncu ilhak edilir:** oyun açık bir mesajla durur; `countries[playerId]` yokken hiçbir panel çökmez. → Task 4 ve Task 6 testleri.
3. **Konuşlandırma girdileri** (asker sayısından fazla, komşu olmayan, negatif, NaN) kırpılır ya da yok sayılır; kayıplar sonrası konuşlandırmalar toplamı askeri aşmaz. → Task 1 ve Task 4 testleri.
4. **Çok cepheli savaş:** bir ülke aynı anda birkaç savaştayken yedek bölünür, hiçbir değer negatife düşmez. → Task 4 testi.
5. **Yapay zekâ savaş yağmuru:** 211 ülkeli 10 yıllık simülasyonda ülkelerin çoğu ayakta kalır, oyuncuya dokunulmaz, bir yıl 3 saniyeden kısa sürer. → Task 5 testleri.

---

## Dosya yapısı

```
src/sim/types.ts                 # (değişir) Recruitment, War; GameState'e askeri alanlar
src/sim/game.ts                  # (değişir) createGame boş askeri durum; tick askeri adımlar
src/sim/military/forces.ts       # frontKey, quality, strength, reserve, setDeployment, isNeighbor
src/sim/military/recruit.ts      # recruitCost, orderTroops, processRecruitment
src/sim/military/war.ts          # warKey, isAtWar, declareWar, evaluatePeace, proposePeace
src/sim/military/combat.ts       # resolveCombat, annex
src/sim/military/effects.ts      # militaryGrowth, militaryStability
src/sim/economy.ts               # (değişir) stepEconomy extraStability parametresi
src/sim/diplomacy/effects.ts     # (değişir) savaşan çiftin ilişki hedefine −50
src/sim/ai.ts                    # (değişir) askeri adım
src/ui/militaryPanel.ts, src/ui/gameOver.ts
src/map/renderer.ts              # (değişir) ilhak edilenler sahibin renginde, oyuncuyla savaşanlar kırmızı kenar
src/main.ts, src/style.css       # (değişir)
```

---

### Task 1: Askeri durum, kalite, güç ve konuşlandırma

**Files:**
- Modify: `src/sim/types.ts`, `src/sim/game.ts`
- Create: `src/sim/military/forces.ts`
- Test: `tests/sim/military/forces.test.ts`

**Interfaces:**
- Consumes: `GameState`, `Country`, `clamp` (Plan 1), `neighbors` (Plan 2)
- Produces:
```ts
// types.ts — eklenir
export interface Recruitment { countryId: string; count: number; arrives: number } // arrives: gün
export interface War { attacker: string; defender: string; since: number; control: number } // control −100…100, + = saldıran ilerliyor
// GameState'e eklenir:
//   recruitment: Recruitment[];
//   deployments: Record<string, number>; // anahtar frontKey(from, to): from'un to sınırındaki askeri
//   wars: Record<string, War>;           // anahtar warKey(a, b) = pairKey
//   annexed: Record<string, string>;     // ilhak edilen → ilhak eden (zincirler son sahibe işaret eder)
// forces.ts
export const REFERENCE_SPENDING_PER_SOLDIER = 100_000;
export function frontKey(from: string, to: string): string;      // 'TUR>GRC'
export function isNeighbor(state: GameState, a: string, b: string): boolean;
export function quality(c: Country): number;                      // clamp(√(military×gdp / max(troops,1) / 100000), 0.25, 4)
export function strength(c: Country): number;                     // troops × quality
export function deployedTotal(state: GameState, id: string): number;
export function reserve(state: GameState, id: string): number;    // troops − deployedTotal, ≥ 0
export function setDeployment(state: GameState, from: string, to: string, count: number): GameState;
// setDeployment: komşu değilse/NaN/bilinmeyen ülke → aynı durum; count [0, troops − diğer cephelerdeki] aralığına kırpılır; 0 olursa anahtar silinir
```

- [ ] **Step 1: Başarısız testleri yaz**
```ts
const pair = () => createGame([makeCountry({ id: 'A', troops: 100_000 }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })], 'A', { A: ['B'], B: ['A'] });
it('yeni oyunda askeri durum boş', () => {
  const g = pair();
  expect(g.recruitment).toEqual([]); expect(g.deployments).toEqual({}); expect(g.wars).toEqual({}); expect(g.annexed).toEqual({});
});
it('kalite asker başına bütçeye bağlı ve sınırlı', () => {
  // 0.02 × 1e12 = 2e10 bütçe; 400.000 asker → 50.000 $/asker → √0.5
  expect(quality(makeCountry())).toBeCloseTo(Math.SQRT1_2);
  expect(quality(makeCountry({ troops: 0 }))).toBe(4);
  expect(quality(makeCountry({ spending: { health: 0.06, education: 0.05, infrastructure: 0.04, military: 0 } }))).toBe(0.25);
  expect(strength(makeCountry())).toBeCloseTo(400_000 * Math.SQRT1_2);
});
it('konuşlandırma yalnızca komşuya, askerle sınırlı; geçersiz girdi yok sayılır', () => {
  const g = pair();
  expect(setDeployment(g, 'A', 'B', 30_000).deployments).toEqual({ 'A>B': 30_000 });
  expect(setDeployment(g, 'A', 'B', 5e6).deployments['A>B']).toBe(100_000);
  expect(setDeployment(g, 'A', 'B', -5).deployments).toEqual({});
  for (const [to, n] of [['C', 10], ['XXX', 10], ['B', NaN]] as const) expect(setDeployment(g, 'A', to, n)).toBe(g);
  const d = setDeployment(g, 'A', 'B', 30_000);
  expect(reserve(d, 'A')).toBe(70_000); expect(deployedTotal(d, 'A')).toBe(30_000);
});
it('frontKey yönlüdür', () => { expect(frontKey('TUR', 'GRC')).toBe('TUR>GRC'); });
```
- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/sim/military` — Expected: FAIL.
- [ ] **Step 3: Uygula.** `tick` yeni alanları taşır (değiştirmez).
- [ ] **Step 4: Doğrula** — Run: `npx vitest run && npx tsc --noEmit` — Expected: tümü PASS.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "Askeri durum, kalite, güç ve konuşlandırma"`

---

### Task 2: Asker toplama

**Files:**
- Create: `src/sim/military/recruit.ts`
- Test: `tests/sim/military/recruit.test.ts`

**Interfaces:**
- Consumes: Task 1
- Produces:
```ts
export const RECRUIT_DAYS = 90;
export function recruitCost(c: Country, count: number): number;          // count × (gdp / population) × 0.5
export function pendingTroops(state: GameState, id: string): number;
export function orderTroops(state: GameState, id: string, count: number): GameState;
export function processRecruitment(state: GameState): GameState;          // arrives ≤ state.day olanlar askere eklenir
```
Kurallar: `count` sonlu ve ≥ 1 değilse durum aynı. `count = floor(min(count, nüfus×0,01, nüfus×0,05 − troops − pending, hazine / birim maliyet))`; sonuç < 1 ise durum aynı. Hazine düşer, sipariş eklenir (`arrives = day + 90`). Oyuncunun siparişi gelince günlüğe "N asker orduya katıldı".

- [ ] **Step 1: Başarısız testleri yaz**
```ts
const g = () => createGame([makeCountry({ id: 'A', population: 1e7, gdp: 1e11, treasury: 1e10, troops: 100_000 })], 'A');
it('maliyet kişi başı GSYİH’nin yarısı', () => { expect(recruitCost(g().countries.A, 1000)).toBe(5e6); }); // 1e11/1e7=10000 → 5000/asker
it('sipariş hazineden ödenir ve 90 gün sonra gelir', () => {
  let s = orderTroops(g(), 'A', 50_000);
  expect(s.countries.A.treasury).toBe(1e10 - 2.5e8);
  expect(pendingTroops(s, 'A')).toBe(50_000);
  s = processRecruitment({ ...s, day: 89 }); expect(s.countries.A.troops).toBe(100_000);
  s = processRecruitment({ ...s, day: 90 }); expect(s.countries.A.troops).toBe(150_000); expect(s.recruitment).toEqual([]);
  expect(s.log.at(-1)?.text).toContain('orduya katıldı');
});
it('tek sipariş nüfusun %1’i, toplam %5 ile sınırlı', () => {
  expect(pendingTroops(orderTroops(g(), 'A', 1e6), 'A')).toBe(100_000);
  const full = createGame([makeCountry({ id: 'A', population: 1e7, gdp: 1e11, treasury: 1e10, troops: 480_000 })], 'A');
  expect(pendingTroops(orderTroops(full, 'A', 50_000), 'A')).toBe(20_000);
});
it('hazine yetmezse karşılanabilen kadar; geçersiz miktar durumu değiştirmez', () => {
  const poor = createGame([makeCountry({ id: 'A', population: 1e7, gdp: 1e11, treasury: 5e7, troops: 0 })], 'A');
  expect(pendingTroops(orderTroops(poor, 'A', 50_000), 'A')).toBe(10_000);
  const s = g();
  for (const bad of [0, -5, NaN, Infinity, 0.5]) expect(orderTroops(s, 'A', bad)).toBe(s);
  expect(orderTroops(s, 'XXX', 10)).toBe(s);
});
```
- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/sim/military/recruit.test.ts` — Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Doğrula** — Run: `npx vitest run && npx tsc --noEmit` — Expected: tümü PASS.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "Asker toplama"`

---

### Task 3: Savaş ilanı ve barış

**Files:**
- Create: `src/sim/military/war.ts`
- Test: `tests/sim/military/war.test.ts`

**Interfaces:**
- Consumes: Task 1; `pairKey`, `getRelation`, `adjustRelation`, `hasTreaty`, `treatyKey` (Plan 2), `ProposalResult` (Plan 2), `logForPlayer` (Plan 2)
- Produces:
```ts
export function warKey(a: string, b: string): string;                     // pairKey(a, b)
export function isAtWar(state: GameState, a: string, b: string): boolean;
export function warsOf(state: GameState, id: string): War[];
export function canDeclareWar(state: GameState, attacker: string, defender: string): string | null; // null = olur; yoksa Türkçe neden
export function declareWar(state: GameState, attacker: string, defender: string): GameState;
export function evaluatePeace(state: GameState, from: string, to: string): ProposalResult; // karar `to`'nun
export function proposePeace(state: GameState, from: string, to: string): { state: GameState; result: ProposalResult };
```
Kurallar:
- `canDeclareWar` nedenleri: "Kendine savaş ilan edilemez", "Bilinmeyen ülke", "Zaten savaştasınız", "Ortak sınırınız yok".
- `declareWar`: aradaki üç anlaşma türü silinir; ilişki −50; pakt bozulduysa saldıranın istikrarı −10 (0'ın altına inmez) ve saldıranın tüm diğer ülkelerle ilişkisi −10; savaş eklenir (`control: 0`). Savunanın müttefiki olup saldıranla müttefik olmayan her ülke için `{attacker: saldıran, defender: müttefik}` savaşı eklenir (zaten savaşta değilse). Günlük (oyuncu tarafsa): "X sana savaş ilan etti" / "X ülkesine savaş ilan ettin" / "X müttefiki olarak savaşa girdi".
- `evaluatePeace` (karar `to`'nun): nedenler "Cephe durumu" (`to`'nun lehine olan cephe değeri × −0,5), "Savaş süresi" (`+min(40, gün/20)`), "İlişki" (`ilişki / 4`). Eşik 0. Savaşta değillerse tek neden "Savaşta değilsiniz", kabul yok.
- `proposePeace`: kabulde savaş silinir, ilişki +10, günlük "X ile barış imzalandı"; retde durum aynı, günlük yok.

- [ ] **Step 1: Başarısız testleri yaz**
```ts
const world = () => {
  const g = createGame(['A', 'B', 'C', 'D'].map((id) => makeCountry({ id, name: `Ülke ${id}` })), 'A', { A: ['B'], B: ['A', 'C'], C: ['B'], D: [] });
  return proposeTreaty(proposeTreaty(g, 'B', 'C', 'trade').state, 'B', 'D', 'trade').state;
};
it('komşuya savaş ilanı: anlaşmalar düşer, ilişki −50, savaş eklenir', () => {
  let g = proposeTreaty(world(), 'A', 'B', 'trade').state; // ilişki 10
  g = declareWar(g, 'A', 'B');
  expect(isAtWar(g, 'B', 'A')).toBe(true);
  expect(hasTreaty(g, 'A', 'B', 'trade')).toBe(false);
  expect(getRelation(g, 'A', 'B')).toBe(-40);
  expect(g.wars[warKey('A', 'B')]).toEqual({ attacker: 'A', defender: 'B', since: 0, control: 0 });
  expect(g.log.at(-1)?.text).toContain('savaş ilan ettin');
});
it('geçersiz savaş ilanları nedenleriyle reddedilir ve durum değişmez', () => {
  const g = world();
  expect(canDeclareWar(g, 'A', 'A')).toBe('Kendine savaş ilan edilemez');
  expect(canDeclareWar(g, 'A', 'XXX')).toBe('Bilinmeyen ülke');
  expect(canDeclareWar(g, 'A', 'C')).toBe('Ortak sınırınız yok');
  expect(declareWar(g, 'A', 'C')).toBe(g);
  expect(canDeclareWar(declareWar(g, 'A', 'B'), 'A', 'B')).toBe('Zaten savaştasınız');
});
it('savunanın müttefikleri savaşa girer (komşu olmasa da)', () => {
  let g = world();
  g = adjustRelation(adjustRelation(g, 'B', 'C', 50), 'B', 'D', 50);
  g = proposeTreaty(proposeTreaty(g, 'B', 'C', 'alliance').state, 'B', 'D', 'alliance').state;
  g = declareWar(g, 'A', 'B');
  expect(isAtWar(g, 'A', 'C')).toBe(true);
  expect(isAtWar(g, 'A', 'D')).toBe(true);
  expect(g.wars[warKey('A', 'C')].attacker).toBe('A');
});
it('saldırmazlık paktını bozmak istikrar ve herkesle ilişki kaybettirir', () => {
  let g = adjustRelation(world(), 'A', 'B', 20);
  g = proposeTreaty(g, 'A', 'B', 'nonAggression').state;
  const before = g.countries.A.stability;
  g = declareWar(g, 'A', 'B');
  expect(g.countries.A.stability).toBe(before - 10);
  expect(getRelation(g, 'A', 'C')).toBe(-10);
});
it('barış: kaybeden tarafın kabulü nedenleriyle', () => {
  let g = declareWar(world(), 'A', 'B');
  g = { ...g, wars: { ...g.wars, [warKey('A', 'B')]: { ...g.wars[warKey('A', 'B')], control: 60 } } };
  const toLoser = evaluatePeace(g, 'A', 'B');  // B kaybediyor: cephe değeri B için −60 → +30
  expect(toLoser.accepted).toBe(true);
  expect(toLoser.reasons.reduce((s, r) => s + r.amount, 0)).toBe(toLoser.score);
  const toWinner = evaluatePeace(g, 'B', 'A'); // A kazanıyor: −30, ilişki −50/4
  expect(toWinner.accepted).toBe(false);
  const { state } = proposePeace(g, 'A', 'B');
  expect(isAtWar(state, 'A', 'B')).toBe(false);
  expect(state.log.at(-1)?.text).toContain('barış');
  expect(evaluatePeace(world(), 'A', 'B').reasons.map((r) => r.label)).toEqual(['Savaşta değilsiniz']);
});
```
- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/sim/military/war.test.ts` — Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Doğrula** — Run: `npx vitest run && npx tsc --noEmit` — Expected: tümü PASS.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "Savaş ilanı ve barış"`

---

### Task 4: Çatışma, ilhak ve savaşın etkileri

**Files:**
- Create: `src/sim/military/combat.ts`, `src/sim/military/effects.ts`
- Modify: `src/sim/economy.ts`, `src/sim/diplomacy/effects.ts`, `src/sim/game.ts`
- Test: `tests/sim/military/combat.test.ts`

**Interfaces:**
- Consumes: Task 1–3
- Produces:
```ts
// combat.ts
export function resolveCombat(state: GameState): GameState;              // tüm savaşlar için bir günlük çatışma; ±100'de annex
export function annex(state: GameState, conqueror: string, victim: string): GameState;
// effects.ts
export function militaryGrowth(state: GameState, id: string): Reason[];    // yıllık oranlar: "Savaş", "İşgal"
export function militaryStability(state: GameState, id: string): Reason[]; // günlük miktarlar: "Savaş yorgunluğu", "İşgal"
// economy.ts — imza genişler
export function stepEconomy(c: Country, extraGrowth?: Reason[], extraStability?: Reason[]): { next: Country; changes: Change[] };
```
- Çatışma "Tasarım kararları"ndaki formülle; yalnızca komşu taraflar arasında. Toplam gücü 0 olan cephede değişiklik yok. Savunanın kaybı önce o cephedeki askerlerinden, kalanı yedekten düşer. Kayıplar sonrası her konuşlandırma ilgili ülkenin askeriyle sınırlanır.
- İşgal oranı: bir ülkenin aleyhine olan cephe değerlerinin en büyüğü / 100.
- `annex`: kurallar "Tasarım kararları"nda; ek olarak kaybedenin içinde bulunduğu tüm savaşlar biter; kaybedeni içeren anlaşma, yaptırım, konuşlandırma, sipariş, ilişki ve tarihsel ilişki kayıtları silinir; `neighbors`'ta kaybedenin komşuları kazanana aktarılır (kazanan kendine komşu olmaz) ve diğer listelerde kaybeden kazananla değiştirilir (tekrarsız, sıralı); `annexed[kaybeden] = kazanan` ve kaybedene işaret eden eski kayıtlar da kazanana çevrilir. Günlük: "X, Y ülkesini ilhak etti" (oyuncu taraf olmasa da yazılır — dünya olayı). Oyuncu kaybedense günlük "Ülken X tarafından ilhak edildi".
- `driftRelations`: savaşan çiftin hedefine −50.
- `tick` sırası: ekonomi (`stepEconomy(c, [...diplomaticGrowth, ...militaryGrowth], militaryStability)`) → `processRecruitment` → `resolveCombat` → `driftRelations` → yapay zekâ. Oyuncu yoksa (ilhak edildiyse) `lastChanges = []`.

- [ ] **Step 1: Başarısız testleri yaz**
```ts
const front = (aTroops: number, bTroops: number, extra: Partial<GameState> = {}) => {
  let g = createGame([makeCountry({ id: 'A', troops: aTroops }), makeCountry({ id: 'B', troops: bTroops }), makeCountry({ id: 'C' })], 'C', { A: ['B'], B: ['A', 'C'], C: ['B'] });
  g = setDeployment(setDeployment(declareWar(g, 'A', 'B'), 'A', 'B', aTroops), 'B', 'A', bTroops);
  return { ...g, ...extra };
};
it('güçlü saldıran ilerler, iki taraf da kayıp verir', () => {
  const g = resolveCombat(front(400_000, 100_000));
  const w = g.wars[warKey('A', 'B')];
  expect(w.control).toBeGreaterThan(0);
  expect(g.countries.A.troops).toBeLessThan(400_000);
  expect(g.countries.B.troops).toBeLessThan(100_000);
  expect(g.deployments['B>A']).toBeLessThanOrEqual(g.countries.B.troops);
});
it('savunan avantajı: eşit kuvvette saldıran geri düşer', () => {
  expect(resolveCombat(front(100_000, 100_000)).wars[warKey('A', 'B')].control).toBeLessThan(0);
});
it('komşu olmayan savaşta çatışma olmaz', () => {
  let g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' }), makeCountry({ id: 'D' })], 'A', { A: ['B'], B: ['A'], D: [] });
  g = { ...g, wars: { [warKey('A', 'D')]: { attacker: 'A', defender: 'D', since: 0, control: 0 } } };
  const n = resolveCombat(g);
  expect(n.wars[warKey('A', 'D')].control).toBe(0);
  expect(n.countries.D.troops).toBe(g.countries.D.troops);
});
it('cephe 100 olunca ilhak: referanslar temizlenir, komşuluk devralınır', () => {
  let g = front(400_000, 100_000);
  g = proposeTreaty(g, 'B', 'C', 'trade').state;
  g = orderTroops(g, 'B', 1000);
  g = { ...g, annexed: { X: 'B' }, wars: { ...g.wars, [warKey('A', 'B')]: { ...g.wars[warKey('A', 'B')], control: 99.9 } } };
  const n = resolveCombat(g);
  expect(n.countries.B).toBeUndefined();
  expect(n.annexed).toEqual({ X: 'A', B: 'A' });
  expect(Object.keys(n.wars)).toEqual([]);
  expect(Object.keys(n.treaties).some((k) => k.includes('B'))).toBe(false);
  expect(Object.keys(n.deployments).some((k) => k.includes('B'))).toBe(false);
  expect(n.recruitment.some((r) => r.countryId === 'B')).toBe(false);
  expect(n.neighbors.A).toEqual(['C']);
  expect(n.neighbors.C).toEqual(['A']);
  expect(n.neighbors.B).toBeUndefined();
  expect(n.countries.A.population).toBe(160e6);
  expect(n.log.at(-1)?.text).toContain('ilhak etti');
});
it('çok cepheli savaşta değerler negatife düşmez ve konuşlandırma askeri aşmaz', () => {
  let g = createGame(['A', 'B', 'C'].map((id) => makeCountry({ id, troops: 100_000 })), null, { A: ['B', 'C'], B: ['A'], C: ['A'] });
  g = declareWar(declareWar(g, 'B', 'A'), 'C', 'A');
  g = setDeployment(setDeployment(g, 'B', 'A', 100_000), 'C', 'A', 100_000);
  g = setDeployment(setDeployment(g, 'A', 'B', 50_000), 'A', 'C', 50_000);
  for (let i = 0; i < 2000 && g.countries.A; i++) g = resolveCombat(g);
  for (const c of Object.values(g.countries)) expect(c.troops).toBeGreaterThanOrEqual(0);
  for (const [k, v] of Object.entries(g.deployments)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(g.countries[k.split('>')[0]].troops); }
});
it('savaş ve işgal ekonomi ve istikrar nedenleri olarak görünür; toplam kuralı tutar', () => {
  let g = front(400_000, 100_000);
  g = { ...g, wars: { [warKey('A', 'B')]: { ...g.wars[warKey('A', 'B')], control: 50 } } };
  expect(militaryGrowth(g, 'B').map((r) => r.label)).toEqual(['Savaş', 'İşgal']);
  expect(militaryGrowth(g, 'B')[1].amount).toBeCloseTo(-0.025);
  expect(militaryStability(g, 'A').map((r) => r.label)).toEqual(['Savaş yorgunluğu']);
  const { changes } = stepEconomy(g.countries.B, militaryGrowth(g, 'B'), militaryStability(g, 'B'));
  const st = changes.find((c) => c.stat === 'stability')!;
  expect(st.reasons.map((r) => r.label)).toContain('İşgal');
  expect(Math.abs(st.reasons.reduce((s, r) => s + r.amount, 0) - st.delta)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(st.delta)));
});
it('oyuncu ilhak edilince tick çökmez ve günlüğe yazılır', () => {
  let g = front(400_000, 100_000);
  g = { ...g, playerId: 'B', wars: { [warKey('A', 'B')]: { ...g.wars[warKey('A', 'B')], control: 99.9 } } };
  const n = tick(g);
  expect(n.countries.B).toBeUndefined();
  expect(n.lastChanges).toEqual([]);
  expect(n.log.some((e) => e.text.includes('Ülken'))).toBe(true);
  expect(() => tick(n)).not.toThrow();
});
it('savaşan çiftin ilişkisi −50 yönüne kayar', () => {
  const g = driftRelations(front(1, 1)); // −50 → hedef −50: değişmez
  expect(getRelation(g, 'A', 'B')).toBeCloseTo(-50);
});
```
- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/sim/military/combat.test.ts` — Expected: FAIL.
- [ ] **Step 3: Uygula ve `tick`'e bağla.**
- [ ] **Step 4: Doğrula** — Run: `npx vitest run && npx tsc --noEmit` — Expected: tümü PASS (Plan 1–2'nin 10 yıllık testleri dahil).
- [ ] **Step 5: Commit** — `git add -A && git commit -m "Çatışma, ilhak ve savaşın etkileri"`

---

### Task 5: Yapay zekânın askeri kararları

**Files:**
- Modify: `src/sim/ai.ts`
- Test: `tests/sim/military/ai.test.ts`

**Interfaces:**
- Consumes: Task 1–4
- Produces: `runAi` aynı imzayla; içinde ekonomi → diplomasi → `militaryAction` (dışa aktarılır: `export function militaryAction(state: GameState, id: string): GameState`). Her çalışmada en fazla bir askeri eylem türü artı konuşlandırma ayarı.

`militaryAction` öncelikleri:
1. **Savaştaysa:** askerlerin %80'i komşu savaş cephelerine, düşman gücüyle orantılı dağıtılır. Oyuncu olmayan bir düşmanla savaşında kendi lehine cephe değeri ≤ −20 ya da savaş 365 günü geçtiyse `proposePeace` (oyuncuya barış teklif edilmez).
2. **Savaşta değilse:** askerlerin %30'u ilişkisi < −30 olan komşulara eşit dağıtılır; böyle komşu yoksa tüm konuşlandırmalar sıfırlanır.
3. **Asker toplama:** gücü, en güçlü düşman/hasım komşusunun (ilişki < −30) gücünün 0,8 katından azsa ve hazine maliyetin 2 katından fazlaysa nüfusun %0,5'i kadar `orderTroops`.
4. **Savaş ilanı:** savaşta değil, istikrar > 50 ve şu koşulları sağlayan ilk komşu (ilişkiye göre artan): ilişki < −70, saldırmazlık paktı yok, kendi gücü ≥ 2 × (hedefin gücü + hedefin saldırana komşu müttefiklerinin gücü). Oyuncu da hedef olabilir.

- [ ] **Step 1: Başarısız testleri yaz**
```ts
const rivals = (aTroops: number, rel: number) =>
  adjustRelation(createGame([makeCountry({ id: 'P' }), makeCountry({ id: 'A', troops: aTroops }), makeCountry({ id: 'B', troops: 100_000 })], 'P', { A: ['B'], B: ['A'], P: [] }), 'A', 'B', rel);
it('çok güçlü ve nefret eden yapay zekâ savaş ilan eder', () => {
  expect(isAtWar(militaryAction(rivals(1_000_000, -80), 'A'), 'A', 'B')).toBe(true);
});
it('yeterince güçlü değilse ya da nefret yoksa savaş ilan etmez', () => {
  expect(isAtWar(militaryAction(rivals(150_000, -80), 'A'), 'A', 'B')).toBe(false);
  expect(isAtWar(militaryAction(rivals(1_000_000, -40), 'A'), 'A', 'B')).toBe(false);
});
it('hasım komşu sınırına askerin %30’unu konuşlandırır', () => {
  expect(militaryAction(rivals(150_000, -40), 'A').deployments['A>B']).toBeCloseTo(45_000);
});
it('savaşta askerin %80’ini cepheye sürer', () => {
  const g = declareWar(rivals(150_000, -40), 'B', 'A');
  expect(militaryAction(g, 'A').deployments['A>B']).toBeCloseTo(120_000);
});
it('zayıfsa asker toplar', () => {
  const g = rivals(10_000, -40);
  expect(pendingTroops(militaryAction(g, 'A'), 'A')).toBeGreaterThan(0);
});
it('kaybeden yapay zekâ barış ister; oyuncuya barış teklif etmez', () => {
  // ilişki 40 → savaşla −10; B'nin kararı: cephe +60 → −30, süre 800 gün → +40, ilişki −2,5 → kabul
  let g = declareWar(rivals(150_000, 40), 'A', 'B');
  g = { ...g, day: 800, wars: { [warKey('A', 'B')]: { ...g.wars[warKey('A', 'B')], control: -60 } } };
  expect(isAtWar(militaryAction(g, 'A'), 'A', 'B')).toBe(false);
  let p = createGame([makeCountry({ id: 'P' }), makeCountry({ id: 'A' })], 'P', { A: ['P'], P: ['A'] });
  p = declareWar(p, 'A', 'P');
  p = { ...p, wars: { [warKey('A', 'P')]: { ...p.wars[warKey('A', 'P')], control: -60 } } };
  expect(isAtWar(militaryAction(p, 'A'), 'A', 'P')).toBe(true);
});
it('211 ülkeli 10 yıl: çoğu ülke ayakta, oyuncunun ordusuna dokunulmaz, yıl başına < 3 sn', () => {
  const ids = Array.from({ length: 211 }, (_, i) => `K${String(i).padStart(3, '0')}`);
  const neighbors = Object.fromEntries(ids.map((id, i) => [id, [ids[(i + 1) % 211], ids[(i + 210) % 211]]]));
  const history = Object.fromEntries(ids.map((id, i) => [pairKey(id, ids[(i + 1) % 211]), ((i * 37) % 121) - 60]));
  let g = createGame(ids.map((id, i) => makeCountry({ id, gdp: 1e10 * ((i % 50) + 1), troops: 20_000 * ((i % 7) + 1) })), ids[0], neighbors, history);
  const player = g.countries[ids[0]];
  const t0 = performance.now();
  for (let d = 0; d < 3650 && g.countries[ids[0]]; d++) g = tick(g);
  expect((performance.now() - t0) / 10).toBeLessThan(3000);
  expect(Object.keys(g.countries).length).toBeGreaterThan(150);
  if (g.countries[ids[0]]) {
    expect(g.countries[ids[0]].spending).toEqual(player.spending);
    expect(Object.keys(g.deployments).some((k) => k.startsWith(`${ids[0]}>`))).toBe(false);
    expect(g.recruitment.some((r) => r.countryId === ids[0])).toBe(false);
  }
});
```
- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/sim/military/ai.test.ts` — Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Doğrula** — Run: `npx vitest run && npx tsc --noEmit` — Expected: tümü PASS.
- [ ] **Step 5: Gerçek veride gözle kontrol** — Geçici bir test dosyasıyla (`tests/tmp/`, iş bitince silinir) gerçek 211 ülke, komşuluk ve tarihsel ilişkiyle 10 yıl çalıştır; yıl 1, 5, 10'da savaş sayısını, ilhak sayısını ve tik süresini kaydet. Expected: birkaç savaş olur, ilhak sayısı 30'un altında, ortalama tik < 10 ms. Sonuçları kayıt defterine yaz.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "Yapay zekânın askeri kararları"`

---

### Task 6: Askeri arayüz, harita ve oyun sonu

**Files:**
- Create: `src/ui/militaryPanel.ts`, `src/ui/gameOver.ts`
- Modify: `src/map/renderer.ts`
- Test: `tests/ui/military.test.ts` (`// @vitest-environment jsdom`)

**Interfaces:**
- Consumes: Task 1–4; `ProposalResult`, `getRelation` (Plan 2)
- Produces:
```ts
export interface MilitaryHandlers {
  onRecruit(count: number): void;
  onDeploy(target: string, delta: number): void;   // delta: ±(oyuncu askerinin %10'u, yuvarlanmış)
  onDeclareWar(target: string): void;
  onPeace(target: string): ProposalResult;
}
export function createMilitaryPanel(h: MilitaryHandlers): { el: HTMLElement; update(state: GameState, selectedId: string | null): void };
export function createGameOver(text: string, onRestart: () => void): HTMLElement;
export function ownerOf(state: GameState, id: string): string;  // renderer.ts: annexed[id] ?? id
```
Panel davranışı:
- Seçim yok ya da oyuncu: "Ordu" başlığı; "Asker: N", "Kalite: 0,71", "Güç: N"; "Asker topla" altında "+10.000", "+50.000", "+100.000" düğmeleri ve her birinin maliyeti; bekleyen siparişler "N asker — varış: tarih"; "Cepheler": her komşu için "Ad: N asker" ve "+" / "−" düğmeleri; "Savaşlar": her savaş için "Ad — cephe: %35 lehine/aleyhine" ve "Barış öner". Yoksa "Yok".
- Başka ülke: "Tahmini güç: N (senin: M)"; savaşta değil ve komşuysa "Savaş ilan et" → tıklanınca aynı yerde "Emin misin? Evet, savaş ilan et" ve "Vazgeç" (iki adımlı onay); komşu değilse "Ortak sınırınız yok; savaş ilan edilemez."; savaştaysa cephe durumu ve "Barış öner"; barış sonucu Plan 2'deki teklif sonucu gibi gösterilir.
- Oyuncu yoksa (ilhak edildi) panel boş kalır, çökmez.
- Yapı imzası (seçim, savaşlar, komşular, sipariş sayısı, sonuç sürümü, onay adımı) değişmedikçe düğmeler yeniden kurulmaz; sayılar metin olarak güncellenir.
- Harita: dolgu rengi `ownerOf` ile belirlenir (oyuncunun ilhak ettikleri oyuncu renginde; diğer ilhaklar sahibin ilişki rengi/nötr). Oyuncuyla savaşta olan ülkelerin kenarı `#e05a4a`, 1,5 px.

- [ ] **Step 1: Başarısız testleri yaz**
```ts
const setup = () => {
  const calls: string[] = [];
  let g = createGame([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' }), makeCountry({ id: 'JPN', name: 'Japonya' })], 'TUR', { TUR: ['GRC'], GRC: ['TUR'], JPN: [] });
  const panel = createMilitaryPanel({
    onRecruit: (n) => calls.push(`recruit:${n}`),
    onDeploy: (t, d) => calls.push(`deploy:${t}:${d}`),
    onDeclareWar: (t) => calls.push(`war:${t}`),
    onPeace: (t) => { calls.push(`peace:${t}`); return { accepted: false, score: -5, threshold: 0, reasons: [{ label: 'Cephe durumu', amount: -5 }] }; },
  });
  const button = (text: string) => [...panel.el.querySelectorAll('button')].find((b) => b.textContent === text);
  return { calls, g, panel, button };
};
it('ordu özeti, asker toplama ve cephe düğmeleri', () => {
  const { calls, g, panel, button } = setup();
  panel.update(g, null);
  expect(panel.el.textContent).toContain('Asker: 400.000');
  expect(panel.el.textContent).toContain('Yunanistan: 0 asker');
  button('+50.000')!.click();
  button('+')!.click();
  expect(calls).toEqual(['recruit:50000', 'deploy:GRC:40000']);
});
it('savaş ilanı iki adımlı onay ister', () => {
  const { calls, g, panel, button } = setup();
  panel.update(g, 'GRC');
  button('Savaş ilan et')!.click();
  expect(calls).toEqual([]);
  button('Vazgeç')!.click();
  button('Savaş ilan et')!.click();
  button('Emin misin? Evet, savaş ilan et')!.click();
  expect(calls).toEqual(['war:GRC']);
});
it('komşu olmayana savaş düğmesi yok, nedeni yazılı', () => {
  const { g, panel, button } = setup();
  panel.update(g, 'JPN');
  expect(button('Savaş ilan et')).toBeUndefined();
  expect(panel.el.textContent).toContain('Ortak sınırınız yok');
});
it('savaşta cephe durumu ve barış sonucu gösterilir', () => {
  const { calls, g, panel, button } = setup();
  const w = declareWar(g, 'GRC', 'TUR');
  panel.update({ ...w, wars: { [warKey('GRC', 'TUR')]: { ...w.wars[warKey('GRC', 'TUR')], control: 35 } } }, 'GRC');
  expect(panel.el.textContent).toContain('%35 aleyhine');
  button('Barış öner')!.click();
  expect(calls).toEqual(['peace:GRC']);
  expect(panel.el.textContent).toContain('Reddedildi');
});
it('yapı değişmezse düğmeler korunur', () => {
  const { g, panel, button } = setup();
  panel.update(g, null);
  const b = button('+10.000');
  panel.update({ ...g, day: 3, countries: { ...g.countries, TUR: { ...g.countries.TUR, troops: 410_000 } } }, null);
  expect(button('+10.000')).toBe(b);
  expect(panel.el.textContent).toContain('Asker: 410.000');
});
it('oyuncu ilhak edilmişse panel çökmez', () => {
  const { g, panel } = setup();
  const { TUR: _gone, ...rest } = g.countries;
  expect(() => panel.update({ ...g, countries: rest }, null)).not.toThrow();
});
it('ownerOf ve oyun sonu ekranı', () => {
  const g = createGame([makeCountry({ id: 'A' })], 'A');
  expect(ownerOf({ ...g, annexed: { B: 'A' } }, 'B')).toBe('A');
  expect(ownerOf(g, 'A')).toBe('A');
  let restarted = false;
  const el = createGameOver('Ülken Yunanistan tarafından ilhak edildi', () => (restarted = true));
  expect(el.textContent).toContain('ilhak edildi');
  [...el.querySelectorAll('button')].find((b) => b.textContent === 'Yeni oyun')!.click();
  expect(restarted).toBe(true);
});
```
- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/ui/military.test.ts` — Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Doğrula** — Run: `npx vitest run && npx tsc --noEmit` — Expected: tümü PASS.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "Askeri arayüz, harita ve oyun sonu"`

---

### Task 7: Bağlama ve tarayıcıda doğrulama

**Files:**
- Modify: `src/main.ts`, `src/style.css`, `src/ui/countryPanel.ts` (Asker satırının yanına "Güç")
- Test: `tests/ui/components.test.ts` (ülke panelinde güç)

**Interfaces:**
- Consumes: Task 1–6

- [ ] **Step 1: Başarısız testi yaz** (`components.test.ts`'e)
```ts
it('ülke paneli askeri gücü gösterir', () => {
  const p = createCountryPanel();
  p.update(makeCountry({ name: 'Türkiye' }));
  expect(p.el.textContent).toContain('Güç');
});
```
- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/ui/components.test.ts` — Expected: FAIL.
- [ ] **Step 3: Uygula ve bağla.** Üçüncü sekme "Askeri". Haritada tıklanan ilhak edilmiş bölge `ownerOf` ile sahibine çevrilerek seçilir. Askeri eylemler `orderTroops`/`setDeployment`/`declareWar`/`proposePeace`'i oyuncu adına çağırır; `onDeploy` mevcut konuşlandırmaya `delta` ekler. Her render'da oyuncu yoksa döngü duraklatılır ve `createGameOver` gösterilir; "Yeni oyun" sayfayı yeniden yükler. Seçili ülke ilhak edildiyse seçim sahibine geçer.
- [ ] **Step 4: Tip denetimi, testler, derleme** — Run: `npm run build && npm test` — Expected: hatasız, tümü PASS.
- [ ] **Step 5: Tarayıcıda elle doğrula** — `npm run dev`; Türkiye → Askeri sekmesi: ordu özeti görünür → "+50.000" → hazine düşer, sipariş listede → 4x'te ~3 ay → "orduya katıldı" günlüğü → tarihsel ilişkisi kötü bir komşu seç → "Savaş ilan et" → onay → olaylarda savaş, haritada kırmızı kenar → cepheye "+" ile asker gönder → birkaç ay oynat, cephe durumu değişir → "Barış öner" sonucu nedenleriyle görünür → oyun akarken düğmeler tıklanabilir, konsolda hata yok.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "Askeri sistemi bağla"`
