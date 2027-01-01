# Yıpranma

Kural `src/sim/military/wear.ts` içindedir, sayılar `WEAR` tablosundadır. Bütün ülkeler için aynıdır, şans yoktur.

- **Yorgunluk:** Cephedeki ordu saat saat yorulur, en çok gücünün %40'ını kullanamaz. Denk güçlü rakip ve zorlu emir daha çabuk yorar. Cephe dışındaki ordu dinlenir; en yorgunu dört günden kısa sürede toparlar.
- **Oyuncunun orduları** ayrı ayrı yorulur, yedeğin yorgunluğu `idle` alanındadır. Dağıtmak, bölmek, birleştirmek yorgunluğu silmez. Yapay zekâ ülkelerinde cephe ve yedek payına göre tek sayıdır (`wear`).
- **Emir:** Günün emrini kazanan beşte dört az, kaybeden o kadar çok yorulur; denk savaşı emir becerisi çözer.
- **Bütçe:** Savaşta savunma bütçesi orduyu büyütmez (`drillAfter`, `fighting`). Yorulmayı yavaşlatır ve kaybın bir bölümünü yaralı olarak döndürür (`sustain`).
- **Bombardıman:** Hava üstünlüğü her saat, cepheye düşen füze her isabette asker ve araç götürür. Döküm savaşın `toll` alanındadır.
- **Deneyim:** Bir seviyelik cephe deneyimi on günde kazanılır (önceden beş).

Ekranda: Ordu › Ordular kartında `132 → 96, bugün −4`, savaş ekranında Kayıp dökümü, görevlerde nöbet değişimi önerisi.

Sınama: `node araclar/denge/yipranma_dene.mjs araclar/denge/motor/motor.mjs TUR GRC 1`
