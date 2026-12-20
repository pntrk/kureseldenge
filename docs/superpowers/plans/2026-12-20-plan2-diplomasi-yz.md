# Küresel Denge — Plan 2: Diplomasi ve Yapay Zekâ

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ülkeler arası ilişkiler, anlaşmalar (ticaret, saldırmazlık, ittifak), yaptırımlar ve yardım; teklif kabul/ret kararlarının nedenleriyle gösterilmesi; oyuncu dışındaki ülkeleri aynı kurallarla yöneten yapay zekâ.

**Architecture:** Diplomasi durumu `GameState` içine eklenir (`relations`, `treaties`, `sanctions`, `neighbors`). Kurallar `src/sim/diplomacy/` altında saf fonksiyonlardır; ekonomiye etkisi `stepEconomy`'ye verilen ek büyüme nedenleriyle girer (açıklanabilirlik kuralı korunur). Yapay zekâ `src/sim/ai.ts` içinde, oyuncunun kullandığı eylem fonksiyonlarının aynısını çağırır. Arayüzde sağ panel sekmeli olur (Ekonomi / Diplomasi) ve harita "İlişkiler" görünümüne geçebilir.

**Tech Stack:** Plan 1 ile aynı (Vite, TypeScript strict, Vitest + jsdom, d3-geo, topojson-client). Yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-12-20-kuresel-denge-design.md` (Diplomasi ve Yapay zekâ maddeleri)

**Önceki iş:** Plan 1 `master`'da (ekonomi, harita, zaman, arayüz). Sonraki: Plan 3 Askeri.

## Tasarım kararları (spec'in uygulayıcıya bıraktıkları — benim kararlarım)

- **Başlangıç ilişkileri 0.** Açık ve güvenilir ikili ilişki verisi yok; çeşitlilik yapay zekâ eylemlerinden doğar. İlişki −100…+100 aralığına kırpılır.
- **Anlaşmalar ikilidir.** Türler: `trade` (ticaret), `nonAggression` (saldırmazlık), `alliance` (ittifak). Aynı çift için aynı türden en fazla bir anlaşma.
- **Kabul eşikleri:** ticaret ≥ 0, saldırmazlık ≥ 10, ittifak ≥ 40 (karar puanı, ilişki + değiştiriciler).
- **Yaptırım** tek yönlüdür; uygulanınca iki ülke arasındaki ticaret anlaşması ve ittifak düşer.
- **Ekonomik etki (yıllık büyümeye):** her ticaret anlaşması +%0,3 (toplam en fazla +%1,5); yaptırım altındaki ülke −%2 × (yaptırım uygulayanların GSYİH'si / dünya GSYİH'si) × 10, en fazla −%3; yaptırım uygulayan −%0,1 her yaptırım için.
- **İlişki dinamiği:** her gün hedefe günlük %1 yaklaşır. Hedef = 20·ticaret + 15·saldırmazlık + 30·ittifak − 40·(iki yönden herhangi birinde yaptırım). Eylemler anlık sıçrama yapar.
- **Yapay zekâ** her ülke için 30 günde bir, ülke sırasına göre kaydırılmış günlerde çalışır (hepsi aynı gün değil). Rastgelelik yok; eşitlikte ülke kimliğine göre sıralanır, yani deterministik.

## Global Constraints

- SuperPower 2'nin adı, görselleri, arayüz görünümü, metinleri veya veri dosyaları kullanılmaz.
- Oyuncunun gördüğü tüm metinler Türkçe.
- `src/sim/**` hiçbir DOM, `window` veya `src/ui`/`src/map` içe aktarımı yapmaz.
- Her `Change` için `reasons` toplamı `delta`'ya eşittir (göreli tolerans 1e-9) — açıklanabilirlik kuralı. Teklif kararları da nedenleriyle döner.
- Yapay zekâ ülkeler oyuncuyla aynı kurallarla, aynı eylem fonksiyonlarıyla oynar; oyuncu adına asla karar vermez (anlaşma imzalamaz, vergi/harcama değiştirmez).
- TypeScript `strict: true`; `NaN`/`Infinity` hiçbir sayısal alana giremez.

## Review Focus

1. **Geçersiz teklifler** (kendine, bilinmeyen ülkeye, zaten var olan anlaşma): reddedilir, nedeni söylenir, kopya anlaşma oluşmaz. → Task 2 testleri.
2. **Çelişen durumlar:** yaptırım uygulanan ülkeyle ticaret/ittifak teklifi ve yaptırım anında var olan ticaret anlaşması — yaptırım anlaşmayı düşürür, teklif reddedilir. → Task 2 testleri.
3. **Yardım miktarı** sıfır/negatif/NaN/hazineden büyük: hiçbir şey olmaz ya da hazineyle sınırlanır; hazine asla eksiye düşmez. → Task 2 testleri.
4. **Yapay zekâ kontrolden çıkması** (anlaşma yağmuru, ilişki ±100 dışına taşma, oyuncu adına eylem): 10 yıllık simülasyonda ilişkiler sınırda, kopya anlaşma yok, oyuncunun vergisi ve harcamaları değişmez. → Task 5 testleri.
5. **Performans:** 211 ülkeli bir yılın tiki makul sürede biter (4x hızda takılmamalı). → Task 5 testi (365 tik, 211 ülke < 3 sn).

---

## Dosya yapısı

```
src/sim/types.ts                  # (değişir) GameState'e diplomasi alanları
src/sim/diplomacy/relations.ts    # pairKey, getRelation, adjustRelation, relationLabel, RELATION_LIMITS
src/sim/diplomacy/treaties.ts     # evaluateProposal, proposeTreaty, cancelTreaty, imposeSanction, liftSanction, sendAid
src/sim/diplomacy/effects.ts      # diplomaticGrowth, driftRelations
src/sim/economy.ts                # (değişir) stepEconomy ek büyüme nedenleri alır
src/sim/game.ts                   # (değişir) createGame neighbors, tick diplomasi + yapay zekâ
src/sim/ai.ts                     # runAi, aiActsToday
src/data/neighbors.ts             # computeNeighbors (topolojiden komşuluk)
src/data/load.ts                  # (değişir) neighbors döndürür
src/map/renderer.ts               # (değişir) render(state, selectedId, mode)
src/ui/tabs.ts, src/ui/diplomacyPanel.ts
src/main.ts, src/style.css        # (değişir)
```

---

### Task 1: Diplomasi durumu ve ilişki yardımcıları

**Files:**
- Modify: `src/sim/types.ts`, `src/sim/game.ts`
- Create: `src/sim/diplomacy/relations.ts`
- Test: `tests/sim/diplomacy/relations.test.ts`

**Interfaces:**
- Consumes: `GameState`, `clamp` (Plan 1)
- Produces:
```ts
// types.ts — eklenir
export type TreatyType = 'trade' | 'nonAggression' | 'alliance';
export interface Treaty { type: TreatyType; a: string; b: string; since: number } // a < b (alfabetik)
export interface Sanction { by: string; target: string; since: number }
// GameState'e eklenir:
//   relations: Record<string, number>;   // anahtar pairKey(a,b); yoksa 0
//   treaties: Record<string, Treaty>;    // anahtar treatyKey(type,a,b) — O(1) arama (yapay zekâ çok sorgular)
//   sanctions: Record<string, Sanction>; // anahtar sanctionKey(by,target)
//   neighbors: Record<string, string[]>; // değişmez, haritadan
// game.ts
export function createGame(countries: Country[], playerId: string | null, neighbors?: Record<string, string[]>): GameState; // boş diplomasi
// relations.ts
export const RELATION_LIMITS = [-100, 100] as const;
export function pairKey(a: string, b: string): string;                 // 'DEU|TUR' — sıralı, '|' ile
export function treatyKey(type: TreatyType, a: string, b: string): string; // 'trade:DEU|TUR'
export function sanctionKey(by: string, target: string): string;        // 'TUR>GRC'
export function getRelation(state: GameState, a: string, b: string): number;
export function adjustRelation(state: GameState, a: string, b: string, delta: number): GameState; // kırpar, yeni durum
export function relationLabel(value: number): string;
// relationLabel: < −50 'Düşmanca', < −10 'Gergin', ≤ 10 'Nötr', < 50 'Dostane', ≥ 50 'Çok yakın'
export function hasTreaty(state: GameState, a: string, b: string, type: TreatyType): boolean;
export function isSanctioning(state: GameState, by: string, target: string): boolean;
```

- [ ] **Step 1: Başarısız testleri yaz**
```ts
it('pairKey sırasızdır', () => { expect(pairKey('TUR', 'DEU')).toBe('DEU|TUR'); expect(pairKey('DEU', 'TUR')).toBe('DEU|TUR'); });
it('yeni oyunda ilişki 0, diplomasi boş', () => {
  const g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' })], 'A');
  expect(getRelation(g, 'A', 'B')).toBe(0);
  expect(g.treaties).toEqual({}); expect(g.sanctions).toEqual({}); expect(g.neighbors).toEqual({});
});
it('adjustRelation iki yönde aynı değeri verir ve ±100 ile kırpılır', () => {
  const g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' })], 'A');
  const n = adjustRelation(g, 'B', 'A', 250);
  expect(getRelation(n, 'A', 'B')).toBe(100);
  expect(getRelation(adjustRelation(n, 'A', 'B', -500), 'B', 'A')).toBe(-100);
  expect(getRelation(g, 'A', 'B')).toBe(0); // girdi değişmez
});
it('adjustRelation NaN, kendine ya da bilinmeyen ülke için durumu değiştirmez', () => {
  const g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' })], 'A');
  expect(adjustRelation(g, 'A', 'B', NaN)).toBe(g);
  expect(adjustRelation(g, 'A', 'A', 10)).toBe(g);
  expect(adjustRelation(g, 'A', 'XXX', 10)).toBe(g);
});
it('ilişki etiketleri', () => {
  expect([-80, -30, 0, 30, 80].map(relationLabel)).toEqual(['Düşmanca', 'Gergin', 'Nötr', 'Dostane', 'Çok yakın']);
});
```
- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/sim/diplomacy` — Expected: FAIL (modül yok).
- [ ] **Step 3: Uygula.** `tick` yeni alanları olduğu gibi taşır (Task 3'e kadar değiştirmez).
- [ ] **Step 4: Tüm testlerin geçtiğini doğrula** — Run: `npx vitest run && npx tsc --noEmit` — Expected: tümü PASS, tsc hatasız (Plan 1 testleri `createGame`'in yeni opsiyonel parametresiyle bozulmamalı).
- [ ] **Step 5: Commit** — `git add -A && git commit -m "Diplomasi durumu ve ilişki yardımcıları"`

---

### Task 2: Teklifler, yaptırımlar ve yardım

**Files:**
- Create: `src/sim/diplomacy/treaties.ts`
- Test: `tests/sim/diplomacy/treaties.test.ts`

**Interfaces:**
- Consumes: Task 1'in her şeyi
- Produces:
```ts
export interface ProposalResult { accepted: boolean; score: number; threshold: number; reasons: Reason[] } // score = reasons toplamı
export const THRESHOLDS: Record<TreatyType, number> = { trade: 0, nonAggression: 10, alliance: 40 };
export function evaluateProposal(state: GameState, from: string, to: string, type: TreatyType): ProposalResult;
export function proposeTreaty(state: GameState, from: string, to: string, type: TreatyType): { state: GameState; result: ProposalResult };
export function cancelTreaty(state: GameState, by: string, other: string, type: TreatyType): GameState;
export function imposeSanction(state: GameState, by: string, target: string): GameState;
export function liftSanction(state: GameState, by: string, target: string): GameState;
export function sendAid(state: GameState, from: string, to: string, amount: number): GameState;
```
Kurallar:
- `evaluateProposal` nedenleri: "İlişki" (mevcut ilişki), "Yaptırım uyguluyorsun" (−100, `from` `to`'ya yaptırım uyguluyorsa), "Sana yaptırım uyguluyor" (−100, tersi), "Saldırmazlık paktı var" (+10, yalnızca ittifak teklifinde ve pakt varsa), "Ticaret ortağı" (+5, ticaret dışı tekliflerde ve ticaret anlaşması varsa). Geçersiz teklifler (kendine, bilinmeyen ülke, aynı türden anlaşma zaten var) `accepted: false` ve tek neden döner: sırasıyla "Kendine teklif yapılamaz" / "Bilinmeyen ülke" / "Bu anlaşma zaten var" (puan −Infinity değil, 0; `threshold` yine türün eşiği).
- `proposeTreaty`: kabulde anlaşma eklenir (`since = state.day`, `a < b`) ve ilişki +10; retde ilişki −2. Geçersiz teklifte durum değişmez. Oyuncu tarafsa (`from` ya da `to` oyuncu) günlüğe "X ile ticaret anlaşması imzalandı" / "X ticaret anlaşması teklifini reddetti" yazılır.
- `cancelTreaty`: anlaşma silinir, ilişki −20; anlaşma yoksa durum değişmez.
- `imposeSanction`: yaptırım eklenir (zaten varsa değişmez), iki ülke arasındaki `trade` ve `alliance` silinir, ilişki −30. `liftSanction`: silinir, ilişki +10.
- `sendAid`: `amount` sonlu ve > 0 değilse durum değişmez; `min(amount, gönderenin hazinesi)` aktarılır; ilişki + `min(30, 1000 × aktarılan / alıcının GSYİH'si)`.
- Türkçe anlaşma adları: ticaret anlaşması, saldırmazlık paktı, ittifak.

- [ ] **Step 1: Başarısız testleri yaz**
```ts
const world = () => createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })], 'A');
it('ilişki eşiğin üstündeyse ticaret kabul edilir, anlaşma eklenir ve ilişki +10', () => {
  const { state, result } = proposeTreaty(world(), 'A', 'B', 'trade');
  expect(result.accepted).toBe(true);
  expect(hasTreaty(state, 'B', 'A', 'trade')).toBe(true);
  expect(getRelation(state, 'A', 'B')).toBe(10);
  expect(state.log.at(-1)?.text).toContain('ticaret anlaşması');
});
it('ittifak eşiğin altında reddedilir, nedenler puanı açıklar, ilişki −2', () => {
  const { state, result } = proposeTreaty(world(), 'A', 'B', 'alliance');
  expect(result.accepted).toBe(false);
  expect(result.threshold).toBe(40);
  expect(result.reasons.reduce((s, r) => s + r.amount, 0)).toBe(result.score);
  expect(getRelation(state, 'A', 'B')).toBe(-2);
});
it('geçersiz teklifler durumu değiştirmez ve nedenini söyler', () => {
  const g = proposeTreaty(world(), 'A', 'B', 'trade').state;
  for (const [to, label] of [['A', 'Kendine teklif yapılamaz'], ['XXX', 'Bilinmeyen ülke'], ['B', 'Bu anlaşma zaten var']] as const) {
    const { state, result } = proposeTreaty(g, 'A', to, 'trade');
    expect(state).toBe(g); expect(result.accepted).toBe(false);
    expect(result.reasons.map(r => r.label)).toEqual([label]);
  }
});
it('yaptırım ticaret anlaşmasını düşürür ve sonraki ticaret teklifi reddedilir', () => {
  let g = proposeTreaty(world(), 'A', 'B', 'trade').state;
  g = imposeSanction(g, 'B', 'A');
  expect(hasTreaty(g, 'A', 'B', 'trade')).toBe(false);
  expect(isSanctioning(g, 'B', 'A')).toBe(true);
  const { result } = proposeTreaty(g, 'A', 'B', 'trade');
  expect(result.accepted).toBe(false);
  expect(result.reasons.map(r => r.label)).toContain('Sana yaptırım uyguluyor');
});
it('aynı yaptırım iki kez eklenmez; kaldırılınca ilişki +10', () => {
  const once = imposeSanction(world(), 'A', 'B');
  expect(imposeSanction(once, 'A', 'B')).toBe(once);
  expect(getRelation(liftSanction(once, 'A', 'B'), 'A', 'B')).toBe(-20);
});
it('anlaşma iptali ilişkiyi −20 düşürür, olmayan anlaşmada değişiklik yok', () => {
  const g = proposeTreaty(world(), 'A', 'B', 'trade').state;
  expect(getRelation(cancelTreaty(g, 'A', 'B', 'trade'), 'A', 'B')).toBe(-10);
  expect(cancelTreaty(g, 'A', 'C', 'trade')).toBe(g);
});
it('yardım hazineyle sınırlıdır, geçersiz miktar durumu değiştirmez', () => {
  const g = createGame([makeCountry({ id: 'A', treasury: 1e9 }), makeCountry({ id: 'B', gdp: 1e12 })], 'A');
  const n = sendAid(g, 'A', 'B', 5e9);
  expect(n.countries.A.treasury).toBe(0);
  expect(n.countries.B.treasury).toBe(g.countries.B.treasury + 1e9);
  expect(getRelation(n, 'A', 'B')).toBeCloseTo(1);
  for (const bad of [0, -5, NaN, Infinity]) expect(sendAid(g, 'A', 'B', bad)).toBe(g);
});
it('büyük yardımın ilişki etkisi 30 ile sınırlı', () => {
  const g = createGame([makeCountry({ id: 'A', treasury: 1e12 }), makeCountry({ id: 'B', gdp: 1e10 })], 'A');
  expect(getRelation(sendAid(g, 'A', 'B', 1e12), 'A', 'B')).toBe(30);
});
```
- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/sim/diplomacy/treaties.test.ts` — Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Geçtiğini doğrula** — Run: `npx vitest run && npx tsc --noEmit` — Expected: tümü PASS.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "Teklifler, yaptırımlar ve yardım"`

---

### Task 3: Diplomasinin ekonomiye ve zamana etkisi

**Files:**
- Create: `src/sim/diplomacy/effects.ts`
- Modify: `src/sim/economy.ts`, `src/sim/game.ts`
- Test: `tests/sim/diplomacy/effects.test.ts`

**Interfaces:**
- Consumes: Task 1–2
- Produces:
```ts
// effects.ts
export interface DiplomacyIndex { tradeCount: Record<string, number>; sanctionedBy: Record<string, string[]>; sanctionsImposed: Record<string, number> }
export function buildDiplomacyIndex(state: GameState): DiplomacyIndex; // tick başına bir kez
export function diplomaticGrowth(state: GameState, countryId: string, worldGdp: number, index?: DiplomacyIndex): Reason[]; // yıllık oranlar; sıfır olanlar atlanır; index verilmezse kurar
export function driftRelations(state: GameState): GameState;
// economy.ts — imza genişler (eski çağrılar bozulmaz)
export function stepEconomy(c: Country, extraGrowth?: Reason[]): { next: Country; changes: Change[] }; // extraGrowth yıllık oran, GSYİH nedenlerine eklenir
```
Neden etiketleri: "Ticaret anlaşmaları", "Maruz kalınan yaptırımlar", "Uygulanan yaptırımlar". Değerler "Tasarım kararları" bölümündeki gibi. `tick` sırası: `worldGdp` ve `buildDiplomacyIndex` bir kez hesaplanır → her ülke `stepEconomy(c, diplomaticGrowth(state, id, worldGdp, index))` → `driftRelations`. `driftRelations` yalnızca kayıtlı ilişkileri ve anlaşma/yaptırım bulunan çiftleri gezer; hedefe 0,01 ile yaklaşır; |değer| < 0,01 ve hedef 0 ise kaydı siler (sözlük büyümez).

- [ ] **Step 1: Başarısız testleri yaz**
```ts
it('ticaret anlaşması iki tarafa da büyüme nedeni ekler, üst sınır %1,5', () => {
  let g = createGame(['A','B','C','D','E','F','G'].map(id => makeCountry({ id })), 'A');
  expect(diplomaticGrowth(g, 'A', 7e12)).toEqual([]);
  g = proposeTreaty(g, 'A', 'B', 'trade').state;
  expect(diplomaticGrowth(g, 'B', 7e12)).toEqual([{ label: 'Ticaret anlaşmaları', amount: 0.003 }]);
  for (const id of ['C','D','E','F','G']) g = proposeTreaty(g, 'A', id, 'trade').state;
  expect(diplomaticGrowth(g, 'A', 7e12)[0].amount).toBeCloseTo(0.015);
});
it('yaptırım hedefin büyümesini düşürür, uygulayana küçük maliyet', () => {
  const g = imposeSanction(createGame([makeCountry({ id: 'A', gdp: 5e12 }), makeCountry({ id: 'B' })], 'A'), 'A', 'B');
  const target = diplomaticGrowth(g, 'B', 1e13).find(r => r.label === 'Maruz kalınan yaptırımlar')!;
  expect(target.amount).toBeCloseTo(-0.03);  // −0.02 × 0.5 × 10 = −0.1 → −0.03 sınırı
  expect(diplomaticGrowth(g, 'A', 1e13)).toEqual([{ label: 'Uygulanan yaptırımlar', amount: -0.001 }]);
});
it('stepEconomy ek büyüme nedenlerini GSYİH değişimine katar ve toplam kuralı tutar', () => {
  const base = stepEconomy(makeCountry());
  const withTrade = stepEconomy(makeCountry(), [{ label: 'Ticaret anlaşmaları', amount: 0.01 }]);
  expect(withTrade.next.gdp).toBeGreaterThan(base.next.gdp);
  const ch = withTrade.changes.find(c => c.stat === 'gdp')!;
  expect(ch.reasons.map(r => r.label)).toContain('Ticaret anlaşmaları');
  expect(Math.abs(ch.reasons.reduce((s, r) => s + r.amount, 0) - ch.delta)).toBeLessThanOrEqual(1e-9 * Math.abs(ch.delta));
});
it('ilişkiler anlaşma hedefine yaklaşır, hedefsiz küçük kayıtlar silinir', () => {
  let g = proposeTreaty(createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' })], 'A'), 'A', 'B', 'trade').state; // 10
  g = driftRelations(g);
  expect(getRelation(g, 'A', 'B')).toBeCloseTo(10.1); // hedef 20
  let h = adjustRelation(createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' })], 'A'), 'A', 'B', 0.005);
  expect(Object.keys(driftRelations(h).relations)).toEqual([]);
});
it('tick ekonomiye diplomasiyi katar ve ilişkileri kaydırır', () => {
  const g = proposeTreaty(createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' })], 'A'), 'A', 'B', 'trade').state;
  const n = tick(g);
  expect(n.lastChanges.find(c => c.stat === 'gdp')!.reasons.map(r => r.label)).toContain('Ticaret anlaşmaları');
  expect(getRelation(n, 'A', 'B')).toBeGreaterThan(10);
});
```
- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/sim/diplomacy/effects.test.ts` — Expected: FAIL.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Geçtiğini doğrula** — Run: `npx vitest run && npx tsc --noEmit` — Expected: tümü PASS.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "Diplomasinin ekonomiye ve zamana etkisi"`

---

### Task 4: Haritadan komşuluk

**Files:**
- Create: `src/data/neighbors.ts`
- Modify: `src/data/load.ts`
- Test: `tests/data/neighbors.test.ts`

**Interfaces:**
- Consumes: `CountryFile['numericToId']` (Plan 1)
- Produces:
```ts
export function computeNeighbors(topology: Topology, numericToId: Record<string, string>): Record<string, string[]>; // sıralı, tekrarsız, kodsuz bölgeler hariç
// load.ts dönüş tipi: CountryFile & { topology: Topology; neighbors: Record<string, string[]> }
```
`topojson-client` `neighbors(geometries)` kullanılır. Aynı ISO3'e düşen birden çok geometri birleştirilir, ülke kendine komşu olmaz.

- [ ] **Step 1: Başarısız testi yaz**
```ts
it('gerçek haritada Türkiye komşuları', () => {
  const file = { '792': 'TUR', '300': 'GRC', '100': 'BGR', '268': 'GEO', '051': 'ARM', '364': 'IRN', '368': 'IRQ', '760': 'SYR', '031': 'AZE', '276': 'DEU' };
  const n = computeNeighbors(world50m as unknown as Topology, file);
  // Nahçıvan sınırı (AZE) 1:50m çözünürlükte görünmeyebilir; zorunlu tutulmaz
  expect(n.TUR).toEqual(expect.arrayContaining(['ARM', 'BGR', 'GEO', 'GRC', 'IRN', 'IRQ', 'SYR']));
  expect([...n.TUR].sort()).toEqual(n.TUR);
  expect(n.GRC).toContain('TUR');
  expect(n.TUR).not.toContain('DEU');
});
```
- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/data/neighbors.test.ts` — Expected: FAIL.
- [ ] **Step 3: Uygula** ve `loadGameData`'ya `neighbors` ekle.
- [ ] **Step 4: Geçtiğini doğrula** — Run: `npx vitest run && npx tsc --noEmit` — Expected: tümü PASS.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "Haritadan komşuluk"`

---

### Task 5: Yapay zekâ

**Files:**
- Create: `src/sim/ai.ts`
- Modify: `src/sim/game.ts`
- Test: `tests/sim/ai.test.ts`

**Interfaces:**
- Consumes: `setTaxRate`, `setSpending` (Plan 1); Task 1–3'ün her şeyi
- Produces:
```ts
export const AI_PERIOD_DAYS = 30;
export function aiActsToday(day: number, countryIndex: number): boolean; // (day + countryIndex) % 30 === 0
export function runAi(state: GameState, countryId: string): GameState;
// tick: ekonomi + kayma sonrası, Object.keys(countries) sırasındaki index ile aiActsToday olan ve oyuncu olmayan her ülke için runAi
```
`runAi` öncelikleri (her çalışmada en fazla bir ekonomi ve bir diplomasi eylemi):
1. **Ekonomi:** hazine 0 ise vergi +0,02 (en fazla 0,45); değilse istikrar < 40 ve vergi > 0,2 ise vergi −0,02; değilse istikrar < 40 ise sağlık +0,01 (en fazla 0,12).
2. **Diplomasi**, adaylar = komşular ∪ GSYİH'ye göre ilk 20 ülke (kendisi hariç). Oyuncu anlaşma adayı değildir (oyuncu adına imza atılmaz; gelen teklifleri kabul/ret arayüzü sonraki bir plana kalır), ama yaptırım (a) ve yaptırım kaldırma (c) oyuncuya da uygulanabilir:
   a. ilişkisi −60'ın altında olup yaptırım uygulamadığı ilk aday → `imposeSanction`;
   b. yoksa `evaluateProposal` kabul edecek ilk teklif, sırayla: ittifak (ilişki ≥ 40), saldırmazlık (komşu, ilişki ≥ 10), ticaret (ticaret anlaşması yoksa) → `proposeTreaty`;
   c. yoksa ilişkisi −60'ın üstüne çıkmış ve yaptırım uyguladığı ilk aday → `liftSanction`.
   Adaylar ilişkiye göre azalan, eşitlikte kimliğe göre sıralanır.

- [ ] **Step 1: Başarısız testleri yaz**
```ts
it('aiActsToday ülkeleri 30 güne yayar', () => {
  expect(aiActsToday(30, 0)).toBe(true); expect(aiActsToday(29, 1)).toBe(true); expect(aiActsToday(30, 1)).toBe(false);
});
it('hazinesi biten ülke vergiyi artırır', () => {
  const g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B', treasury: 0, taxRate: 0.2 })], 'A');
  expect(runAi(g, 'B').countries.B.taxRate).toBeCloseTo(0.22);
});
it('huzursuz ülke vergiyi düşürür', () => {
  const g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B', stability: 20, taxRate: 0.3 })], 'A');
  expect(runAi(g, 'B').countries.B.taxRate).toBeCloseTo(0.28);
});
it('komşuyla ticaret anlaşması yapar', () => {
  const g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })], 'A', { B: ['C'], C: ['B'] });
  expect(hasTreaty(runAi(g, 'B'), 'B', 'C', 'trade')).toBe(true);
});
it('nefret ettiği ülkeye yaptırım uygular', () => {
  const g = adjustRelation(createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' }), makeCountry({ id: 'C' })], 'A', { B: ['C'], C: ['B'] }), 'B', 'C', -80);
  expect(isSanctioning(runAi(g, 'B'), 'B', 'C')).toBe(true);
});
it('aynı girdiye aynı sonucu verir', () => {
  const g = createGame(['A','B','C','D'].map(id => makeCountry({ id })), 'A', { B: ['C','D'], C: ['B'], D: ['B'] });
  expect(runAi(g, 'B')).toEqual(runAi(g, 'B'));
});
it('10 yıllık dünya: oyuncuya dokunulmaz, ilişkiler sınırda, kopya anlaşma yok', () => {
  const ids = Array.from({ length: 30 }, (_, i) => `C${String(i).padStart(2, '0')}`);
  const neighbors = Object.fromEntries(ids.map((id, i) => [id, [ids[(i + 1) % 30], ids[(i + 29) % 30]]]));
  let g = createGame(ids.map((id, i) => makeCountry({ id, gdp: 1e11 * (i + 1), taxRate: 0.1 + (i % 5) * 0.1 })), 'C00', neighbors);
  const player = g.countries.C00;
  for (let d = 0; d < 3650; d++) g = tick(g);
  expect(g.countries.C00.taxRate).toBe(player.taxRate);
  expect(g.countries.C00.spending).toEqual(player.spending);
  for (const v of Object.values(g.relations)) { expect(v).toBeGreaterThanOrEqual(-100); expect(v).toBeLessThanOrEqual(100); }
  for (const [k, t] of Object.entries(g.treaties)) { expect(k).toBe(treatyKey(t.type, t.a, t.b)); expect(t.a < t.b).toBe(true); expect([t.a, t.b]).not.toContain('C00'); }
  expect(Object.keys(g.treaties).length).toBeGreaterThan(0);
});
it('211 ülkeli bir yıl 3 saniyeden kısa sürer', () => {
  const ids = Array.from({ length: 211 }, (_, i) => `K${String(i).padStart(3, '0')}`);
  const neighbors = Object.fromEntries(ids.map((id, i) => [id, [ids[(i + 1) % 211], ids[(i + 210) % 211]]]));
  let g = createGame(ids.map((id, i) => makeCountry({ id, gdp: 1e10 * (i + 1) })), ids[0], neighbors);
  const t0 = performance.now();
  for (let d = 0; d < 365; d++) g = tick(g);
  expect(performance.now() - t0).toBeLessThan(3000);
});
```
- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/sim/ai.test.ts` — Expected: FAIL.
- [ ] **Step 3: Uygula** ve `tick`'e bağla. GSYİH sıralamasını her `runAi` çağrısında baştan yapma; `tick` içinde günde bir kez hesaplayıp `runAi`'ye opsiyonel üçüncü parametre `topByGdp?: string[]` olarak geçir (testler parametresiz çağırır, o zaman fonksiyon kendisi hesaplar).
- [ ] **Step 4: Geçtiğini doğrula** — Run: `npx vitest run && npx tsc --noEmit` — Expected: tümü PASS.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "Yapay zekâ"`

---

### Task 6: Diplomasi arayüzü ve ilişki haritası

**Files:**
- Create: `src/ui/tabs.ts`, `src/ui/diplomacyPanel.ts`
- Modify: `src/map/renderer.ts`
- Test: `tests/ui/diplomacy.test.ts` (`// @vitest-environment jsdom`)

**Interfaces:**
- Consumes: Task 1–2 (`getRelation`, `relationLabel`, `hasTreaty`, `isSanctioning`, `evaluateProposal`, `ProposalResult`, `TreatyType`)
- Produces:
```ts
export function createTabs(tabs: { id: string; label: string; el: HTMLElement }[]): { el: HTMLElement; select(id: string): void; get current(): string };
export interface DiplomacyHandlers {
  onPropose(target: string, type: TreatyType): ProposalResult;
  onCancel(target: string, type: TreatyType): void;
  onSanction(target: string, on: boolean): void;
  onAid(target: string): void;
}
export function createDiplomacyPanel(h: DiplomacyHandlers): { el: HTMLElement; update(state: GameState, selectedId: string | null): void };
export type MapMode = 'political' | 'relations';
export function relationColor(value: number): string; // renderer.ts: −100 '#c4483a' → 0 '#3d5166' → +100 '#4f9e6b', doğrusal karışım, '#rrggbb'
// createMapView(...).render(state, selectedId, mode?: MapMode)
```
Panel davranışı: `selectedId` null ya da oyuncuysa oyuncunun anlaşma ve yaptırım listesi ("Anlaşmaların", "Yaptırımların", boşsa "Yok"). Başka ülkede: ad, "İlişki: 12 (Dostane)", aralarındaki anlaşmalar (her birinin yanında "İptal et"), düğmeler "Ticaret anlaşması öner", "Saldırmazlık paktı öner", "İttifak öner", "Yaptırım uygula" / "Yaptırımı kaldır", "Yardım gönder". Var olan anlaşmanın teklif düğmesi gizlenir. Teklifin sonucu panelde kalır: "Kabul edildi" ya da "Reddedildi (puan 5 / gereken 40)" ve nedenler listesi. Seçili ülke değişince sonuç temizlenir. Yardım miktarı main.ts'de: oyuncu GSYİH'sinin binde biri.

- [ ] **Step 1: Başarısız testleri yaz**
```ts
const setup = () => {
  const calls: string[] = [];
  const g = createGame([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' })], 'TUR');
  const panel = createDiplomacyPanel({
    onPropose: (t, type) => { calls.push(`propose:${t}:${type}`); return { accepted: false, score: 5, threshold: 40, reasons: [{ label: 'İlişki', amount: 5 }] }; },
    onCancel: (t, type) => calls.push(`cancel:${t}:${type}`),
    onSanction: (t, on) => calls.push(`sanction:${t}:${on}`),
    onAid: t => calls.push(`aid:${t}`),
  });
  return { calls, g, panel, button: (text: string) => [...panel.el.querySelectorAll('button')].find(b => b.textContent === text) };
};
it('başka ülke seçiliyken ilişki ve düğmeler', () => {
  const { g, panel, button } = setup();
  panel.update(g, 'GRC');
  expect(panel.el.textContent).toContain('Yunanistan');
  expect(panel.el.textContent).toContain('İlişki: 0 (Nötr)');
  expect(button('İttifak öner')).toBeDefined();
});
it('ret sonucu puan, eşik ve nedenlerle gösterilir', () => {
  const { calls, g, panel, button } = setup();
  panel.update(g, 'GRC'); button('İttifak öner')!.click();
  expect(calls).toEqual(['propose:GRC:alliance']);
  expect(panel.el.textContent).toContain('Reddedildi (puan 5 / gereken 40)');
  expect(panel.el.textContent).toContain('İlişki');
});
it('var olan anlaşmanın teklif düğmesi yok, iptal düğmesi var', () => {
  const { calls, g, panel, button } = setup();
  const s = proposeTreaty(g, 'TUR', 'GRC', 'trade').state;
  panel.update(s, 'GRC');
  expect(button('Ticaret anlaşması öner')).toBeUndefined();
  button('İptal et')!.click();
  expect(calls).toEqual(['cancel:GRC:trade']);
});
it('yaptırım düğmesi duruma göre metin değiştirir', () => {
  const { calls, g, panel, button } = setup();
  panel.update(imposeSanction(g, 'TUR', 'GRC'), 'GRC');
  button('Yaptırımı kaldır')!.click();
  expect(calls).toEqual(['sanction:GRC:false']);
});
it('oyuncu seçiliyken kendi anlaşmalarını listeler', () => {
  const { g, panel } = setup();
  panel.update(proposeTreaty(g, 'TUR', 'GRC', 'trade').state, 'TUR');
  expect(panel.el.textContent).toContain('Anlaşmaların');
  expect(panel.el.textContent).toContain('Yunanistan');
});
it('sekmeler tek paneli gösterir', () => {
  const a = document.createElement('div'); const b = document.createElement('div');
  const t = createTabs([{ id: 'eco', label: 'Ekonomi', el: a }, { id: 'dip', label: 'Diplomasi', el: b }]);
  expect(t.current).toBe('eco'); expect(b.hidden).toBe(true);
  [...t.el.querySelectorAll('button')].find(x => x.textContent === 'Diplomasi')!.click();
  expect(t.current).toBe('dip'); expect(a.hidden).toBe(true); expect(b.hidden).toBe(false);
});
it('ilişki renkleri uçlarda ve ortada sabit', () => {
  expect([-100, 0, 100].map(relationColor)).toEqual(['#c4483a', '#3d5166', '#4f9e6b']);
});
```
- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/ui/diplomacy.test.ts` — Expected: FAIL.
- [ ] **Step 3: Uygula.** `relationColor` `renderer.ts`'den dışa aktarılır. `relations` modunda oyuncu ülkesi vurgu renginde kalır, diğerleri `relationColor(getRelation(state, playerId, id))`.
- [ ] **Step 4: Geçtiğini doğrula** — Run: `npx vitest run && npx tsc --noEmit` — Expected: tümü PASS.
- [ ] **Step 5: Commit** — `git add -A && git commit -m "Diplomasi arayüzü ve ilişki haritası"`

---

### Task 7: Bağlama ve tarayıcıda doğrulama

**Files:**
- Modify: `src/main.ts`, `src/ui/hud.ts`, `src/style.css`
- Test: `tests/ui/components.test.ts` (HUD harita modu düğmesi)

**Interfaces:**
- Consumes: Task 1–6
- Produces: `createHud` handler'larına `onMapMode(mode: MapMode): void` eklenir; HUD'da "Harita: Siyasi" / "Harita: İlişkiler" arasında geçiş yapan tek düğme.

- [ ] **Step 1: Başarısız testi yaz** (`components.test.ts`'e)
```ts
it('HUD harita modu düğmesi siyasi ve ilişkiler arasında geçer', () => {
  const modes: string[] = [];
  const hud = createHud({ onSpeed: () => {}, onSources: () => {}, onMapMode: m => modes.push(m) });
  const b = [...hud.el.querySelectorAll('button')].find(x => x.textContent === 'Harita: Siyasi')!;
  b.click(); expect(modes).toEqual(['relations']); expect(b.textContent).toBe('Harita: İlişkiler');
  b.click(); expect(modes).toEqual(['relations', 'political']);
});
```
(Var olan HUD testlerinin `createHud` çağrılarına `onMapMode: () => {}` eklenir.)
- [ ] **Step 2: Başarısız olduğunu doğrula** — Run: `npx vitest run tests/ui/components.test.ts` — Expected: FAIL.
- [ ] **Step 3: HUD'u uygula ve `main.ts`'i bağla.** Sağ panel: ülke bilgisi üstte, altında sekmeler (Ekonomi / Diplomasi). Diplomasi eylemleri `proposeTreaty`/`cancelTreaty`/`imposeSanction`/`liftSanction`/`sendAid`'i oyuncu adına çağırır ve `render()` eder. `createGame(countries, id, data.neighbors)`. Yardım miktarı oyuncu GSYİH'sinin binde biri.
- [ ] **Step 4: Tip denetimi, testler, derleme** — Run: `npm run build && npm test` — Expected: hatasız, tümü PASS.
- [ ] **Step 5: Tarayıcıda elle doğrula** — `npm run dev`; Türkiye'yi seç → Yunanistan'a tıkla → Diplomasi sekmesi: "İlişki: 0 (Nötr)" → "İttifak öner" reddedilir ve nedenler görünür → "Ticaret anlaşması öner" kabul edilir, olaylara yazılır → "Harita: İlişkiler" Yunanistan'ı yeşile çevirir → 4x'te birkaç ay oynat: yapay zekâ ülkeler arasında anlaşmalar oluşur (ör. başka bir ülkeyi seçip Diplomasi sekmesinde oyuncuyla değil ama ilişki rengine bak), konsolda hata yok, oyun akıcı.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "Diplomasiyi bağla"`
