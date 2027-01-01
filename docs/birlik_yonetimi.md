# Haritada birlik yönetimi

Yalnız görünüm katmanıdır: emirler var olan hamlelerle gider, çevrimiçi sürüm değişmez. Kod `src/harita/yonlendir.js` ile `sahne.js` işaretçi bölümündedir.

| İş | Telefon | Bilgisayar |
|---|---|---|
| Ordu seç | orduya ya da etiketine dokun; başka ordu eklenir | sol tık, Ctrl/Shift ile ekle |
| Aynı cephedekileri seç | iki kez dokun | çift tık |
| Alan seç | boş yerde basılı tut, sürükle | Shift ile sürükle |
| Sevk | orduyu hedefe, cephe etiketine ya da cephe kartına sürükle; seçiliyken hedefe dokun | aynısı, sağ tık ya da 1–9 |
| Hızlı emirler | basılı tut (420 ms) | seçim yokken ya da bir orduda sağ tık |
| Yurda çek / hepsini seç | menüden | H / Ctrl+A |

- Etiketler ve cephe hedefi simgeleri dokunuşu yutmaz; `ustunde`, `cepheEtiketi`, `yakinB` noktadaki şeyi bulur. Görünürde üstte olan cephe etiketi önce gelir.
- Alttaki çubukta bütün cepheler kart olarak durur: şimdiki güç, seçilenler gidince olacak güç ve düşman gücü.
- Birden çok cephe varken emirden sonra kamera yerinde kalır.
- Sağ tuşla sürüklemek haritayı çevirir.
