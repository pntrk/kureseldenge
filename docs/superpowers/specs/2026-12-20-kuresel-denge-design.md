# Küresel Denge — Tasarım (kısa)

*Çalışma adı. Tarih: 2026-12-20. Durum: kullanıcı tarafından onaylandı.*

## Amaç ve neden

Gerçek dünya ülkelerinden birini seçip siyaset, ekonomi ve askeri güç üzerinden yönettiğin,
gerçek zamanlı (duraklatılabilir) bir **jeopolitik büyük strateji oyunu**. Kullanıcı türü seviyor
ve mevcut örneklerin (SuperPower 2 gibi) eksik bulduğu yanlarını düzelten **özgün** bir oyun istiyor.

## Hedefler

- Tarayıcıda, kurulumsuz çalışan oynanabilir bir çekirdek.
- ~190 gerçek ülke; her biri nüfus, GSYİH, bütçe, istikrar, ordu verisine sahip.
- Üç sütun: ekonomi, diplomasi, askeri. Yapay zekâ ülkeler oyuncuyla aynı kurallarla oynar.
- **Açıklanabilirlik kuralı:** her önemli değer değişiminin nedeni oyuncuya gösterilir
  ("İstikrar −3: işsizlik %12, vergi yükü yüksek").

## Hedef dışı (ilk sürüm için)

3D küre, iç siyaset/seçimler, modüler birlik tasarımı, senaryolar, çok oyunculu mod, ses.
Bunlar sonraki aşamalar.

## Anti-hedefler (çalışsa bile başarısızlık sayılacak şeyler)

- SuperPower 2'nin adını, görsellerini, arayüz görünümünü, metinlerini veya veri dosyalarını
  kopyalamak; o oyunun dosyalarından içerik çıkarmak.
- Oyuncunun sonuçların nedenini anlayamadığı "kara kutu" simülasyon.
- Simülasyonun arayüzle iç içe geçip test edilemez hâle gelmesi.

## Kısıtlar

- Veri yalnızca açık/kamu malı kaynaklardan: CIA World Factbook (kamu malı), Dünya Bankası açık
  verisi (CC BY 4.0, atıf gerekir), Natural Earth sınırları (kamu malı).
- Windows'ta Node 24 mevcut; ek kurulum gerektirmeyen araçlar tercih edilir.

## Yaklaşımlar

| Yaklaşım | Artı | Eksi |
|---|---|---|
| **Tarayıcı: TypeScript + 2D Canvas harita** (seçilen) | Kurulumsuz, hızlı geliştirme, kolay paylaşım, simülasyon saf TS olarak test edilebilir | 3D küre ileride ek iş |
| Godot (GDScript) | Hazır oyun motoru, 2D/3D, masaüstü dışa aktarım | Editör kurulumu, web dışa aktarımı ağır, metin tabanlı test zor |
| Unity (C#) | Güçlü 3D, büyük ekosistem | Ağır kurulum, lisans koşulları, bu ölçek için fazla |

Kullanıcı, tarayıcı yaklaşımını içeren tasarımı onayladı.

## Oyun tasarımı (ilk sürüm)

- **Akış:** Ülke seçim ekranı → harita. Zaman günlük adımlarla ilerler; duraklat / 1x / 2x / 4x.
- **Ekonomi:** vergi oranı ve harcama kalemleri (sağlık, eğitim, altyapı, ordu); GSYİH büyümesi,
  işsizlik, bütçe dengesi, borç. İkili ticaret ilişkileri GSYİH'yı etkiler.
- **Diplomasi:** her ülke çifti için −100…+100 ilişki puanı; anlaşmalar (ticaret, saldırmazlık,
  ittifak), yaptırımlar. Eylemler puanı değiştirir, puan anlaşma kabulünü belirler.
- **Askeri:** birlik üretimi (maliyet + süre), sınır bölgesine konuşlandırma, savaş ilanı,
  basit güç karşılaştırmalı çatışma çözümü, toprak ele geçirme.
- **Yapay zekâ:** her ülke aynı eylem arayüzünü kullanan basit öncelik tabanlı karar verici.
- **Arayüz:** harita (kaydırma/yakınlaştırma, ülkeye tıklayınca bilgi paneli), üstte zaman/hız
  ve oyuncu ülkesinin özet göstergeleri, sekmeli yönetim paneli (Ekonomi / Diplomasi / Askeri),
  olay günlüğü (nedenleriyle).

## Kararlaştırılan teknik yön (benim kararım, kullanıcı bana bıraktı)

- Vite + TypeScript; harita için d3-geo projeksiyonu + Canvas 2D; testler Vitest.
- Simülasyon motoru arayüzden bağımsız saf modüllerde (`sim/`): aynı girdi + aynı tohum → aynı sonuç.
- Veri, derleme zamanında çalışan bir betikle açık kaynaklardan JSON'a dönüştürülür; atıflar
  oyun içinde "Kaynaklar" ekranında gösterilir.

## Uygulayıcıya bırakılanlar

Formül katsayıları ve denge ayarı, dosya/klasör ayrıntıları, arayüz görsel stili (özgün olmak şartıyla),
çatışma çözüm formülünün ayrıntısı, yapay zekâ öncelik ağırlıkları.

## Açık soru

Kullanıcıya SP2'de en çok neyin rahatsız ettiği soruldu; cevap gelince öncelikler güncellenecek.
