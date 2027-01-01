# Paylaşım masası

Birlikte yenilen ülke artık savaşı açana kalmaz. Katkıya göre paylaşılır; hesap kesindir, herkese aynı görünür.

## Katkı
| Ölçü | Ağırlık |
|---|---|
| Rakibe verdirilen kayıp | %50 |
| İlerlenen toprak | %30 |
| Cephedeki güç | %20 |

- Katkısı %10 altında kalan pay almaz; barışı imzalayan en az bu kadar alır.
- Toprağın yarısı sözü verilen ortak en az yarıyı alır. Hazineyi baştan alan ortağın payı yarım sayılır.
- Savaş sürerken Barış sekmesindeki "Ortakların katkısı" bölümünde yazar.

## Seçenekler (uydu şartının yerine geçer, aynı zorlukta açılır)
| Seçenek | Sonuç |
|---|---|
| Ortak yönet | Haraç, asker, garnizon gideri ve bölge nüfuzu paylara bölünür. En büyük payın sahibi yönetir. |
| Bölgelere ayır | Toprağın en çok %60 kadarı paylara göre dağıtılır, kalanı bağımsız kalır. Ülkenin toplam kaybı %80 sınırını aşmaz. |
| Tek başına al | Yalnız ortaklığı kuran seçer. Ortakların payını haracın on günüyle satın alır. Gerçek oyuncuya sorulur; 24 saat yanıt yoksa payı onda kalır. |

- Hiçbir ortağa katkısından az pay verilemez.
- Puan: herkes kendi cephesinin zafer puanını alır; uydu puanı (210, güç oranıyla) paylara bölünür. Seçenek toplamı değiştirmez.
- Tek başına kazanan da zafer puanının üstüne uydu puanını tam alır. Önceden uydu yapmak toprak almaktan az puan veriyordu.
- Tehdit algısı da paylara bölünür.

## Ortak yönetim sürerken
- Yöneten, ortakların payını sonradan da satın alabilir (Sezon, Topraklar).
- Garnizon giderini ödeyemeyen ortağın payı günde 2 azalır.
- Yönetenle ya da uyduyla savaşan, başka ülkeye bağlanan ortağın payı biter.
- Uydu bağımsız kalınca ortaklık biter; bağımsızlık bedeli paylara bölünür.
- Haritada ülke, ortakların renkleriyle şerit şerittir.

Yapay zekâ kazanınca her zaman ortak yönetimi seçer.

Kod: `src/sim/military/spoils.ts`, `src/sim/military/joint.ts`. Sınama: `araclar/cevrim/paylasim_dene.mjs`.
