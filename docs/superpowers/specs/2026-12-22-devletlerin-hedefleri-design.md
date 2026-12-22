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

- İttifak, istihbarat paylaşımı ya da orada bir elçin varsa niyet kendiliğinden bilinir. İstihbarat anlaşması böylece gerçek bir işe yarar. Ortak blok yetmez: NATO'da 32 üye var, hepsinin gizlisi bedavaya açılmasın.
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

## Uygulamada alınan kararlar

1. **Zaferin biçimi hedefe bağlı.** Önceden tam zafer her zaman ilhaktı: 10 yılda ortalama 15 ülke silinirdi, 16 dünyanın hepsinde Rusya, çoğunda Almanya, Çin ya da Hindistan da. Artık yalnız boyun eğdirmek isteyen ilhak eder; hedefi kendi GSYİH'sinin %40'ından büyükse yutamaz, uydusu yapar. Ötekiler tazminat alır; yenilen saldırgan ve tehdidi 40'ı aşan ülke silahsızlandırılır. Oyuncu da aynı kurala uyar: onu gözüne kestirmemiş bir ülkeye yenilmek artık oyunun sonu değildir.
2. **Savaşlar hedeften doğar.** Hedefi o komşu olmayan ülke eskisinden temkinlidir (öfke eşiği −8, gereken üstünlük ×1,2); hedefi olan daha atak (+12, ×0,88).
3. **Garanti ve savunma bloğu caydırır.** Yapay zekâ saldırmadan önce garantörleri ve savunma bloğundan savaşa girecek dört üyeyi hesaba katar; uzaktakinin gücü yarım sayılır. Önceden görmüyordu.
4. **Blok ortağına savaş açılmaz.** Aynı savunma ya da ekonomi bloğundaki ülkeler birbirini hedef almaz (önceden ABD Kanada'ya, Almanya Lüksemburg'a saldırabiliyordu). Türk Devletleri Teşkilatı ve Şanghay gibi gevşek ortaklıklar sayılmaz.
5. **Blok üyelikleri tamamlandı:** NATO 32, AB 27, ASEAN 11 üye.
6. **Çevrelemek** iki komşuyla biter (üç değil): büyük güçlerin çoğunun o kadar açık komşusu yok. Komşu soğuksa önce yanaşır, ısınınca garanti verir.
7. **Öne geçmek** ilk 40 ekonomide dünya sırasına, ötekilerde bölgeye bakar; hedef, GSYİH'sinin %75–96'sına ulaşılmış en yakın ülkedir.
8. **Destek** her türde hemen görülür: savaş üstünlüğü eşiği düşer, sayılan ortak bir artar, gücünün yarısı korumaya eklenir, GSYİH'ye %1 ya da öz yeterliliğe 3 puan katılır.
9. Uygun hedef bulamayan 60 gün sonra yeniden bakar.
10. Koruma isteğini kabul etmek, öteki gelen teklifler gibi bedelsizdir.
11. **Baskı ilişkinin olağan yerine dönüşünü yenmeli.** −1,5'lik tur baskısı dengede yalnız ~6 puan bozuyordu; hedeflerin çoğu öfke eşiğine hiç varamadan bekliyordu. Baskı −5 oldu.
12. **Ateşkes hedefi kapatır.** Ateşkes altındaki komşu hedef seçilmez; savaşı ateşkesle biten ülke hedefinden vazgeçer (önceden 4 yıla dek boşuna bekliyordu).
13. **Gücü yetmeyen silahlanır.** Boyun eğdirmek istediği komşuya üstünlüğü eşiğin altındaysa birlik sipariş eder.
14. **Nedenini söyleyen niyetini açar.** Ortak rakibi gerekçe gösteren ittifak teklifi o ülkenin niyetini bilinir kılar.
15. Haritada ekonomik hedeflerin (öne geçmek, kendine yetmek) oku yalnız seçili ülkeyi ya da oyuncuyu ilgilendirince çizilir; yoksa dünya okla dolar.
16. **Bağımsız inceleme sonrası:** oyuncunun ağır yenilgisi artık zafer gibi gösterilmez: şerit koşulları yazar, "Barışçı" başarımı açılmaz; silahsızlandırılan oyuncunun ordu grupları yeni mevcuda iner.
17. **İfşa** çevrelemeyi de durdurur: bir yıl yeni ülkelere yanaşamaz, garanti veremez. Etkisi bir yılda biter, sonra yeniden ifşa edilebilir ve danışman yeniden uyarır. Hedefiyle savaşan ya da desteklediğin ülke ifşa edilemez.
18. **Hedefteki ülke uydu olursa** çevreleme ve korunma hedefi düşer; "öne geçmek" ile "kendine yetmek" sürer, çünkü uydunun ekonomisi ve malları kendisinindir.
19. **"Dünya ne istiyor"** komşularını büyük ekonomilerin önüne alır.
20. **Tasarımdan sapmalar:** gizli niyet haritada taralı değil düz gridir (taralı desen zaten Denge haritasında işgali gösterir); "Öne geçmek" kum rengidir (altın oyuncunun rengi), "Kendine yetmek" yeşildir. Öne geçmek isteyen ayrıca ticaret aramaz, çevreleyen anlaşma önermez: garanti ve yatırım ölçümde yeterli çıktı.

## Ölçüm (16 tohum, 10 yıl, tabana göre)

| | Taban | Yeni |
|---|---|---|
| Savaş kaydı | 63,7 (en çok 88) | 59,0 (en çok 80) |
| Yaptırım | 174,7 | 154,6 |
| İlhak | ~15 | 8,5 (en çok 11) |
| Silinen büyük güç | her dünyada en az 1 | hiç |
| Dünya GSYİH (T$) | 171 | 218 |
| ms/yıl (dört süreç birlikte) | 2756 | 2524 (−%8) |

Dünya ekonomisi ±%5 ölçütünü aşıyor, ama büyüme hızı değişmedi: savaşmayan ülkelerin on yıllık büyümesi 1,68 kata karşı 1,69 kat. Fark, büyük ekonomilerin artık silinmemesinden gelir; ölçüt bu yüzden "barışta büyüme aynı kalır" olarak okunur.

Yeni savaş görülen yıl: on yılda ortalama 7,9, hiçbir dünyada 7'nin altında değil (12 tohum, Gerçekçi). Kendi hedefi için açılan savaş on yılda ~4'ten ~5'e çıktı.

Hedefler: biten hedeflerin %44'ü ulaşılarak bitiyor; altı türün hepsi her dünyada seçiliyor.
