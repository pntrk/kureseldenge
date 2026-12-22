# Plan 14: Arayüz, ana ekran (tasarımın 1. aşaması)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Haritanın bütün pencereyi kapladığı; durumu halkalarla, ülkeyi çubuklarla, yapılacak işi tek tıklık kartlarla anlatan ana ekran ve telefon düzeni.

**Architecture:** Gösterge ve kart kuralları `src/game/` altında durumu değiştirmeyen fonksiyonlardır; `src/ui/` parçaları yalnız bunların sonucunu çizer ve değeri değişmeyen düğüme dokunmaz. Harita, üstündeki parçaların kapladığı kenar paylarını (`Insets`) bilir ve odaklamayı kalan alana ortalar. Bugünkü ekonomi, diplomasi, askeri ve teknoloji panelleri değişmeden soldaki çekmeceye taşınır.

**Tech Stack:** TypeScript (strict), Vitest + jsdom, `h()` DOM yardımcısı, canvas harita, d3-zoom, düz CSS. Yeni bağımlılık yok.

**Spec:** `docs/superpowers/specs/2026-12-22-arayuz-sadelestirme-design.md` ("Ortak dil", "1. aşama", "Bekleyen küçük kusurların yeri" tablosunda 1 yazanlar, "Kabul ölçütleri", "Kısıtlar")

**Kapsam:** Yalnız 1. aşama. Eylem karoları (2. aşama) ve panel içleri (3. aşama) ayrı planlardır. Plan 13'te "plan 14" diye anılan ticaretin son bölümü (yerli üretim, tedarikçi önceliği) arayüz aşamalarından sonraya kalır.

## Global Constraints

- Arayüz metinleri Türkçe; bir düğme metni en çok üç kelime. Kodda ve commit metninde araç veya model kimliği yok; commit sonuna proje trailer'ı eklenir.
- Simülasyon sonucu, denge ve kayıt biçimi değişmez. `state.rng` okunmaz. Eski kayıtlar açılır.
- Harita üstündeki parçalarda `backdrop-filter` kullanılmaz; zemin `rgba(10, 21, 34, 0.98)`, çerçeve `#24405f`, köşe 14 piksel.
- Her günlük yenilemede düğümler korunur; yalnız değişen metin, sınıf ve stil yazılır.
- Renk tek başına anlam taşımaz: yanında sayı, kelime ya da işaret olur. Yalnız simgeli düğmenin `aria-label` ve `title`'ı vardır.
- `prefers-reduced-motion` açıkken dolum ve geçiş hareketi yoktur.
- Kesinti eşiği her yerde `ALERT_NEED` (ihtiyacın %5'i): halka, çubuk, rozet ve kart aynı `supplyAlert` sonucunu okur.
- Telefon sınırı 760 piksel (`MOBILE_QUERY`), dar masaüstü sınırı 1180 piksel. Telefonda dokunma alanı en az 44 piksel.
- `tests/sim/perf.test.ts` sınırları değişmez; dosya tek başına ve test test koşar.

## Review Focus

1. **Çift tıklama:** "Hepsini kabul et"e iki kez basılınca kart kaybolur, yerine kayan kartın düğmesi ikinci tıklamayla çalışmamalıdır. (Task 7)
2. **Ardışık kabul:** ilk teklifi kabul etmek ötekilerin riskini ya da geçerliliğini değiştirirse kalanlar kabul edilmeden bekler, sessizce kaybolmaz. (Task 6)
3. **Haritanın kenarındaki ülke:** Yeni Zelanda ya da Alaska'ya odaklanınca ülke sağ kartın ya da menünün altında kalmaz. (Task 3)
4. **Ülkenin ortadan kalkması:** seçili ülke ilhak edilince kart yeni sahibine, oyuncu yenilince hatasız biçimde oyun sonuna geçer; panel ya da haber açıkken de. (Task 5)
5. **Pencere boyutu değişirken:** telefon düzeninden masaüstüne dönünce panel çekmecede, kart ve haber eski yerinde bulunur; açık kalan boş yüzey olmaz. (Task 9)

---

## Dosyalar

| Dosya | Sorumluluk |
|---|---|
| `src/game/indicators.ts` (yeni) | Ton, rozet, simge türleri; halka, çubuk ve menü rozetlerinin hesabı |
| `src/game/budget.ts` (yeni) | Günlük gelir, gider ve net (ekonomi paneliyle ortak) |
| `src/game/actionCards.ts` (yeni) | Danışman önerisinden kart; tek tıklık komutların uygulanması |
| `src/game/advisor.ts` | Tedarik önerisi eklenir, ticaret önerisi yalnız kabul edecek ülkeye |
| `src/sim/tech/choice.ts` (yeni) | Yapay zekânın araştırma sıralaması; kart da bunu kullanır |
| `src/map/viewport.ts` (yeni) | Kenar payları, sınırlama ve ortalama hesabı |
| `src/ui/icons.ts`, `gauges.ts` (yeni) | Simge seti; halka, on bölmeli çubuk, rozet, ilişki göstergesi |
| `src/ui/sideMenu.ts`, `drawer.ts`, `insets.ts` (yeni) | Sol menü, panel çekmecesi, kenar payı ölçümü |
| `src/ui/hud.ts` | Üst çubuk: tarih, hız, halkalar, açıklama kutusu, arama |
| `src/ui/countryCard.ts`, `actionCards.ts`, `newsStrip.ts`, `mobileMenu.ts` (yeni) | Ülke kartı, eylem kartları, haber şeridi, telefon menüsü |
| `src/ui/mapControls.ts`, `logPanel.ts`, `countryPanel.ts`, `settingsModal.ts`, `mobileShell.ts`, `mobileNav.ts` | Yeni yerlerine uyarlanır |
| `src/shell.css` (yeni) | Yeni düzenin bütün stilleri; `index.html`'de `style.css`'ten sonra |
| `src/ui/advisorCard.ts` | Silinir (Task 7) |

---

### Task 1: Simge seti ve gösterge parçaları

**Files:**
- Create: `src/game/indicators.ts` (yalnız türler), `src/ui/icons.ts`, `src/ui/gauges.ts`, `src/shell.css`
- Modify: `index.html`, `src/ui/settingsModal.ts`
- Test: `tests/ui/gauges.test.ts`, `tests/ui/settings.test.ts`

**Interfaces — Produces:**
- `indicators.ts`: `type Tone = 'good' | 'mid' | 'bad'`; `type ConceptIcon = 'stability' | 'people' | 'money' | 'supply' | 'capital' | 'credibility' | 'army' | 'tech' | 'relation' | 'threat' | 'exhaustion' | 'war' | 'offer' | 'trade' | 'goal'`; `type IconId = ConceptIcon | 'world' | 'bloc' | 'lock' | 'search' | 'ranking' | 'settings' | 'menu' | 'close' | 'chevron' | 'up' | 'look' | 'plus' | 'minus' | 'home' | 'pause' | 'news' | 'later'`; `interface Chip { icon: IconId; text: string; tone: 'good' | 'bad' | 'cost' | 'plain' }`
- `icons.ts`: `ICONS: Record<IconId, { label: string; paths: string[] }>`; `CONCEPTS: readonly ConceptIcon[]`; `createIcon(id: IconId, className?: string): SVGSVGElement` (`aria-hidden="true"`, 24'lük kutu, çizgi 1,7)
- `gauges.ts`:
  - `createRing(icon: IconId, label: string): { el: HTMLButtonElement; update(v: { fill: number; text: string; tone: Tone; trend?: -1 | 0 | 1 }): void }`
  - `createSegmentBar(icon: IconId, label: string): { el: HTMLElement; update(v: { segments: number; word: string; tone: Tone }): void }`
  - `createChip(chip: Chip): HTMLElement` (rozetin `aria-label`'ı simge adını ve metni içerir)
  - `createRelationGauge(): { el: HTMLElement; update(value: number): void }`

Simge çizimleri taslaktan alınır (`ortak.js` biçimi: tek renk çizgi). Taslakta itibar ve ilişki aynı el sıkışma simgesiydi; tasarımın "her kavramın tek simgesi" kuralı gereği **itibar yıldız**, ilişki ve diplomasi el sıkışmadır.

- [ ] **Step 1: Başarısız testleri yaz** — `tests/ui/gauges.test.ts` (jsdom)

```ts
it('her kavramın adı ve çizimi vardır, çizimler birbirinden farklıdır', () => {
  for (const id of Object.keys(ICONS) as IconId[]) expect(ICONS[id].paths.length).toBeGreaterThan(0);
  expect(new Set(CONCEPTS.map((c) => ICONS[c].paths.join())).size).toBe(CONCEPTS.length);
  expect(new Set(CONCEPTS.map((c) => ICONS[c].label)).size).toBe(CONCEPTS.length);
});
it('halka değeri, tonu ve yönü yazar; değer aynıysa düğüme dokunmaz', async () => {
  const ring = createRing('stability', 'İstikrar');
  ring.update({ fill: 0.6, text: '60', tone: 'mid', trend: 1 });
  expect(ring.el.textContent).toContain('60');
  expect(ring.el.getAttribute('aria-label')).toBe('İstikrar: 60, yükseliyor');
  expect(ring.el.classList.contains('tone-mid')).toBe(true);
  const changes: MutationRecord[] = [];
  const seen = new MutationObserver((m) => changes.push(...m));
  seen.observe(ring.el, { attributes: true, childList: true, characterData: true, subtree: true });
  ring.update({ fill: 0.6, text: '60', tone: 'mid', trend: 1 });
  await Promise.resolve();
  expect(changes).toHaveLength(0);
});
it('halka doluluğu 0–1 dışına taşmaz, sayı olmayan değer boş gösterilir', () => {
  const ring = createRing('money', 'Hazine');
  for (const [given, shown] of [[1.7, '1'], [-2, '0'], [NaN, '0']] as const) {
    ring.update({ fill: given, text: '—', tone: 'bad' });
    expect(ring.el.style.getPropertyValue('--fill')).toBe(shown);
  }
});
it('çubuk on bölmedir; dolu bölmeleri, kelimeyi ve okunur adı gösterir', () => {
  const bar = createSegmentBar('army', 'Ordu');
  bar.update({ segments: 7, word: 'Güçlü', tone: 'good' });
  expect(bar.el.querySelectorAll('.seg')).toHaveLength(10);
  expect(bar.el.querySelectorAll('.seg.on')).toHaveLength(7);
  expect(bar.el.getAttribute('aria-label')).toBe('Ordu: 10 üzerinden 7, Güçlü');
});
it('ilişki göstergesi −100 ile +100 arasını soldan sağa yerleştirir', () => {
  const g = createRelationGauge();
  g.update(-100); expect(g.el.style.getPropertyValue('--at')).toBe('0%');
  g.update(43); expect(g.el.style.getPropertyValue('--at')).toBe('71.5%');
  expect(g.el.textContent).toContain('+43');
});
```

`tests/ui/settings.test.ts`: `it('Göstergeler bölümü bütün kavramları adıyla gösterir')` — `.settings-dialog .icon-key` içindeki satır sayısı `CONCEPTS.length`, metni her `ICONS[c].label`'ı içerir.

- [ ] **Step 2: Koş, düştüğünü gör** — `npx vitest run tests/ui/gauges.test.ts tests/ui/settings.test.ts`; beklenen: `Failed to resolve import "../../src/ui/icons"`.
- [ ] **Step 3: Uygula.** Halka `conic-gradient` ile `--fill`'den çizilir; ekrandaki yazı değer, ok ve altında addır. "Göstergeler" bölümü Ayarlar'da "Kısayollar"dan önce, kapalı bir `details` içindedir.
- [ ] **Step 4: Koş** — aynı komut PASS; `npx tsc --noEmit -p .` temiz.
- [ ] **Step 5: Commit** — `Arayüz: simge seti ve gösterge parçaları`

---

### Task 2: Gösterge kuralları

**Files:**
- Create: `src/game/budget.ts`
- Modify: `src/game/indicators.ts`, `src/ui/economyPanel.ts` (bütçe hesabı `budget.ts`'den)
- Test: `tests/game/indicators.test.ts`

**Interfaces — Produces:**
- `budget.ts`: `DEBT_INTEREST = 0.03`; `dailyBudget(c: Country): { revenue: number; expense: number; net: number }`
- `indicators.ts`:
  - `type PanelId = 'economy' | 'diplomacy' | 'military' | 'tech'`; `type MenuId = PanelId | 'trade' | 'goals'`
  - `type GaugeId = 'stability' | 'support' | 'treasury' | 'supply' | 'capital' | 'credibility' | 'threat' | 'exhaustion'`
  - `interface Gauge { id: GaugeId; icon: IconId; label: string; fill: number; text: string; tone: Tone; trend: -1 | 0 | 1; reasons: Reason[]; hint: string; panel: MenuId }`
  - `playerGauges(state: GameState): Gauge[]` (oyuncu yoksa `[]`)
  - `interface PowerBar { id: 'economy' | 'people' | 'army' | 'tech' | 'supply' | 'credibility'; icon: IconId; label: string; segments: number; word: string; tone: Tone }`; `countryBars(state: GameState, id: string): PowerBar[]`
  - `supplyAlert(state: GameState, id: string): { row: SupplyRow; days: number } | null`
  - `menuBadges(state: GameState): Record<MenuId, number>`

Kurallar:

| Halka | `fill` | `bad` | `good` | `text` | `panel` |
|---|---|---|---|---|---|
| stability | /100 | < 35 | ≥ 70 | tam sayı | economy |
| support | /100 | < 35 | ≥ 60 | tam sayı | economy |
| treasury | hazine ÷ aylık gider ÷ 12 | hazine ≤ 0, ya da net < 0 ve 3 aydan az | net ≥ 0 | `formatMoney` | economy |
| supply | `supplyAlert` yoksa 1, varsa `days / row.target` | gün < 15 | uyarı yok | `Açık`, `12 gün`, `Bitti` | trade |
| capital | /100 | < 18 | ≥ 70 | tam sayı | diplomacy |
| credibility | /100 | < 50 | ≥ 65 | tam sayı | diplomacy |
| threat (≥ 5 ya da koalisyon varsa) | /100 | ≥ 45 ya da koalisyon | hiç | tam sayı | diplomacy |
| exhaustion (≥ 5) | /100 | ≥ 30 | hiç | `%12` | military |

`trend` yalnız stability ve treasury'de `state.lastChanges`'ten gelir (eşikler bugünkü `deltaArrow` ile aynı: 0,005 ve 0,5). `reasons` aynı kayıttan mutlak değerce en büyük üç nedendir; ötekilerde boştur. `hint` halkanın bir cümlelik anlamıdır (bugünkü `title` metinleri).

`supplyAlert`: `cutNeed ≥ ALERT_NEED` olan mallar içinde en az günü kalan; `shortage > 0` ise gün 0.

Çubuklar: `segments` = `Math.round(10 × x)`, 0–10 arasına kırpılır. ekonomi ve ordu `x = ln(max(v, taban)/taban) / ln(en büyük/taban)`, taban 1e9 $ ve 1.000 güç; en büyük, taban altındaysa 0. halk `(stability + support) / 200`; teknoloji `techScore / 100`; tedarik `1 − need ortalaması`; itibar `/100`. Kelimeler tasarımdaki tablodan, ton 0–3 `bad`, 4–5 `mid`, 6+ `good`. İtibarın kelimesi ve tonu ham değerden (50, 65). `supplyAlert` varsa tedarik kelimesi `Kesik`, tonu `bad`. Ticaret verisi yoksa tedarik çubuğu dönmez.

- [ ] **Step 1: Başarısız testleri yaz** — `makeCountry`, `tradeWorld`, `setSupply` yardımcılarıyla

```ts
const g = (s: GameState, id: GaugeId) => playerGauges(s).find((x) => x.id === id);
it('altı halka her zaman, tehdit ve yorgunluk yalnız 5 ve üstünde', () => {
  expect(playerGauges(world()).map((x) => x.id)).toEqual(['stability', 'support', 'treasury', 'supply', 'capital', 'credibility']);
  expect(g(patch(world(), { threat: 5 }), 'threat')).toMatchObject({ text: '5', tone: 'mid' });
  expect(g(patch(world(), { warExhaustion: 30 }), 'exhaustion')).toMatchObject({ text: '%30', tone: 'bad' });
});
it.each([['stability', 34.9, 'bad'], ['stability', 35, 'mid'], ['stability', 70, 'good'], ['support', 60, 'good'], ['diplomaticCapital', 17, 'bad'], ['diplomaticCapital', 70, 'good'], ['credibility', 49, 'bad'], ['credibility', 50, 'mid'], ['credibility', 65, 'good']] as const)('%s %d → %s', (field, value, tone) => { … });
// MONTH = makeCountry() ülkesinin bir aylık gideri
it('hazine: fazla veren ülke az parayla da yeşil; açık veren 3 ayın altında kırmızı, üstünde sarı', () => {
  expect(g(patch(world(), { taxRate: 0.4, treasury: 1 }), 'treasury')!.tone).toBe('good');
  expect(g(patch(world(), { taxRate: 0.1, treasury: 2 * MONTH }), 'treasury')!.tone).toBe('bad');
  expect(g(patch(world(), { taxRate: 0.1, treasury: 4 * MONTH }), 'treasury')!.tone).toBe('mid');
  expect(g(patch(world(), { taxRate: 0.1, treasury: 0 }), 'treasury')).toMatchObject({ tone: 'bad', fill: 0 });
});
it('tedarik: %5 altındaki kesinti uyarı değildir; kesik malın kalan günü, bitince "Bitti"', …);
// cutNeed 0,04 → 'Açık' good fill 1; 12 gün kaldı → '12 gün' bad; 20 gün → '20 gün' mid; shortage > 0 → 'Bitti' bad fill 0
it('yön oku ve nedenler yalnız günlük kaydı olan değerlerde', …); // stability delta −0.2 → trend −1, en çok 3 neden, büyükten küçüğe; support trend 0
it('kötü sayı ekrana sızmaz: gdp 0, spending 0, debt 0, troops 0 iken her fill sonlu ve 0–1, her segments 0–10 tam sayı', …);
it('çubuklar: en büyük ekonomi 10 Dev, 5e8 $ 0 Küçük; en güçlü ordu 10 Süper; istikrar 60 + destek 50 → 6 Memnun; teknolojisiz 0 Zayıf', …);
it('itibar 45 beş bölme alır ama kelimesi Düşük, tonu bad kalır', …);
it('ticaret verisi olmayan kayıtta tedarik çubuğu yok, halka Açık', …);
it('rozetler', …); // 2 teklif → diplomacy 2; 1 savaş → military 1; boş tek yuva → tech 1, bütün teknolojiler bitince 0; 1 kesik mal → trade 1; istikrar 30 + borç %95 → economy 2; goals hep 0
```

`…` ile kısaltılan testlerin beklenen değerleri yanlarındaki yorumda ve yukarıdaki tablodadır.

- [ ] **Step 2: Koş** — `npx vitest run tests/game/indicators.test.ts`; beklenen: `playerGauges is not a function`.
- [ ] **Step 3: Uygula.** Ekonomi rozetinin sayısı `adviseFor(state, Infinity)` içindeki `stability`, `debt`, `election` kimlikleridir.
- [ ] **Step 4: Koş** — aynı dosya ve `tests/ui/components.test.ts` (ekonomi paneli bütçesi aynı) PASS.
- [ ] **Step 5: Commit** — `Arayüz: halka, çubuk ve rozet kuralları`

---

### Task 3: Tam ekran harita, sol menü, çekmece

**Files:**
- Create: `src/map/viewport.ts`, `src/ui/sideMenu.ts`, `src/ui/drawer.ts`, `src/ui/insets.ts`
- Modify: `src/map/renderer.ts`, `src/main.ts`, `src/ui/hud.ts` (Hedefler, Ticaret, Ordu, Ar-Ge düğmeleri masaüstünde gizlenir; Task 4 siler), `src/game/keys.ts`, `src/shell.css`, `src/style.css`
- Test: `tests/map/viewport.test.ts`, `tests/map/renderer.test.ts`, `tests/ui/shell.test.ts`, `tests/game/keys.test.ts`

**Interfaces — Produces:**
- `viewport.ts`: `interface Insets { top: number; right: number; bottom: number; left: number }`; `NO_INSETS`; `clampView(k: number, x: number, y: number, size: [number, number], i: Insets): [number, number]`; `centerOn(point: [number, number], k: number, size: [number, number], i: Insets): [number, number]`
- `MapView.setInsets(i: Insets): void`
- `sideMenu.ts`: `MENU: readonly { id: MenuId; label: string; icon: IconId; hint: string }[]`; `createSideMenu(o: { onSelect(id: MenuId): void }): { el: HTMLElement; setActive(id: MenuId | null): void; setBadges(b: Record<MenuId, number>): void }`
- `drawer.ts`: `createDrawer(o: { panels: Record<PanelId, HTMLElement>; onChange(id: PanelId | null): void }): { el: HTMLElement; toggle(id: PanelId): void; open(id: PanelId): void; close(): boolean; restore(): void; readonly current: PanelId | null }` (`close` açık bir şey kapattıysa `true`; `restore` telefondan dönen panellerin görünürlüğünü düzeltir)
- `insets.ts`: `measureInsets(area: HTMLElement, parts: { el: HTMLElement; side: keyof Insets }[]): Insets` (gizli ve boyutsuz parça sayılmaz)
- `keys.ts`: `firstHandled(steps: readonly (() => boolean)[]): boolean`

Yerleşim (piksel): üst çubuk `top 12`, yükseklik 64, yanlar 14 · menü `left 14, top 92`, genişlik 78, düğme 66 (pencere yüksekliği 760'ın altındaysa 56) · çekmece `left 104, top 92, bottom 66`, genişlik 380 · sağ kart `right 14, top 92`, genişlik 292 · haber `bottom 12`, yükseklik 42. Cephe şeridi `top 92`, görünür alanın ortasında; savaş afişi onun üstünde açılır.

Ara durum: bu görevin sonunda ülke paneli sağ kartın, günlük haber şeridinin yerinde bugünkü içeriğiyle yüzer; danışman kartı ve harita düğmeleri menünün sağına alınır. Task 5, 7 ve 8 yerlerini alır.

`clampView`: `x` en çok `left`, en az `w − right − w·k`; `y` aynı biçimde. d3-zoom'un `constrain`'i, `focusCountry`, `focusFront` ve `zoomBy` bu iki fonksiyonu kullanır. Ölçek hesabı görünür alanın (`w − left − right`, `h − top − bottom`) boyutuyladır; görünür alan bir yönde 120 pikselin altına düşerse o yöndeki pay yok sayılır. Pusula sağ ve alt payın içine kayar.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
// viewport.test.ts — 1440×900, sol 484, sağ 320, üst 90, alt 66
it('nokta, parçaların kapatmadığı alanın ortasına gelir', () => {
  const [x, y] = centerOn([700, 400], 4, SIZE, I);
  expect([700 * 4 + x, 400 * 4 + y]).toEqual([484 + (1440 - 484 - 320) / 2, 90 + (900 - 90 - 66) / 2]);
});
it.each([[1436, 850], [4, 40]])('haritanın kenarındaki %d,%d noktası da görünür alanda kalır', (px, py) => { … }); // k=6: ekran konumu sol/üst pay ile sağ/alt pay arasında
it('pay yokken bugünkü sınırlar', …); // clampView(2, 50, -9999, SIZE, NO_INSETS) → [0, -900]
it('görünür alan 120 pikselin altındaysa pay yok sayılır', …); // genişlik 360, sol 104, sağ 292 → yatay orta 180
// renderer.test.ts
it('kenar payı değişince üst katman bir kez çizilir, ülkeler yeniden boyanmaz; pusula payın içine kayar', …); // landFills 0; son translate çağrısı [900−320−42, …]
// shell.test.ts (jsdom)
it('menü altı düğmedir; rozet sayısı görünür ve okunur, sıfırda gizlenir', …); // aria-label "Diplomasi, 4 bekleyen iş"
it('aynı düğme paneli kapatır, başka düğme değiştirir', …); // toggle economy, military, military → onChange ['economy','military',null]; görünen panel sayısı 1, 1, 0
it('kapalıyken close false, açıkken true döner', …);
it('kenar payı görünür parçalardan ölçülür', …); // alan 1440×900, sol parça sağ kenarı 484, sağ parça sol kenarı 1134 → { left: 484, right: 306 }; hidden olan ve 0×0 olan sayılmaz
// keys.test.ts
it('Esc sırası', …); // [false, true, üçüncü] → true döner, üçüncü çağrılmaz; hepsi false → false
```

- [ ] **Step 2: Koş** — `npx vitest run tests/map tests/ui/shell.test.ts tests/game/keys.test.ts`; beklenen: eksik modül hataları, `setInsets is not a function`.
- [ ] **Step 3: Uygula.** `main.ts`: `tabs` yerine çekmece ve menü; menü seçimi economy/diplomacy/military/tech → `drawer.toggle`, trade → `openTrade`, goals → `openGoals`. `refreshPanels` `drawer.current`'a bakar. Kısayollara `E` ve `D` eklenir (Ayarlar listesine de). Esc: `firstHandled([closePopover?, drawer.close, seçimi kaldır])`, hiçbiri değilse Ayarlar. Paylar; çekmece, pencere boyutu ve düzen değişince yeniden ölçülür, harita kendiliğinden kaymaz.
- [ ] **Step 4: Koş** — Step 2 komutu ve hızlı takım PASS: `npx vitest run --exclude tests/sim/perf.test.ts`.
- [ ] **Step 5: Tarayıcıda bak** — `npm run build`, yerel sunucu, 1440×900: harita bütün pencerede, menü ve çekmece açılıp kapanıyor, konsol hatası yok.
- [ ] **Step 6: Commit** — `Ana ekran: harita bütün pencerede, sol menü ve panel çekmecesi`

---

### Task 4: Üst çubuk

**Files:**
- Create: `src/ui/mobileMenu.ts`
- Modify: `src/ui/hud.ts` (yeniden yazılır), `src/ui/settingsModal.ts`, `src/ui/mapControls.ts` (Efekt düğmesi kalkar), `src/main.ts`, `src/shell.css`
- Test: `tests/ui/hud.test.ts` (yeni; `components.test.ts` içindeki sekiz HUD testi buraya taşınır ya da silinir), `tests/ui/settings.test.ts`, `tests/ui/mobile.test.ts`

**Interfaces:**
- Consumes: `playerGauges`, `createRing`, `createIcon`, `MenuId`
- Produces: `interface HudHandlers { onSpeed(s: Speed): void; onJumpCountry(id: string): void; onRankings(): void; onSettings(): void; onOpen(id: MenuId): void; onMenu(): void }`; `createHud(h): { el; update(state, speed, held?): void; focusSearch(): void; closePopover(): boolean }`
- `mobileMenu.ts`: `createMobileMenu(o: { items: { id: string; label: string; icon: IconId }[]; onSelect(id: string): void }): { el: HTMLElement; toggle(): void; close(): boolean }`
- `SettingsModalOptions` eklenir: `onSaves?(): void`; `fx?: { on: boolean; onChange(on: boolean): void }`

Düzen: sol kutu (tarih, hız), orta kutu (halkalar), sağ kutu (ara, sıralama, ayarlar). `.hud-date-long`, `.hud-date-short`, `.hud-speed-btn`, `.is-held`, `.hud-search-input`, `.hud-search-results` sınıf adları korunur. Hız yazıları bugünkü gibi `1x`, `2x`, `4x`; duraklatma simgedir. `.hud-more` telefonda `onMenu` çağırır ve menüyü açar: Ülkem, Hedefler, Haberler, Harita modu, Ülke ara, Sıralama, Ayarlar. "Haberler" günlük panelini, "Ülke ara" aramayı açar; "Harita modu" harita düğmelerini gösterir, seçim gizler.

Açıklama kutusu: başlık, değer, `hint`, en çok üç neden (`signed` biçimiyle), "Ekonomi", "Diplomasi" gibi hedefin adını taşıyan düğme. Dışarı tıklama, Esc ve ikinci tıklama kapatır. Açıkken gün ilerlerse içeriği yerinde güncellenir.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
it('altı halkayı gösterir; eski sayılar ve düğmeler üst çubukta yoktur', …); // 6 .ring; metin 'GSYİH', 'Borç', 'Güç', 'Ses', 'Kaynaklar' içermez; ≤ 14 kelime
it('gün ilerleyince halka düğümleri korunur; tehdit 0 → 12 → 0 iken yedinci halka eklenir ve kalkar', …);
it('halkaya basınca nedenler ve panele giden düğme açılır; ikinci basış ve closePopover kapatır', …); // onOpen('economy')
it('açıklama kutusu açıkken değer güncellenir, kutu kapanmaz, odak kaybolmaz', …);
it('arama simgesi kutuyu açar, Enter ülkeye atlar ve kutuyu kapatır; focusSearch da açar', …);
it('telefon menüsü yedi iş sunar, seçimi bildirip kapanır; close yalnız açıkken true', …); // tests/ui/mobile.test.ts
// settings.test.ts
it('oyun içinde Kayıt ve Efekt ayarlardan yönetilir; işleyici verilmezse görünmez', …);
```

Taşınan testler: tarih ve hız, bekletme işareti. Silinenler (davranış kalktı ya da başka yerde sınanıyor): ses düğmesi, dar ekran ayrıntısı, araştırma yüzdesi, sağ bölge menüsü, destek ve enerji fiyatı.

- [ ] **Step 2: Koş** — `npx vitest run tests/ui/hud.test.ts tests/ui/settings.test.ts`; beklenen: `.ring` 0 adet, eksik düğmeler.
- [ ] **Step 3: Uygula.** Kayıt penceresinin açılışı `main.ts`'de `openSaves` olur; Ayarlar'daki "Kaydet / yükle" düğmesi çağırır. Efekt tercihi bugünkü gibi oturumluktur.
- [ ] **Step 4: Koş** — hızlı takım PASS.
- [ ] **Step 5: Commit** — `Ana ekran: durum halkalı üst çubuk`

---

### Task 5: Ülke kartı

**Files:**
- Create: `src/ui/countryCard.ts`
- Modify: `src/ui/countryPanel.ts` (afiş ve "Ülkeme Dön" kalkar; sıra, rejim, arazi, kıyı ve ilişki satırı kalır), `src/main.ts`, `src/shell.css`
- Test: `tests/ui/countryCard.test.ts`, `tests/ui/components.test.ts`

**Interfaces:**
- Consumes: `countryBars`, `createSegmentBar`, `createRelationGauge`, `computeRankings`
- Produces: `createCountryCard(o: { details: HTMLElement; onClose(): void; onDetails(open: boolean): void; onOpen(id: PanelId): void }): { el: HTMLElement; update(state: GameState, id: string): void; readonly detailsOpen: boolean }`

Kendi ülkende: bayrak, ad, rejim, `#13`, altı çubuk, "Ayrıntı". Başka ülkede: üstte kapat düğmesi, addan sonra ilişki göstergesi, çubuklar, "Diplomasi" ve "Ordu" düğmeleri (çekmeceyi o ülkeyle açar; 2. aşamada yerlerini karolar alır), "Ayrıntı". `selectedId` boş ya da oyuncuysa kart oyuncunundur; "seçimi kaldır" `selectedId = playerId` demektir. Pencere 1180 piksel ve altındayken çekmece açıksa kart gizlenir. Ayrıntı kartı aşağı büyütür, sığmazsa içi kayar; açık ya da kapalı hâli ülke değişince korunur. `countryPanel.update` yalnız ayrıntı açıkken çağrılır.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
it('kendi ülkende altı çubuk, sıra ve Ayrıntı; ilişki göstergesi ve kapat yok', …); // ≤ 14 kelime
it('başka ülkede ilişki göstergesi, Diplomasi, Ordu ve kapat düğmesi', …);
it('gün ilerleyince çubuk düğümleri korunur, ülke değişince bayrak ve ad değişir', …);
it('Ayrıntı bugünkü satırları açar ve ülke değişince açık kalır', …); // onDetails(true) bir kez; detailsOpen true; aria-expanded 'true'
it('ülke haritadan kalkmışsa kart hata vermez, önceki içeriğini korur', …); // update(state, 'YOK')
```

`components.test.ts`: afiş ve dönüş düğmesini denetleyen iki test karta taşınır, kalanlar aynen geçer.

- [ ] **Step 2: Koş** — `npx vitest run tests/ui/countryCard.test.ts`; beklenen: eksik modül.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Uçtan uca denetle** — `tests/ui/countryCard.test.ts` içinde seçili ülkeyi ilhak eden durumla: `ownerOf` ile bulunan sahibin kartı gösterilir. Hızlı takım PASS.
- [ ] **Step 5: Commit** — `Ana ekran: çubuklu ülke kartı`

---

### Task 6: Eylem kartlarının kuralları

**Files:**
- Create: `src/game/actionCards.ts`, `src/sim/tech/choice.ts`
- Modify: `src/game/advisor.ts`, `src/sim/ai.ts`, `src/main.ts` (danışman kartında `trade` eylemi Ticaret penceresini açar)
- Test: `tests/game/actionCards.test.ts`, `tests/game/advisor.test.ts`, `tests/sim/tech/choice.test.ts`

**Interfaces — Produces:**
- `choice.ts`: `rankResearch(state: GameState, id: string): TechId[]` (başlatılabilenler, `ai.ts`'deki puan sırasıyla; `researchAction` ilkini seçer)
- `advisor.ts`: `AdviceAction` eklenir: `{ kind: 'trade'; tab: 'supply' | 'straits' }`; yeni öneri `supply-<mal>` (stok bitti ya da 15 günden az: `critical`, değilse `warning`). Ticaret önerisi, dost ülkeler GSYİH sırasıyla denenerek `evaluateProposal` kabul eden ilkine verilir (en çok 5 deneme)
- `actionCards.ts`:
  - `type StateCommand = { kind: 'envoy'; id: string } | { kind: 'acceptOffers'; ids: string[] } | { kind: 'research'; tech: TechId } | { kind: 'propose'; id: string } | { kind: 'liftSanction'; id: string }`
  - `type CardCommand = StateCommand | { kind: 'open'; action: AdviceAction } | { kind: 'peaceTable'; id: string }`
  - `interface ActionCard { id: string; severity: AdviceSeverity; icon: IconId; title: string; flags: string[]; chips: Chip[]; note: string; hint: string; main: { label: string; command: CardCommand; blocked: string | null }; look: AdviceAction | null }`
  - `cardsFor(state: GameState, snoozed: ReadonlyMap<string, number>, max?: number): ActionCard[]` (varsayılan 3)
  - `runCardCommand(state: GameState, c: StateCommand): { state: GameState; ok: boolean; message: string }`
  - `safeOffers(state: GameState): string[]`; `SNOOZE_DAYS = 30`; `TREATY_CHIPS: Record<TreatyType, Chip[]>`

| Öneri | Başlık | Ana düğme | Not |
|---|---|---|---|
| war-losing | Savaş kaybediliyor | Barış masası (en güçlü düşman) | rozet: güç oranı `1,8×` |
| stability | İstikrar çöküyor | Ekonomiyi aç | not: `lastChanges` içindeki en büyük olumsuz neden |
| debt | Borç ağır / Hazine boş | Bütçeyi aç | rozet: `%95` |
| supply | `<Mal> kesik` | nedene göre | rozet: `12 gün` / `Bitti`; not: `SupplierRow.note` |
| threat | Tehlikeli komşu | Elçi gönder | rozetler: güç oranı, ilişki, bedel |
| election | Seçim yaklaşıyor | Ekonomiyi aç | rozet: `41/50`; not: `62 gün` |
| proposals | `4 teklif bekliyor` | aşağıda | en çok 5 bayrak, 2 rozet |
| research | Laboratuvar boş | Araştır | not: kısa ad; rozetler: en çok 2 etki, `100 gün` |
| trade | Ticaret fırsatı | Teklif et | rozetler: para ▲, ilişki ▲, bedel |
| victory | Zafer yakın | Hedefleri aç | not: yolun adı; rozet: `%80` |

- `hint` önerinin bugünkü cümlesidir (`Advice.text`); kartın `title`'ında durur.
- `look` önerinin bugünkü `action`'ıdır; ana düğme zaten aynı yeri açıyorsa `null`.
- `safeOffers`: `guarantee` ya da `trade | nonAggression | energyPact | investment | researchPact` ve `analyzeDiplomaticAction(state, oyuncu, gönderen, tür).riskLevel === 'low'`. Hepsi güvenliyse `Hepsini kabul et` (tekse `Kabul et`), bir kısmıysa `3 tanesini kabul et`, hiçbiri değilse `İncele`.
- `acceptOffers` sırayla işler ve her adımda teklifin hâlâ `safeOffers` içinde olduğunu yeniden denetler; olmayan teklif listede kalır, `message` kaçının kaldığını söyler.
- Kesintinin nedeni, en büyük payı kesik satıcıdan `cutCause` ile: `sanction` ve yaptırım oyuncunun → `Yaptırımı kaldır`; `war` → `Barış masası`; `strait`/`blockade` → `Geçitleri aç`; değilse `Ticareti aç`.
- `blocked`: `6 sermaye eksik`, `Elçi yuvası dolu`, `Elçi görevde`; yoksa `null`.
- Araştırma süresi `Math.ceil(cost / (dailyResearchPoints × chipSpeed))`, teknoloji paneliyle aynı.
- Teknoloji rozetleri `TechEffects`'ten: büyüme → para, birlik gücü → ordu (en yükseği), istikrar → istikrar, Ar-Ge hızı ve yuva → teknoloji, vergi ve faiz → para, geri kalanı → ordu; yüzde olarak.
- Susturulan kart `until > state.day` iken görünmez; `critical` kart susturulamaz.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
it('en önemli üç kart; susturulan kart until gününe kadar görünmez, kritik kart susturulmaz', …);
it('dört Ar-Ge teklifi tek tıkla kabul edilir', …); // 'Hepsini kabul et'; sonra incomingProposals [], 4 researchPact
it('ittifak ve blok daveti toplu kabule girmez; karışık listede sayı yazar', …); // [trade, researchPact, alliance] → '2 tanesini kabul et', ittifak kalır
it('yalnız ittifak varsa düğme İncele olur ve hiçbir şeyi kabul etmez', …);
it('ilk kabul ötekini riskli ya da geçersiz yaparsa o teklif bekler ve ileti bunu söyler', …);
it('araştır, yapay zekânın sıralamasındaki ilk teknolojiyi başlatır', …);
it('sermaye yetmeyince Teklif et kapalı ve eksik yazar', …); // bedel 8, sermaye 2 → '6 sermaye eksik'; runCardCommand → ok false, state aynı nesne
it('üç elçi görevdeyken Elçi gönder kapalı', …); // blocked 'Elçi yuvası dolu'
it.each([['kendi yaptırımın', 'Yaptırımı kaldır'], ['savaş', 'Barış masası'], ['kapalı geçit', 'Geçitleri aç'], ['karşı tarafın yaptırımı', 'Ticareti aç']])('kesinti nedeni %s → %s', …);
it('her öneri türünün kartı vardır; düğme metni en çok üç kelimedir', …); // on tür tek tek kurulur
it('komut durumu yerinde değiştirmez ve rng ilerlemez', …);
// choice.test.ts
it('sıralama yapay zekânın bugünkü seçimiyle aynıdır (savaş, borç, kıyı, barış)', …);
// advisor.test.ts
it('kesik mal: 15 günün altında kritik, üstünde uyarı; %5 altı kesinti öneri değildir', …);
it('en büyük dost ticareti reddedecekse sıradaki kabul edecek ülke önerilir', …);
```

- [ ] **Step 2: Koş** — `npx vitest run tests/game/actionCards.test.ts tests/game/advisor.test.ts tests/sim/tech/choice.test.ts`; beklenen: eksik modüller, `supply-` önerisi yok.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Koş** — hızlı takım PASS. Yapay zekâ davranışı aynı: `npx tsx scripts/trade-balance.ts 42` (10 yıl, yaklaşık 20 sn) görevden önce ve sonra koşulur; JSON satırı, özet alanı dahil birebir aynıdır.
- [ ] **Step 5: Commit** — `Ana ekran: eylem kartlarının kuralları`

---

### Task 7: Eylem kartları

**Files:**
- Create: `src/ui/actionCards.ts`
- Delete: `src/ui/advisorCard.ts`, `tests/ui/advisor.test.ts`
- Modify: `src/main.ts`, `src/ui/tradeModal.ts` (üçüncü parametre: açılış sekmesi `'supply' | 'dependents' | 'straits'`), `src/shell.css`, `src/style.css` (danışman stilleri)
- Test: `tests/ui/actionCards.test.ts`, `tests/ui/trade.test.ts` (`straits` ile açılınca Geçitler sekmesi seçili)

**Interfaces:**
- Consumes: Task 6'nın tümü, `createChip`, `createCountryFlag`
- Produces: `createActionCards(o: { onCommand(c: CardCommand): void; onLook(a: AdviceAction): void; onSnooze(id: string): void; now?: () => number }): { el: HTMLElement; update(cards: ActionCard[]): void }`; `SETTLE_MS = 400`

Kart: üstte önem renginde çizgi (kritik kırmızı, uyarı sarı, fırsat yeşil, bilgi mavi) ve simge; başlık; bayrak, not ve rozet satırı; ana düğme, "bak" (göz) ve sağ üstte "sonra" düğmesi (kritikte yok). Genişlik 272, ara 12, `bottom 66`, çekmece ile sağ kenar arasına ortalı. Kap 816 pikselden darsa iki, 540'tan darsa bir kart görünür (`@container`); pencere 1180 ve altındayken en çok iki.

Bir kart yeni eklendikten ya da yeri değiştikten sonra `SETTLE_MS` boyunca tıklamayı yok sayar. Aynı kimlikli kart yerinde kalıyorsa düğümü korunur, yalnız metni güncellenir.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
it('kartı çizer: başlık, bayraklar, rozetler, ana düğme ve bak; kritik kartta sonra yok', …);
it('ana düğme komutu, bak öneriyi, sonra kimliği bildirir', …);
it('kapalı komutun düğmesi disabled olur ve blocked metnini gösterir', …);
it('ikinci tıklama, yerine kayan karta işlemez', () => {
  let t = 1000; const got: string[] = [];
  const c = createActionCards({ now: () => t, onCommand: (x) => got.push(x.kind), onLook() {}, onSnooze() {} });
  c.update([offers, research]); t += 1000;
  main(c, 0).click(); c.update([research]); main(c, 0).click();
  expect(got).toEqual(['acceptOffers']);
  t += 400; main(c, 0).click();
  expect(got).toEqual(['acceptOffers', 'research']);
});
it('metin değişince düğüm ve odak korunur', …);
it('kart yoksa kap gizlidir', …);
```

- [ ] **Step 2: Koş** — `npx vitest run tests/ui/actionCards.test.ts`; beklenen: eksik modül.
- [ ] **Step 3: Uygula.** `main.ts`: durum komutları `runCardCommand` ile; başarıda `sound.treaty()` (araştırmada `sound.select()`), sonucu `toasts.push` ile yazar. `open` ve `peaceTable` bugünkü pencereleri açar; `openTrade(tab?)` sekme alır. Susturma `Map`'i oturumluktur.
- [ ] **Step 4: Koş** — hızlı takım PASS; tarayıcıda 1. yıl kaydında "Hepsini kabul et" → dört anlaşma, konsol hatası yok.
- [ ] **Step 5: Commit** — `Ana ekran: tek tıklık eylem kartları`

---

### Task 8: Haber şeridi ve harita sütunu

**Files:**
- Create: `src/ui/newsStrip.ts`
- Modify: `src/ui/logPanel.ts`, `src/ui/mapControls.ts`, `src/map/tradeLayer.ts` (işaret renkleri dışa açılır), `src/main.ts`, `src/shell.css`, `src/style.css`, `src/game/notifications.ts` (`:83` yersiz açıklama), `src/sim/trade/flow.ts` (`:169` fazla boş satır)
- Test: `tests/ui/newsStrip.test.ts`, `tests/ui/mapControls.test.ts` (yeni; `mobile.test.ts` içindeki harita testleri taşınır), `tests/ui/components.test.ts`

**Interfaces — Produces:**
- `newsStrip.ts`: `shortNews(text: string, max?: number): string` (varsayılan 36; kelime sınırında keser, `…` ekler); `createNewsStrip(o: { panel: HTMLElement; onToggle(open: boolean): void }): { el: HTMLElement; update(log: readonly LogEntry[]): void; close(): boolean; readonly open: boolean }`
- `logPanel.ts`: `classifyEntry` dışa açılır; `onToggleCollapse` ve "Daralt" kalkar
- `mapControls.ts`: `MAIN_MODES: readonly MapMode[] = ['political', 'alliances', 'military', 'trade']`; `onToggleFx` ve `initialFxEnabled` kalkar

Şerit en yeni üç kaydı gösterir: tür simgesi, bayrak, kısa metin, kısa tarih; tam metin `title`'dadır. Şerit bir düğmedir; basınca günlük üstünde, yüksekliği pencerenin %45'i olan bir kutuda açılır. Esc sırasında açıklama kutusundan sonra, çekmeceden öncedir.

Sütun: dört ana mod, "+", altında +, −, Dünya, Ülkem simgeleri. "+" beş modu daha açar; ek mod seçiliyken "+" kapalı olsa da o mod sütunda görünür. Açıklama kutusu sütunun solundadır; Siyasi modda yalnız "+" açıkken görünür. Ticaret açıklamasına dört işaret adıyla eklenir: `Açık`, `Bazılarına kapalı`, `Kapalı`, `Donanmayla açık`. Ülke kartı gizliyken sütun sağ kenara yaslanır. Bildirim kartları sütunun solunda, cephe şeridinin altındadır.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
it.each(['İran sana deniz ablukası kurdu', 'Bulgaristan kıyılarını ablukaya aldın', 'Türk Boğazları geçidini herkese kapattın'])('%s → Savaş', (t) => expect(classifyEntry(t)).toBe('war'));
it('"Enerji kesintisi: Katar, Hürmüz kapalı" ekonomi haberi kalır', …);
it('kısa metin kelime ortasında kesilmez, 36 harfi aşmaz', …);
it('en yeni üç haber, yeni haberde eski düğümler korunur; basınca günlük açılır, close kapatır', …);
it('boş günlükte şerit "Haber yok" yazar ve açılabilir', …);
it('dört ana mod görünür, + beşini açar; ek mod seçiliyse kapalıyken de görünür', …);
it('Ticaret açıklaması yol türlerini ve dört geçit işaretini adıyla yazar', …);
```

- [ ] **Step 2: Koş** — `npx vitest run tests/ui/newsStrip.test.ts tests/ui/mapControls.test.ts`; beklenen: eksik modül, `war` yerine `events`.
- [ ] **Step 3: Uygula.**
- [ ] **Step 4: Koş** — hızlı takım PASS.
- [ ] **Step 5: Commit** — `Ana ekran: haber şeridi ve harita sütunu`

---

### Task 9: Telefon

**Files:**
- Modify: `src/ui/mobileShell.ts`, `src/ui/mobileNav.ts`, `src/main.ts`, `src/shell.css`, `src/style.css`
- Test: `tests/ui/mobile.test.ts`

**Interfaces — Produces:**
- `createMobileNav(o: { items: { id: string; label: string; icon: IconId }[]; onSelect(id: string): void }): { el; setActive(id: string | null): void; setBadges(b: Partial<Record<string, number>>): void }`
- `createMobileShell` seçeneklerine `onTrade(): void`; dönen nesneye `setBadges(b: Record<MenuId, number>): void`. Panel türleri aynı kalır (`country`, `economy`, `diplomacy`, `military`, `tech`, `log`); alt çubukta Ekonomi, Diplomasi, Ordu, Ar-Ge, Ticaret bulunur

Düzen: üstte altı halka (yalnız simge, 44 piksel), altında tarih, hız ve "⋯"; eylem kartları yatay kayan tek sıra, her kart ekran genişliğinde ve köşesinde `1/3` (masaüstünde gizli); alt çubuk. Task 4'ün menüsündeki "Harita modu" artık Task 8'in sütununu bütün modlarla açar, seçim kapatır. Ülkeye dokununca ülke kartı alt sayfada açılır. Alt sayfa açıkken eylem kartları gizlenir. Masaüstü menüsü, çekmece, haber şeridi ve yakınlaştırma düğmeleri telefonda gizlidir.

- [ ] **Step 1: Başarısız testleri yaz**

```ts
it('alt çubuk beş düğmedir; rozet gösterir; Ticaret pencereyi açar, sayfayı açmaz', …);
it('kartlarda sıra numarası vardır', …); // tests/ui/actionCards.test.ts: '1/2', '2/2'
it('masaüstüne dönünce açık panel çekmeceye, kart ve günlük yerine döner; boş yüzey kalmaz', …); // gerçek createDrawer ile; restore sonrası yalnız drawer.current görünür
```

Mevcut kabuk testleri (taşıma, geri dönüş, sürükleme) aynen geçer; alt çubuk testleri yeni beş düğmeye uyarlanır.

- [ ] **Step 2: Koş** — `npx vitest run tests/ui/mobile.test.ts`; beklenen: beş yerine altı düğme, `setBadges is not a function`.
- [ ] **Step 3: Uygula.** `onDetach` → `drawer.restore()`.
- [ ] **Step 4: Koş** — hızlı takım PASS; tarayıcıda 390×844: üç kart kayar, panel açılır, ülkeye dokunulur, menü çalışır.
- [ ] **Step 5: Commit** — `Ana ekran: telefon düzeni`

---

### Task 10: Temizlik, ölçüm, inceleme

**Files:**
- Modify: `src/style.css` (kullanılmayan HUD, yan sütun, sekme çubuğu, harita düğmesi, danışman ve eski ızgara kuralları), `README.md` (kısayollar ve ekran anlatımı varsa)
- Test: `tests/ui/budget.test.ts`

- [ ] **Step 1: Kelime bütçesi testi** — jsdom'da 1. yıla benzer durumla üst çubuk, menü, ülke kartı, üç eylem kartı ve şerit birlikte kurulur; görünen metin **en çok 80 kelime ve 40 sayı**. Kelime `/\p{L}{2,}/gu`, sayı `/\d[\d.,]*/g`. Sınır 80'den 10'a indirilip testin düştüğü görülür, sonra geri alınır.
- [ ] **Step 2: Kullanılmayan stilleri kaldır** — `src/**/*.ts` ve `index.html`'de geçmeyen eski sınıf kuralları; harita üstünde `backdrop-filter` kalmadığı `grep` ile doğrulanır (pencere arkası örtüler kalabilir).
- [ ] **Step 3: Genişlik taraması** — tarayıcıda 360, 390, 768, 1024, 1180, 1440, 1920 genişlik; çekmece kapalı/açık, ülke seçili/değil, ayrıntı açık, savaş varken. Beklenen: üst çubuk, menü, çekmece, ülke kartı, harita sütunu, kartlar, şerit ve cephe şeridi dikdörtgenleri ikişer ikişer kesişmez; yatay taşma 0; konsol hatası 0. Masaüstü arayüz ölçeği %150 (1280×720 etkin) da taranır.
- [ ] **Step 4: Ana ekran sayımı** — 1. yıl kaydı, 1440×900: kelime ≤ 80, sayı ≤ 40, denetim ≤ 36.
- [ ] **Step 5: Akıcılık** — kasma ölçümündeki düzenek ve kayıtlarla: 4x hızda ≥ 50 kare/sn; duraklatılmış ve efekt kapalıyken ana iş parçacığı ≤ %3.
- [ ] **Step 6: Uçtan uca akış** — masaüstü ve telefonda: yeni oyun, 60 gün, teklif kabulü, araştırma, elçi, ticaret teklifi, vergi değiştirme, geçit kapatma, savaş ilanı, kayıt, sayfayı yenileme, yükleme; ayrıca çekmece ve günlük açıkken oyuncunun ilhakı (yenilgi ekranı hatasız açılır). 0 hata.
- [ ] **Step 7: Bütün denetimler** — hızlı takım; ağır testler tek tek; `npx tsc --noEmit -p .`; `npm run build`; masaüstü duman testi `KD_SMOKE {"ok":true…`; 2. ve 5. yıl kayıtları açılır.
- [ ] **Step 8: Commit** — `Ana ekran: temizlik ve ölçüm`; ardından dalın bütünü bir kez incelenir ve ekran görüntüleri kullanıcıya gösterilir.

---

## Tasarımdan sapmalar

- İtibar simgesi yıldızdır (taslakta el sıkışma); neden: tek kavram, tek simge.
- Başka ülke seçiliyken kartta geçici "Diplomasi" ve "Ordu" düğmeleri vardır; eylem karoları 2. aşamada gelince kalkar.
- Kesinti eşiği %5'tir; ondan küçük kesintiler yalnız Ticaret penceresinde görünür.
