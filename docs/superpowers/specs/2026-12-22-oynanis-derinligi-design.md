# Oynanış ve sunum turu: zafer yolları, yapay zekâ kişilikleri, danışman, bildirimler, gidişat

## Amaç ve neden

Oyunda bugün yalnızca yenilgi var: ülke haritadan silinince oyun biter, kazanmanın bir tanımı yok. Oyuncuya uzun vadeli bir hedef, o hedefe giden yolda rehberlik ve geri bildirim gerekiyor. Steam'de satılacak bir strateji oyunu için bu, mevcut derin simülasyonu (ekonomi, diplomasi, bloklar, savaş, olaylar) anlamlı bir oyun döngüsüne bağlayan eksik parça.

Kullanıcı bu turu "oynanış mekanikleri, arayüz, görsel grafikler ve stratejik derinlik" olarak istedi ve onay adımlarını bana bıraktı. Aşağıdaki kararlar benim; gerekçeleri yanlarında.

## Hedefler

1. **Zafer yolları:** Üç yoldan birini tamamlayan oyuncu kazanır, sonra isterse oynamaya devam eder.
2. **Hedefler ekranı:** Her yolun ilerlemesi, kuralı ve son bir yılın gidişat grafikleri tek ekranda.
3. **Yapay zekâ kişilikleri:** Her oyunda ülkelere tohumdan türeyen bir tutum (Dengeli, Yayılmacı, Barışsever, Tüccar). Bu tutum savaş ve anlaşma kararlarını değiştirir, ülke panelinde görünür.
4. **Danışman:** Durumdan çıkarılan en önemli üç öneri. Tıklanınca ilgili panel ya da ülke açılır.
5. **Bildirimler:** Oyuncuyu ilgilendiren savaş, barış, anlaşma, zafer ilerlemesi ve başarımlar için kısa süreli kartlar.
6. **Kısayollar listesi:** Ayarlar penceresinde.

## Hedef dışı

- İngilizce çeviri (ayrı büyük iş).
- Senaryolar ve öğretici akış.
- Model kataloğu aşama 3 (ayrı plan: plan 9).
- Mobil yerleşimde yeni düğmeler. Yeni pencereler mobilde de açılır, ama mobil gezinme çubuğu değişmez.

## İstenmeyenler

- Büyük bir ülkenin zaferi kendiliğinden kazanması (ABD başlangıçta dünya ekonomisinin yaklaşık %26'sı).
- Aynı zafer ekranının tekrar tekrar açılması.
- Bildirim yağmuru.
- Danışman kartının her karede yeniden çizilip titremesi.
- Gerçek ülkelere sabit siyasi etiketler (ör. "X ülkesi yayılmacıdır"). Kişilikler her oyunda tohuma göre değişir.

## Ölçüm (eşiklerin dayanağı)

Gerçek veriyle 2 tohumda 15 yıl oynatıldı. Oyuncu ülke pasifti.
- **Teknoloji:** Yapay zekâ ülkeleri 16 teknolojinin tamamını 5. yılda bitiriyor. Teknoloji zaferi bu yüzden anlamsız olur ve konmadı.
- **İlhak:** 15 yılda dünyada toplam 6 ilhak var, hiçbir ülke birden fazla yapmıyor.
- **Anlaşma ortağı:** En çok ortaklı ülkeler 10–13 farklı ortağa ulaşıyor.
- **Ekonomi:** En hızlı büyüyenler dünya GSYİH paylarını 10. yılda 1,5–2 katına çıkarıyor. Pasif oyuncunun payı ise geriliyor.

## Zafer yolları (kurallar)

| Yol | Koşul | Tamamlanma |
|---|---|---|
| Ekonomik Yükseliş | Dünya GSYİH payı ≥ hedef pay. Hedef = başlangıç payı + min(başlangıç payı × 0,5; 5 puan) | Koşul 365 gün kesintisiz sürünce |
| Hegemonya | Oyun içinde ilhak edilen ülkeler + oyuncuya bağlı (uydu) ülkeler ≥ 3. Başlangıçtaki bağlı topraklar sayılmaz. | Sayı 3'e ulaştığı an |
| Barış Mimarı | En az 10 farklı ülkeyle yürürlükte anlaşma ve hiçbir savaşta olmamak | Koşul 365 gün kesintisiz sürünce |

Ekonomik hedefin ayrıntısı:
- %10'dan küçük paylı ülkeler (neredeyse hepsi) için hedef 1,5 kattır.
- Büyük ekonomiler için hedef +5 puandır. Örneğin ABD için %26'dan %31'e, Çin için yaklaşık %17'den %22'ye.
- Böylece hiçbir ülke kendiliğinden kazanmaz.

Zafer durumu oyun durumunda tutulur. İçeriği şunlar:
- başlangıç payı,
- başlangıçta bağlı topraklar,
- iki sayaç,
- kazanılan yol ve gün.

Bu alan isteğe bağlıdır. Eski kayıtlar yüklenince ilk günde tembel olarak kurulur; başlangıç payı o anki pay olur. Zafer bir kez kazanılınca sayaçlar donar. Kayıt yeniden yüklenince zafer ekranı tekrar açılmaz.

Hesaplama rastgelelik kullanmaz. Tohumlu oyunların mevcut akışı değişmez.

## Zafer ekranı ve Hedefler

- **Zafer ekranı:** Bir yol tamamlanınca oyun durur ve mevcut sonuç sahnesi zafer tonuyla açılır. "Oynamaya devam et" oyunu sürdürür, "Ana menüye dön" başlangıca götürür.
- **Steam başarımları:** Her yol için bir başarım eklenir: ECONOMIC_VICTORY, HEGEMONY_VICTORY, PEACE_VICTORY.
- **Hedefler penceresi:** Üst çubukta "Hedefler" düğmesi, kısayolu H. Pencere açıkken her gün yenilenir.
  - Üç yol kartı: kural, ilerleme çubuğu, ayrıntı (ör. "Pay %1,24 → hedef %1,86 · Koruma 120/365 gün").
  - Altında "Gidişat" bölümü: GSYİH, dünya payı, istikrar, askerî güç, kamu borcu ve hazine için çizgi grafikler.
- **Gidişat geçmişi:** Haftalık örnekler son bir yıl için tam tutulur. Daha eskiler seyreltilerek oyunun tamamı en fazla 200 örnekle kapsanır.
- **Dünya payı:** Örneğe yeni bir isteğe bağlı alan olarak eklenir.

## Yapay zekâ kişilikleri

| Tutum | Savaş için düşmanlık eşiği | Güç oranı | Anlaşma eğilimi |
|---|---|---|---|
| Dengeli | −70 (bugünkü) | 3 (bugünkü) | 0 |
| Yayılmacı | −55 | 2,2 | −10 |
| Barışsever | −85 | 4 | +10 |
| Tüccar | −70 | 3 | ekonomik anlaşmalarda +15 |

Dağılım ve atama:
- Oranlar yaklaşık %40 Dengeli, %20 her biri.
- Atama tohum ve ülke kimliğinin karmasından türetilir. Rastgelelik durumu tüketilmez. Oyuncu ülkesine atanmaz.
- `createGame` yeni bir seçenekle (`personalities: true`) çağrılınca etkinleşir. Gerçek oyun bu seçeneği kullanır.
- Mevcut testlerin yapay dünyaları bugünkü davranışı korur. Eski kayıtlar yüklenince kişilikler kayıttaki tohumdan atanır.

Denge koşulu: Kişilikler açıkken gerçek veriyle 3 tohumda dünya durgunlaşmamalı. Mevcut durgunluk ölçütü aynen geçmeli.

Savaş sınırı (inceleme sonrası eklendi): Kişilikler açıkken dünya savaşa da boğulmamalı. Gerçek veride her tohumda 10 yılda en fazla 100 yeni savaş kaydı olur (müttefik katılımları dahil). Bu, hem Standart hem Gerçekçi zorlukta sınanır.
- Ölçüm: zincirleme savaşların kaynağı kişilikler değil, var olan koalisyon döngüsüydü. Tehdit eşiğini aşan bir büyük güce, barışta olsa bile koalisyon her yıl saldırıyordu. Hedefin geniş ittifak ağı da her saldırgana karşı savaşa giriyordu.
- Kural: koalisyon yalnızca o an saldırı savaşı yürüten hedefe savaş açar. Barıştaki ya da yalnızca savunan hedefe yaptırım ve silah yardımı sürer. Kural oyuncu için de geçerlidir.

## Danışman

Saf bir kural kümesi; önem sırasıyla (kritik, uyarı, fırsat, bilgi) en fazla üç öneri:
- **Kritik:** Kaybedilen savaş (düşman toplam gücü ≥ 1,5 × kendi gücün), istikrar 35'in altında.
- **Uyarı:** Hazine boşken borç büyüyor ya da borç GSYİH'nın %90'ını aşmış; sana düşman (ilişki ≤ −50) ve senden güçlü bir komşu; 90 gün içinde seçim varken halk desteği 45'in altında.
- **Fırsat:** Bekleyen diplomatik teklifler, boş Ar-Ge yuvası, ilişkisi ≥ 40 olup ticaret anlaşması olmayan bir ülke.
- **Bilgi:** Bir zafer yolunda ilerleme ≥ %75.

Kart haritanın sol üstünde durur ve katlanabilir. Öneri kümesi değişmedikçe DOM yeniden kurulmaz.

## Bildirimler

- **Kaynak:** Önceki ve sonraki durum arasındaki fark.
  - Oyuncuyu içeren yeni savaş ya da biten savaş.
  - Oyuncuyla imzalanan ya da sona eren anlaşma.
  - Ekonomik veya barış yolunda koşulun ilk kez sağlanması.
  - Yeni açılan başarımlar.
- **Görünüm:** Sağ altta en fazla 4 kart; 6 saniyede kendiliğinden kapanır. Tıklanınca ilgili ülkeye gider. Ekran okuyucu için `aria-live=polite`.

## Kısayollar

Ayarlar penceresine bir "Kısayollar" bölümü eklenir:
- Boşluk: duraklat veya devam et
- 1–8: harita modları
- H: Hedefler
- O: ordu karargâhı
- T: teknoloji ağacı
- /: ülke ara
- Home: kendi ülken
- Esc: ayarlar
- F11: tam ekran (masaüstü)

## Kısıtlar

- Arayüz Türkçe.
- Kodda ve commitlerde araç veya model kimliği yok. Commit sonuna projenin trailer'ı eklenir.
- Yeni simülasyon kodu rastgelelik durumunu tüketmez.
- Eski kayıtlar açılır.
- Web ve masaüstü çalışır. Duman testi 0 konsol hatasıyla geçer.
- Günlük adım maliyeti fark edilmez.
- Başka bir oyunun adı, metni, görseli veya verisi kullanılmaz.

## Yaklaşımlar

1. **Zafer ve rehberlik katmanı (seçilen):** Mevcut simülasyonun üstüne hedef, kişilik ve geri bildirim katmanı. En çok oynanış değeri, en az denge riski.
2. **Yeni bir alt sistem (casusluk ya da BM oylamaları):** Derinlik katar. Ama oyunda zaten çok sayıda sistem var, eksik olan hedef ve okunabilirlik. Bir gecede dengelemesi de riskli.
3. **Yalnız görsel cila:** Görünür ama oyun döngüsünü değiştirmez.

Kullanıcı kararı bana bıraktı. Birinci yaklaşımı seçtim, çünkü oyunun bugünkü en büyük eksiği "neden oynuyorum" sorusunun cevabı.

## Kurucuya kalanlar

Kart ve grafik ölçüleri, renkler (mevcut tema değişkenleriyle) ve metinlerin son hali.
