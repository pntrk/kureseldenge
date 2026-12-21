# Steam yayın rehberi

Bu belge, Küresel Denge'yi Steamworks'e bağlamak için sitede yapılması gerekenleri ve koddaki karşılıklarını özetler.

## 1. Uygulama kimliği

- Steamworks ortak hesabında uygulamayı oluştur (uygulama başına kayıt ücreti). Sana bir **App ID** verilir.
- Kod kimliği şu sırayla seçer (`electron/steam.cjs` → `resolveAppId`): Steam'in verdiği `SteamAppId` ortam değişkeni → `steam_appid.txt` → `DEFAULT_APP_ID` (şimdilik `480`, Valve'ın test uygulaması Spacewar).
- Oyun Steam üzerinden başlatıldığında kimliği Steam verir; yayında başka bir şey gerekmez.
- `steam_appid.txt` yalnızca geliştirmede (`npm run desktop`) okunur ve pakete girmez. **Yayın deposuna da koyma.**
- Kendi App ID'ni aldığında `electron/steam.cjs` içindeki `DEFAULT_APP_ID` değerini ve `steam_appid.txt` içeriğini onunla değiştir. Aksi halde Steam açıkken oyunu doğrudan exe'den başlatan birinin profilinde "Spacewar" görünür.

## 2. Başarımlar

Steamworks → Uygulama Yönetimi → Stats & Achievements bölümünde aşağıdaki **API adlarıyla** başarımları tanımla (ad ve açıklamalar Steam'de görünür; simgeleri sen yüklersin):

| API adı | Ad | Açıklama |
|---|---|---|
| `FIRST_TREATY` | İlk Anlaşma | İlk uluslararası anlaşmanı imzala. |
| `FIRST_ANNEX` | İlk İlhak | Bir ülkeyi ilhak et. |
| `DEFENSE_INDUSTRY` | Yerli Savunma Sanayii | Kendi yerli silah modelini geliştir. |
| `DECADE` | On Yıl | Ülkeni on yıl ayakta tut. |
| `TOP_TEN_ECONOMY` | İlk 10 Ekonomi | Dünyanın en büyük 10 ekonomisi arasına gir. |
| `PEACEMAKER` | Barışçı | Bir savaşı barışla sonlandır. |
| `ECONOMIC_VICTORY` | Ekonomik Yükseliş | Oyunu ekonomik yükseliş yoluyla kazan. |
| `HEGEMONY_VICTORY` | Hegemonya | Oyunu hegemonya yoluyla kazan. |
| `PEACE_VICTORY` | Barış Mimarı | Oyunu barış mimarı yoluyla kazan. |

Kaynak: `src/game/achievements.ts` (`ACHIEVEMENTS`). Yeni başarım eklenirse bu tablo ve Steamworks birlikte güncellenir.

## 3. Steam Bulut (Auto-Cloud)

Kod tarafında ek bir şey gerekmez; kayıtlar diskte JSON dosyalarıdır. Steamworks → Steam Cloud bölümünde:

- Bayt ve dosya kotası: örneğin 50 MB / 100 dosya.
- **Auto-Cloud yapılandırması → Kök yolları (Root Paths)** bölümüne yeni bir yol ekle. "Kök geçersiz kılmaları" (Root Overrides) bölümünü kullanma; o yalnızca işletim sistemleri arası eşleme içindir.
  - Kök: `WinAppDataRoaming`
  - Alt klasör: `KureselDenge/saves`
  - Desen: `kuresel-denge_save_*.json`
  - İşletim sistemi: Windows
- Desen yalnızca oyun kayıtlarını eşitler. Aynı klasördeki ayarlar (tam ekran, arayüz ölçeği gibi ekrana özgü değerler) ve başarım önbelleği her bilgisayarda yerel kalır. Başarımların kendisini Steam saklar; oyun açılışta yerelde kazanılmış olanları Steam'e yeniden bildirir.
- Kayıt klasörü kodda sabittir: `%APPDATA%\KureselDenge\saves` (`electron/main.cjs`). Dosya adları `kuresel-denge_save_autosave.json`, `kuresel-denge_save_slot-1.json` … biçimindedir; `tests/platform/desktop.test.ts` bu adları sabitler.

## 4. Derleme ve depo

```
npm run desktop:dist
```

- Çıktı: `release/win-unpacked/` (Steam deposu için) ve `release/` altında kurulum dosyası (doğrudan deneme için).
- Steamworks → SteamPipe → Depots: Windows deposunu oluştur; `release/win-unpacked/` klasörünün **içeriğini** yükle (SteamCMD ya da Steamworks SDK ContentBuilder ile).
- Başlatma seçeneği: yürütülebilir `KureselDenge.exe`, işletim sistemi Windows.
- Yüklemeden önce paketlenmiş sürümde duman testi:
  ```
  node electron/run-smoke.cjs release/win-unpacked/KureselDenge.exe
  ```

## 5. Yayından önce

- **Yapay zekâ içerik beyanı:** AI Studio ile üretilen görseller (`src/assets/images/`) için Steam'in içerik anketinde beyan zorunlu.
- **Gerçek silah model adları:** ticari marka açısından bir hukukçuya danış.
- **Kod imzalama:** Windows SmartScreen uyarısını azaltmak için bir kod imzalama sertifikası önerilir (Steam için zorunlu değil).
- Steam'in arayüzü (overlay) yalnızca oyun Steam üzerinden başlatıldığında görünür.
- Gerçek App ID ile bir başarımı Steam istemcisi açıkken bir kez dene (profilde açıldığını gör); test ortamında Steam olmadığı için bu adım otomatik doğrulanmadı.
