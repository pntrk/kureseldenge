# Küresel Denge — Plan 10: Steam masaüstü kabuğu (Electron, Faz 1)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Oyunu çevrimdışı çalışan, diske kayıt yapan, ayar menüsü ve Steam başarımları olan, Steam'e yüklenebilir bir Windows Electron uygulamasına çevirmek.

**Architecture:** Oyun kodu bir platform köprüsü (`src/platform/desktop.ts`) üzerinden çalışır: Electron'da `window.desktop` (senkron IPC), tarayıcıda `localStorage`. Electron tarafı (`electron/`) CommonJS; saf yardımcıları (dosya deposu, protokol yolu çözümü, Steam sarmalayıcı) vitest ile test edilir. Oyun `app://` protokolünden `dist/` sunulur.

**Tech Stack:** Electron, electron-builder, steamworks.js, @fontsource paketleri; mevcut Vite + TypeScript + Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-masaustu-electron-design.md`

## Global Constraints

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; oyun koduna Node açılmaz.
- Çalışma anında `app:` dışı ağ isteği yok.
- Web sürümü (köprü yok) `localStorage` ile çalışmaya devam eder; mevcut testler bozulmaz.
- `src/sim/**` değişmez. Arayüz metinleri Türkçe.
- Kodda ve commitlerde model kimliği gibi araç bilgisi yok (proje kuralı); commit sonuna proje trailer'ı.
- Her yeni kural için önce başarısız olan test.

## Review Focus

1. **Bozuk ya da elle düzenlenmiş kayıt/ayar dosyası:** oyun varsayılanlarla açılır, bozuk yuva boş görünür, çökme yok. → Task 1, 2, 5 testleri.
2. **Steam çalışmıyor ya da yerel modül yüklenemiyor:** oyun açılır, başarımlar sessizce atlanır. → Task 6 testi.
3. **Yol geçişi:** `app://` adresinde ya da dosya adında `..`, mutlak yol, ters eğik çizgi reddedilir. → Task 5 testleri.
4. **Yazma hatası:** disk yazılamazsa `saveGame` `null` döner; geçici dosya + yeniden adlandırma eski kaydı korur. → Task 1, 5 testleri.
5. **Web sürümü:** köprüsüz yol (`localStorage`) eski testlerle birlikte geçer; web derlemesi çalışır. → Task 1 testi, son doğrulama.

---

### Task 1: Platform köprüsü ve depolama arka ucu

**Files:** Create `src/platform/desktop.ts`; Modify `src/game/storage.ts`, `src/game/audio.ts`; Test `tests/platform/desktop.test.ts`

**Interfaces — Produces:**
```ts
export interface DesktopBridge {
  files: { read(name: string): string | null; write(name: string, data: string): boolean; remove(name: string): void; list(): string[] };
  window: { setFullscreen(on: boolean): void; isFullscreen(): boolean; setZoom(factor: number): void };
  steam: { available(): boolean; unlock(id: string): void };
  quit(): void;
}
export function getDesktop(): DesktopBridge | null;               // (window as any).desktop ?? null
export interface KeyValueStore { get(key: string): string | null; set(key: string, value: string): boolean; remove(key: string): void }
export function fileNameForKey(key: string): string;               // 'kuresel-denge:save:slot-1' → 'kuresel-denge_save_slot-1.json'
export function createStore(desktop?: DesktopBridge | null): KeyValueStore; // köprü varsa dosyalar, yoksa localStorage
export function getStore(): KeyValueStore;                          // tembel varsayılan
export function configureStore(store: KeyValueStore | null): void;  // testler için
```
`storage.ts` ve `audio.ts`'teki tüm `localStorage` erişimi `getStore()` üzerinden.
- [ ] **Step 1: Testler** — `fileNameForKey` dönüşümü ve yalnızca `[a-z0-9_-]` üretir; sahte köprüyle `saveGame` dosyaya yazar, `loadSave` okur, `deleteSave` siler; köprüsüz (jsdom) `localStorage` yolu çalışır; `files.write` false dönerse `saveGame` null döner; bozuk JSON içeren yuva `loadSave` → null.
- [ ] **Step 2–4: FAIL → uygula → PASS** (`npx vitest run && npx tsc --noEmit`)
- [ ] **Step 5: Commit** — `Platform köprüsü ve depolama arka ucu`

### Task 2: Ayarlar modeli

**Files:** Create `src/game/settings.ts`; Modify `src/game/audio.ts`; Test `tests/game/settings.test.ts`

**Interfaces — Produces:**
```ts
export interface Settings { fullscreen: boolean; uiScale: number; volume: number; muted: boolean }
export const DEFAULT_SETTINGS: Settings; // { fullscreen: false, uiScale: 1, volume: 0.8, muted: false }
export const UI_SCALES: readonly number[]; // [0.75, 0.9, 1, 1.1, 1.25, 1.5]
export function loadSettings(store?: KeyValueStore): Settings;   // bozuk/eksik → varsayılanlar; uiScale en yakın UI_SCALES değerine, volume 0–1'e kırpılır
export function saveSettings(settings: Settings, store?: KeyValueStore): void;
export function applySettings(settings: Settings, desktop?: DesktopBridge | null): void; // sound.setVolume/setMuted, köprü varsa setFullscreen + setZoom
// audio.ts: sound.setVolume(v: number), sound.setMuted(b: boolean), get volume(): number; eski susturma anahtarı ilk yüklemede ayarlara taşınır
```
- [ ] **Step 1: Testler** — varsayılanlar; `"{bozuk"` → varsayılanlar; `uiScale: 3` → 1,5, `volume: -1` → 0; gidiş-dönüş; `applySettings` sahte köprüde `setZoom(1.25)` ve `setFullscreen(true)` çağırır, köprüsüz hata vermez; `sound.setVolume(0.3)` sonrası `sound.volume === 0.3`.
- [ ] **Step 2–4: FAIL → uygula → PASS**
- [ ] **Step 5: Commit** — `Ayarlar modeli`

### Task 3: Ayarlar penceresi ve kısayollar

**Files:** Create `src/ui/settingsModal.ts`; Modify `src/ui/hud.ts`, `src/ui/startScreen.ts`, `src/main.ts`, `src/style.css`; Test `tests/ui/settings.test.ts`

**Interfaces — Produces:**
```ts
export function createSettingsModal(settings: Settings, opts: { desktop: boolean; onChange(next: Settings): void; onClose(): void; onQuit(): void }): HTMLElement;
```
Denetimler: "Tam ekran" (onay kutusu; masaüstü değilse devre dışı + "Yalnızca masaüstü sürümünde"), "Arayüz ölçeği" (açılır liste, %75–%150; masaüstü değilse devre dışı), "Ses seviyesi" (0–100 kaydırıcı), "Sessiz", "Kapat", masaüstündeyse "Oyundan çık". HUD'da "Ayarlar" düğmesi, başlangıç ekranında "Ayarlar"; Esc başka pencere açık değilken ayarları açar/kapatır; F11 tam ekranı değiştirir (masaüstü). Değişiklik anında kaydedilir ve uygulanır.
- [ ] **Step 1: Testler** — ses kaydırıcısı 40 → `onChange` `volume: 0.4`; masaüstü değilken tam ekran ve ölçek devre dışı, "Oyundan çık" yok; masaüstündeyken ölçek 125 seçimi `uiScale: 1.25`; "Kapat" `onClose` çağırır.
- [ ] **Step 2–4: FAIL → uygula → PASS** (`npm run build && npm test`)
- [ ] **Step 5: Commit** — `Ayarlar penceresi`

### Task 4: Çevrimdışı yazı tipleri ve göreli yollar

**Files:** Create `src/fonts.ts`; Modify `index.html`, `src/main.ts`, `vite.config.ts`, `package.json`; Test `tests/build/offline.test.ts`

`@fontsource/ibm-plex-mono` (400, 500, 600), `@fontsource/manrope` (600, 700), `@fontsource/newsreader` (600, 700), `@fontsource/plus-jakarta-sans` (400–700) kurulur ve `src/fonts.ts`'te içe aktarılır; `index.html`'den Google bağlantıları (`preconnect` dahil) silinir. `vite.config.ts`: `base: './'`.
- [ ] **Step 1: Test** — `index.html` içinde `http://` ya da `https://` geçen `<link>`/`<script>` yok; `src/fonts.ts` dört aileyi içe aktarır; `vite.config.ts` `base: './'` içerir.
- [ ] **Step 2–4: FAIL → uygula → PASS**; `npm run build` sonrası `dist/` içinde `fonts.googleapis` geçmez.
- [ ] **Step 5: Commit** — `Çevrimdışı yazı tipleri`

### Task 5: Electron kabuğu

**Files:** Create `electron/main.cjs`, `electron/preload.cjs`, `electron/files.cjs`, `electron/protocol.cjs`, `electron/smoke.cjs`; Modify `package.json`; Test `tests/electron/files.test.ts`, `tests/electron/protocol.test.ts`

**Interfaces — Produces:**
```js
// files.cjs
createFileStore(dir) → { read(name): string|null, write(name, data): boolean, remove(name): void, list(): string[] }
// geçersiz ad (VALID = /^[a-z0-9_-]+\.json$/) → read null / write false / remove yok sayılır; write: dir/.name.tmp → rename
// protocol.cjs
resolveAppPath(rootDir, requestUrl) → string | null   // app://game/assets/x.js → rootDir/assets/x.js; '/' → index.html; kök dışı → null
mimeType(filePath) → string
```
`main.cjs`: `app://` ayrıcalıklı şema, `dist/`'i sunar, CSP başlığı (`default-src 'self' app:; img-src 'self' app: data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' app: data:`); pencere 1440×900 (en az 1280×720), boyut/konum/tam ekran `window-state.json`; dış gezinme ve yeni pencere engellenir; senkron IPC kanalları `files:*`, `window:*`, `steam:*`, `app:quit`; kullanıcı veri klasörü `app.getPath('userData')/saves`. `preload.cjs`: `contextBridge.exposeInMainWorld('desktop', …)`. `smoke.cjs`: `KD_SMOKE=1` iken sayfa yüklenince köprüyü, `smoke_test.json` yaz-oku-sil gidiş-dönüşünü, `.start-screen` varlığını ve `app:` dışı istek sayısını kontrol eder; JSON rapor yazar, `app.exit(0|1)`. Betikler: `desktop` (`vite build && electron .`), `desktop:smoke` (`vite build && node electron/run-smoke.cjs`), `package.json` `main: electron/main.cjs`.
- [ ] **Step 1: Testler** — dosya deposu gidiş-dönüş; `../x.json`, `a/b.json`, `X.json`, `a.txt` reddedilir; `list` yalnızca `.json` ve geçici dosyaları göstermez; yazma sırasında hedef yol bir klasörse `write` false döner ve eski içerik korunur. Protokol: `app://game/` → index.html; `app://game/assets/a.js` → doğru yol; `app://game/../../etc` ve kodlanmış `%2e%2e` → null; mime türleri (js, css, html, json, woff2, jpg, svg).
- [ ] **Step 2–4: FAIL → uygula → PASS**; `npm run desktop:smoke` → çıkış 0, rapor `{ bridge: true, roundtrip: true, startScreen: true, externalRequests: 0 }`.
- [ ] **Step 5: Commit** — `Electron kabuğu`

### Task 6: Steam ve başarımlar

**Files:** Create `electron/steam.cjs`, `src/game/achievements.ts`, `steam_appid.txt` (içerik `480`), `docs/steam.md`; Modify `electron/main.cjs`, `src/main.ts`; Test `tests/electron/steam.test.ts`, `tests/game/achievements.test.ts`

**Interfaces — Produces:**
```js
// steam.cjs
createSteam({ load = () => require('steamworks.js'), appId }) → { available: boolean, unlock(id): void, enableOverlay(): void }
// yükleme ya da init hata atarsa available:false, unlock/enableOverlay hiçbir şey yapmaz; unlock içindeki hata yutulur
```
```ts
// achievements.ts
export const ACHIEVEMENTS: readonly { id: string; name: string; description: string }[];
// FIRST_TREATY, FIRST_ANNEX, DEFENSE_INDUSTRY, DECADE, TOP_TEN_ECONOMY, PEACEMAKER
export function newAchievements(prev: GameState, next: GameState, unlocked: ReadonlySet<string>): string[];
```
Koşullar (oyuncu `next`'te hayattaysa): ilk anlaşma = oyuncunun en az bir anlaşması var; ilk ilhak = `annexed` değerlerinden biri oyuncu (bağımlı topraklar hariç: `prev`'de olmayan yeni kayıt); yerli savunma sanayii = `customModels`'ta `origins` oyuncuyu içeren model; on yıl = `day ≥ 3650`; ilk 10 ekonomi = GSYİH sıralaması ≤ 10; barışçı = `prev`'de oyuncunun savaşı var, `next`'te o savaş yok ve karşı taraf hâlâ var. Açılan başarımlar `achievements` anahtarıyla depoda tutulur. `main.ts` her ilerlemede yeni başarımları `desktop.steam.unlock` ile bildirir. `docs/steam.md`: uygulama kimliği, `steam_appid.txt` (yayında gönderilmez), başarım API adları tablosu, Auto-Cloud (kök `WinAppDataRoaming`, alt klasör `Küresel Denge/saves`, desen `*.json`), depo yükleme adımları.
- [ ] **Step 1: Testler** — yükleme hata atınca `available:false` ve `unlock` sessiz; sahte modülde `unlock('X')` → `achievement.activate('X')`; her başarım koşulu için olumlu ve olumsuz durum; zaten açılmış başarım tekrar dönmez; bağımlı toprak (oyun başı `annexed`) ilk ilhak sayılmaz.
- [ ] **Step 2–4: FAIL → uygula → PASS**
- [ ] **Step 5: Commit** — `Steam başarımları`

### Task 7: Paketleme ve son doğrulama

**Files:** Modify `package.json` (electron-builder `build` bölümü), `.gitignore` (`release`)

electron-builder: `appId com.pntrk.kureseldenge`, `productName "Küresel Denge"`, `executableName KureselDenge`, `files: [dist/**, electron/**, package.json]`, `asarUnpack: ["node_modules/steamworks.js/**"]`, Windows hedefleri `dir` ve `nsis`, çıktı `release/`. Betik `desktop:dist` (`vite build && electron-builder --win dir nsis`).
- [ ] **Step 1:** `npm run desktop:dist` → `release/win-unpacked/KureselDenge.exe` ve kurulum dosyası oluşur.
- [ ] **Step 2:** Paketlenmiş uygulamada duman testi (`KD_SMOKE=1` ile exe) → çıkış 0, rapor geçerli.
- [ ] **Step 3:** `npm test`, `npx tsc --noEmit`, `npm run build` (web) geçer.
- [ ] **Step 4: Commit** — `Windows paketleme`
