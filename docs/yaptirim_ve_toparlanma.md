# Yaptırım ve ekonomik toparlanma

Kod: `src/sim/diplomacy/relief.ts`, `src/sim/output.ts`, `src/sim/economy.ts`, `src/sim/military/armyBudget.ts`. Denetim: `node araclar/denge/yaptirim_dene.mjs TUR 1`.

## Neden toparlanılamıyordu

1. Yaptırımın ömrü 730–2.190 adımdı. Bir adım bir saat, sezon 720 saat: yaptırım sezon içinde hiç bitmiyordu.
2. Karşılıklı yaptırım birbirini sürdürüyordu, yaptırımın kendisi de ilişkiyi düşürüp affı engelliyordu.
3. Üretim düşünce vergi düşüyor, kamu gideri aynı kalıyordu. Ordusu olmayan ülke savunma bütçesini yine ödüyordu.
4. Kendine yeten ülke yaptırımdan herkes kadar etkileniyordu.
5. Yapay zekâ ülkesi kasası boşken bile açık veriyordu.

## Kurallar (oyuncu ve yapay zekâ için aynı)

| Ülkenin hali | Yaptırımın süresi |
|---|---|
| Saldırı savaşı sürüyor | kalkmaz |
| Tehdit algısı 30 ve üstü | 6 gün |
| Kimseye saldırmıyor | 4 gün |
| Zor durumda | 2 gün, yapay zekâ yenisini koymaz |

- Zor durum: ordu başlangıcın yarısının altında, üretim %78'in altında, ödemelerin %25'i gecikmiş ya da toparlanma planı sürüyor.
- Köklü düşmanlıkta ilk üç süre iki katına kadar uzar. Kalkan yaptırım on gün geri gelmez. Oyuncunun koyduğu yaptırımı oyuncu kaldırır.
- Kaldırma isteği 8 diplomasi; yanıt basılmadan önce yazar, şans yoktur.
- Yaptırımın etkisi ikinci günden sonra azalır, yedinci günde %40'a iner.
- Kendine yeterlik yaptırımın bir bölümünü boşa çıkarır (en çok %70): yerli üretim payı ve sezonda kurulan tesis başına %7.
- Üretim 1 puan düşünce kamu gideri yarım puan düşer. Kullanılmayan savunma parası, kasa zayıfsa kasaya döner. Kasa dolmadan borç geri ödenmez.

## Yenilginin süreleri

Silahsızlanma 1.825 adımdan 168'e (7 gün), tazminat 1.095'ten 240'a (10 gün), ültimatom haracı 730'dan 168'e (7 gün) indi; eskileri sezondan uzundu.
Silahsızlanan ülke piyade üretir, yedekten ordu kurar ve kendini savunur; savaş açamaz, ağır silah üretemez.
Ordu puanı yedekteki birlikleri de sayar; Ordu ekranı kaçının kurulu, kaçının yedekte olduğunu yazar. Denetim: `node araclar/denge/silahsiz_dene.mjs TUR 1`.
