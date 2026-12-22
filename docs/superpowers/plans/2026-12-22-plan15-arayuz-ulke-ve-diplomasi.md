# Plan 15: Arayüz, ülke ve diplomasi (tasarımın 2. aşaması)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bir ülkeye dokununca yapılabilecek her iş, bedeli ve etkisi üstünde yazan karolarla kartta durur; ağır işler kazanç–kayıp özetiyle onaylanır; diplomasi paneli dört kutuya iner.

**Architecture:** Karo kuralları ve özet `src/game/` altında durumu değiştirmeyen fonksiyonlardır. Özet ayrı bir tahmin yazmaz: komutu simülasyonun kendi fonksiyonuyla kopya durumda çalıştırır ve öncesiyle sonrasını karşılaştırır. Ülkeyle ilgili bütün eylemler ülke kartına toplanır; diplomasi ve ordu panelleri artık seçili ülkeye bakmaz, yalnız oyuncunun kendi durumunu gösterir.

**Tech Stack:** TypeScript (strict), Vitest + jsdom, `h()` DOM yardımcısı, düz CSS. Yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-12-22-arayuz-sadelestirme-design.md` ("Ortak dil", "2. aşama", kusur tablosunda 2 yazan, "Kabul ölçütleri", "Kısıtlar")

**Kapsam:** Yalnız 2. aşama ve 1. aşamadan ertelenen küçük kusurlar (Task 8). Ekonomi, ordu, Ar-Ge, ticaret ve hedef panellerinin içi 3. aşamadır.

## Global Constraints

- Arayüz metinleri Türkçe; karo adı ve düğme metni en çok üç kelime, karo notu en çok 24 karakter. Kodda ve commit metninde araç veya model kimliği yok; commit sonuna proje trailer'ı eklenir.
- Simülasyon sonucu, denge ve kayıt biçimi değişmez; `src/sim/` altında yalnız dışa açma (`export`) yapılabilir. `state.rng` okunmaz.
- Bugün yapılabilen her eylem yapılabilir kalır: 11 anlaşma ve iptalleri, elçi, baskı elçisi, geri çağırma, garanti, yaptırım, yardım, 4 silah alımı, 4 silah satışı, teknoloji transferi, blok daveti, nota, 4 ültimatom, savaş, barış masası, harekât odası, abluka.
- Savaş, ittifak ve yaptırım her zaman özetle onaylanır. Özet ekranında ilk düğme "Vazgeç"tir.
- Karoda ve teklifte en çok üç etki rozeti görünür.
- Reddedilecek ya da kilitli karoya basmak durumu değiştirmez, sermaye harcamaz.
- Her günlük yenilemede karo düğümleri korunur; yalnız değişen metin, sınıf ve nitelik yazılır.
- Renk tek başına anlam taşımaz; yalnız simgeli öğenin adı vardır. Telefonda dokunma alanı en az 44 piksel. Kart 292 piksel genişlikte iki sütun karo taşır.
- `backdrop-filter` yok; zemin `--panel-bg`. `prefers-reduced-motion` açıkken geçiş yok.
- `tests/sim/perf.test.ts` sınırları değişmez.

## Review Focus

1. **Açık özetin eskimesi:** özet açıkken günler akar; sermaye biter, savaş çıkar ya da ülke ilhak edilirse "Onayla" eski duruma göre iş yapmamalıdır. (Task 5)
2. **Çift tıklama:** karoya iki kez basınca açılan özetin aynı yerdeki düğmesi, onaya iki kez basınca yerine gelen karo ikinci tıklamayla çalışmamalıdır. (Task 5)
3. **Savaşın zinciri:** hedefin müttefiki, garantörü, hamisi ya da koalisyon savaşa girecekse özet onları savaş ilanından önce adıyla göstermelidir. (Task 4)
4. **Dar masaüstü ve telefon:** Diplomasi paneli açıkken bir ülkeye gidilince kart gizli kalmamalı, eylemlere ulaşılmalıdır. (Task 5)
5. **Ada göre taşan metin:** "Orta Afrika Cumhuriyeti" gibi uzun adlar, uzun kilit nedenleri ve oyuncunun verdiği 36 harflik blok adı karoyu, özeti ve kutuyu taşırmamalıdır. (Task 7)

---

## Dosyalar

| Dosya | Sorumluluk |
|---|---|
| `src/game/tiles.ts` (yeni) | Karo türleri, durumları, kısa nedenler; ana karolar ve bütün eylemler |
| `src/game/tileCommands.ts` (yeni) | Karo komutlarının simülasyona uygulanması |
| `src/game/outcome.ts` (yeni) | Komutun öncesi–sonrası farkından kazanç, kayıp, tepki |
| `src/game/dealings.ts` (yeni) | Diplomasi panelinin dört kutusunun verisi |
| `src/ui/pressGuard.ts` (yeni) | Çift tıklama koruması (eylem kartlarından ayrılır) |
| `src/ui/tiles.ts` (yeni) | Karo ızgarası |
| `src/ui/countryActions.ts` (yeni) | Karttaki eylem alanı: karolar, bütün eylemler, nedenler, özet |
| `src/ui/countryCard.ts`, `countryPanel.ts` | Güç karşılaştırması, eylem alanı; "Ayrıntı"ya taşınan bilgiler |
| `src/ui/diplomacyPanel.ts` | Dört kutu; ülkeye özel bölüm silinir |
| `src/ui/militaryPanel.ts` | Ülkeye özel bölüm silinir |
| `src/ui/icons.ts`, `src/shell.css`, `src/main.ts` | Yeni simgeler, stiller, bağlama |

---

### Task 1: Simgeler, karo parçası ve tıklama koruması

**Files:**
- Create: `src/ui/pressGuard.ts`, `src/ui/tiles.ts`, `src/game/tiles.ts` (yalnız türler)
- Modify: `src/game/indicators.ts` (`IconId`), `src/ui/icons.ts`, `src/ui/actionCards.ts`, `src/ui/settingsModal.ts`, `src/shell.css`
- Test: `tests/ui/tiles.test.ts`, `tests/ui/gauges.test.ts` (simge listesi)

**Interfaces:**
- Produces:
  - `type ActionIcon = 'alliance' | 'pact' | 'customs' | 'energy' | 'invest' | 'credit' | 'access' | 'base' | 'intel' | 'envoy' | 'pressure' | 'guarantee' | 'sanction' | 'aid' | 'arms' | 'note' | 'ultimatum' | 'blockade' | 'peace' | 'warRoom' | 'vassal'`; `IconId` bunu kapsar. `ACTIONS: readonly ActionIcon[]` (`icons.ts`).
  - `type TileState = 'ready' | 'refused' | 'locked' | 'active' | 'info'`
  - `interface Tile { id: string; icon: IconId; label: string; cost: Chip | null; effects: Chip[]; state: TileState; note: string; reasons: Reason[]; hint: string; command: TileCommand | null; confirm: boolean }` (`TileCommand` Task 3'te doldurulur; burada `{ kind: string; target: string }`).
  - `createPressGuard(now?: () => number): { accept(since?: number): boolean }`; `SETTLE_MS = 400` buraya taşınır.
  - `createTileGrid(o: { onPress(tile: Tile): void }): { el: HTMLElement; update(tiles: Tile[]): void }`

- [ ] **Step 1: Failing test**

```ts
const tile = (id: string, extra: Partial<Tile> = {}): Tile => ({ id, icon: 'trade', label: 'Ticaret', cost: { icon: 'capital', text: '8', tone: 'cost' }, effects: [{ icon: 'money', text: '▲', tone: 'good' }], state: 'ready', note: '', reasons: [], hint: 'x', command: { kind: 'treaty', target: 'GRC' }, confirm: false, ...extra });

it('hazır karo bedelini ve etkisini, kilitli karo nedenini gösterir', () => {
  const { grid } = setup();
  grid.update([tile('trade'), tile('alliance', { state: 'refused', label: 'İttifak', note: '12 puan eksik' }), tile('war', { state: 'locked', label: 'Savaş', note: 'ateşkes 40 gün' })]);
  const [a, b, c] = grid.el.querySelectorAll('button');
  expect(a.querySelectorAll('.chip')).toHaveLength(2);
  expect(b.textContent).toContain('12 puan eksik');
  expect(b.querySelectorAll('.tile-effects .chip')).toHaveLength(0); // yer nedene kalır
  expect(c.className).toContain('is-locked');
  expect(c.disabled).toBe(false); // nedenler açılabilsin
  expect(a.getAttribute('aria-label')).toBe('Ticaret, Diplomatik sermaye 8, Para ▲');
  expect(c.getAttribute('aria-label')).toBe('Savaş, kilitli: ateşkes 40 gün');
});
it('yapılmış karo "var" işareti taşır', …); // state 'active' → .tile-mark metni "✓ var"
it('güncellemede düğüm ve odak korunur; sıradan çıkan karo kalkar', …);
it('koruma: 400 ms içindeki ikinci basış yok sayılır', …); // saat enjekte edilir
```

- [ ] **Step 2:** `npx vitest run tests/ui/tiles.test.ts` → FAIL (modül yok).
- [ ] **Step 3: Uygula.** `actionCards.ts` kendi korumasını siler, `createPressGuard`'ı kullanır (mevcut testleri değişmeden geçer). Simgeler 24'lük kutuda tek renk çizgi; her birinin `label`'ı karo adıdır. Ayarlar'daki "Göstergeler" bölümüne `ACTIONS` ikinci bir liste ("Eylemler") olarak eklenir. Karo: 2 sütun, en az 92 piksel yükseklik; üstte simge ve bedel, ortada ad (en çok 2 satır), altta etkiler ya da not. `is-refused` ve `is-locked` soluk, not satırında kilit simgesi.
- [ ] **Step 4:** Aynı komut + `tests/ui/actionCards.test.ts tests/ui/gauges.test.ts tests/ui/settings.test.ts` → PASS.
- [ ] **Step 5: Commit:** "Karolar: simgeler, ızgara ve tıklama koruması".

### Task 2: Karo kuralları

**Files:**
- Modify: `src/game/tiles.ts`, `src/game/actionCards.ts` (`envoyBlock` dışa açılır)
- Test: `tests/game/tiles.test.ts`

**Interfaces:**
- Consumes: `Tile`, `TREATY_CHIPS`, `envoyBlock`, `evaluateProposal`, `canDeclareWar`, `capitalCostFor`, `analyzeDiplomaticAction`, `blockadeBlock`.
- Produces:
  - `mainTiles(state: GameState, target: string): Tile[]`
  - `treatyTile(state: GameState, target: string, type: TreatyType): Tile`
  - `shortReason(label: string): string`, `lockReason(ev: ProposalResult): string`
  - `powerText(mine: number, theirs: number): string`

Kurallar:

| Karo | Hazır | Reddedilir | Kilitli | Var |
|---|---|---|---|---|
| Anlaşma | `accepted` | `blocked` değil ve puan yetmiyor: "N puan eksik", N = ⌈eşik − puan⌉ | `blocked` ya da savaş: `lockReason` | `hasTreaty` → iptal |
| Elçi | `envoyBlock` null | – | yuva dolu, sermaye eksik, savaş | `improve` görevi → geri çağır |
| Yaptırım | her zaman | – | – | `isSanctioning` → kaldır |
| Savaş | `canDeclareWar` null | – | nedeni | – |

- `mainTiles`: olağan `['trade','researchPact','envoy','alliance','sanction','war']`; savaşta `['peaceTable','warRoom','sanction']` ve `blockadeBlock` null ya da abluka sürüyorsa `'blockade'`; uyduda `alliance` ve `war` yerine tek `'vassal'` karosu (`state: 'info'`, not "yıllık %5 pay").
- `confirm`: savaş, ittifak, yaptırım, garanti, nota, ültimatom, abluka ve bütün "var" karolarında `true`; öteki hazır karolarda `analyzeDiplomaticAction(...).riskLevel !== 'low'`. Böylece bugün üzerine gelince görünen yan etki uyarısı (ikincil yaptırım, blok sadakati, kamuoyu, ödün) basmadan önce okunur; risksiz iş tek tıktır.
- `lockReason`: `amount === 0` olan son neden ("İlişki" sayılmaz; yapısal engeller listenin sonuna eklenir) → `shortReason`.
- `shortReason` kalıpları: "Yetersiz diplomatik sermaye (12/22)" → "10 sermaye eksik"; "Yaptırım varken anlaşma yapılamaz" → "yaptırım var"; "Önce ticaret anlaşması gerekir" → "önce ticaret"; "Önce ittifak veya askeri geçiş hakkı gerekir" → "önce geçiş hakkı"; "Taraflardan en az biri enerji ihracatçısı olmalı" → "enerji satıcısı yok"; "… sınırı: X (6/6)" → "ortak sınırı 6/6"; "Barış ateşkesi devam ediyor (40 gün kaldı)" → "ateşkes 40 gün"; "Silahsızlandırma antlaşması yürürlükte (90 gün kaldı)" → "silahsızlık 90 gün"; "Ortak kara sınırı yok ve denizaşırı erişim mümkün değil" → "sınır ve deniz yok"; "Denizaşırı harekât için en az 5 savaş gemisi gerekir" → "5 gemi gerekir"; "… soğuması/süresi (40 gün)" ve "Yeni nota için 40 gün bekle" → "40 gün bekle"; "Hazine yetersiz" → "hazine yetersiz"; "Ortağın aktarabileceği ek teknolojisi yok" → "yeni teknoloji yok"; "Savaştasınız" → "savaştasınız"; silah paketlerinde "Yaptırım varken silah ticareti yapılamaz" → "yaptırım var", "Deniz paketi için iki ülkenin de kıyısı olmalı" → "kıyı gerekir", "Satıcının savunma sanayii kapasitesi yetersiz" → "satıcı üretemiyor", "İhracat için envanter veya Modüler Savunma Sanayii gerekir" → "envanter yetersiz", "Alıcının hazinesi bu paketi karşılamıyor" → "alıcının parası yok". Tanınmayan metin 24 karakterde "…" ile kesilir; tamamı nedenlerde yazar.
- `powerText`, r = onlar / sen: r ≥ 9,5 "çok güçlü"; r ≥ 1,75 "N kat" (tam sayıya yuvarlı); r > 1,15 "1,5 kat"; 0,87–1,15 "denk"; r > 0,6 "¾ sen"; r > 0,42 "½ sen"; r > 0,29 "⅓ sen"; r > 0,15 "¼ sen"; altı "çok zayıf".

- [ ] **Step 1: Failing test** (`tests/helpers.ts` ülkeleriyle; TUR ve GRC komşu)

```ts
it('altı karo: olağan ülkede ad, bedel ve durum', () => {
  const t = mainTiles(friendly, 'GRC'); // ilişki +43
  expect(t.map((x) => x.label)).toEqual(['Ticaret', 'Ar-Ge ortaklığı', 'Elçi', 'İttifak', 'Yaptırım', 'Savaş']);
  expect(t[0]).toMatchObject({ state: 'ready', confirm: false, cost: { icon: 'capital', text: String(capitalCostFor(friendly, 'trade')) } });
  expect(t[4].cost).toBeNull(); // yaptırım ve savaşın sermaye bedeli yok
});
it('soğuk ilişkide ittifak eksik puanı yazar; sayı değerlendirmeyle aynıdır', …); // note === `${Math.ceil(ev.threshold - ev.score)} puan eksik`
it('sermaye bitince anlaşma ve elçi kilitli, yaptırım ve savaş hazır', …);
it('ateşkes, sınır yokluğu ve donanmasızlık savaş karosunu nedeniyle kilitler', …);
it('imzalı ticaret, görevdeki elçi ve yaptırım "var" olur ve onay ister', …);
it('savaşta barış masası, harekât odası, yaptırım; abluka yalnız kurulabiliyorken', …);
it('uyduda ittifak ve savaş yerine uydu durumu', …);
it('yan etkisi olan ticaret onay ister', …); // hedef bir büyük gücün yaptırımı altında → confirm true
it('kısa neden: simülasyonun ürettiği her engel 24 karaktere sığar ve kesilmez', …); // yukarıdaki kalıpların hepsi gerçek evaluate* çağrısıyla üretilir
it('güç karşılaştırması', () => {
  expect([0.05, 0.25, 0.5, 0.75, 1, 1.4, 2.1, 12].map((r) => powerText(100, 100 * r))).toEqual(['çok zayıf', '¼ sen', '½ sen', '¾ sen', 'denk', '1,5 kat', '2 kat', 'çok güçlü']);
});
```

- [ ] **Step 2:** `npx vitest run tests/game/tiles.test.ts` → FAIL.
- [ ] **Step 3: Uygula.** Etki rozetleri: anlaşmada `TREATY_CHIPS`; elçi ilişki ▲; yaptırım ilişki ▼ ve para ▼; savaş tehdit ▲ (kötü) ve ilişki ▼.
- [ ] **Step 4:** Aynı komut → PASS.
- [ ] **Step 5: Commit:** "Karolar: ana eylemlerin kuralları".

### Task 3: Bütün eylemler ve komutlar

**Files:**
- Create: `src/game/tileCommands.ts`
- Modify: `src/game/tiles.ts`
- Test: `tests/game/tiles.test.ts`, `tests/game/tileCommands.test.ts`

**Interfaces:**
- Produces:

```ts
export type TileCommand =
  | { kind: 'treaty' | 'cancelTreaty'; target: string; type: TreatyType }
  | { kind: 'envoy'; target: string; mission: EnvoyMission }
  | { kind: 'recallEnvoy' | 'guarantee' | 'revokeGuarantee' | 'sanction' | 'liftSanction' | 'aid' | 'techTransfer' | 'note' | 'war' | 'blockade' | 'liftBlockade'; target: string }
  | { kind: 'buyArms' | 'sellArms'; target: string; unit: TradableUnit }
  | { kind: 'inviteBloc'; target: string; blocId: string }
  | { kind: 'ultimatum'; target: string; demand: UltimatumDemand }
  | { kind: 'peaceTable' | 'warRoom'; target: string }; // yalnız pencere açar
export function allTiles(state: GameState, target: string): { id: GroupId; label: string; sections: { title: string; tiles: Tile[] }[] }[];
export function findTile(state: GameState, target: string, id: string): Tile | null; // mainTiles ve allTiles içinde
export function runTile(state: GameState, c: TileCommand): { state: GameState; ok: boolean; message: string };
export function aidAmount(state: GameState): number; // GSYİH / 1000, hazineyi aşmaz
```

Gruplar (`GroupId = 'economy' | 'defense' | 'science' | 'pressure' | 'help'`), sıra ve içerik:

- **Ekonomi:** ticaret, gümrük birliği, enerji, yatırım, kredi hattı.
- **Savunma:** saldırmazlık, ittifak, geçiş hakkı, askeri üs, istihbarat, garanti; ardından "Silah al" ve "Silah sat" başlıkları altında dört birlik (bedel para rozeti; satışta gelir iyi rozet).
- **Bilim:** Ar-Ge ortaklığı, teknoloji transferi (not: teknoloji adı), liderliğindeki her blok için davet.
- **Baskı:** yaptırım, baskı elçisi, nota, dört ültimatom ("Yaptırımı kaldırt", "Ticarete zorla", "Haraç iste", "Uydu yap"), savaş; savaştayken abluka (kurulamıyorsa kilitli).
- **Yardım:** mali yardım (bedel: `aidAmount`), elçi.

Uyduda ve savaşta Task 2 kuralları geçerlidir; savaşta yapılamayan anlaşma karoları "savaştasınız" ile kilitlidir. Baskı elçisi görevdeyken "Elçi" karosu hazır ve bedelsizdir (görev değişimi), tersi de öyle.

- [ ] **Step 1: Failing test**

```ts
it('bugünkü her eylemin karosu vardır', () => {
  const ids = allTiles(world, 'GRC').flatMap((g) => g.sections.flatMap((s) => s.tiles.map((t) => t.id)));
  for (const t of ALL_TREATY_TYPES) expect(ids).toContain(t);
  for (const id of ['envoy', 'undermine', 'guarantee', 'sanction', 'aid', 'techTransfer', 'note', 'war']) expect(ids).toContain(id);
  for (const u of TRADABLE_UNITS) expect(ids).toEqual(expect.arrayContaining([`buy-${u}`, `sell-${u}`]));
  for (const d of ULTIMATUM_DEMANDS) expect(ids).toContain(`ultimatum-${d}`);
  expect(new Set(ids.filter((x) => x !== 'envoy')).size).toBe(ids.filter((x) => x !== 'envoy').length);
});
it('ad en çok üç kelime, not en çok 24 karakter', …); // barışta, savaşta, uyduda, sermaye 0 iken bütün karolar
it('liderliğindeki blok için davet karosu; üyeyse yok', …);
it('hazır her karonun komutu başarır ve durumu değiştirir', () => { // karo ile simülasyon aynı şeyi söyler
  for (const t of ready) { const r = runTile(state, t.command!); expect(r.ok, t.id).toBe(true); expect(r.state, t.id).not.toBe(state); }
});
it('reddedilen ve kilitli karonun komutu durumu aynı nesne bırakır', …); // çağrılsa bile sermaye harcanmaz
it('"var" karosu geri alır: iptal, geri çağırma, garanti ve yaptırım kaldırma', …);
it('yardım hazineyi aşmaz; hazine boşken kilitli "hazine boş"', …);
```

- [ ] **Step 2:** `npx vitest run tests/game/tiles.test.ts tests/game/tileCommands.test.ts` → FAIL.
- [ ] **Step 3: Uygula.** `runTile` önce ilgili `evaluate*`/`can*` kontrolünü yapar; kabul yoksa `state`'i olduğu gibi döndürür ve mesaj nedeni yazar. `peaceTable` ve `warRoom` `runTile`'a gelmez (tip düzeyinde `StateTileCommand` ayrımı).
- [ ] **Step 4:** Aynı komut → PASS.
- [ ] **Step 5: Commit:** "Karolar: bütün eylemler ve komutları".

### Task 4: Onay özeti

**Files:**
- Create: `src/game/outcome.ts`
- Test: `tests/game/outcome.test.ts`

**Interfaces:**
- Consumes: `runTile`, `TileCommand`, `TREATY_CHIPS`, `analyzeDiplomaticAction`, `sanctionImpact`, `estimateWarThreat`, `TERRAIN_DEFS`, `strength`, `powerText`.
- Produces: `outcomeOf(state: GameState, c: StateTileCommand): Outcome`

```ts
export interface Outcome {
  headings: [string, string]; // ['Kazanç', 'Kayıp']; yaptırımda ['Onlara', 'Sana']
  gains: Chip[];
  losses: Chip[];
  angry: { id: string; delta: number }[]; // ilişkisi düşen öteki ülkeler, en çok 6, en büyük düşüş önde
  angryTotal: number;
  enemies: string[]; // bu komutla sana karşı savaşa girecek ülkeler, hedef dışında
  dropped: TreatyType[]; // bozulacak anlaşmalar
  notes: string[]; // en çok 3 kısa cümle
}
```

Kurallar: `after = runTile(state, c).state`; istikrar, destek, itibar, tehdit, blok sadakati, sermaye, hazine ve hedefle ilişki farkları rozet olur (iyi yöndeki kazanca, kötü yöndeki kayba; |fark| < 0,5 yazılmaz). Yeni savaşlar, bozulan anlaşmalar ve düşen ilişkiler iki durumun farkından okunur. Farktan görünmeyen süreğen etkiler: anlaşmada `TREATY_CHIPS`, `economicTradeOff` notlara; savaşta güç oranı (`powerText`), arazi savunması, tam ilhakın tehdidi, tehdit 55'i geçecekse "Koalisyon kurulabilir" notlara; yaptırımda `sanctionImpact` payları iki tarafa mal rozeti olarak, ticaret zaten kesikse tek not.

- [ ] **Step 1: Failing test**

```ts
it('özet gerçekleşenle aynıdır', () => {
  const before = pactWorld; // TUR–GRC saldırmazlık; GRC–BGR ittifak
  const o = outcomeOf(before, { kind: 'war', target: 'GRC' });
  const after = declareWar(before, 'TUR', 'GRC');
  expect(o.enemies).toEqual(['BGR']);
  expect(o.losses).toContainEqual({ icon: 'stability', text: '−10', tone: 'bad' });
  expect(o.losses).toContainEqual({ icon: 'credibility', text: `−${before.countries.TUR.credibility - after.countries.TUR.credibility}`, tone: 'bad' });
});
it('garantör, hami ve koalisyon üyeleri de savaşa girecekler arasındadır', …);
it('geçidi zorla açana savaşta pakt cezası yazmaz', …); // trade.forced: against TUR, by GRC → istikrar ve itibar rozeti yok (plan 13'ten kalan kusur)
it('ittifak: ordu kazanç, yükümlülük kayıp, tepki verecek komşu büyük güç bayrağıyla', …);
it('yaptırım: iki tarafın mal kaybı, bozulacak anlaşmalar', …); // başlıklar 'Onlara' ve 'Sana'
it('iptal: ilişki −20 ve itibar kaybı', …);
it('hesap durumu değiştirmez', …); // structuredClone ile karşılaştır
```

- [ ] **Step 2:** `npx vitest run tests/game/outcome.test.ts` → FAIL.
- [ ] **Step 3: Uygula.** Notlar yalnız simülasyondan gelen sayı ve metni taşır.
- [ ] **Step 4:** Aynı komut → PASS.
- [ ] **Step 5: Commit:** "Karolar: kazanç ve kayıp özeti".

### Task 5: Ülke kartında eylemler

**Files:**
- Create: `src/ui/countryActions.ts`
- Modify: `src/ui/countryCard.ts`, `src/ui/countryPanel.ts`, `src/ui/mobileShell.ts`, `src/main.ts`, `src/shell.css`
- Test: `tests/ui/countryActions.test.ts`, `tests/ui/countryCard.test.ts`, `tests/ui/mobile.test.ts`

**Interfaces:**
- Consumes: `mainTiles`, `allTiles`, `findTile`, `outcomeOf`, `createTileGrid`, `createPressGuard`, `reasonItems`.
- Produces:
  - `createCountryActions(o: { onCommand(c: TileCommand): void; now?: () => number }): { el; update(state, target: string): void; back(): boolean }`; görünümler `'main' | 'all' | 'reasons' | 'confirm'`. `back()` alt görünümden bir öncekine döner, ana görünümdeyse `false`.
  - `createCountryCard` seçeneklerinden `onOpen` kalkar, `onCommand` gelir; kart `back()`'i dışa açar.

Davranış:

- Başka ülkede kart: başlık, sağında ordu simgesi ve `powerText`; ilişki göstergesi; karolar; altta yan yana "Bütün eylemler" ve "Ayrıntı". Altı güç çubuğu "Ayrıntı"nın başına geçer. Kendi ülkende kart bugünkü gibidir.
- "Bütün eylemler": beş sekme düğmesi, seçili grubun bölümleri ve "Geri".
- Hazır ve `confirm: false` karo komutu hemen bildirir. `confirm: true` karo özeti açar: karo adı, iki sütun, "Savaşa girer" bayrakları, "Tepki verir" bayrakları (fazlası "+N"), bozulacak anlaşmalar, notlar; altta "Vazgeç" ve eylemin adını taşıyan düğme (geri almada "İptal et" / "Geri çağır" / "Kaldır").
- Reddedilen, kilitli ve bilgi karosu nedenleri açar: puan / eşik, `reasonItems`, kilitliyse tam engel cümlesi, "Geri".
- Özet her `update`'te yeniden hesaplanır. Karonun durumu artık onaya uygun değilse özet kapanır, nedenler görünümü açılır. Hedef değişince ana görünüme dönülür; seçili grup korunur.
- Her görünüm değişimi ve komut `createPressGuard`'dan geçer.
- `main.ts`: `onCommand` `peaceTable` ve `warRoom`'da pencereyi açar, ötekilerde `runTile` + `act`. Ses: savaş ve ültimatom `sound.war`, başarılı olumlu iş `sound.treaty`, öteki `sound.click`. Bildirim: anlaşma ve savaşın bildirimi zaten geldiği için ikinci bildirim çıkmaz; ötekilerde `message` bildirilir.
- `selectAndFocus` ve haritadan seçim: telefonda her zaman ülke sayfası açılır; 761–1180 pikselde çekmece kapanır.
- Esc sırası: açıklama kutusu, telefon menüsü, haber, **kartın alt görünümü**, sayfa, panel, seçim.
- `countryPanel` ("Ayrıntı") başka ülkede ek olarak şunları gösterir: altı çubuk, beş kol karşılaştırması (sen / o), eksen ve enerji kimliği, garanti, uyduluk, koalisyon üyeliği, ateşkes tarihi, karşılıklı yaptırım, ikincil yaptırım uyarısı, imzalı anlaşmalar ve tarihleri.

- [ ] **Step 1: Failing test**

```ts
it('risksiz karo tek tıkla komut verir', …); // { kind: 'treaty', target: 'GRC', type: 'trade' }
it('savaş önce özet açar; ilk düğme Vazgeç, komut ancak onayla gider', () => {
  press('Savaş'); expect(got).toEqual([]);
  expect(buttons()[0].textContent).toBe('Vazgeç');
  clock.t += 400; press('Savaş ilan et');
  expect(got).toEqual([{ kind: 'war', target: 'GRC' }]);
});
it('çift tıklama özeti geçemez', …); // aynı anda ikinci click → got boş
it('özet açıkken sermaye biterse onay düğmesi kalkar, neden yazar', …);
it('özet açıkken savaş çıkarsa ana görünüm savaş karolarına döner', …);
it('reddedilen karo nedenleri ve puanı açar, komut göndermez', …); // 'İlişki' satırı ve '5 / 40'
it('bütün eylemler: grup sekmeleri; ülke değişince grup korunur, görünüm ana karolara döner', …);
it('back alt görünümü kapatır, anadayken false', …);
it('günlük güncellemede karo düğümü ve odak korunur', …);
it('kart: başka ülkede güç karşılaştırması ve karolar, çubuklar yalnız Ayrıntı’da', …); // countryCard.test.ts; ilk görünüm ≤ 45 kelime
it('telefonda diplomasi açıkken ülkeye gidince ülke sayfası açılır', …); // mobile.test.ts
```

- [ ] **Step 2:** `npx vitest run tests/ui/countryActions.test.ts tests/ui/countryCard.test.ts tests/ui/mobile.test.ts` → FAIL.
- [ ] **Step 3: Uygula.** `countryCard.test.ts`'teki "Diplomasi, Ordu ve kapat düğmesi" testi karolara uyarlanır (düğmeler 1. aşamanın geçici çözümüydü).
- [ ] **Step 4:** Aynı komut + `npx tsc --noEmit -p .` → PASS. Tarayıcıda 1440×900 ve 390×844: kart kaydırmasız sığar.
- [ ] **Step 5: Commit:** "Ülke kartı: eylem karoları ve onay özeti".

### Task 6: Ordu paneli yalnız kendi ordun

**Files:**
- Modify: `src/ui/militaryPanel.ts`, `src/main.ts`
- Test: `tests/ui/military.test.ts`

**Interfaces:**
- Produces: `update(state: GameState): void` (seçili ülke parametresi kalkar); `MilitaryHandlers.onDeclareWar` ve `renderOther` silinir.

- [ ] **Step 1: Failing test:** `ülke seçiliyken de kendi ordunu ve bütün savaşları gösterir` — iki savaşta iki `.war-card`, duruş düğmeleri, "Harekât Odasını Aç" ve "Barış Masası" çalışır.
- [ ] **Step 2:** `npx vitest run tests/ui/military.test.ts` → FAIL.
- [ ] **Step 3: Uygula.** Savaş ilanı, sınır nedeni ve birlik karşılaştırması testlerinin davranışı Task 2, 4 ve 5'te sınandığı için buradan kalkar; savaş sırasında duruş, oda ve barış testi kendi görünümüne uyarlanır.
- [ ] **Step 4:** Aynı komut → PASS.
- [ ] **Step 5: Commit:** "Ordu paneli: yalnız kendi ordun".

### Task 7: Diplomasi paneli dört kutu

**Files:**
- Create: `src/game/dealings.ts`
- Modify: `src/ui/diplomacyPanel.ts`, `src/main.ts`, `src/shell.css`, `src/style.css`
- Test: `tests/game/dealings.test.ts`, `tests/ui/diplomacy.test.ts`

**Interfaces:**
- Produces:
  - `dealingsOf(state: GameState): { offers: IncomingProposal[]; envoys: Envoy[]; slots: number; loyalty: number; blocs: DiplomaticBloc[]; deals: { id: string; icon: IconId; label: string; tone: 'good' | 'bad' | 'plain'; countries: string[] }[]; alarms: { id: string; label: string; countries: string[] }[] }`
  - `offerChips(p: IncomingProposal): Chip[]` `actionCards.ts`'ten dışa açılır.
  - `createDiplomacyPanel(handlers): { el; update(state: GameState): void }`. Kalan işleyiciler: `onRespondProposal`, `onRecallEnvoy`, `onJoinBloc`, `onLeaveBloc`, `onCreateBloc`, `onJumpCountry`.

Kutular (sıra sabit; her kutuda başlık, sayı ve varsa "Ayrıntı"):

- **Alarm** satırı yalnız varsa, en üstte kırmızı: "Koalisyon" ve "İkincil yaptırım", ülke bayraklarıyla.
- **Gelen:** teklif başına bayrak, anlaşma adı, etki rozetleri, kalan gün, ✓ ve ✕ düğmeleri ("Kabul et" / "Reddet" adlarıyla). Yükümlülük getiren ya da riskli teklif (`safeOffers` dışındakiler) kabulden önce ikinci bir onay ister: "Kabul et?" ve notu (`economicTradeOff`). Teklif yoksa "Teklif yok".
- **Elçiler:** üç yuva; dolu olanda bayrak ve ▲/▼, basınca geri çağırma sorulur; boş olan "+": "Bir ülke seç" ipucunu gösterir.
- **Bloklar:** üye olduğun blokların amblemi ve kısa adı, sadakat on bölmeli çubuğu. "Ayrıntı": bugünkü blok listesi (üyeler, başvur, ayrıl) ve blok kurma. "Ayrıl" ikinci onay ister.
- **Anlaşmalar:** tür başına simge, ad ve bayraklar (en çok 6, fazlası "+N"). Anlaşma türleri `ALL_TREATY_TYPES` sırasıyla; ardından garanti (veren / alan), uydular, tazminat, yaptırımlar (kötü ton). "Ayrıntı": bugünkü satır listesi, tarihleriyle.

Bütün bayraklar basılabilir düğmedir ve ülkeye gider. Sermaye ve itibar üst halkalarda durduğu için şerit kalkar.

- [ ] **Step 1: Failing test**

```ts
// dealings.test.ts
it('anlaşmaları türe göre toplar; iki yönlü yaptırım tek satırda iki kez sayılmaz', …);
it('bekleyen tazminat, uydu, garanti ve koalisyon doğru kutuya düşer', …);
// diplomacy.test.ts
it('dört kutu; iki teklif ve üç anlaşmayla ilk görünüm en çok 45 kelime', …); // [hidden] ve kapalı ayrıntı sayılmaz
it('güvenli teklif tek tıkla kabul edilir; ittifak teklifi ikinci onay ister', …);
it('ret, geri çağırma, ayrılma ve blok kurma işleyicileri çağrılır', …);
it('36 harflik blok adı ve uzun ülke adı kesilerek yazılır, tam ad title’dadır', …);
it('yazılmakta olan blok adı günlük güncellemede silinmez, odak kaybolmaz', …);
it('yapısal değişiklik yoksa düğmeler yeniden kurulmaz', …);
```

- [ ] **Step 2:** `npx vitest run tests/game/dealings.test.ts tests/ui/diplomacy.test.ts` → FAIL.
- [ ] **Step 3: Uygula.** `renderOther`, yan etki kutusu ve ülkeye özel testler silinir; aynı davranışlar Task 2–5 testlerindedir. `reasonItems` `src/ui/reasons.ts`'e taşınır.
- [ ] **Step 4:** Aynı komut + `npx tsc --noEmit -p .` → PASS.
- [ ] **Step 5: Commit:** "Diplomasi paneli: dört kutu".

### Task 8: 1. aşamadan kalan küçük kusurlar

**Files:**
- Modify: `src/game/actionCards.ts`, `src/ui/actionCards.ts`, `src/ui/mapControls.ts`, `src/ui/mobileMenu.ts`, `src/main.ts`, `src/shell.css`, `src/style.css`
- Test: `tests/game/actionCards.test.ts`, `tests/ui/actionCards.test.ts`, `tests/ui/mapControls.test.ts`, `tests/ui/mobile.test.ts`

- [ ] **Step 1: Failing test**

| Kusur | Beklenen davranış (test) |
|---|---|
| Bütün seçenekleri kilitli barış masası | `PEACE_OPTION_IDS`'in hiçbiri açık değilse kart "Orduyu aç" der ve ordu panelini açar; tedarik kartının savaş nedeni de aynı |
| Kart kaybolunca klavye odağı başa döner | odaktaki kart kalkınca odak sıradaki kartın ana düğmesine geçer; kart kalmadıysa taşınmaz |
| Telefonda siyasi haritanın açıklaması görünmez | mod listesi açıkken siyasi modun açıklaması da görünür |
| Ctrl+D ve Ctrl+E oyuna gider | Ctrl, Cmd ya da Alt basılıyken oyun harf kısayollarını işlemez ve `preventDefault` çağırmaz |
| Menü açıkken pencere büyütülünce ilk Esc boşa gider | telefondan masaüstüne geçişte menü ve mod listesi kapanır |

- [ ] **Step 2:** Dört dosya → FAIL.
- [ ] **Step 3: Uygula.** Ayrıca (stil, tarayıcıda denetlenir): 768 pikselde bildirim genişliği açık panelin sağındaki alanla sınırlanır; harita sütununun 54 pikseli sağ kenar payına eklenir (Fiji ve Yeni Zelanda sütunun altında kalmaz); `style.css`'teki boş "Danışman kartı" yorumu silinir. Kısayol koşulu `src/game/keys.ts`'e saf fonksiyon olarak girer.
- [ ] **Step 4:** Dört dosya → PASS.
- [ ] **Step 5: Commit:** "Ana ekran: kalan küçük kusurlar".

### Task 9: Temizlik, ölçüm ve yayın hazırlığı

**Files:**
- Modify: `src/style.css`, `src/shell.css`, `tests/ui/budget.test.ts`

- [ ] **Step 1: Söz bütçesi testi:** seçili ülke kartı (karolar açık) ≤ 45 kelime; diplomasi paneli (2 teklif, 3 anlaşma) ≤ 45 kelime. Sınır bir kez 10'a indirilip testin düştüğü görülür.
- [ ] **Step 2: Kullanılmayan stiller** (`.dip-*`, `.rel-*`, `.compare-*`, `.war-risk-box` ve `src/` içinde geçmeyen öteki sınıflar) silinir.
- [ ] **Step 3: Genişlik taraması:** 360, 390, 768, 1024, 1180, 1280×720, 1440, 1920; barış ve savaş kaydı; durumlar: ülke seçili, bütün eylemler, nedenler, savaş özeti (uzun adlı ülkeyle), diplomasi paneli, blok ayrıntısı. Üst üste binme, taşma ve konsol hatası 0. 1440×900'de kart, savaş özeti ve diplomasi panelinin ilk görünümü kaydırma istemez.
- [ ] **Step 4: Ölçüm:** 5. yıl kaydında ülke seçiliyken 4x ≥ 50 kare/sn; `mainTiles` günde ≤ 2 ms, özet açılışı ≤ 30 ms.
- [ ] **Step 5: Uçtan uca akış** (masaüstü ve telefon): ülke seç, ticaret, elçi, garanti ver, yardım gönder, silah al, nota, yaptırım koy ve kaldır, savaş ilan et, barış masasını aç, blok kur, teklif kabul et ve reddet, kaydet, yükle. Hata 0.
- [ ] **Step 6: Bütün denetimler:** hızlı takım, ağır testler tek tek (canlı sürümle karşılaştırılarak), `npx tsc --noEmit -p .`, `npm run build`, masaüstü duman testi `KD_SMOKE {"ok":true…`, 2. ve 5. yıl kayıtları açılır.
- [ ] **Step 7: Commit:** "Ülke ve diplomasi: temizlik ve ölçüm".

---

## Tasarımdan sapmalar

- **Onay daha geniştir:** tasarım yalnız ittifak, yaptırım ve savaşta onay istiyordu. Garanti, nota, ültimatom, abluka ve yan etkisi olan öteki anlaşmalar da özet açar; yoksa bugün üzerine gelince görünen uyarı kaybolurdu.
- **Ordu ve Diplomasi panelleri seçili ülkeyi göstermez:** aynı eylem iki yerde durmasın diye hepsi karttadır.
- **Güç çubukları başka ülkede "Ayrıntı"ya geçer:** karolarla birlikte kart kaydırmasız sığmıyor; başlıktaki güç karşılaştırması onların yerini tutar.
- **"Yardım" grubunda elçi de vardır:** tek karoluk sekme olmasın diye.
