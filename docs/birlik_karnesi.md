# Birlik karnesi

Araç modeline dokununca açılan pencere. Hesap `src/motor/karne.ts`, çizim `src/harita/karneUi.js`, üç boyutlu modeller `src/harita/aracModel.js`. Yalnız okur; çevrimiçi sürümü değiştirmez.

- **Nereden açılır:** Ordu sayfasındaki araç resimleri ve "Özelliklerini gör", haritada seçili orduya yeniden dokunmak, hızlı emirler menüsü, ordu çubuğundaki "Özellikler".
- **Puan:** `100 · v / (v + 2)`. `v`, savaş hesabındaki etki tablosu (`arsenal.ts`) × teknoloji, doktrin, seviye, nesil ve bakım × **kişi başına güç** (`powerPerUnit / manpowerPerUnit`). Böylece aynı sayıda personel kıyaslanır. 50 olağandır, 100'e ulaşılmaz.
- **Dayanıklılık:** bütün sınıfların bu sınıfa etkisinin ortalamasının tersi, yine kişi başına. **Bedeline göre güç:** piyadenin birim güç bedeline oran (yarı değer 1,1).
- **Mavi** hiç teknoloji olmasaydı alınacak puan, **yeşil** teknolojinin payı. Tek tek teknolojiler çıkarılıp eklenerek hesaplanır; seviye atlatanların payı birbirine bağlı olduğundan toplamları yeşile eşit olmayabilir.
- Pencere açıkken harita çizimi durur. Android geri tuşu `karne` ve `hizliMenu` kimliklerini de tanır.
- Sınama: `araclar/denge/karne_dene.mjs` (önce `GIRIS=src/motor/karne.ts CIKTI=araclar/denge/karne`, `araclar/cevrim/motor.config.mjs`).
- **Modeller:** dokuz araç kodla kurulur (en çok 59 bin üçgen, 9 çizim). Kamuflaj, toz ve panel çizgileri gölgelendiricide üretilir, resim dosyası yoktur. Pervane, rotor ve radar `userData.donen` ile döner. Tank, uçak, İHA ve gemide birlik seviyesi yeni donanım olarak görünür.
- Panel resimleri aynı modellerden çıkar: `vite build -c araclar/gorsel/vite.config.mjs`, ardından `AD=tank,... node araclar/gorsel/cek.mjs`. Haritadaki küçük modeller `modeller.js` içindedir, hız için sade bırakılmıştır.
