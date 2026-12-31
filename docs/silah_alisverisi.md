# Silah ve teknoloji alışverişi

- **Kayıt:** `s.armsTrades` (son 240 alışveriş). Yazan yerler: `recordTrade` (`src/sim/diplomacy/arms.ts`), teknoloji paylaşımı (`taktik.ts`) ve kabul edilen savunma paketi isteği (`motor.ts`). Yalnız gösterim içindir; hiçbir kural okumaz, bu yüzden oyun sürümü değişmedi.
- **Görünüm:** `src/motor/silahTicaret.ts` (okur, değiştirmez), ekran `src/harita/silahUi.js`.
- **Nerede:** Diplomasi → Silah sekmesi; ülke sayfası → Diplomasi → Silah ve teknoloji; Ekonomi → Bütçe'deki bağlantı.
- **Dil kuralı:** "ihraç / ithal" yerine "sattın / aldın", bedel için "verirsin / alırsın". Gelen mavi ve kutuya giren ok, giden yeşil ve kutudan çıkan ok. Yön hiçbir yerde yalnız renkle anlatılmaz.
- **Sınama:** `node araclar/cevrim/silah_dene.mjs [tohum]` (önce denge motoru derlemesi).
