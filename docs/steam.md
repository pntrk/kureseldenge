# Steam yayın rehberi

Bu belge, Küresel Denge'yi Steamworks'e bağlamak için sitede yapılması gerekenleri ve koddaki karşılıklarını özetler.

## 1. Uygulama kimliği

- Steamworks ortak hesabında uygulamayı oluştur (uygulama başına kayıt ücreti). Sana bir **App ID** verilir.
- Geliştirmede `steam_appid.txt` dosyası Valve'ın test kimliğini (`480`, Spacewar) içerir.
- Kendi App ID'ni aldığında `steam_appid.txt` içeriğini onunla değiştir.
- Oyun Steam üzerinden başlatıldığında Steam `SteamAppId` ortam değişkenini verir; kod önce onu, sonra dosyayı, en son 480'i kullanır (`electron/steam.cjs` → `resolveAppId`).
- **Yayın deposuna `steam_appid.txt` koyma** (Steam'in kendi başlatma akışı kimliği sağlar).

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

Kaynak: `src/game/achievements.ts` (`ACHIEVEMENTS`). Yeni başarım eklenirse bu tablo ve Steamworks birlikte güncellenir.

## 3. Steam Bulut (Auto-Cloud)

Kod tarafında ek bir şey gerekmez; kayıtlar diskte JSON dosyalarıdır. Steamworks → Steam Cloud bölümünde:

- Bayt ve dosya kotası: örneğin 50 MB / 100 dosya.
- **Auto-Cloud kök geçersiz kılması:** Windows için
  - Kök: `WinAppDataRoaming`
  - Alt klasör: `KureselDenge/saves`
  - Desen: `*.json`
- Kayıt klasörü kodda sabittir: `%APPDATA%\KureselDenge\saves` (`electron/main.cjs`).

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
