# Pencere resimleri

Konusu olan her pencere (gündem kararı, teklif, istek, savaş kararı, çağrı, saldırı uyarısı, dönem, kriz, yenilgi, sezon sonu) üstünde konusuna uyan bir sahne gösterir.

- Resimler `public/sahne/*.webp` (32 sahne, toplam yaklaşık 450 KB). Dışarıdan alınmadı, oyundaki 3B modellerle `araclar/gorsel/sahne.js` çizer. Yazı içermez, bütün dillerde aynıdır.
- Hangi pencerenin hangi sahneyi açtığı `src/harita/olaySahne.js` içindedir. Yeni olay türü eklenince oraya da yazılmalı; yazılmazsa meclis sahnesi açılır.
- Yalnız görünüştür: motor ve çevrimiçi sürüm değişmez.
- Hesap, kayıt silme ve çıkış gibi onay pencereleri bilerek sadedir.

Yeniden çizmek için `araclar/gorsel/OKU.md`.
