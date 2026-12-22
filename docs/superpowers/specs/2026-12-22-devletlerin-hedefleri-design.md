# Devletlerin hedefleri: tasarım

Durum: kullanıcı konu seçimini ve uygulamayı bana bıraktı ("otonom geliştir, sana güveniyorum", 22 Aralık 2026). Kararlar burada gerekçesiyle durur; beğenilmeyen geri alınır.

## Neden

Yapay zekâ ülkeleri bugün yalnız tepki veriyor: ilişki kötüyse yaptırım, çok kötüyse savaş. Oyuncu "bu ülke ne istiyor?" sorusunun cevabını göremiyor, çünkü cevap yok. Stratejik derinlik rakibin amacını okuyup ona göre davranmaktan doğar.

**Amaç:** her ülkenin bir hedefi olsun, hedef davranışını değiştirsin, oyuncu onu görsün, gizliyse öğrensin ve kendi çıkarına kullanabilsin.

**Olmasın:** yeni bir tablo dolusu metin; dünyanın savaşa boğulması; oyuncunun engelleyemeyeceği gizli bir tuzak.

## Yaklaşımlar

| | Ne | Neden seçildi / seçilmedi |
|---|---|---|
| A | Yalnız gösterge: bugünkü davranıştan niyet çıkarıp yazmak | Ucuz ama davranış değişmez; oyuncu bir şey yapamaz |
| **B** | **Altı ölçülebilir hedef; seçim, davranış ve ilerleme aynı veriden** | **Seçildi.** Var olan sistemleri (savaş, ittifak, garanti, ticaret, yerli üretim) kullanır; ilerleme halkayla görünür |
| C | Çok adımlı plan yapan yapay zekâ (operasyon ağacı) | Güçlü ama her gün 190 ülke için pahalı ve denetlenmesi zor |

## Hedefler

| Hedef | Kim seçer | Bitti sayılır | Davranışı |
|---|---|---|---|
| **Boyun eğdirmek** (gizli) | Zayıf ve sevmediği kara komşusu olan, barışsever olmayan ülke | Hedef ilhak edildi ya da uydusu oldu | Gerilimi tırmandırır; o komşuya karşı savaş eşiği gevşer; onunla pakt yapmaz |
| **Çevrelemek** (gizli) | En büyük güçler, karşı eksendeki sevmediği büyük güce karşı | Rakibin üç komşusu onunla ittifaklı ya da garantisi altında | Rakibin komşularına garanti ve anlaşma önerir |
| **Korunmak** | Kendinden güçlü, düşman komşusu olan ülke | Kendi gücü ve koruyucularının toplamı tehdidi karşılıyor | Güçlü bir koruyucu arar; oyuncudan da ister |
| **Öne geçmek** | Ekonomide bir üstündekine yaklaşmış ülke | GSYİH'si onu geçti | Askerî harcamadan altyapıya kaydırır, ticaret arar |
| **Kendine yetmek** | Soğuk bir satıcıya bir malda çok bağlı ülke | O satıcıdan gelen ihtiyaç %20'ye indi | Yerli üretime daha erken başlar |
| **Dost çemberi** | Ötekilerden biri ağır basmayan ülke | Bölgesinde üç yeni anlaşma ortağı | Anlaşmalarda önce bölgesine bakar |

- Bir ülkenin aynı anda bir hedefi olur. Seçimde tutumu ağır basar: yayılmacı boyun eğdirmeye, tüccar öne geçmeye, barışsever dost çemberine yatkındır. Eşit durumda küçük bir çeşitlilik payı vardır; rastgelelik akışı kullanılmaz.
- Hedef beş yılda bitmezse ya da anlamını yitirirse bırakılır. Bitişten ya da bırakıştan sonra ülke 120 gün hedefsiz kalır.
- Hedefine ulaşan ülke +4 istikrar ve +4 destek alır. Geçilen ya da çevrelenen ülke bunu unutmaz (ilişki −8).
- Oyuncunun, uyduların ve tutumlar kapalıyken hiçbir ülkenin hedefi yoktur.

## Oyuncu ne yapar

Ülke kartında ilişkinin altında tek satır: simge, hedefin adı, hedefteki ülkenin bayrağı, ilerleme halkası. Gizliyse "?" ve "Niyeti gizli".

| Eylem | Bedel (sermaye) | Sonuç |
|---|---|---|
| **Niyetini öğren** | 10 | Gizli hedef açılır |
| **İfşa et** (gizli türden, bilinen hedef) | 14 | Ülkenin tehdidi +8; hedefiyle ilişkisi −10, komşularıyla −5; sana −12. Hedefteki ülke sana +10. Bir yıl boyunca o hedefe savaş açmak zorlaşır |
| **Destekle** | 16 | Ülke sana +12, hedefteki ülke −12. Hedef kolaylaşır; ulaşınca sana +15 |

- İttifak, istihbarat paylaşımı, ortak blok ya da orada bir elçin varsa niyet kendiliğinden bilinir. İstihbarat anlaşması böylece gerçek bir işe yarar.
- "Korunmak" isteyen ülke oyuncudan garanti isteyebilir: gelen teklif "Koruma isteği". Kabul, bugünkü garantiyle aynı yükümlülüktür.
- Danışman iki şeyi söyler: bilinen bir ülke seni hedef aldıysa (uyarı) ve düşman, güçlü bir komşun niyetini gizliyorsa (bilgi).

## Harita

Yeni mod **Niyetler** (tuş 0). Ülkeler hedefinin rengini alır, gizliler taralı gri kalır. Bilinen hedeflerden ok çıkar: kırmızı boyun eğdirmek, mor çevrelemek, mavi korunmak, altın öne geçmek, turuncu kendine yetmek. Kalabalığı önlemek için ok yalnız en büyük 20 ekonomi, komşuların, seninle ilgili olanlar ve seçili ülke için çizilir.

## Hedefler penceresi

Kendi yollarının altında "Dünya ne istiyor": seni ilgilendiren en çok altı ülke, bayrak, hedef ve halkayla. Basınca o ülkenin kartı açılır.

## Ölçütler

- 16 tohum, 10 yıl: savaş sayısı en çok %15 artar; dünya GSYİH farkı ±%5; ağır testteki savaş ve anlaşma sınırları tutar.
- Oyun yılı en çok %10 yavaşlar.
- Hedeflerin en az %15'i, en çok %60'ı ulaşılarak biter. Altı türün her biri dünyada görülür.
- Eski kayıt açılır; hedefler ilk ay içinde kurulur.
- Ülke kartının ilk görünümü 1440×900'de kaymaz; yeni karo ve satırlar dokunmatikte en az 44 piksel.
- Ekrandaki ilerleme, yapay zekânın kullandığı ölçünün kendisidir.

## Kapsam dışı

Oyuncuya hedef dayatmak (kendi zafer yolları var); ülkeler arası gizli anlaşma; hedefe göre özel olay metinleri.
