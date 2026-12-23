# Hız, maliye, ekonomi bağları ve teknoloji

İstek: oyunu biraz yavaşlat, teknolojiyi çeşitlendir, ekonomik bağları geliştir, devletlerin ekonomisi ve maliyesi de yönetilsin.

## 1. Hız
Bir gün 1× hızda 1 yerine 1,5 saniye; 4× hızda 375 ms.

## 2. Maliye (`src/sim/finance`)
- **Kredi notu** (AAA–D): borç, dış borç, istikrar, enflasyon, zenginlik, geçmiş temerrüt. Faiz nottan gelir (%2–%12); eskiden herkese %3'tü.
- **Enflasyon:** para politikası, bütçe açığı, enerji fiyatı, kıtlık ve savaş yorgunluğu iter. Ülkenin alıştığı düzeyin üstü desteği ve istikrarı, mutlak yüksekliği büyümeyi düşürür. Gerçek dünyada bilinen yüksek enflasyonla başlanır.
- **Para politikası:** gevşek (büyüme, iş; enflasyon) / nötr / sıkı. 90 günde bir değişir.
- **Vergi düzeni:** dengeli, tüketim, servet, yatırım dostu. 180 günde bir.
- **Hamleler:** tahvil sat, borç öde, para bas, IMF programı (bütçe açığı sınırıyla), borcu yapılandır.
- **Sosyal harcama:** vergi ile sayılan harcamaların arasındaki emekli, yardım ve memur gideri. Eskiden herkes yılda GSYİH'nin %8'i kadar bedava fazla veriyordu, borçlar on yılda sıfırlanıyordu. Artık açılışta bütçe açığı gerçekteki kadardır. Kesinti desteği ve istikrarı düşürür, zamanla alışılır.
- Bütün devletler aynı kurallarla yönetilir; yapay zekâ ayda bir karar verir.

## 3. Bağlar
- **Yansıma:** ortağın büyümesi ticaret payı kadar bulaşır (ayda bir, yılda en çok ±%0,6); ortağın temerrüdü de.
- **Devletler arası kredi:** ver, iste, sil. Faiz her gün akar; temerrütte alacak silinir. Yapay zekâ devletleri de birbirine borç verir.
- **Ortak yatırım:** dost ülkede enerji, tarım, sanayi ya da çip tesisi; yıllık getiri, ortağa büyüme; savaş ve yaptırımda yitirilir.

Suiistimale karşı: kredinin minneti büyüklüğüyle orantılıdır ve alacak bir yıl silinemez; bozulan IMF programı üç yıl yenilenmez; art arda para basmak her seferinde daha çok yakar; borç hedefi dış kredileri de sayar.

## 4. Teknoloji
Dört daldan altıya (Enerji, Toplum), 16'dan 31'e. Üst kademeler pahalandı: beşinci teknolojiden sonra her yenisi %7 pahalıdır. ABD bile ağacı sekiz yıldan önce bitiremez, orta ülke on yılda 19'a varır, öncelik seçmek gerekir. Üç yol ayrımında iki teknolojiden yalnız biri seçilir. Yapay zekâ ülkenin açığına ve tutumuna göre dal seçer.

## Sınırlar
Tutumsuz dünyada hiçbiri yoktur; `state.rng` kullanılmaz; eski kayıt açılınca kurulur. Savaş yılı ortalaması gerçek dünyada 2,5 ±1. Günlük hesap yaklaşık dörtte bir uzar (6 → 7,5 ms); gün de bir buçuk kat uzadığından saniyedeki yük eskisinden azdır. Yabancı defterler bu yüzden beş günde bir işlenir.
