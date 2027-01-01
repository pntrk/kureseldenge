# Geçiş izni ve kara yolu

- Kara birliği kendi toprağından ve izinli ülkelerden geçer (`src/sim/military/route.ts`). İttifak, savunma birliği, askeri üs, uydu bağı ve aynı düşmana karşı savaş izni kendiliğinden verir. Ötekilerden **askeri geçiş hakkı** alınır; sayı sınırı yoktur.
- Kara yolu yoksa iki kıyı ülkesi denizden ulaşır ve cephe denizaşırı sayılır. Hedef kıyısızsa (Sırbistan) ordu izinli bir kıyı ülkesine (Karadağ) gemiyle çıkar, oradan karadan ilerler; savaş açmak için 5 savaş gemisi gerekir, cephe kara cephesidir. Hiçbir yol yoksa savaş açılamaz; ülke sayfası tek başına yolu açacak ülkeleri listeler.
- İzin biterse cephedeki birlik bir saat içinde yurda döner, oyuncuya haber verilir.
- Ülke sayfası yolu ve eksik izinleri yazar. Haritada birlik izinsiz topraktan geçmez, denizi gemiyle aşar.
- Barışta el değiştiren toprakta eski sahibinin birliği kalmaz; yerler her güncellemede yeni sınıra göre denetlenir.
- Sınama: `araclar/denge/gecis_dene.mjs`.
