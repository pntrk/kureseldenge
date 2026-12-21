# Küresel Denge — Dünya Olayları (tasarım)

*Tarih: 2026-12-21. Durum: kullanıcı onayladı (karışık yapı).*

## Amaç ve neden

Uzun oyunlar durgunlaşıyor: gerçek veride savaşlar 4. yıldan sonra duruyor, çünkü düşman komşular ilk yıllarda çözülüyor ve sürtüşme kaynağı sabit. Dünya olayları her oyunu farklılaştırır ve dünyayı canlı tutar.

## Hedefler

- 8–10 olay türü: doğal afet, ekonomik kriz, ekonomik patlama, hükümet krizi/darbe, sınır olayı, kaynak keşfi, mülteci dalgası, salgın, teknoloji atılımı.
- **Karışık yapı:** olayların çoğu kendiliğinden olur; oyuncuyu doğrudan etkileyen olayların bir kısmı **karar** sorar (2–3 seçenek, her biri etkileriyle) ve oyunu duraklatır. Oyuncuya karar sorusu ayda en fazla bir.
- Sıklık: dünyada ayda birkaç olay; oyuncuya yılda birkaç olay.
- Etkiler süreli (birkaç ay) ve **açıklanabilir**: ekonomi/istikrar nedenlerinde "Olay: Deprem" gibi görünür; günlüğe yazılır; olay yaşanan ülke haritada kısa süre işaretlenir.
- **Tekrarlanabilirlik:** oyun başında tohum; aynı tohum + aynı oyuncu kararları → aynı olaylar.
- **Başarı ölçütü:** gerçek veride 10 yılın her yılında yeni savaş ve anlaşmalar oluşur (sınır olayları sürtüşme yaratır).

## Hedef dışı

Olay zincirleri/senaryolar, olay düzenleyici, sesli/görsel animasyon, yapay zekânın karar penceresi (yapay zekâ seçenekleri kurala göre seçer, pencere yok).

## Anti-hedefler

- Rastgeleliğin oyuncuyu açıklamasız cezalandırması (her etkinin nedeni görünür olmalı).
- Karar pencerelerinin oyunu sürekli bölmesi.
- Testlerin rastgelelik yüzünden kırılgan olması (tohum ve enjekte edilebilir rastgele kaynak).
- Yapay zekânın oyuncu adına karar vermesi (oyuncunun kararları yalnızca oyuncudan).

## Kısıtlar

Plan 1–3'ün Global Constraints'i geçerli: `src/sim` DOM'suz; nedenlerin toplamı = delta; Türkçe metin; ilişkiler ±100; NaN yok; düğmeler yalnızca yapı değişince yeniden kurulur; 211 ülkede bir yıl < 3 sn.

## Yaklaşımlar

| Yaklaşım | Artı | Eksi |
|---|---|---|
| **Veri tanımlı olay kataloğu + tohumlu RNG** (seçilen) | Yeni olay eklemek kolay; test edilebilir; etkiler tek yerden uygulanır | Katalog tasarımı biraz iş |
| Her olay için ayrı elle yazılmış kod | Esnek | Tekrar, test zor |
| Tamamen rastgele, tohumsuz | Basit | Tekrarlanamaz, test kırılgan |

## Uygulayıcıya bırakılanlar

Olay olasılıkları ve etki büyüklükleri, karar seçeneklerinin metni ve etkileri, yapay zekânın seçenek seçme kuralı, haritada işaret stili.
