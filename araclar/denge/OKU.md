# Denge ölçümü

Yapay oyuncular bütün sezonu oynar; hangi oyun tarzının kaç puan aldığı ve kaçıncı bitirdiği tabloya dökülür.
Kuralları ya da sayıları değiştirdikten sonra çalıştırıp eski sonuçla karşılaştırın.

1. `npm install` (bir kez)
2. `npx vite build -c araclar/denge/motor.config.mjs`
3. `bash araclar/denge/kos.sh deneme 7 "acemi savasci2" "TUR UKR EGY DEU USA BRA SAU KAZ KOR IDN"`

Tarzlar: `pasif` (yalnız pencereleri yanıtlar), `acemi` (günün üç işini yapar), `seyrek` (günde bir girer), `savasci`,
`savasci2` (koalisyon kuralını bilir), `hesapci` (caydırır, emrini rakibe göre seçer, yalnız hesabı tutan savaşı açar), `tuccar`, `diplomat`, `mucit`, `enerjici`, `huzur` (istikrara oynar), `koruyucu`.

27 Aralık 2026 ölçümü, emirli savaşla (tohum 9; DEU EGY FRA IND TUR KEN KOR SWE THA USA): acemi 2285 puan, ortalama 3,1. sıra; savasci2 2253 puan, 9,0. sıra (Fransa 11 savaşa girip 57. oldu; ortalamayı o düşürüyor). İlk beş ülkede savasci2: tohum 3'te 2362 puan ve 2,0. sıra, tohum 4'te 2490 puan ve 1,8. sıra. Tek tohum yanıltır, en az üç tohumla karşılaştırın.

## Emir verme becerisi

Savaşta şans yoktur; sonucu güç, ikmal, arazi, ordunun yapısı ve emirler belirler. Becerinin payını ölçmek için:

`node araclar/denge/emir_olc.mjs araclar/denge/motor/motor.mjs akilli 1.3 TUR,DEU,FRA,EGY 5,6`

Aynı 24 savaşta zafer oranı (saldıranın gücü ortalama 1,0 ve 1,13 kat):

| Emirler | güç eşit | 1,13 kat |
|---|---|---|
| `inat`: hep aynı emir | %0 | %8 |
| `bos`: seçimi kurmay yapar | %0 | %21 |
| `akilli`: rakibin eğilimini okur | %25 | %58 |
| `casus`: rakibin emrini bilir | %67 | %100 |

## Savaşa dünyanın tepkisi

Bir ülke saldırıya uğrayınca kimin savaşa gireceği, boğaz kapatacağı, silah göndereceği, yaptırım uygulayacağı, ticareti keseceği ya da kınayacağı `src/sim/diplomacy/reactions.ts` içindeki tek hesaptan çıkar. Savaş penceresi, yapay zekâ ve savaş ilanı aynı hesabı kullanır.

`node araclar/denge/tepki_dene.mjs TUR 3 300`

Gösterilen liste uygulananla karşılaştırılır; `hata 0` yazmalıdır.

28 Aralık 2026 ölçümü (tohum 9, yukarıdaki on ülke): acemi 1968 puan ve 4,8. sıra; savasci2 2274 puan ve 1,9. sıra. Dünyada sezon başına 6–19 savaş çıkar (yedi sezonun ortalaması 12). Aynı güçteki yalnız ülkeye saldıran ilerler; iki üç müttefiki olana saldıran bütün cephelerde geriler, üretimi yarıya iner.

## Gündem kartları

Kartta yazan sonuç ve puan kesindir; şartlı seçenek o an çıkacak sonucu yazar.

`node araclar/denge/kart_dene.mjs "TUR KEN"`

`0 hata 0 şans` yazmalıdır. Sona bir `1` eklenirse bütün kartlar puanlarıyla dökülür.

28 Aralık 2026 ikinci ölçüm (savaş puanı, caydırma ve puanlı kartlardan sonra). Tohum 11 (TUR USA KEN SWE IDN BRA IRN JPN): acemi 2427 puan, hesapci 2502. Tohum 4 (TUR USA KEN SWE BRA): acemi 2355, savasci2 2806. Günde bir giren (`seyrek`), kart puanlarından önce tohum 11'de 2004. Hiçbir ülke haritadan silinmedi.

## Stratejik hamleler

Bir hamlenin sezon boyunca yinelenince ne getirdiğini ölçer; `yok` ve `bos` taban sezonlardır.

`node araclar/denge/hamle_olc.mjs ./motor/motor.mjs TUR,DEU 5,7 yok,bos,askerY,garanti`

28 Aralık 2026 ölçümü (tohum 5; TUR DEU KEN SWE SAU USA UKR IDN; tabana göre puan farkı ve standart hatası):

| Hamle | Fark |
|---|---|
| `askerY` savunma bütçesi hep yüksek | +153 ±99 |
| `kabinesiz` | +105 ±47 |
| `garanti` sürekli koruma (eskiden −193 ±47) | +85 ±86 |
| `sanayiT` ağır sanayi | +46 ±62 |
| `tonKalkinma`, `tonSavas`, `tonTuccar`, `tonKale` | +39, +9, +9, −1 (hata 28–91) |
| `enerjiT` | −13 ±18 |
| `silahSat` sürekli satış | −48 ±101 |
| `tekPay` sürekli paylaşım (eskiden +207 ±66) | −105 ±169 |
| `vergiDusuk` | −136 ±86 |

Acemi 16 sezonda 2174 puan (önceki kurallarla 2258, fark hata payı içinde). Dört sezonda hesapci 2488, savasci2 2610, seyrek 2046.
Bu araç bir sezonda açılan her savaşı sayar (kısa sürenler dahil): 18,9; önceki kurallarla 20,7.

## Kabine

`kabinesiz` beş bakanı, `kapMaliye`, `kapSanayi`, `kapSavunma`, `kapHarekat`, `kapDisisleri` birini kapatır. Aranan denge: kabineyi açık tutmak zarar ettirmez, ama günde bir giren oyuncuyu da birinci yapmaz.

28 Aralık 2026 (tohum 5, 7, 9; aynı sekiz ülke; 24 sezon):

| | Eski kabine | Yeni kabine |
|---|---|---|
| Açık tutmanın puanı | −102 ±51 | +93 ±62 |
| Acemi: puan, ortalama sıra | 2147, 6,0 | 2398, 4,1 |
| Seyrek (8 sezon): puan, ortalama sıra | 2133, 6,2 | 2245, 5,4 |
| savasci2: puan, ortalama sıra | 2767, 6,8 | 2827, 9,5 |

Denenip bırakılan: kasa doluyken üç siparişe kadar üretmek. Seyrek oyuncu dört sezonun dördünde birinci oldu.

## Kuşatma ve birlik seviyeleri

Kurallar `src/sim/siege.ts`, `src/sim/squeeze.ts` ve `src/sim/military/levels.ts` içindedir. Sınama:

`node araclar/denge/kusatma_dene.mjs`

`0 hata` yazmalıdır. `hamle_olc.mjs` içindeki `kusat` hamlesi tesis kurup bir ülkeyi köşeye sıkıştırmaya çalışan oyuncudur; çıktıda `tepe` ulaşılan gösterge, `son` kabul ettirilen şart, `bana` oyuncuya yapılan hamleler, `bt` oyuncunun göstergesinin en yüksek değeridir.

Aranan denge: kuşatma kazandırabilir ama her zaman kazandırmaz; rakipler de oyuncuya yapar; kuşatmadan doğan savaş dünyayı sürekli savaşa sokmaz.

28 Aralık 2026 (TUR DEU KEN USA tohum 5 ve 7; SWE SAU UKR IDN tohum 5; hesapci ve savasci2 dört sezon):

| | Önceki kurallar | Yeni kurallar |
|---|---|---|
| Acemi: puan, ortanca sıra | 2398, 2 | 2259, 5 |
| Seyrek: puan, ortanca sıra | 2341, 2,5 | 2040, 4,5 |
| hesapci: puan, ortanca sıra | 2859, 1 | 2661, 1,5 |
| savasci2: puan, ortanca sıra | 2827, 1 | 2689, 1 |
| `kusat` hamlesinin tabana farkı | yok | +96 ±118 |

Önceki kuralların sezon sayısı ve tohumları farklıdır (acemi 24, seyrek 16, hesapci 12, savasci2 24). `kusat` 12 sezonun 8'inde göstergeyi 100'e çıkardı. Kabinenin son düzeltmesinden önce aynı ölçüm +263 ±123 idi (16 sezon): kazancın büyüklüğü kesin değil, yönü artı.
Bilinen uçlar: seyrek KEN tohum 5'te 109., savasci2 TUR tohum 5'te 95. sırada bitirdi (kuşatma altında savaş).

## Mantık denetimi

`mantik.mjs` kurallı ama rastgele oynar ve her birkaç adımda dünyanın çelişkisini arar: haritada olmayan ülkeye bağ, savaşta süren anlaşma, müttefike yaptırım, uydusu olmayan efendi, mevcudu aşan ordu, yazan puanla alınan puan farkı, açık görünüp çalışmayan ya da kapalıyken çalışan düğme.

`node araclar/denge/mantik.mjs ./motor/motor.mjs "TUR" 1 720`

`bash araclar/denge/mantik_hepsi.sh 1 720` 40 ülkeyi 8 paralel işle koşar (`PAR=2` ile azaltılır); önüne `FETIH=1` yazılırsa ilhak, uydu ve toprak alımı sıklaşır (240 adım yeter).

Çıktının ilk satırında `TAMAMLANAN 40 / 40` ve `BOZUK 0` yazmalı, altında satır olmamalıdır. Tamamlanan sayısı eksikse boş liste temiz demek değildir.

`hesap.mjs` her kuralı küçük, elle kurulmuş bir durumda dener: yazan puan alınanla aynı mı, para yoktan çıkıyor mu, kayıttan sürdürmek oyunu değiştiriyor mu, sezon 720. adımda bitiyor mu. Son satırı `0 hata, N doğru` olmalıdır; `kurulamadı` yazan satır denemenin durumu kuramadığını söyler, o da hatadır. İkinci girdi deneme adlarını süzer.

`node araclar/denge/hesap.mjs araclar/denge/motor/motor.mjs "barış|görev"`

`onizleme_dene.mjs` ekrandaki tahmini (günlük net, araştırma süresi, vergi) gerçekleşenle karşılaştırır. `hiz.mjs` bir adımın ve ekranın süresini, sonunda durumun özetini yazar: yalnız hızlandıran değişiklikte özet aynı kalmalıdır.

`node araclar/denge/hiz.mjs araclar/denge/motor/motor.mjs TUR 1 240`

Bağların çelişkisini oyunda çözen kural `src/sim/diplomacy/consistency.ts` içindedir. Haritada bir noktanın sahibini `src/harita/sahne.js` içindeki `sahipAt` söyler; dokunma, emir ve yerleşim ona sorar.

## Karar ve yol ölçümü

Hangi kararın sonucu değiştirdiğini arar. Hepsi `hamle_olc.mjs` içindeki oyuncu tarzlarını kullanır; önce motor derlenir, sonra bir kez `cd araclar/denge && mkdir -p sonuc && bash tarz_ayir.sh` çalıştırılır.

- `iz_olc.mjs TUR,DEU 3,11 acemi,hesapci` her günün puanını, sırasını, kartını, savaşını yazar; `python iz_ozet.py sonuc/iz1.txt` özetler: boş gün, orta oyundaki çukur, geriden gelme oranı, emir payları, üstünlüğün el değiştirmesi.
- `catal_olc.mjs TUR 5 karar|yol` aynı andan dallanır: kart seçeneklerinin 5 gün sonraki, büyük yönlerin sezon sonundaki farkı.
- `muttefik_olc.mjs TUR,DEU 3` aynı hedefe yalnız ve ortak harekâtla saldırının cepheye etkisi.
- `kural_dene.mjs TUR,SAU 60` (ya da `hepsi`) ekranda yazan söz gerçekleşiyor mu: nüfuz, zirve, tahkimat, cephe hedefi, eski kayıt. Sonunda `HATA 0` yazmalı.
- `dal_olc.mjs TUR,DEU 3,5 > sonuc/d.txt`, sonra `python dal_ozet.py sonuc/d.txt`: aynı kayıttan üç dal; hiç saldırma, yalnız saldır, ortakla saldır. Bir çift yaklaşık 70 sn.
- `iki_olc.mjs TUR 3` iki teklif penceresinde üç seçeneği aynı andan sürdürür; puan, genel ve güç farkını yazar.
- `UFUK=432 node emir_olc.mjs <motor> akilli 1.6 TUR,DEU 1` iyi ve rastgele emir verenin savaş süresi.
- `hedef_olc.mjs TUR,IND 3` cephe hedeflerinin seçilme, ele geçme ve el değiştirme sayıları.
- `hamle_olc.mjs <motor> TUR 3 yok,ortak,tekbasina,hedefci` ortak saldıran, yalnız saldıran ve hedef seçen oyuncunun farkı.
- `bolge_olc.mjs TUR,SAU 3` komşu bölgeleri birliğe toplayan oyuncu.

29 Aralık ölçümü (36 sezon): %25 öne geçilen 176 savaşın 0'ında üstünlük el değiştirdi; 13–15. günlerde günlük puan 26–35, öncesinde 102–139; bölge toplayan oyuncunun ortalama bölge geliri 1720. Tek dallanmada 100–200 puanlık fark gürültü sayılır.
- `node donus_olc.mjs <motor> TUR,DEU 3` cepheyi %30 geride başlatır; karşı hücumla geri dönüş oranını güce ve emir becerisine göre yazar. Aranan: ezber emir verirken zayıf taraf çöker, rakibini okuyan 0,6–1,2 kat güçte sınıra döner.
