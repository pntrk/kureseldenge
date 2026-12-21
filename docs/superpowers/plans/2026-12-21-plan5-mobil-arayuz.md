# Mobil Arayüz Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Oyun telefonda dikey ekranda rahat oynansın: tam ekran harita, ince üst şerit, alt sekme çubuğu ve aşağıdan açılan panel; masaüstü düzeni aynen kalsın.

**Architecture:** Mevcut paneller (ülke kartı, ekonomi, diplomasi, askeri, teknoloji, günlük) değişmez. Telefon genişliğinde (`max-width: 760px`) bir "mobil kabuk" bu panel elemanlarını alt sayfanın (bottom sheet) içine taşır; masaüstüne dönünce eski yerlerine geri koyar. Yerleşim büyük ölçüde CSS medya sorgusuyla, davranış (sayfa durumu, sekme, sürükleme) küçük TypeScript bileşenleriyle yapılır.

**Tech Stack:** TypeScript, Vite, saf DOM (`h()` yardımcısı, `src/ui/dom.ts`), Vitest + jsdom, Playwright (görsel doğrulama).

**Spec:** `docs/superpowers/specs/2026-12-21-mobil-arayuz-design.md`

## Global Constraints

- Telefon düzeni kırılımı: `(max-width: 760px)`; tek kaynak `MOBILE_QUERY` sabiti (Task 1).
- Masaüstü (≥ 761 px) düzeni ve davranışı değişmez; mevcut 244 test geçmeye devam eder.
- Hiçbir ekranda yatay taşma yok: iPhone 13'te (390 px) `document.documentElement.scrollWidth === 390`.
- Dokunma hedefleri en az 40 px yükseklik (alt sekme düğmeleri, sayfa tutamacı, HUD düğmeleri).
- Alt sekmeler ve sırası: Ülke · Ekonomi · Diplomasi · Askeri · Ar-Ge · Günlük.
- Alt sayfa durumları: `closed` / `half` (ekranın ~%50'si, harita görünür) / `full`.
- Tüm arayüz metinleri Türkçe.
- iOS güvenli alanları: `index.html` viewport'una `viewport-fit=cover`; alt çubukta `env(safe-area-inset-bottom)`; yükseklikler `100dvh`.

## Review Focus

1. **Oyun sırasında ekran döndürme / pencere genişletme kırılımı geçince** paneller kaybolmamalı, iki yerde görünmemeli; masaüstüne dönünce sağ panel ve sekmeler eski hâline gelmeli. → Task 3 testi `detach paneli eski yerine ve sırasına koyar`.
2. **Haritada ülkeye dokunma:** sayfa kapalıysa "Ülke" sekmesiyle `half` açılır; Diplomasi/Askeri açıkken dokunulursa o sekmede kalınır (bu paneller seçili ülkeye göre çalışır) — benim kararım. → Task 3 testi `ülke seçimi: kapalıysa Ülke açılır, açık sekme korunur`.
3. **Karar penceresi ve oyun sonu ekranı** alt sayfanın ve alt çubuğun üstünde kalmalı ve tıklanabilmeli (z-index). → Task 5 görsel doğrulama adımı.
4. **Haritayı sürüklerken** alt sayfa ya da alt çubuk olayı yutmamalı; sayfanın içindeki kaydırma haritayı oynatmamalı. → Task 2 testi `sayfa içindeki pointer olayları dışarı taşmaz`.
5. **Oyun hızlı akarken** alt sayfadaki düğmeler her tikte yeniden kurulmamalı (paneller zaten imza ile korunuyor; taşıma işlemi `render()` başına yapılmamalı). → Task 3 testi `show aynı sekmeye tekrar çağrılınca DOM'a dokunmaz`.

---

### Task 1: Yerleşim algılama

**Files:**
- Create: `src/ui/layout.ts`
- Test: `tests/ui/layout.test.ts`

**Interfaces:**
- Produces: `MOBILE_QUERY = '(max-width: 760px)'`; `isMobileLayout(win?: Window): boolean`; `watchLayout(cb: (mobile: boolean) => void, win?: Window): () => void` (dinlemeyi bırakan fonksiyon döner; `matchMedia` yoksa `false` kabul eder ve hiç çağırmaz).

- [ ] **Step 1: Failing test** — `matchMedia` sahte nesnesiyle: `isMobileLayout` sahte `matches`'ı döndürür; `watchLayout` `change` olayında `cb(true)` çağırır, dönen fonksiyon çağrılınca `removeEventListener` çağrılır; `matchMedia` olmayan pencerede `isMobileLayout()` → `false`.
- [ ] **Step 2:** `npx vitest run tests/ui/layout.test.ts` → FAIL (modül yok).
- [ ] **Step 3:** `src/ui/layout.ts`'i yaz.
- [ ] **Step 4:** Test → PASS.
- [ ] **Step 5:** Commit `Mobil yerleşim algılama`.

### Task 2: Alt sayfa ve alt sekme çubuğu bileşenleri

**Files:**
- Create: `src/ui/bottomSheet.ts`, `src/ui/mobileNav.ts`
- Modify: `src/style.css` (yeni `.sheet*`, `.mnav*` kuralları; yalnızca `@media (max-width: 760px)` içinde görünür, masaüstünde `display: none`)
- Test: `tests/ui/mobile.test.ts`

**Interfaces:**
- Produces:
  - `type SheetDetent = 'closed' | 'half' | 'full'`
  - `createBottomSheet(opts: { onDetent?(d: SheetDetent): void }): { el: HTMLElement; body: HTMLElement; setDetent(d: SheetDetent): void; readonly detent: SheetDetent }` — `el` sınıfı `sheet sheet-<detent>`; üstte `.sheet-handle` (40 px+ yükseklik, `aria-label="Paneli büyüt/küçült"`); `body` kaydırılabilir içerik alanı.
  - Sürükleme: tutamaçta `pointerdown` → `pointerup` arasında dikey fark `dy`; `dy < -60` bir kademe yukarı (`half→full`), `dy > 60` bir kademe aşağı (`full→half`, `half→closed`); küçük hareket = dokunma: `half↔full` arasında geçer.
  - `createMobileNav(opts: { items: { id: string; label: string }[]; onSelect(id: string): void }): { el: HTMLElement; setActive(id: string | null): void }` — her öğe `button.mnav-btn`, aktif olanda `active` sınıfı ve `aria-pressed="true"`.

- [ ] **Step 1: Failing tests** (`tests/ui/mobile.test.ts`, `// @vitest-environment jsdom`):
  - `alt sayfa durumları`: `setDetent('half')` → `el.className` `sheet-half` içerir, `onDetent('half')` çağrılır; aynı duruma tekrar `setDetent` → `onDetent` yeniden çağrılmaz.
  - `tutamaç sürükleme`: `half`'ta `pointerdown{clientY:500}` + `pointerup{clientY:400}` → `full`; `full`'da `pointerdown{400}`+`pointerup{500}` → `half`; `half`'ta `+100` → `closed`; `half`'ta `±5` (dokunma) → `full`. (jsdom'da `PointerEvent` yoksa `new MouseEvent('pointerdown', { clientY, bubbles: true })` kullan.)
  - `sayfa içindeki pointer olayları dışarı taşmaz`: `body` içinde `pointerdown` ve `wheel` olayları sayfanın üst elemanına ulaşmaz (`stopPropagation`).
  - `alt çubuk`: 6 öğe sırasıyla `Ülke, Ekonomi, Diplomasi, Askeri, Ar-Ge, Günlük`; tıklama `onSelect('economy')`; `setActive('economy')` yalnızca o düğmeye `active` verir; `setActive(null)` hepsini temizler.
- [ ] **Step 2:** `npx vitest run tests/ui/mobile.test.ts` → FAIL.
- [ ] **Step 3:** İki bileşeni yaz; CSS: `.sheet` `position: fixed; left:0; right:0; bottom: calc(var(--mnav-h) + env(safe-area-inset-bottom))`, `half` yüksekliği `50dvh`, `full` `calc(100dvh - var(--hud-h) - var(--mnav-h))`, `closed` `transform: translateY(100%)` ve `pointer-events: none`; `transition: height/transform 180ms` (`prefers-reduced-motion`'da yok). `.mnav` `position: fixed; bottom: 0`, 6 eşit sütun, yükseklik `--mnav-h: 56px`.
- [ ] **Step 4:** Test → PASS; `npx vitest run` → tümü PASS.
- [ ] **Step 5:** Commit `Alt sayfa ve alt sekme çubuğu`.

### Task 3: Mobil kabuk (panelleri taşıma ve sekme mantığı)

**Files:**
- Create: `src/ui/mobileShell.ts`
- Test: `tests/ui/mobile.test.ts` (ekle)

**Interfaces:**
- Consumes: Task 2 `createBottomSheet`, `createMobileNav`.
- Produces:
  - `type MobileTab = 'country' | 'economy' | 'diplomacy' | 'military' | 'tech' | 'log'`
  - `createMobileShell(opts: { panels: Record<MobileTab, HTMLElement>; onDetach?(): void }): { el: HTMLElement; attach(): void; detach(): void; show(tab: MobileTab): void; close(): void; onCountrySelected(): void; readonly current: MobileTab | null; readonly attached: boolean }`
  - `el` = alt sayfa + alt çubuk kapsayıcısı (`div.mobile-shell`).
  - `attach()`: her panelin şu anki `parentNode` ve `nextSibling`'ini kaydeder (taşımadan önce), kabuğu "bağlı" işaretler; paneller ancak `show` edilince sayfaya taşınır.
  - `show(tab)`: o panel sayfa `body`'sine taşınır, `hidden = false`; başka panel sayfadaysa kaydedilen yerine geri konur. Sayfa `closed` ise `half`'a geçer. Aynı sekme zaten gösteriliyorsa ve sayfa açıksa: sayfayı kapatır (alt çubukta tekrar dokunma = kapat).
  - `close()`: sayfa `closed`, aktif sekme `null`, panel yerinde kalır (bir sonraki `show`'a kadar).
  - `onCountrySelected()`: sayfa kapalıysa `show('country')`; açıksa hiçbir şey yapmaz.
  - `detach()`: tüm panelleri kaydedilen ebeveyn ve sıraya geri koyar, sayfayı kapatır, `onDetach?.()` çağırır (main burada `tabs.select(tabs.current)` ile masaüstü sekme görünürlüğünü geri yükler).
  - Sayfa sürüklenip `closed` olunca aktif sekme `null` olur ve çubuk güncellenir.

- [ ] **Step 1: Failing tests:**
  - `detach paneli eski yerine ve sırasına koyar`: `side` içinde `[country, tabsEl]`, `tabsEl` içinde `[economy, diplomacy, military, tech]`, `logHost` içinde `[log]`; `attach(); show('economy'); show('log'); detach();` → her ebeveynin `children` sırası başlangıçla aynı; hiçbir panel sayfanın `body`'sinde değil.
  - `show aynı sekmeye tekrar çağrılınca`: `show('economy')` iki kez → ikincisinde sayfa `closed`, `current === null`; araya `show('military')` girerse `economy` eski yerine dönmüş ve `military` sayfada.
  - `ülke seçimi: kapalıysa Ülke açılır, açık sekme korunur`: kapalıyken `onCountrySelected()` → `current === 'country'`, `half`; `show('diplomacy')` sonra `onCountrySelected()` → `current === 'diplomacy'`.
  - `attach edilmeden show etkisizdir`: `attached === false` iken `show` hiçbir DOM'u değiştirmez.
  - `gizli panel gösterilince görünür olur`: `economy.hidden = true; show('economy')` → `hidden === false`.
- [ ] **Step 2:** Test → FAIL.
- [ ] **Step 3:** `src/ui/mobileShell.ts`'i yaz.
- [ ] **Step 4:** Test → PASS; tümü PASS.
- [ ] **Step 5:** Commit `Mobil kabuk: panelleri alt sayfaya taşıma`.

### Task 4: Oyun ekranına bağlama, HUD ve harita kontrolleri

**Files:**
- Modify: `src/main.ts` (kabuğu kur, `watchLayout` ile `attach/detach`, harita `onSelect`'te `shell.onCountrySelected()`, `dispose`'da dinlemeyi bırak), `src/ui/hud.ts` (telefonda "⋯ Menü" düğmesi), `src/style.css` (`@media (max-width: 760px)` oyun düzeni), `index.html` (`viewport-fit=cover`)
- Test: `tests/ui/components.test.ts` (HUD menüsü)

**Interfaces:**
- Consumes: Task 1 `watchLayout`, `isMobileLayout`; Task 3 `createMobileShell` (panels: `country: countryPanel.el, economy: economy.el, diplomacy: diplomacy.el, military: military.el, tech: techPanel.el, log: log.el`).
- Produces: HUD'da `button.hud-more` (`aria-expanded`), tıklanınca `.hud-zone-right` üzerinde `open` sınıfını açıp kapatır. Masaüstünde CSS ile gizli.

- [ ] **Step 1: Failing test** `HUD menü düğmesi sağ bölgeyi açıp kapatır`: `.hud-more` tıklanınca `.hud-zone-right.open` var ve `aria-expanded="true"`; tekrar tıklanınca kalkar; menüdeki bir eyleme (ör. "Sıralama") tıklanınca menü kapanır ve `onRankings` çağrılır.
- [ ] **Step 2:** Test → FAIL.
- [ ] **Step 3:** HUD düğmesini ekle. `main.ts`'te kabuğu kur ve `app`'e ekle; başlangıçta `isMobileLayout()` ise `attach()`; `watchLayout` değişiminde `attach()`/`detach()`. Telefon CSS'i:
  - `.game`: `grid-template-rows: var(--hud-h) 1fr; grid-template-areas: 'hud' 'map'; height: 100dvh`; `.side` ve `.log` kapsayıcıları `display: none`.
  - HUD tek satır, `--hud-h: 48px`: tarih (kısa), hız düğmeleri, hazine ve istikrar göstergeleri; GSYİH, borç, güç ve oyuncu adı gizli; `.hud-zone-right` `display:none`, `.open` iken HUD'un altında açılan dikey menü (arama kutusu dahil, tam genişlik).
  - Harita kontrolleri (yakınlaştır/dünya/ülkem/efekt) sağ üstte dikey sütun; harita modu çubuğu ve gösterge alt çubuğun hemen üstünde, yatay kaydırılabilir tek satır; sayfa `half` iken gizlenir (`.game.sheet-open` sınıfı, kabuğun `onDetent`'i ile main ayarlar).
  - Savaş şeridi HUD'un altında, tam genişlik.
- [ ] **Step 4:** Test → PASS; `npx vitest run` tümü PASS; `npm run build` temiz.
- [ ] **Step 5: Görsel doğrulama** — `npx vite preview` + Playwright (`devices['iPhone 13']`): başlangıçta bir ülke seçip oyuna gir; ekran görüntüleri: (a) sayfa kapalı, (b) Ekonomi `half`, (c) Askeri `full`, (d) haritada ülkeye dokununca Ülke kartı. Her birinde `scrollWidth === 390`. 1440×900'de oyun ekranı görüntüsü önceki sürümle aynı düzende.
- [ ] **Step 6:** Commit `Oyun ekranı telefon düzeni`.

### Task 5: Tam ekran pencereler ve başlangıç ekranı

**Files:**
- Modify: `src/ui/startScreen.ts` (seçimde `start-shell` üzerine `briefing-open` sınıfı; özet içinde "Kapat" düğmesi), `src/style.css`
- Test: `tests/ui/components.test.ts` (ekle)

**Interfaces:**
- Consumes: yok (CSS ve başlangıç ekranı içi).
- Produces: başlangıç ekranında `button.briefing-close`; liste öğesine tıklama ya da arama sonucu odak değişimi `briefing-open` ekler; kapat düğmesi kaldırır. Masaüstünde sınıf görünümü değiştirmez.

- [ ] **Step 1: Failing test** `başlangıç ekranı: seçim özeti açar, kapat düğmesi kapatır`: açılışta `.start-shell` `briefing-open` içermez; bir `li`'ye tıklama → içerir; `.briefing-close` tıklaması → içermez; `.start-cta` her durumda DOM'da.
- [ ] **Step 2:** Test → FAIL.
- [ ] **Step 3:** Sınıfı ve düğmeyi ekle. Telefon CSS'i:
  - Başlangıç: üst başlık tek satır (sayaç metni gizli); liste tam yükseklik; `.start-briefing` alttan sabit sayfa (`max-height: 70dvh`, iç kaydırma), yalnızca `briefing-open` iken görünür; `.start-cta` özetin altında yapışkan (`position: sticky; bottom: 0`), önizleme haritası 140 px.
  - Pencereler: `.overlay` `padding: 0`; `.dialog` `max-width: none; height: 100dvh; max-height: 100dvh; border-radius: 0; padding: 14px 14px calc(14px + env(safe-area-inset-bottom))`; `.hq-tabs`, `.seg-group` `overflow-x: auto; flex-wrap: nowrap`; ızgaralar tek sütun (mevcut 900 px kuralları zaten tek sütuna indiriyor, eksik kalanları ekle).
  - Katman sırası: `.overlay` (karar penceresi, oyun sonu, pencereler) `z-index` alt sayfa ve alt çubuktan büyük.
- [ ] **Step 4:** Test → PASS; tümü PASS; build temiz.
- [ ] **Step 5: Görsel doğrulama** — iPhone 13: başlangıç listesi, seçim özeti açık; oyunda Ordu Karargâhı, Ar-Ge, Harekât Odası (bir savaş ilan ettirerek), Sıralama, Kayıt pencereleri ve bir karar penceresi; her birinde `scrollWidth === 390` ve kapat düğmesi görünür. 1440×900 başlangıç ve oyun ekranları değişmemiş.
- [ ] **Step 6:** Commit `Telefonda tam ekran pencereler ve başlangıç ekranı`.
